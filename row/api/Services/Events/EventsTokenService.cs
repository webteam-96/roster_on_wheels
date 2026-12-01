using Dapper;
using Microsoft.Extensions.Caching.Memory;

namespace RotaryApi.Services.Events;

/// <summary>
/// Events access token per ROW user (plan E2): exchanged with the signed service-client call, cached in the shared
/// memory cache until one minute before it expires. <see cref="Invalidate"/> drops it after Events answers 401.
/// </summary>
public class EventsTokenService(IEventsIdentityClient identity, IMemoryCache cache, IConfiguration config)
{
    private readonly string _cs = config.GetConnectionString("DefaultConnection") ?? "";

    private static string Key(int rowUserId) => $"events-token:{rowUserId}";

    public async Task<string> GetAsync(int rowUserId, CancellationToken ct)
    {
        if (cache.TryGetValue(Key(rowUserId), out string? token) && token != null) return token;
        return (await ExchangeAsync(rowUserId, ct)).AccessToken;
    }

    public void Invalidate(int rowUserId) => cache.Remove(Key(rowUserId));

    /// <summary>The member's Events user id; the first exchange creates the Events user (role sync needs the id).</summary>
    public async Task<string> EnsureEventsUserIdAsync(int rowUserId, CancellationToken ct) =>
        await LoadUserLinkAsync(rowUserId)
        ?? (await ExchangeAsync(rowUserId, ct)).UserId
        ?? throw new EventsException(502, "EVENTS_BAD_RESPONSE", "Events returned no user id.");

    private async Task<EventsToken> ExchangeAsync(int rowUserId, CancellationToken ct)
    {
        var user = await LoadUserAsync(rowUserId) ?? throw new KeyNotFoundException("Member not found.");
        var token = await identity.ExchangeAsync(user, ct);
        if (token.UserId != null) await SaveUserLinkAsync(rowUserId, token.UserId);
        var until = token.ExpiresAt.AddMinutes(-1);
        if (until > DateTimeOffset.UtcNow) cache.Set(Key(rowUserId), token.AccessToken, until);
        return token;
    }

    protected virtual async Task<EventsExternalUser?> LoadUserAsync(int rowUserId)
    {
        await using var conn = RowDb.Connect(_cs);
        var m = await conn.QueryFirstOrDefaultAsync<(string? Name, string? Email, string? Phone)>(@"
            SELECT MemberName, EmailId, PrimaryMobileNumber FROM member_master_profile
            WHERE pk_member_master_profile_id = @rowUserId AND isdeleted = 0", new { rowUserId });
        return m == default ? null : new EventsExternalUser(rowUserId.ToString(), CleanEmail(m.Email), CleanPhone(m.Phone), Clip(m.Name ?? "", 200));
    }

    // Events refuses the whole exchange on a phone it can't read; ROW holds local formats, so only E.164 goes across.
    public static string? CleanPhone(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var p = new string(raw.Where(c => char.IsDigit(c) || c == '+').ToArray());
        return System.Text.RegularExpressions.Regex.IsMatch(p, @"^\+[1-9]\d{7,14}$") ? p : null;
    }

    public static string? CleanEmail(string? raw)
    {
        var e = raw?.Trim();
        return string.IsNullOrEmpty(e) || e.Length > 254 || e.IndexOf('@') < 1 ? null : e;
    }

    private static string Clip(string s, int max) => s.Length <= max ? s : s[..max];

    protected virtual async Task<string?> LoadUserLinkAsync(int rowUserId)
    {
        await using var conn = RowDb.Connect(_cs);
        return await conn.ExecuteScalarAsync<string?>(
            "SELECT events_user_id FROM events_user_links WHERE row_user_id = @rowUserId", new { rowUserId });
    }

    protected virtual async Task SaveUserLinkAsync(int rowUserId, string eventsUserId)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.ExecuteAsync(@"
            INSERT INTO events_user_links (row_user_id, events_user_id, created_at) VALUES (@rowUserId, @eventsUserId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE events_user_id = @eventsUserId", new { rowUserId, eventsUserId });
    }
}
