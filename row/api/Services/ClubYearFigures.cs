using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

// One calculation for the per-club new members and attendance shown by the AG Goals page (AgDashboardService
// GetExcellenceAsync) and Targets (TargetDashboardService). They used to disagree (AG web test bug 13).
public static class ClubYearFigures
{
    // New members: people (not rows) who joined in the year, honorary members left out. The club Growth page rule
    // (GrowthService), so Targets' growth = joined - left still adds up.
    public static async Task<Dictionary<int, int>> NewMembersAsync(MySqlConnection conn, IReadOnlyCollection<int> clubIds, DateTime start, DateTime end) =>
        clubIds.Count == 0 ? new() : (await conn.QueryAsync<(int Club, int Joined)>(@"
            SELECT fk_club_id, COUNT(DISTINCT fk_member_master_profile_id) FROM club_members
            WHERE fk_club_id IN @C AND IsHonoraryMember = 0 AND JoinedDate BETWEEN @S AND @E
            GROUP BY fk_club_id", new { C = clubIds, S = start, E = end })).ToDictionary(r => r.Club, r => r.Joined);

    // Attendance: the club dashboard rule (AttendanceStandingService: makeups, leave, exemptions, member-type rules).
    // shortcut: one standing per club (about 7 small queries each); batch it if a large district makes Targets slow.
    public static async Task<Dictionary<int, AttendanceStandingService.Standing>> AttendanceAsync(
        MySqlConnection conn, IEnumerable<int> clubIds, DateTime start, DateTime end)
    {
        var p = new AttendanceStandingService.Period(DateOnly.FromDateTime(start), DateOnly.FromDateTime(end));
        var result = new Dictionary<int, AttendanceStandingService.Standing>();
        foreach (var id in clubIds) result[id] = await AttendanceStandingService.ComputeAsync(conn, id, p);
        return result;
    }

    // Attendance over several clubs: every counted member-meeting weighs the same (credited / counted), 0 when none.
    public static decimal TotalPercent(IEnumerable<(int Counted, int Credited)> clubs)
    {
        long counted = 0, credited = 0;
        foreach (var (c, cr) in clubs) { counted += c; credited += cr; }
        return counted > 0 ? Math.Min(100m, Math.Round(100m * credited / counted, 1)) : 0m;
    }
}
