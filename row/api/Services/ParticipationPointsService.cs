using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

public sealed record PointRules(int MeetingPoints, int DutyPoints, int VolunteerPoints, int ServiceHourPoints);

public sealed record PointCounts(int Meetings, int Duties, int Volunteering, decimal ServiceHours, int Manual);

public sealed record MemberPoints(int MemberId, string MemberName, PointCounts Counts, int Total, int Rank);

public sealed record PointAward(int Id, int MemberId, string MemberName, int Points, string Reason, DateTime AwardDate);

public sealed class SavePointRulesDto
{
    public int MeetingPoints { get; set; }
    public int DutyPoints { get; set; }
    public int VolunteerPoints { get; set; }
    public int ServiceHourPoints { get; set; }
}

public sealed class SavePointAwardDto
{
    public int YearId { get; set; }
    public int MemberId { get; set; }
    public int Points { get; set; }
    public string Reason { get; set; } = "";
    public DateTime? AwardDate { get; set; }
}

/// <summary>
/// Participation points per Rotary year (ClubRunner gap, docs/plans/2026-12-03-clubrunner-gaps.md). Nothing is typed
/// twice: points come from what ROW already records, weighted by the club: meetings attended (marked present, plus
/// approved make-ups), meeting duties held, volunteer sign-ups for slots that have started, approved service hours;
/// plus manual awards for anything else. Only past dates count, so a future duty earns nothing yet. Every member of
/// the club that year is listed, honorary members too (the attendance percentage leaves them out; points do not).
/// Who may call what: ParticipationPointsController. Flagged module "participation_points".
/// </summary>
public class ParticipationPointsService
{
    public static readonly PointRules Defaults = new(1, 2, 2, 1);
    private readonly string _cs;

    public ParticipationPointsService(IConfiguration config) => _cs = config.GetConnectionString("DefaultConnection")!;

    /// <summary>Weighted total; service hours are rounded to whole points (half up).</summary>
    public static int Score(PointCounts c, PointRules r) =>
        c.Meetings * r.MeetingPoints + c.Duties * r.DutyPoints + c.Volunteering * r.VolunteerPoints
        + (int)Math.Round(c.ServiceHours * r.ServiceHourPoints, MidpointRounding.AwayFromZero) + c.Manual;

    /// <summary>Highest total first; equal totals share a rank (1, 2, 2, 4), ties ordered by name.</summary>
    public static List<MemberPoints> Rank(IEnumerable<(int Id, string Name, PointCounts Counts)> rows, PointRules r)
    {
        var scored = rows.Select(x => (x.Id, x.Name, x.Counts, Total: Score(x.Counts, r)))
            .OrderByDescending(x => x.Total).ThenBy(x => x.Name, StringComparer.OrdinalIgnoreCase).ToList();
        var result = new List<MemberPoints>(scored.Count);
        for (var i = 0; i < scored.Count; i++)
        {
            var rank = i > 0 && scored[i].Total == scored[i - 1].Total ? result[i - 1].Rank : i + 1;
            result.Add(new MemberPoints(scored[i].Id, scored[i].Name, scored[i].Counts, scored[i].Total, rank));
        }
        return result;
    }

    public static string? CheckRules(SavePointRulesDto d)
    {
        int[] all = { d.MeetingPoints, d.DutyPoints, d.VolunteerPoints, d.ServiceHourPoints };
        return all.Any(v => v is < 0 or > 100) ? "Points per activity must be between 0 and 100." : null;
    }

    private static async Task<MySqlConnection> OpenAsync(string cs)
    {
        var c = RowDb.Connect(cs);
        await c.OpenAsync();
        return c;
    }

    private static async Task<PointRules> RulesAsync(MySqlConnection c, int clubId) =>
        await c.QueryFirstOrDefaultAsync<PointRules>(@"
            SELECT meeting_points AS MeetingPoints, duty_points AS DutyPoints, volunteer_points AS VolunteerPoints,
                   service_hour_points AS ServiceHourPoints
            FROM participation_point_rules WHERE fk_club_id = @clubId", new { clubId }) ?? Defaults;

    public async Task<PointRules> RulesAsync(int clubId)
    {
        await using var c = await OpenAsync(_cs);
        return await RulesAsync(c, clubId);
    }

    public async Task<PointRules> SaveRulesAsync(int clubId, SavePointRulesDto d, int by)
    {
        await using var c = await OpenAsync(_cs);
        await c.ExecuteAsync(@"
            INSERT INTO participation_point_rules (fk_club_id, meeting_points, duty_points, volunteer_points, service_hour_points, modified_by, modified_at)
            VALUES (@clubId, @MeetingPoints, @DutyPoints, @VolunteerPoints, @ServiceHourPoints, @by, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE meeting_points = VALUES(meeting_points), duty_points = VALUES(duty_points),
                volunteer_points = VALUES(volunteer_points), service_hour_points = VALUES(service_hour_points),
                modified_by = VALUES(modified_by), modified_at = VALUES(modified_at)",
            new { clubId, d.MeetingPoints, d.DutyPoints, d.VolunteerPoints, d.ServiceHourPoints, by });
        return await RulesAsync(c, clubId);
    }

    /// <summary>The club's members in that Rotary year, ranked. Null: unknown year.</summary>
    public async Task<(PointRules Rules, List<MemberPoints> Members)?> LeaderboardAsync(int clubId, int yearId)
    {
        await using var c = await OpenAsync(_cs);
        var period = await AttendanceStandingService.PeriodAsync(c, yearId, null);
        if (period == null) return null;
        var rules = await RulesAsync(c, clubId);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var to = period.To < today ? period.To : today;
        var args = new { clubId, yearId, from = period.From.ToDateTime(TimeOnly.MinValue), to = to.ToDateTime(TimeOnly.MaxValue),
                         yearEnd = period.To.ToDateTime(TimeOnly.MaxValue) };
        // members of the club at some time in the year: active now, or left after it began; joined before it ended
        var roster = (await c.QueryAsync<(int Id, string Name)>(@"
            SELECT DISTINCT m.pk_member_master_profile_id, COALESCE(m.MemberName, '')
            FROM club_members cm
            JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id AND m.isdeleted = 0
            WHERE cm.fk_club_id = @clubId AND cm.isdeleted = 0
              AND (cm.IsActive = 1 OR cm.TerminationDate >= @from)
              AND (cm.JoinedDate IS NULL OR cm.JoinedDate <= @yearEnd)", args)).ToList();
        var present = await CountsAsync(c, @"
            SELECT p.fk_member_id AS Id, COUNT(DISTINCT a.pk_attendance_id) AS N
            FROM club_attendance a JOIN club_attendance_members p ON p.fk_attendance_id = a.pk_attendance_id
            WHERE a.fk_club_id = @clubId AND a.isdeleted = 0 AND a.EventDateTime BETWEEN @from AND @to
            GROUP BY p.fk_member_id", args);
        var makeups = await CountsAsync(c, @"
            SELECT fk_member_id AS Id, COUNT(*) AS N FROM club_attendance_makeups
            WHERE fk_club_id = @clubId AND status = 'approved' AND makeup_date BETWEEN @from AND @to
            GROUP BY fk_member_id", args);
        var duties = await CountsAsync(c, @"
            SELECT fk_member_id AS Id, COUNT(*) AS N FROM meeting_duties
            WHERE fk_club_id = @clubId AND meeting_date BETWEEN @from AND @to GROUP BY fk_member_id", args);
        var volunteering = await CountsAsync(c, @"
            SELECT g.fk_member_id AS Id, COUNT(*) AS N FROM volunteer_signups g
            JOIN volunteer_slots s ON s.pk_slot_id = g.fk_slot_id
            JOIN volunteer_sheets h ON h.pk_sheet_id = s.fk_sheet_id
            WHERE h.fk_club_id = @clubId AND g.fk_member_id IS NOT NULL AND s.starts_at BETWEEN @from AND @to
            GROUP BY g.fk_member_id", args);
        var manual = await CountsAsync(c, @"
            SELECT fk_member_id AS Id, CAST(SUM(points) AS SIGNED) AS N FROM participation_point_awards
            WHERE fk_club_id = @clubId AND fk_year_id = @yearId GROUP BY fk_member_id", args);
        var hours = (await c.QueryAsync<(int Id, decimal H)>(@"
            SELECT fk_member_id, SUM(hours) FROM service_hours
            WHERE fk_club_id = @clubId AND fk_year_id = @yearId AND status = 'approved' GROUP BY fk_member_id", args))
            .ToDictionary(x => x.Id, x => x.H);

        // anyone with recorded activity that year counts too, whatever their join date says (imported join dates are
        // often later than the attendance they come with)
        var active = present.Keys.Concat(makeups.Keys).Concat(duties.Keys).Concat(volunteering.Keys).Concat(manual.Keys)
            .Concat(hours.Keys).Except(roster.Select(r => r.Id)).Distinct().ToList();
        if (active.Count > 0)
            roster.AddRange(await c.QueryAsync<(int Id, string Name)>(
                "SELECT pk_member_master_profile_id, COALESCE(MemberName, '') FROM member_master_profile WHERE pk_member_master_profile_id IN @active AND isdeleted = 0",
                new { active }));

        var rows = roster.Select(m => (m.Id, m.Name, new PointCounts(
            present.GetValueOrDefault(m.Id) + makeups.GetValueOrDefault(m.Id), duties.GetValueOrDefault(m.Id),
            volunteering.GetValueOrDefault(m.Id), hours.GetValueOrDefault(m.Id), manual.GetValueOrDefault(m.Id))));
        return (rules, Rank(rows, rules));
    }

    private static async Task<Dictionary<int, int>> CountsAsync(MySqlConnection c, string sql, object args) =>
        (await c.QueryAsync<(int Id, long N)>(sql, args)).ToDictionary(x => x.Id, x => (int)x.N);

    public async Task<List<PointAward>> AwardsAsync(int clubId, int yearId)
    {
        await using var c = await OpenAsync(_cs);
        return (await c.QueryAsync<PointAward>(@"
            SELECT a.pk_award_id AS Id, a.fk_member_id AS MemberId, COALESCE(m.MemberName, '') AS MemberName,
                   a.points AS Points, a.reason AS Reason, a.award_date AS AwardDate
            FROM participation_point_awards a
            LEFT JOIN member_master_profile m ON m.pk_member_master_profile_id = a.fk_member_id
            WHERE a.fk_club_id = @clubId AND a.fk_year_id = @yearId
            ORDER BY a.award_date DESC, a.pk_award_id DESC LIMIT 500", new { clubId, yearId })).ToList();
    }

    public async Task<int> AddAwardAsync(int clubId, SavePointAwardDto d, int by)
    {
        var reason = (d.Reason ?? "").Trim();
        if (reason.Length == 0) throw new InvalidOperationException("Say what the points are for.");
        if (reason.Length > 200) throw new InvalidOperationException("Keep the reason under 200 characters.");
        if (d.Points == 0 || d.Points is < -100 or > 100) throw new InvalidOperationException("Points must be between -100 and 100, and not 0.");
        await using var c = await OpenAsync(_cs);
        var period = await AttendanceStandingService.PeriodAsync(c, d.YearId, null)
            ?? throw new InvalidOperationException("Pick a Rotary year.");
        var date = DateOnly.FromDateTime((d.AwardDate ?? DateTime.UtcNow).Date);
        if (date < period.From || date > period.To) throw new InvalidOperationException("The date must fall in the chosen Rotary year.");
        // a member who was in the club at some time that year (active now or left during it)
        if (await c.ExecuteScalarAsync<int>(@"
                SELECT COUNT(*) FROM club_members WHERE fk_member_master_profile_id = @MemberId AND fk_club_id = @clubId
                  AND IFNULL(isdeleted, 0) = 0 AND (IsActive = 1 OR TerminationDate >= @from)",
                new { d.MemberId, clubId, from = period.From.ToDateTime(TimeOnly.MinValue) }) == 0)
            throw new InvalidOperationException("Pick a member of this club.");
        return await c.ExecuteScalarAsync<int>(@"
            INSERT INTO participation_point_awards (fk_club_id, fk_year_id, fk_member_id, points, reason, award_date, created_by, created_at)
            VALUES (@clubId, @YearId, @MemberId, @Points, @reason, @date, @by, UTC_TIMESTAMP());
            SELECT LAST_INSERT_ID();",
            new { clubId, d.YearId, d.MemberId, d.Points, reason, date = date.ToDateTime(TimeOnly.MinValue), by });
    }

    public async Task<bool> DeleteAwardAsync(int clubId, int id)
    {
        await using var c = await OpenAsync(_cs);
        return await c.ExecuteAsync("DELETE FROM participation_point_awards WHERE pk_award_id = @id AND fk_club_id = @clubId",
            new { id, clubId }) > 0;
    }

    /// <summary>The app: the member's points this Rotary year in each club they are active in, with their rank.</summary>
    public async Task<List<object>> MineAsync(int memberId)
    {
        List<(int ClubId, string ClubName)> clubs;
        int? yearId;
        await using (var c = await OpenAsync(_cs))
        {
            yearId = await AdminYearService.GetCurrentYearIdAsync(c);
            clubs = (await c.QueryAsync<(int, string)>(@"
                SELECT cl.pk_club_id, cl.ClubName FROM club_members cm JOIN club_master cl ON cl.pk_club_id = cm.fk_club_id
                WHERE cm.fk_member_master_profile_id = @memberId AND cm.IsActive = 1 AND IFNULL(cm.isdeleted, 0) = 0
                  AND cl.IsActive = 1 AND IFNULL(cl.isdeleted, 0) = 0 ORDER BY cl.ClubName", new { memberId })).ToList();
        }
        var result = new List<object>();
        if (yearId == null) return result;
        foreach (var (clubId, clubName) in clubs)
        {
            if (await LeaderboardAsync(clubId, yearId.Value) is not { } board) continue;
            var me = board.Members.FirstOrDefault(m => m.MemberId == memberId);
            if (me == null) continue;
            result.Add(new { clubId, clubName, yearId, me.Total, me.Rank, outOf = board.Members.Count, me.Counts, board.Rules });
        }
        return result;
    }
}
