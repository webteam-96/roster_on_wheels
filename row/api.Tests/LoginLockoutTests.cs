using RotaryApi.Services;

namespace RotaryApi.Tests;

public class LoginLockoutTests
{
    [Fact]
    public void FiveFailures_LockOnlyThatEmailFromThatIp()
    {
        var email = $"victim-{Guid.NewGuid():N}@example.org";
        var now = DateTime.UtcNow;
        for (var i = 0; i < 4; i++) LoginLockout.Fail(email, "203.0.113.9", now);
        Assert.False(LoginLockout.IsLocked(email, "203.0.113.9", now));
        LoginLockout.Fail(email.ToUpperInvariant(), "203.0.113.9", now);
        Assert.True(LoginLockout.IsLocked(email, "203.0.113.9", now));
        // The real member on their own network is not locked out by the stranger.
        Assert.False(LoginLockout.IsLocked(email, "198.51.100.7", now));
        Assert.False(LoginLockout.IsLocked(email, "203.0.113.9", now.Add(LoginLockout.LockFor).AddSeconds(1)));
    }

    [Fact]
    public void Success_ClearsTheCount_AndOldFailuresExpire()
    {
        var email = $"m-{Guid.NewGuid():N}@example.org";
        var now = DateTime.UtcNow;
        for (var i = 0; i < 4; i++) LoginLockout.Fail(email, "ip", now);
        LoginLockout.Succeed(email, "ip");
        LoginLockout.Fail(email, "ip", now);
        Assert.False(LoginLockout.IsLocked(email, "ip", now));
        for (var i = 0; i < 4; i++) LoginLockout.Fail(email, "ip2", now);
        LoginLockout.Fail(email, "ip2", now.AddMinutes(20)); // fresh count after the window
        Assert.False(LoginLockout.IsLocked(email, "ip2", now.AddMinutes(20)));
    }
}
