using RotaryApi.Services;

namespace RotaryApi.Tests;

// Member app QA of 2026-11-30 (N02, N04, N05, N08, N10).
public class MemberAppQaFixesTests
{
    private const int Viewer = 1, Other = 2;

    [Fact]
    public void Privacy_list_rule_matches_detail_rule()
    {
        // Own row: always everything, whatever the toggles.
        Assert.Equal((true, true), MemberPrivacyHelper.Contact(Viewer, Viewer, true, false, false, false, false, false));
        // Same club: the MyClub flags.
        Assert.Equal((false, true), MemberPrivacyHelper.Contact(Viewer, Other, true, false, true, true, false, true));
        // Other club (district directory): the AllClubs flags, never the MyClub ones.
        Assert.Equal((false, false), MemberPrivacyHelper.Contact(Viewer, Other, false, true, false, true, false, true));
        Assert.Equal((true, true), MemberPrivacyHelper.Contact(Viewer, Other, false, false, true, false, true, true));
        // Personal details off hides phone and email even when the flags allow them (as the detail does).
        Assert.Equal((false, false), MemberPrivacyHelper.Contact(Viewer, Other, true, true, true, true, true, false));
        // NULL flag = never set = visible (DB default); anonymous viewer is never "own row".
        Assert.Equal((true, true), MemberPrivacyHelper.Contact(null, Other, false, null, null, null, null, null));
        // Public club-site directory / project officers (anonymous, AllClubs flags on): personal details off hides both.
        Assert.Equal((false, false), MemberPrivacyHelper.Contact(null, Other, false, null, true, null, true, false));
    }

    [Fact]
    public void District_member_total_counts_each_person_once_with_honorary_apart()
    {
        var t = DistrictMemberCounts.Tally(new[]
        {
            (10, false), (10, false), (10, false), (10, false), // one person in four clubs
            (11, true), (11, false),                            // honorary in one club, regular in another
            (12, true),                                         // honorary only
            (13, false),
        });
        Assert.Equal(3, t.Members);
        Assert.Equal(1, t.Honorary);
        Assert.Equal(new DistrictMemberCounts.Totals(0, 0), DistrictMemberCounts.Tally(Array.Empty<(int, bool)>()));
    }

    [Fact]
    public void Project_numbers_refuse_negative_and_absurd_values()
    {
        Assert.Null(ProjectNumbers.ValidateProject(2000m, null, null, null, 4, 3, 3, 4, 0));
        Assert.NotNull(ProjectNumbers.ValidateProject(-2000m, null, null, null, null, null, null, null, null));
        Assert.NotNull(ProjectNumbers.ValidateProject(null, null, null, null, -4, null, null, null, null));
        Assert.NotNull(ProjectNumbers.ValidateProject(null, null, null, null, null, -3, null, null, null));
        Assert.NotNull(ProjectNumbers.ValidateProject(null, null, null, null, null, null, -3, -4, null));
        Assert.NotNull(ProjectNumbers.ValidateProject(ProjectNumbers.MaxAmount + 1, null, null, null, null, null, null, null, null));
        Assert.NotNull(ProjectNumbers.ValidateProject(null, null, null, null, null, ProjectNumbers.MaxCount + 1, null, null, null));
        Assert.Null(ProjectNumbers.ValidateProject(ProjectNumbers.MaxAmount, 0, 0, 0, ProjectNumbers.MaxCount, 0, 0, 0, 0));
    }

    [Fact]
    public void Attendance_percent_is_worked_out_from_the_roll()
    {
        Assert.Equal(71.43m, ProjectNumbers.AttendancePercent(5, 7, 100m));   // QA: 5 of 7 stored as 100%
        Assert.Equal(100m, ProjectNumbers.AttendancePercent(5, 5, null));     // BOD of five, all present
        Assert.Equal(100m, ProjectNumbers.AttendancePercent(9, 7, null));     // never above 100
        Assert.Equal(40m, ProjectNumbers.AttendancePercent(null, 7, 40m));    // no head count: stored figure
        Assert.Null(ProjectNumbers.AttendancePercent(0, 0, null));
    }

    [Theory]
    [InlineData("", true)]
    [InlineData("/", true)]
    [InlineData("members", false)] // owner rule 10 Dec: a member sees member lists of their own club(s) only
    [InlineData("board-of-directors", true)]
    [InlineData("board-of-directors/years", true)]
    [InlineData("upcoming-events", true)]
    [InlineData("upcoming-events/42", true)]
    [InlineData("members/export", false)]
    [InlineData("members/print", false)]
    [InlineData("members/12/cog-designation", false)]
    [InlineData("terminated-members", false)]
    [InlineData("board-of-directors/7", false)]
    [InlineData("projects", false)]
    [InlineData("dues", false)]
    public void Sister_club_members_read_only_the_public_club_paths(string rest, bool open)
        => Assert.Equal(open, ScopeWriteGuardMiddleware.IsPublicClubRead(rest));
}
