using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>ClubRunner gaps (docs/plans/2026-12-03-clubrunner-gaps.md): points maths, repeat dates, age bands.</summary>
public class ClubGapsTests
{
    private static readonly PointRules Rules = new(1, 2, 3, 2);

    [Fact]
    public void Score_weights_each_activity_and_adds_manual_points()
    {
        // 10 meetings x1 + 2 duties x2 + 1 sign-up x3 + 2.5 hours x2 + 5 manual
        Assert.Equal(10 + 4 + 3 + 5 + 5, ParticipationPointsService.Score(new PointCounts(10, 2, 1, 2.5m, 5), Rules));
    }

    [Theory]
    [InlineData(1.25, 1, 1)]   // 1.25 points rounds down
    [InlineData(1.5, 1, 2)]    // half rounds up
    [InlineData(0.75, 2, 2)]   // 1.5 points rounds up
    public void Score_rounds_service_hour_points_half_up(double hours, int perHour, int expected)
    {
        var rules = new PointRules(0, 0, 0, perHour);
        Assert.Equal(expected, ParticipationPointsService.Score(new PointCounts(0, 0, 0, (decimal)hours, 0), rules));
    }

    [Fact]
    public void Rank_orders_by_total_and_shares_rank_on_ties()
    {
        var rows = new[]
        {
            (1, "Zed", new PointCounts(3, 0, 0, 0, 0)),
            (2, "Amy", new PointCounts(5, 0, 0, 0, 0)),
            (3, "Bob", new PointCounts(3, 0, 0, 0, 0)),
            (4, "Cat", new PointCounts(1, 0, 0, 0, 0)),
        };
        var ranked = ParticipationPointsService.Rank(rows, new PointRules(1, 0, 0, 0));
        Assert.Equal(new[] { "Amy", "Bob", "Zed", "Cat" }, ranked.Select(r => r.MemberName));
        Assert.Equal(new[] { 1, 2, 2, 4 }, ranked.Select(r => r.Rank));
    }

    [Theory]
    [InlineData(-1, false)]
    [InlineData(0, true)]
    [InlineData(100, true)]
    [InlineData(101, false)]
    public void CheckRules_keeps_points_between_0_and_100(int value, bool ok)
    {
        var dto = new SavePointRulesDto { MeetingPoints = 1, DutyPoints = value, VolunteerPoints = 1, ServiceHourPoints = 1 };
        Assert.Equal(ok, ParticipationPointsService.CheckRules(dto) == null);
    }

    [Fact]
    public void RepeatOffsets_without_repeat_is_the_one_event()
    {
        var start = new DateTime(2026, 12, 3, 18, 30, 0);
        var shifts = UpcomingEventService.RepeatOffsets(null, 0);
        Assert.Single(shifts);
        Assert.Equal(start, shifts[0](start));
    }

    [Fact]
    public void RepeatOffsets_weekly_and_fortnightly_step_by_7_and_14_days()
    {
        var start = new DateTime(2026, 12, 3, 18, 30, 0);
        Assert.Equal(new[] { 3, 10, 17, 24 }, UpcomingEventService.RepeatOffsets("weekly", 4).Select(f => f(start).Day));
        Assert.Equal(new DateTime(2026, 12, 31, 18, 30, 0), UpcomingEventService.RepeatOffsets("fortnightly", 3)[2](start));
    }

    [Fact]
    public void RepeatOffsets_monthly_keeps_the_day_of_month_from_the_first_date()
    {
        var start = new DateTime(2027, 1, 31, 19, 0, 0);
        var dates = UpcomingEventService.RepeatOffsets("monthly", 3).Select(f => f(start)).ToList();
        Assert.Equal(new DateTime(2027, 2, 28, 19, 0, 0), dates[1]);
        Assert.Equal(new DateTime(2027, 3, 31, 19, 0, 0), dates[2]); // not 28 Mar: each month counts from the first date
    }

    [Theory]
    [InlineData("weekly", 1)]
    [InlineData("weekly", 27)]
    [InlineData("daily", 3)]
    public void RepeatOffsets_refuses_bad_counts_and_kinds(string repeat, int count)
    {
        Assert.Throws<InvalidOperationException>(() => UpcomingEventService.RepeatOffsets(repeat, count));
    }

    [Theory]
    [InlineData(null, "Not given")]
    [InlineData(17, "Under 18")]
    [InlineData(18, "18-30")]
    [InlineData(30, "18-30")]
    [InlineData(31, "31-45")]
    [InlineData(60, "46-60")]
    [InlineData(61, "Over 60")]
    public void BandOf_uses_the_district_dashboard_bands(int? age, string band)
    {
        Assert.Equal(band, MemberInsightsService.BandOf(age));
    }
}
