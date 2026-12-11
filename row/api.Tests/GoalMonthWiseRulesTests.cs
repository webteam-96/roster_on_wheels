using RotaryApi.Services;
using Xunit;

namespace RotaryApi.Tests;

// Goal month-wise rules ported from upstream (rulings of 15-16 Oct): the target split, the month colour
// and the automatic raise of a blank / low membership target after an import.
public class GoalMonthWiseRulesTests
{
    [Fact]
    public void Small_total_gives_one_per_month_from_the_first_month()
        => Assert.Equal(new decimal[] { 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, GoalSettingService.SpreadTarget(3, 12, true));

    [Fact]
    public void Total_of_one_sits_in_the_first_month()
        => Assert.Equal(new decimal[] { 1, 0, 0 }, GoalSettingService.SpreadTarget(1, 3, true));

    [Fact]
    public void Larger_total_is_equal_per_month_with_the_leftover_last()
        => Assert.Equal(new decimal[] { 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2 }, GoalSettingService.SpreadTarget(13, 12, true));

    [Fact]
    public void Money_total_keeps_the_leftover_last()
    {
        var s = GoalSettingService.SpreadTarget(10000, 12, true);
        Assert.All(s.Take(11), v => Assert.Equal(833m, v));
        Assert.Equal(837m, s[11]);
    }

    [Theory]
    [InlineData(0, 12)]
    [InlineData(3, 12)]
    [InlineData(13, 12)]
    [InlineData(250, 12)]
    [InlineData(2, 3)]
    public void Split_always_adds_up_to_the_total(int total, int slots)
        => Assert.Equal(total, GoalSettingService.SpreadTarget(total, slots, true).Sum());

    // Running target starts from 0, As on July 1st is not added: growth 13 runs 1, 2 ... 11, 13.
    [Fact]
    public void Running_target_starts_from_zero()
    {
        decimal run = 0m;
        var running = GoalSettingService.SpreadTarget(13, 12, true).Select(v => run += v).ToList();
        Assert.Equal(1m, running[0]);
        Assert.Equal(11m, running[10]);
        Assert.Equal(13m, running[11]);
    }

    [Theory]
    [InlineData(5, 4, "red")]
    [InlineData(5, 5, "yellow")]
    [InlineData(5, 6, "green")]
    [InlineData(0, 0, "yellow")]
    [InlineData(4.6, 5, "yellow")]     // compared on the whole numbers shown
    public void Month_colour_compares_achieved_with_target(double target, double achieved, string expected)
        => Assert.Equal(expected, GoalSettingService.MonthStatus((decimal)target, (decimal)achieved));

    [Fact]
    public void Month_without_a_target_has_no_colour()
        => Assert.Null(GoalSettingService.MonthStatus(null, 3));

    [Theory]
    [InlineData(122, null, 0.10, 135)]   // blank Clubs target: July 1st + 10%, rounded up
    [InlineData(122, 100, 0.10, 135)]    // below July 1st
    [InlineData(1000, null, 0.03, 1030)] // Members: July 1st + 3%
    [InlineData(101, 0, 0.03, 105)]      // 104.03 rounds up
    public void Blank_or_low_membership_target_is_raised(int jul1, int? current, double pct, int expected)
        => Assert.Equal(expected, GoalSettingService.RaisedMembershipTarget(jul1, current, (decimal)pct));

    [Theory]
    [InlineData(122, 122)]   // equal to July 1st stays
    [InlineData(122, 140)]
    [InlineData(0, null)]    // no July 1st figure: nothing to raise from
    public void Target_at_or_above_july_first_is_left(int jul1, int? current)
        => Assert.Null(GoalSettingService.RaisedMembershipTarget(jul1, current, 0.10m));
}
