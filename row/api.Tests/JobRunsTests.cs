using Microsoft.Extensions.Logging;
using RotaryApi.Services;

namespace RotaryApi.Tests;

public class JobRunsTests
{
    private static readonly DateTime Now = new(2026, 12, 15, 12, 0, 0, DateTimeKind.Utc);
    private static (bool, int, int, DateTime, int, string?, DateTime) Row(bool ok, int minutesAgo, int runs = 1, int every = 3600) =>
        (ok, runs, every, Now.AddMinutes(-minutesAgo), 5, ok ? null : "broken", Now.AddMinutes(-minutesAgo).Date);

    [Fact]
    public void The_last_run_decides_between_ok_and_failed()
    {
        Assert.Equal("failed", JobRuns.Describe("a", [Row(true, 30), Row(false, 5)], Now).State);
        var recovered = JobRuns.Describe("a", [Row(true, 5), Row(false, 30, runs: 3)], Now);
        Assert.Equal(("ok", "broken", 3), (recovered.State, recovered.LastError, recovered.FailedLast7Days));
    }

    [Theory]
    [InlineData(129, "ok")]
    [InlineData(131, "late")] // hourly: two turns and ten minutes
    public void A_job_that_stopped_is_late(int minutesAgo, string state) =>
        Assert.Equal(state, JobRuns.Describe("a", [Row(true, minutesAgo)], Now).State);

    [Fact]
    public async Task An_error_the_job_only_logged_reaches_its_run_and_no_other_code()
    {
        var log = new JobRuns.LogWatcher().CreateLogger("x");
        Assert.False(log.IsEnabled(LogLevel.Error));
        var inside = false;
        await JobRuns.RunAsync("a", TimeSpan.FromHours(1), async () => { await Task.Yield(); inside = log.IsEnabled(LogLevel.Error); });
        Assert.True(inside);
        Assert.False(log.IsEnabled(LogLevel.Error));
    }
}
