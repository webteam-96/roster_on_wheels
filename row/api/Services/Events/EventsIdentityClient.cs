using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace RotaryApi.Services.Events;

/// <summary>A ROW member as Events sees them: externalId is the ROW member id.</summary>
public sealed record EventsExternalUser(string ExternalId, string? Email, string? Phone, string Name);

/// <summary>An Events access token for one ROW user. UserId is the Events user id (stored in events_user_links).
/// Events also returns a refreshToken; ROW does not keep it and exchanges again instead.</summary>
public sealed record EventsToken(string AccessToken, DateTimeOffset ExpiresAt, string? UserId);

public sealed record EventsMembership(string UserId, string Role);

/// <summary>
/// ROW's service client for Events (plan 2026-12-01 section 8, asks A1 + A2), matching Events' service-client routes
/// (Events branch row/identity, 2026-12-01). Every route, body and header of the contract lives in this file.
/// </summary>
public interface IEventsIdentityClient
{
    Task<EventsToken> ExchangeAsync(EventsExternalUser user, CancellationToken ct);
    Task<string> CreateOrgAsync(string name, string externalRef, CancellationToken ct);
    Task<IReadOnlyList<EventsMembership>> ListMembershipsAsync(string orgId, CancellationToken ct);
    Task SetMembershipAsync(string orgId, string userId, string role, CancellationToken ct);
    Task RemoveMembershipAsync(string orgId, string userId, string role, CancellationToken ct);
    /// <summary>Grant (true) or revoke Events platform super_admin; Events needs AllowSuperAdminGrant on.</summary>
    Task SetPlatformAdminAsync(string userId, bool grant, CancellationToken ct);
}

public sealed class EventsIdentityClient(HttpClient http, IOptions<EventsOptions> options) : IEventsIdentityClient
{
    // ── The proposed contract (A1, A2) ─────────────────────────────────────────────────────────────────────────────
    private const string Base = "api/v1/integrations/clients/";
    private const string TokenExchange = Base + "token-exchange";              // POST { externalId, email, phone, name }
    private const string Orgs = Base + "orgs";                                 // POST { name, externalRef } -> { id }
    private static string Memberships(string orgId) => $"{Base}orgs/{orgId}/memberships"; // GET -> [{ userId, role }]
    private static string Membership(string orgId, string userId) =>          // PUT { role } / DELETE ?role=
        $"{Memberships(orgId)}/{Uri.EscapeDataString(userId)}";
    private static string PlatformAdmin(string userId) => $"{Base}platform-admins/{Uri.EscapeDataString(userId)}"; // PUT / DELETE
    // Headers on every call: X-Client-Id, X-Timestamp (unix seconds), X-Nonce (random, new per call), X-Signature (see
    // Sign). Events refuses a repeated signature within 10 minutes; the nonce keeps identical calls in one second apart.

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly EventsOptions _opt = options.Value;

    /// <summary>Lowercase hex HMAC-SHA256 of timestamp, nonce, METHOD, path and query (with leading slash, as sent) and
    /// the raw body ("" for none), joined by newlines.</summary>
    public static string Sign(string secret, string timestamp, string nonce, string method, string pathAndQuery, string body) =>
        Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret),
            Encoding.UTF8.GetBytes($"{timestamp}\n{nonce}\n{method.ToUpperInvariant()}\n{pathAndQuery}\n{body}"))).ToLowerInvariant();

    public async Task<EventsToken> ExchangeAsync(EventsExternalUser user, CancellationToken ct) =>
        await SendAsync<EventsToken>(HttpMethod.Post, TokenExchange,
            new { externalId = user.ExternalId, email = user.Email, phone = user.Phone, name = user.Name }, ct)
        ?? throw new EventsException(502, "EVENTS_BAD_RESPONSE", "Events returned no token.");

    public async Task<string> CreateOrgAsync(string name, string externalRef, CancellationToken ct) =>
        (await SendAsync<OrgCreated>(HttpMethod.Post, Orgs, new { name, externalRef }, ct))?.Id
        ?? throw new EventsException(502, "EVENTS_BAD_RESPONSE", "Events returned no organization id.");

    public async Task<IReadOnlyList<EventsMembership>> ListMembershipsAsync(string orgId, CancellationToken ct) =>
        await SendAsync<List<EventsMembership>>(HttpMethod.Get, Memberships(orgId), null, ct) ?? [];

    public Task SetMembershipAsync(string orgId, string userId, string role, CancellationToken ct) =>
        SendAsync<object>(HttpMethod.Put, Membership(orgId, userId), new { role = GuardRole(role) }, ct);

    public Task RemoveMembershipAsync(string orgId, string userId, string role, CancellationToken ct) =>
        SendAsync<object>(HttpMethod.Delete, $"{Membership(orgId, userId)}?role={Uri.EscapeDataString(role)}", null, ct);

    public Task SetPlatformAdminAsync(string userId, bool grant, CancellationToken ct) =>
        SendAsync<object>(grant ? HttpMethod.Put : HttpMethod.Delete, PlatformAdmin(userId), null, ct);

    // Plan E5: an org membership never carries platform powers; super_admin goes only through SetPlatformAdminAsync.
    private static string GuardRole(string role) => role == "super_admin"
        ? throw new InvalidOperationException("ROW never grants super_admin through an org membership.")
        : role;

    private sealed record OrgCreated(string? Id);
    private sealed record Envelope<T>(bool Ok, T? Data, EnvelopeError? Error);
    private sealed record EnvelopeError(string? Code, string? Message);

    private async Task<T?> SendAsync<T>(HttpMethod method, string relative, object? body, CancellationToken ct)
    {
        if (!_opt.Usable) throw new EventsException(503, "EVENTS_UNAVAILABLE", "Events is switched off.");
        var json = body == null ? "" : JsonSerializer.Serialize(body, Json);
        var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
        using var req = new HttpRequestMessage(method, _opt.Url(relative));
        if (body != null) req.Content = new StringContent(json, Encoding.UTF8, "application/json");
        req.Headers.Add("X-Client-Id", _opt.ClientId);
        var nonce = Guid.NewGuid().ToString("N");
        req.Headers.Add("X-Timestamp", timestamp);
        req.Headers.Add("X-Nonce", nonce);
        req.Headers.Add("X-Signature", Sign(_opt.ClientSecret, timestamp, nonce, method.Method, req.RequestUri!.PathAndQuery, json));
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(_opt.TimeoutSeconds));
        using var resp = await http.SendAsync(req, cts.Token);
        Envelope<T>? env = null;
        try { env = await resp.Content.ReadFromJsonAsync<Envelope<T>>(Json, cts.Token); }
        catch (JsonException) { /* not an envelope: handled below */ }
        if (resp.IsSuccessStatusCode && env is { Ok: true }) return env.Data;
        throw new EventsException((int)resp.StatusCode, env?.Error?.Code, env?.Error?.Message ?? $"Events answered {(int)resp.StatusCode}.");
    }
}
