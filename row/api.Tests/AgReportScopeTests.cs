using RotaryApi.Services;

namespace RotaryApi.Tests;

// AG web test bugs 10 and 11: AG Reports > Terminated Members and Club Analytics read the AG's own group clubs only.
// The District Admin paths (rotary-network, club-analytics without agMemberId) never reach this rule.
public class AgReportScopeTests
{
    private const int Ag = 2212;
    private static readonly int[] Group = { 10, 11 };

    [Fact]
    public void Ag_gets_every_group_club()
    {
        Assert.Equal(new[] { 10, 11 }, AgReportScope.ClubsFor(Ag, Ag, Group, null));
        Assert.Equal(new[] { 10, 11 }, AgReportScope.ClubsFor(Ag, Ag, Group, 0));
    }

    [Fact]
    public void Ag_may_narrow_to_one_group_club()
    {
        Assert.Equal(new[] { 11 }, AgReportScope.ClubsFor(Ag, Ag, Group, 11));
    }

    [Fact]
    public void Club_outside_the_group_is_refused()
    {
        Assert.Null(AgReportScope.ClubsFor(Ag, Ag, Group, 99));
    }

    [Fact]
    public void Member_who_is_not_this_ag_is_refused()
    {
        Assert.Null(AgReportScope.ClubsFor(1068, Ag, Group, null));   // someone else's AG id
        Assert.Null(AgReportScope.ClubsFor(0, Ag, Group, null));      // no member claim
        Assert.Null(AgReportScope.ClubsFor(Ag, null, Group, null));   // no AG id asked for
    }

    [Fact]
    public void Plain_member_with_no_group_clubs_is_refused()
    {
        Assert.Null(AgReportScope.ClubsFor(Ag, Ag, Array.Empty<int>(), null));
    }
}
