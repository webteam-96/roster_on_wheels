using RotaryApi.Services;

namespace RotaryApi.Tests;

// AG web test bug 13: the AG Goals page and Targets share one calculation (ClubYearFigures).
public class ClubYearFiguresTests
{
    [Fact]
    public void Total_attendance_weighs_every_counted_member_meeting_the_same()
    {
        // Club A: 26 counted, 2 credited (7.7%); club B: 12 counted, 1 credited (8.3%). Together 3 / 38.
        Assert.Equal(7.9m, ClubYearFigures.TotalPercent(new[] { (26, 2), (12, 1) }));
    }

    [Fact]
    public void Total_attendance_is_zero_without_meetings_and_never_above_100()
    {
        Assert.Equal(0m, ClubYearFigures.TotalPercent(Array.Empty<(int, int)>()));
        Assert.Equal(0m, ClubYearFigures.TotalPercent(new[] { (0, 0) }));
        Assert.Equal(100m, ClubYearFigures.TotalPercent(new[] { (10, 12) }));
    }

    [Fact]
    public void One_club_total_equals_that_clubs_own_percent()
    {
        var r = AttendanceCalculator.Compute(
            new[] { new AttendanceCalculator.Meeting(1, new DateOnly(2026, 8, 1)), new AttendanceCalculator.Meeting(2, new DateOnly(2026, 8, 8)) },
            new[] { new AttendanceCalculator.Member(7, null, null, true), new AttendanceCalculator.Member(8, null, null, true) },
            new HashSet<(int, int)> { (1, 7), (2, 7), (1, 8) },
            Array.Empty<AttendanceCalculator.Makeup>(), Array.Empty<AttendanceCalculator.Leave>(),
            Array.Empty<AttendanceCalculator.Exemption>(), 14);
        Assert.Equal(r.Percent, ClubYearFigures.TotalPercent(new[] { (r.Counted, r.Credited) }));
    }
}
