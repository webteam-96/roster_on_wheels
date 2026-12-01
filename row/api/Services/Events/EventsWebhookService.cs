using System.Globalization;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Dapper;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using RotaryApi.Services.Localization;
using RotaryApi.Services.Push;

namespace RotaryApi.Services.Events;

/// <summary>
/// Signed webhooks from ROW's own Events instance (sender: Kaizen.Infrastructure/Notifications/OutboundWebhooks.cs).
/// Verifies X-Kaizen-Signature = hex HMAC-SHA256(Events:WebhookSecret, timestamp + "\n" + raw body), refuses a
/// timestamp more than 5 minutes off, records each delivery id once (events_webhook_deliveries, pruned after 30 days),
/// then tells the linked ROW member in the app: an events_notifications row (the bell) and a push to their device.
/// The push data matches the app's Events link handler (events_links.dart: type in eventsPushTypes + deepLink).
/// </summary>
public class EventsWebhookService(HttpClient http, IOptions<EventsOptions> options, IMemoryCache cache, IConfiguration config,
    IFirebasePushService push, ILogger<EventsWebhookService> log)
{
    public static readonly TimeSpan MaxSkew = TimeSpan.FromMinutes(5);
    public static readonly TimeSpan KeepDeliveries = TimeSpan.FromDays(30);
    /// <summary>The app opens the Events hub for this push type (events_links.dart eventsPushTypes).</summary>
    public const string PushType = "system";
    public const string FeedType = "events";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly EventsOptions _opt = options.Value;
    private readonly string _cs = config.GetConnectionString("DefaultConnection") ?? "";

    public bool Configured => !string.IsNullOrEmpty(_opt.WebhookSecret);

    public sealed record Envelope(Guid Id, string Type, Guid EventId, string? EventSlug, JsonElement Data);
    public sealed record Notice(string Type, string Title, string Body, string DeepLink, string? EventSlug);

    /// <summary>The HTTP status for one delivery: 404 not configured, 401 bad or stale signature, 400 unreadable,
    /// 200 handled or a duplicate, 500 when ROW failed to act (Events retries; the delivery id is released).</summary>
    public async Task<int> ReceiveAsync(string? timestamp, string? signature, string? deliveryHeader, byte[] body, CancellationToken ct)
    {
        if (!Configured) return 404;
        if (!Verify(_opt.WebhookSecret, timestamp, signature, body, DateTimeOffset.UtcNow)) return 401;
        Envelope? w;
        try { w = JsonSerializer.Deserialize<Envelope>(body, Json); }
        catch (JsonException) { return 400; }
        if (w is null || w.Id == Guid.Empty || string.IsNullOrEmpty(w.Type)) return 400;
        // The header and the signed body must name the same delivery.
        if (deliveryHeader != null && (!Guid.TryParse(deliveryHeader, out var h) || h != w.Id)) return 400;

        var id = w.Id.ToString();
        if (!await TryRecordDeliveryAsync(id, Clip(w.Type, 40))) return 200; // seen before
        try
        {
            await HandleAsync(w, ct);
            return 200;
        }
        catch (Exception ex)
        {
            log.LogError("Events webhook {DeliveryId} ({Type}) failed: {Reason}", id, w.Type, ex.GetType().Name);
            try { await ForgetDeliveryAsync(id); } catch { /* the retry is then a duplicate; logged above */ }
            return 500;
        }
    }

    /// <summary>Constant-time check of the signature over timestamp + "\n" + body, and the timestamp within 5 minutes.</summary>
    public static bool Verify(string secret, string? timestamp, string? signature, byte[] body, DateTimeOffset now)
    {
        if (string.IsNullOrEmpty(secret) || string.IsNullOrEmpty(signature) || signature.Length != 64
            || !long.TryParse(timestamp, NumberStyles.None, CultureInfo.InvariantCulture, out var unix)) return false;
        if (Math.Abs(now.ToUnixTimeSeconds() - unix) > MaxSkew.TotalSeconds) return false;
        byte[] given;
        try { given = Convert.FromHexString(signature); }
        catch (FormatException) { return false; }
        var signed = new byte[timestamp!.Length + 1 + body.Length];
        Encoding.ASCII.GetBytes(timestamp, signed);
        signed[timestamp.Length] = (byte)'\n';
        body.CopyTo(signed, timestamp.Length + 1);
        return CryptographicOperations.FixedTimeEquals(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), signed), given);
    }

    private async Task HandleAsync(Envelope w, CancellationToken ct)
    {
        string? Str(string name) => w.Data.ValueKind == JsonValueKind.Object && w.Data.TryGetProperty(name, out var v)
            && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        var registrationId = Str("registrationId");
        int? memberId = null;

        switch (w.Type)
        {
            case "registration.created":
                if (Str("userId") is not { } createdBy || await MemberForEventsUserAsync(createdBy) is not { } m) return;
                // Kept for later deliveries that carry only the registration (badge.issued).
                if (registrationId != null) await RememberRegistrationAsync(registrationId, m);
                if (!string.Equals(Str("status"), "confirmed", StringComparison.OrdinalIgnoreCase)) return;
                memberId = m;
                break;
            case "registration.cancelled":
                memberId = Str("userId") is { } cancelledBy ? await MemberForEventsUserAsync(cancelledBy)
                    : registrationId != null ? await MemberForRegistrationAsync(registrationId) : null;
                break;
            case "badge.issued":
                // Events sends userId with the badge (it can arrive before its registration.created); older senders don't.
                memberId = Str("userId") is { } holder ? await MemberForEventsUserAsync(holder)
                    : registrationId != null ? await MemberForRegistrationAsync(registrationId) : null;
                break;
            default:
                // checkin.recorded: nothing to tell the member. payment.*: Stripe phase. Unknown types: ignored.
                return;
        }
        if (memberId is not { } member) return;

        var name = await EventNameAsync(w.EventSlug, ct);
        var L = DbStringLocalizer.Instance;
        var notice = w.Type switch
        {
            "registration.created" => new Notice(w.Type, L["You're registered for {0}", name], L["Your registration is confirmed."], "/registrations", w.EventSlug),
            "registration.cancelled" => new Notice(w.Type, L["Registration cancelled: {0}", name], L["Your registration has been cancelled."], "/registrations", w.EventSlug),
            _ => new Notice(w.Type, L["Your badge for {0} is ready", name], L["Open it in the app to show at the entry."], "/badges", w.EventSlug),
        };
        await AddNotificationAsync(member, notice);
        await PushAsync(member, notice, ct);
    }

    /// <summary>The event's name from Events' public page (cached an hour); "your event" when it cannot be read.</summary>
    public async Task<string> EventNameAsync(string? slug, CancellationToken ct)
    {
        string fallback = DbStringLocalizer.Instance["your event"];
        if (string.IsNullOrWhiteSpace(slug) || !_opt.Usable) return fallback;
        var key = "events-name:" + slug;
        if (cache.TryGetValue(key, out string? hit) && hit != null) return hit;
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, _opt.Url("api/v1/public/events/" + Uri.EscapeDataString(slug)));
            req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(Math.Min(_opt.TimeoutSeconds, 5))); // Events waits 10 s for our answer
            using var resp = await http.SendAsync(req, cts.Token);
            if (!resp.IsSuccessStatusCode) return fallback;
            using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(cts.Token), default, cts.Token);
            if (doc.RootElement.TryGetProperty("data", out var d) && d.ValueKind == JsonValueKind.Object
                && d.TryGetProperty("name", out var n) && n.GetString() is { Length: > 0 } name)
            {
                cache.Set(key, name, TimeSpan.FromHours(1));
                return name;
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or JsonException)
        {
            log.LogWarning("Events event name for a webhook unavailable: {Reason}", ex.GetType().Name);
        }
        return fallback;
    }

    private static string Clip(string s, int max) => s.Length <= max ? s : s[..max];

    // ── Database (overridden in tests) ──────────────────────────────────────────────────────────────────────────────

    /// <summary>False when this delivery id was recorded before. Also prunes ids older than 30 days.</summary>
    protected virtual async Task<bool> TryRecordDeliveryAsync(string deliveryId, string type)
    {
        await using var conn = RowDb.Connect(_cs);
        var added = await conn.ExecuteAsync(
            "INSERT IGNORE INTO events_webhook_deliveries (delivery_id, type, received_at) VALUES (@deliveryId, @type, UTC_TIMESTAMP())",
            new { deliveryId, type });
        if (added == 1)
            await conn.ExecuteAsync("DELETE FROM events_webhook_deliveries WHERE received_at < UTC_TIMESTAMP() - INTERVAL @days DAY",
                new { days = (int)KeepDeliveries.TotalDays });
        return added == 1;
    }

    protected virtual async Task ForgetDeliveryAsync(string deliveryId)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.ExecuteAsync("DELETE FROM events_webhook_deliveries WHERE delivery_id = @deliveryId", new { deliveryId });
    }

    protected virtual async Task<int?> MemberForEventsUserAsync(string eventsUserId)
    {
        await using var conn = RowDb.Connect(_cs);
        return await conn.ExecuteScalarAsync<int?>(@"
            SELECT l.row_user_id FROM events_user_links l
            JOIN member_master_profile m ON m.pk_member_master_profile_id = l.row_user_id AND m.isdeleted = 0
            WHERE l.events_user_id = @eventsUserId LIMIT 1", new { eventsUserId });
    }

    protected virtual async Task RememberRegistrationAsync(string registrationId, int memberId)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.ExecuteAsync(@"
            INSERT IGNORE INTO events_registration_members (registration_id, fk_member_id, created_at)
            VALUES (@registrationId, @memberId, UTC_TIMESTAMP())", new { registrationId, memberId });
    }

    protected virtual async Task<int?> MemberForRegistrationAsync(string registrationId)
    {
        await using var conn = RowDb.Connect(_cs);
        return await conn.ExecuteScalarAsync<int?>(
            "SELECT fk_member_id FROM events_registration_members WHERE registration_id = @registrationId", new { registrationId });
    }

    protected virtual async Task AddNotificationAsync(int memberId, Notice n)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.ExecuteAsync(@"
            INSERT INTO events_notifications (fk_member_id, type, title, body, deep_link, event_slug, created_at)
            VALUES (@memberId, @Type, @Title, @Body, @DeepLink, @EventSlug, UTC_TIMESTAMP())",
            new { memberId, n.Type, Title = PushDispatcher.Trim(n.Title, 240), n.Body, n.DeepLink, EventSlug = n.EventSlug is { Length: <= 80 } s ? s : null });
    }

    protected virtual async Task<string?> DeviceTokenAsync(int memberId)
    {
        await using var conn = RowDb.Connect(_cs);
        return await conn.ExecuteScalarAsync<string?>(@"
            SELECT LastDeviceToken FROM member_master_profile
            WHERE pk_member_master_profile_id = @memberId AND isdeleted = 0
              AND LastDeviceToken IS NOT NULL AND TRIM(LastDeviceToken) <> '' AND LastDeviceToken <> '0'", new { memberId });
    }

    protected virtual async Task ClearDeviceTokenAsync(string token)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.ExecuteAsync("UPDATE member_master_profile SET LastDeviceToken = NULL WHERE LastDeviceToken = @token", new { token });
    }

    // The bell row is already saved, so a push failure is logged and not retried.
    private async Task PushAsync(int memberId, Notice n, CancellationToken ct)
    {
        if (!push.IsAvailable || await DeviceTokenAsync(memberId) is not { } token) return;
        try
        {
            var data = new Dictionary<string, string> { ["type"] = PushType, ["deepLink"] = n.DeepLink };
            if (n.EventSlug != null) data["eventSlug"] = n.EventSlug;
            var result = (await push.SendMulticastAsync([token], n.Title, n.Body, data, ct)).FirstOrDefault();
            if (result is { IsTokenInvalid: true }) await ClearDeviceTokenAsync(token);
        }
        catch (Exception ex)
        {
            log.LogWarning("Events webhook push to member {MemberId} failed: {Reason}", memberId, ex.GetType().Name);
        }
    }
}
