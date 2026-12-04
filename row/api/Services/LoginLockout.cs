using System.Collections.Concurrent;

namespace RotaryApi.Services;

/// <summary>
/// Password-guessing lockout for every password sign-in (admin web, app, club website).
/// Keyed by email + client IP, not by account alone: 5 wrong passwords lock that email for 15 minutes FROM THAT IP
/// only, so a stranger can no longer lock the real member out of their own account (pen test 4 Dec, targeted DoS).
/// Spraying from many IPs is still capped by the per-IP "auth" rate limiter (10 sign-ins a minute, Program.cs).
/// Unknown emails are counted the same way, so the lock reply does not reveal whether an account exists.
/// shortcut: in-memory, so it resets on app restart and is per server; move to the DB or a shared cache if ROW
/// ever runs on more than one instance.
/// </summary>
public static class LoginLockout
{
    public const int MaxFailures = 5;
    public static readonly TimeSpan LockFor = TimeSpan.FromMinutes(15);
    public const string LockedMessage = "Too many failed sign-in attempts. Please try again later.";

    private sealed record Entry(int Failures, DateTime? LockedUntil, DateTime LastFailure);
    private static readonly ConcurrentDictionary<string, Entry> Entries = new();

    private static string Key(string? email, string? ip) => $"{(email ?? "").Trim().ToLowerInvariant()}|{ip ?? "-"}";

    public static bool IsLocked(string? email, string? ip, DateTime? nowUtc = null)
    {
        var now = nowUtc ?? DateTime.UtcNow;
        return Entries.TryGetValue(Key(email, ip), out var e) && e.LockedUntil is DateTime until && until > now;
    }

    public static void Fail(string? email, string? ip, DateTime? nowUtc = null)
    {
        var now = nowUtc ?? DateTime.UtcNow;
        Entries.AddOrUpdate(Key(email, ip),
            _ => new Entry(1, null, now),
            (_, e) =>
            {
                // A lock that ran out, or failures older than the lock window, start a fresh count.
                var failures = (e.LockedUntil is DateTime u && u <= now) || now - e.LastFailure > LockFor ? 1 : e.Failures + 1;
                return new Entry(failures, failures >= MaxFailures ? now.Add(LockFor) : null, now);
            });
        if (Entries.Count > 50_000) Prune(now);
    }

    // Compared against when there is no account / no password, so every reply costs the same BCrypt time.
    private static readonly Lazy<string> DummyHash = new(() => BCrypt.Net.BCrypt.HashPassword("row-timing-equaliser"));
    public static void DummyVerify(string? password) => BCrypt.Net.BCrypt.Verify(password ?? "", DummyHash.Value);

    public static void Succeed(string? email, string? ip) => Entries.TryRemove(Key(email, ip), out _);

    private static void Prune(DateTime now)
    {
        foreach (var (k, e) in Entries)
            if (now - e.LastFailure > LockFor) Entries.TryRemove(k, out _);
    }
}
