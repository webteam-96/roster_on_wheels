using System.Security.Claims;
using Dapper;
using Microsoft.Extensions.Caching.Memory;

namespace RotaryApi.Services;

/// <summary>
/// Ends sign-in tokens that were issued before the member's password changed or after the account was removed
/// (BUG-012, SEC-S-002, SEC-S-004). Tokens carry "iat"; a token minted before that claim existed is dated from its
/// expiry minus its lifetime, so nobody is signed out just because the claim is missing.
/// </summary>
public static class TokenFreshness
{
    public static readonly TimeSpan MobileLifetime = TimeSpan.FromDays(90);
    private static readonly TimeSpan CacheFor = TimeSpan.FromSeconds(30);

    public static Claim IssuedNow() =>
        new("iat", DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(), ClaimValueTypes.Integer64);

    public static DateTime? IssuedAtUtc(ClaimsPrincipal user, TimeSpan lifetime)
    {
        if (long.TryParse(user.FindFirst("iat")?.Value, out var iat)) return DateTimeOffset.FromUnixTimeSeconds(iat).UtcDateTime;
        if (long.TryParse(user.FindFirst("exp")?.Value, out var exp)) return DateTimeOffset.FromUnixTimeSeconds(exp).UtcDateTime - lifetime;
        return null;
    }

    /// <summary>The app changes a temporary password and signs in again within milliseconds, "iat" is in whole
    /// seconds, and the stamp comes from MySQL's clock: a stamp up to this much after the token still counts as before it.</summary>
    public static readonly TimeSpan ClockSlack = TimeSpan.FromSeconds(10);

    /// <summary>True when a stamp (password change, force re-login) is later than the token, beyond the clock slack.</summary>
    public static bool IssuedBefore(DateTime issuedAtUtc, DateTime stampUtc) => stampUtc > issuedAtUtc + ClockSlack;

    /// <summary>True when the token must be refused: the account is gone, or the password changed after the token was issued.</summary>
    public static bool Stale(DateTime? issuedAtUtc, bool accountLive, DateTime? passwordChangedUtc) =>
        !accountLive || (issuedAtUtc.HasValue && passwordChangedUtc.HasValue && IssuedBefore(issuedAtUtc.Value, passwordChangedUtc.Value));

    /// <summary>Checked on every validated token; the member's state is cached for 30 seconds. A database error lets the request through.</summary>
    public static async Task<bool> IsStaleAsync(ClaimsPrincipal user, IConfiguration config, IMemoryCache cache)
    {
        if (!int.TryParse(user.FindFirst("memberId")?.Value, out var memberId) || memberId <= 0) return false;
        var mobile = user.FindFirst("loginType")?.Value == "mobile";
        var lifetime = mobile ? MobileLifetime : TimeSpan.FromMinutes(int.Parse(config["JwtSettings:ExpiryMinutes"] ?? "480"));
        try
        {
            var state = await cache.GetOrCreateAsync($"token-state:{memberId}", async e =>
            {
                e.AbsoluteExpirationRelativeToNow = CacheFor;
                await using var conn = RowDb.Connect(config.GetConnectionString("DefaultConnection")!);
                await conn.OpenAsync();
                return await conn.QueryFirstOrDefaultAsync<(int Live, DateTime? Changed)>(
                    @"SELECT CASE WHEN COALESCE(m.isdeleted, 0) = 0 THEN 1 ELSE 0 END,
                             (SELECT MAX(c.LastPasswordChangeDate) FROM member_credentials c
                               WHERE c.fk_member_master_profile_id = m.pk_member_master_profile_id AND c.isdeleted = 0)
                      FROM member_master_profile m WHERE m.pk_member_master_profile_id = @Id", new { Id = memberId });
            });
            return Stale(IssuedAtUtc(user, lifetime), state.Live == 1, state.Changed);
        }
        catch
        {
            return false;
        }
    }
}
