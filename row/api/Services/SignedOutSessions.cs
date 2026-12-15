using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Dapper;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.IdentityModel.Tokens;

namespace RotaryApi.Services;

/// <summary>
/// Signing out ends that sign-in on the server. Every sign-in carries its own number ("sid"), which the app's daily
/// token renewal keeps, so all copies of that sign-in stop working while the member's other devices stay signed in.
/// A token from before "sid" existed is known by its own signature. Only a SHA-256 of either is stored, until it expires.
/// </summary>
public static class SignedOutSessions
{
    private static readonly TimeSpan CacheFor = TimeSpan.FromSeconds(30);

    /// <summary>On every start, as production skips DatabaseInitializer. Same SQL in 2026-12-15-signed-out-sessions.sql.</summary>
    public static async Task EnsureTableAsync(IConfiguration config)
    {
        await using var conn = RowDb.Connect(config.GetConnectionString("DefaultConnection")!);
        await conn.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS signed_out_sessions (
              session_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
              expires_at   DATETIME NOT NULL,
              KEY ix_signed_out_sessions_expires (expires_at)
            ) ENGINE=InnoDB");
    }

    public static Claim NewSession() => new("sid", Guid.NewGuid().ToString("N"));

    /// <summary>The stored key of a token's sign-in, or null when the token has neither a "sid" nor a signature.</summary>
    public static string? KeyOf(ClaimsPrincipal user, string? rawToken)
    {
        var id = user.FindFirst("sid")?.Value;
        if (string.IsNullOrEmpty(id)) id = rawToken?.Split('.') is { Length: 3 } parts ? parts[2] : null;
        return string.IsNullOrEmpty(id) ? null : Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(id)));
    }

    public static async Task EndAsync(HttpContext ctx, IConfiguration config, IMemoryCache cache)
    {
        var raw = ctx.Request.Headers.Authorization.ToString();
        var key = KeyOf(ctx.User, raw.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ? raw[7..].Trim() : null);
        if (key == null) return;
        // A renewed copy may outlive this token, so a mobile sign-in is kept for a full lifetime from now.
        var keep = ctx.User.FindFirst("loginType")?.Value == "mobile"
            ? TokenFreshness.MobileLifetime
            : TimeSpan.FromMinutes(int.Parse(config["JwtSettings:ExpiryMinutes"] ?? "480"));
        await using var conn = RowDb.Connect(config.GetConnectionString("DefaultConnection")!);
        await conn.ExecuteAsync(@"
            INSERT IGNORE INTO signed_out_sessions (session_hash, expires_at) VALUES (@key, @until);
            DELETE FROM signed_out_sessions WHERE expires_at < UTC_TIMESTAMP() LIMIT 500;",
            new { key, until = DateTime.UtcNow + keep + TimeSpan.FromDays(1) });
        cache.Set(CacheKey(key), true, CacheFor);
    }

    /// <summary>Checked on every validated token, cached for 30 seconds. A database error lets the request through, as in
    /// <see cref="TokenFreshness.IsStaleAsync"/>: a database hiccup must not sign everybody out.</summary>
    public static async Task<bool> EndedAsync(ClaimsPrincipal user, SecurityToken token, IConfiguration config, IMemoryCache cache, ILogger log)
    {
        var key = KeyOf(user, (token as Microsoft.IdentityModel.JsonWebTokens.JsonWebToken)?.EncodedToken);
        if (key == null) return false;
        if (cache.TryGetValue(CacheKey(key), out bool known)) return known;
        var ended = false;
        try
        {
            await using var conn = RowDb.Connect(config.GetConnectionString("DefaultConnection")!);
            ended = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM signed_out_sessions WHERE session_hash = @key", new { key }) > 0;
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Could not check whether a sign-in has ended; the request was let through.");
        }
        // GetOrCreate semantics: never overwrite a sign-out that finished while this read was running.
        return cache.GetOrCreate(CacheKey(key), e => { e.AbsoluteExpirationRelativeToNow = CacheFor; return ended; });
    }

    private static string CacheKey(string key) => "signed-out:" + key;
}
