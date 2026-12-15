using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

/// <summary>
/// Meetings in the attendance register that the monthly report does not list yet. The report's meeting is a Club
/// Service entry; one click makes that entry from the recorded meeting and links the two, so it is offered once.
/// Nothing is added on its own. An entry of the same day with the same title counts as already listed.
/// </summary>
public class RecordedMeetings
{
    private readonly string _cs;
    private readonly IProjectService _projects;
    private readonly IYearTableResolver _yearTables;

    public RecordedMeetings(IConfiguration config, IProjectService projects, IYearTableResolver yearTables)
    {
        _cs = config.GetConnectionString("DefaultConnection")!;
        _projects = projects;
        _yearTables = yearTables;
    }

    public record Offer(int AttendanceId, string Title, string Date, int Attendance, decimal? AttendancePercentage);
    private record Meeting(int Id, string Title, string? Description, DateTime At, long Present, int? ReportEntryId);
    public class ReportSubmittedException(string message) : Exception(message);
    internal const int TitleLength = 50; // the Club Service form's limit (CreateProjectDto.Title)

    /// <summary>Adds the link column where it is missing (the live server starts with Database:SkipInit).</summary>
    public static async Task EnsureColumnAsync(IConfiguration config)
    {
        await using var conn = RowDb.Connect(config.GetConnectionString("DefaultConnection")!);
        if (await conn.ExecuteScalarAsync<int>(@"SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
                AND table_name = 'club_attendance' AND column_name = 'fk_report_entry_id'") == 0)
            await conn.ExecuteAsync("ALTER TABLE club_attendance ADD COLUMN fk_report_entry_id INT NULL");
    }

    /// <summary>Past meetings of the month with attendance marked and no entry in the report. None once the report
    /// was submitted.</summary>
    public async Task<List<Offer>> OffersAsync(int clubId, int yearId, int month)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.OpenAsync();
        return await SubmittedAsync(conn, clubId, yearId, month) ? new() : await OffersAsync(conn, clubId, yearId, month);
    }

    /// <summary>Adds one recorded meeting and returns the new entry's id. Null when that meeting is not on offer.
    /// Throws ReportSubmittedException when the report was submitted.</summary>
    public async Task<int?> AddAsync(int clubId, int yearId, int month, int attendanceId, int by)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.OpenAsync();
        // Two clicks at once: the second waits here, then finds the meeting linked.
        await using var tx = await conn.BeginTransactionAsync();
        await conn.ExecuteAsync("SELECT 1 FROM club_attendance WHERE pk_attendance_id = @attendanceId AND fk_club_id = @clubId FOR UPDATE",
            new { attendanceId, clubId }, tx);
        if (await SubmittedAsync(conn, clubId, yearId, month, tx))
            throw new ReportSubmittedException("This month's report was already submitted to the district.");
        if ((await OffersAsync(conn, clubId, yearId, month, tx)).FirstOrDefault(o => o.AttendanceId == attendanceId) is not { } offer) return null;

        var description = await conn.ExecuteScalarAsync<string?>(
            "SELECT Description FROM club_attendance WHERE pk_attendance_id = @attendanceId", new { attendanceId }, tx);
        if (offer.Title.Length > TitleLength) description = $"{offer.Title}\n{description}".Trim(); // keep the whole name
        var entryId = await _projects.CreateAsync(clubId, new CreateProjectDto
        {
            ModuleId = await conn.ExecuteScalarAsync<int>("SELECT pk_module_id FROM module_master WHERE ModuleKey = 'club_service' AND isdeleted = 0 LIMIT 1", transaction: tx),
            Title = Short(offer.Title),
            Description = description is { Length: > 1000 } ? description[..1000] : description,
            ProjectDate = DateTime.Parse(offer.Date, System.Globalization.CultureInfo.InvariantCulture),
            MeetingType = "regular", // the register does not record the type; the club can change it in the entry
            Attendance = offer.Attendance,
            AttendancePercentage = offer.AttendancePercentage,
        }, by);
        await conn.ExecuteAsync("UPDATE club_attendance SET fk_report_entry_id = @entryId WHERE pk_attendance_id = @attendanceId", new { entryId, attendanceId }, tx);
        await tx.CommitAsync();
        return entryId;
    }

    private static async Task<bool> SubmittedAsync(MySqlConnection conn, int clubId, int yearId, int month, MySqlTransaction? tx = null) =>
        await conn.ExecuteScalarAsync<int>(@"SELECT COUNT(*) FROM club_monthly_reports WHERE fk_club_id = @clubId AND fk_year_id = @yearId
            AND ReportMonth = @month AND IsUploadedToDistrict = 1 AND isdeleted = 0", new { clubId, yearId, month }, tx) > 0;

    private async Task<List<Offer>> OffersAsync(MySqlConnection conn, int clubId, int yearId, int month, MySqlTransaction? tx = null)
    {
        var year = await conn.QueryFirstOrDefaultAsync<(DateTime Start, DateTime End)?>(
            "SELECT StartDate, EndDate FROM rotary_year_master WHERE pk_year_id = @yearId AND isdeleted = 0", new { yearId }, tx);
        if (year is not { } y || month is < 1 or > 12) return new();
        var first = new DateTime(month >= y.Start.Month ? y.Start.Year : y.Start.Year + 1, month, 1);
        await using var own = RowDb.Connect(_cs); // these two helpers cannot join the caller's transaction
        var zone = await ZoneTime.OfClubAsync(own, clubId);
        var info = await _yearTables.ResolveByYearIdAsync(own, yearId);
        // A day of slack on both sides, then the club's own calendar decides.
        var meetings = (await conn.QueryAsync<Meeting>(@"
            SELECT a.pk_attendance_id AS Id, a.EventName AS Title, a.Description, a.EventDateTime AS At,
                   CAST((SELECT COUNT(DISTINCT am.fk_member_id) FROM club_attendance_members am WHERE am.fk_attendance_id = a.pk_attendance_id) AS SIGNED) AS Present,
                   a.fk_report_entry_id AS ReportEntryId
            FROM club_attendance a
            WHERE a.fk_club_id = @clubId AND a.isdeleted = 0 AND a.EventDateTime >= @From AND a.EventDateTime < @To AND a.EventDateTime <= UTC_TIMESTAMP()
            ORDER BY a.EventDateTime, a.pk_attendance_id",
            new { clubId, From = first.AddDays(-1), To = first.AddMonths(1).AddDays(1) }, tx))
            .Where(m => m.Present > 0)
            .Select(m => (Meeting: m, Day: ZoneTime.StoredToLocal(zone, m.At).Date))
            .Where(m => m.Day >= first && m.Day < first.AddMonths(1)).ToList();
        if (meetings.Count == 0) return new();

        var listed = new List<(int Id, string Title, DateTime? Day)>();
        if (info != null)
            listed = (await conn.QueryAsync<(int, string, DateTime?)>($@"
                SELECT p.pk_project_id, p.title, p.project_date FROM `{info.ProjectsTable}` p JOIN module_master m ON m.pk_module_id = p.fk_module_id
                WHERE p.fk_club_id = @clubId AND m.ModuleKey = 'club_service' AND p.isdeleted = 0", new { clubId }, tx)).ToList();
        // The Club Service form's rule: present out of the club's active members, honorary members left out.
        var members = await conn.ExecuteScalarAsync<int>(@"SELECT COUNT(DISTINCT fk_member_master_profile_id) FROM club_members
            WHERE fk_club_id = @clubId AND IsActive = 1 AND isdeleted = 0 AND COALESCE(IsHonoraryMember, 0) = 0", new { clubId }, tx);
        return meetings.Where(m => !listed.Any(l => l.Id == m.Meeting.ReportEntryId || (l.Day?.Date == m.Day && SameTitle(l.Title, m.Meeting.Title))))
            .Select(m => new Offer(m.Meeting.Id, m.Meeting.Title.Trim(), m.Day.ToString("yyyy-MM-dd"), (int)m.Meeting.Present,
                members > 0 ? Math.Min(100m, Math.Round(100m * m.Meeting.Present / members, 2)) : null)).ToList();
    }

    internal static string Short(string title) => title.Trim() is var t && t.Length > TitleLength ? t[..TitleLength].TrimEnd() : t;
    internal static bool SameTitle(string entry, string meeting) =>
        entry.Trim().Equals(meeting.Trim(), StringComparison.OrdinalIgnoreCase) || entry.Trim().Equals(Short(meeting), StringComparison.OrdinalIgnoreCase);
}
