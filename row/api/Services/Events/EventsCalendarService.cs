using System.Net.Http.Headers;
using System.Text.Json;
using Dapper;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace RotaryApi.Services.Events;

/// <summary>One Events event on ROW's calendar. Url is ROW's own public page (/e/{slug}), never an Events host.</summary>
public sealed record EventsCalendarItem(string Title, string? StartsOn, string? EndsOn, string? Venue, string Slug, string Url)
{
    public string Source => "events";
}

/// <summary>
/// Plan phase 7: Events events of a linked district or club org, for ROW's calendar (MobileCalendarController).
/// One anonymous call per org: Events' public list (api/v1/public/events?organizationId=) gives the org's active, public
/// events with their venue. Cached per org, so every member of the club or district shares it.
/// Never throws: Events off, down, slow or not linked gives an empty list, so the calendar still shows ROW's items.
/// </summary>
public class EventsCalendarService(HttpClient http, IOptions<EventsOptions> options,
    IMemoryCache cache, IConfiguration config, ILogger<EventsCalendarService> log)
{
    private static readonly TimeSpan Fresh = TimeSpan.FromMinutes(5), AfterFailure = TimeSpan.FromMinutes(1);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly EventsOptions _opt = options.Value;
    private readonly string _cs = config.GetConnectionString("DefaultConnection") ?? "";

    // Only the fields the calendar uses; Events' DTOs hold more.
    public sealed record PublicCard(string Slug, string Name, string? StartsOn, string? EndsOn, string? Venue, string? City);
    private sealed record Envelope<T>(bool Ok, T? Data);

    public async Task<IReadOnlyList<EventsCalendarItem>> ForScopeAsync(int memberId, string scopeType, int scopeId,
        DateTime from, DateTime to, CancellationToken ct)
    {
        if (!_opt.Usable || memberId <= 0) return [];
        try
        {
            if (await EnabledOrgIdAsync(scopeType, scopeId) is not { } orgId) return [];
            var cards = await CachedAsync($"events-cal:{orgId}",
                () => FetchAsync<List<PublicCard>>($"api/v1/public/events?organizationId={Uri.EscapeDataString(orgId)}", ct));
            return Merge(cards, from, to, Brand.PortalOrigin);
        }
        catch (Exception ex)
        {
            // A calendar must never fail because of Events (or the link lookup): log the reason, no PII.
            log.LogWarning("Events calendar {ScopeType} {ScopeId} skipped: {Reason}", scopeType, scopeId,
                ex is EventsException e ? $"Events {e.Status} {e.Code}" : ex.GetType().Name);
            return [];
        }
    }

    /// <summary>Events overlapping [from, to], earliest first (the public list holds active events only).</summary>
    public static List<EventsCalendarItem> Merge(IEnumerable<PublicCard> cards, DateTime from, DateTime to, string portalOrigin) =>
        cards
            .Where(c => !string.IsNullOrWhiteSpace(c.Slug))
            .Select(c => (c, start: Day(c.StartsOn ?? c.EndsOn), end: Day(c.EndsOn ?? c.StartsOn)))
            .Where(x => x.start is { } s && x.end is { } en && s <= to && en >= from.Date)
            .OrderBy(x => x.start).ThenBy(x => x.c.Name)
            .Select(x =>
            {
                var venue = string.Join(", ", new[] { x.c.Venue, x.c.City }.Where(v => !string.IsNullOrWhiteSpace(v)));
                return new EventsCalendarItem(x.c.Name, x.c.StartsOn, x.c.EndsOn, venue.Length > 0 ? venue : null, x.c.Slug,
                    portalOrigin.TrimEnd('/') + "/e/" + Uri.EscapeDataString(x.c.Slug));
            })
            .ToList();

    private static DateTime? Day(string? iso) => DateTime.TryParse(iso, System.Globalization.CultureInfo.InvariantCulture,
        System.Globalization.DateTimeStyles.RoundtripKind, out var d) ? d.Date : null;

    /// <summary>The Events org of a district or club whose link is switched on; null otherwise.</summary>
    protected virtual async Task<string?> EnabledOrgIdAsync(string scopeType, int scopeId)
    {
        // Events and QR is a module: platform feature on, module assigned to this district / club, link on.
        if (!await FeatureGate.IsOnAsync(EventsLinkService.FeatureKey, _cs)) return null;
        await using var conn = RowDb.Connect(_cs);
        var moduleOn = scopeType == EventsLinkService.District
            ? EventsLinkService.DistrictModuleOnSql("@scopeId") : EventsLinkService.ClubModuleOnSql("@scopeId");
        // char(36) comes back as a Guid from MySqlConnector; ToString gives the same lowercase form Events uses.
        return (await conn.ExecuteScalarAsync<object?>($@"
            SELECT events_org_id FROM events_org_links
            WHERE row_scope_type = @scopeType AND row_scope_id = @scopeId AND enabled = 1 AND {moduleOn}", new { scopeType, scopeId }))?.ToString();
    }

    // One cache entry per key; a failed fetch is remembered as empty for a minute so a down Events does not slow
    // every calendar open by the timeout.
    private async Task<List<T>> CachedAsync<T>(string key, Func<Task<List<T>>> fetch)
    {
        if (cache.TryGetValue(key, out List<T>? hit) && hit != null) return hit;
        try
        {
            var list = await fetch();
            cache.Set(key, list, Fresh);
            return list;
        }
        catch
        {
            cache.Set(key, new List<T>(), AfterFailure);
            throw;
        }
    }

    private async Task<T> FetchAsync<T>(string relative, CancellationToken ct) where T : new()
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, _opt.Url(relative));
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(Math.Min(_opt.TimeoutSeconds, 5))); // a calendar does not wait long
        using var resp = await http.SendAsync(req, cts.Token);
        if (!resp.IsSuccessStatusCode) throw new EventsException((int)resp.StatusCode, null, "Events calendar read failed.");
        var env = await resp.Content.ReadFromJsonAsync<Envelope<T>>(Json, cts.Token);
        return env is { Ok: true, Data: { } data } ? data : new T();
    }
}
