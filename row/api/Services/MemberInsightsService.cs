using Dapper;

namespace RotaryApi.Services;

public sealed record AgeBand(string Label, int Count);

public sealed record AgeDistribution(int Members, decimal? AverageAge, List<AgeBand> Bands);

public sealed record LoginActivityRow(int MemberId, string MemberName, string? Email, DateTime? LastWebLogin, DateTime? LastAppVisit);

/// <summary>
/// Club member reports ClubRunner has and ROW lacked (docs/plans/2026-12-03-clubrunner-gaps.md): age distribution
/// and member login activity, over the club's active members. Ages use the district dashboard's bands. Login times
/// are UTC as stored: the web login from login_audit_logs, the app from member_master_profile.LastMobileVisit.
/// </summary>
public class MemberInsightsService
{
    public static readonly string[] BandLabels = { "Under 18", "18-30", "31-45", "46-60", "Over 60", "Not given" };
    private readonly string _cs;

    public MemberInsightsService(IConfiguration config) => _cs = config.GetConnectionString("DefaultConnection")!;

    /// <summary>The band for an age; null age (no usable birth date) is "Not given".</summary>
    public static string BandOf(int? age) => age switch
    {
        null => "Not given",
        < 18 => "Under 18",
        <= 30 => "18-30",
        <= 45 => "31-45",
        <= 60 => "46-60",
        _ => "Over 60",
    };

    // The club dashboard's Active Members rule (ClubAdminDashboardService overview): live member records, honorary not
    // counted, so both pages show the same number (side menu fix, 4 Dec: 24 on the dashboard, 26 here).
    private const string ActiveMembers = @"
        FROM club_members cm
        JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id AND m.isdeleted = 0
        WHERE cm.fk_club_id = @clubId AND cm.IsActive = 1 AND cm.isdeleted = 0 AND IFNULL(cm.IsHonoraryMember, 0) <> 1";

    public async Task<AgeDistribution> AgesAsync(int clubId)
    {
        await using var c = RowDb.Connect(_cs);
        // years before 1900 are placeholders in the imported data, and ages over 120 are typing mistakes
        var ages = (await c.QueryAsync<int?>(@"
            SELECT CASE WHEN m.BirthDate IS NULL OR YEAR(m.BirthDate) <= 1900 OR m.BirthDate > CURDATE()
                             OR TIMESTAMPDIFF(YEAR, m.BirthDate, CURDATE()) > 120
                        THEN NULL ELSE TIMESTAMPDIFF(YEAR, m.BirthDate, CURDATE()) END" + ActiveMembers,
            new { clubId })).ToList();
        var known = ages.Where(a => a.HasValue).Select(a => a!.Value).ToList();
        var counts = ages.GroupBy(BandOf).ToDictionary(g => g.Key, g => g.Count());
        return new AgeDistribution(ages.Count, known.Count == 0 ? null : Math.Round((decimal)known.Average(), 1),
            BandLabels.Select(l => new AgeBand(l, counts.GetValueOrDefault(l))).ToList());
    }

    public async Task<List<LoginActivityRow>> LoginsAsync(int clubId)
    {
        await using var c = RowDb.Connect(_cs);
        return (await c.QueryAsync<LoginActivityRow>(@"
            SELECT m.pk_member_master_profile_id AS MemberId, COALESCE(m.MemberName, '') AS MemberName, m.EmailId AS Email,
                   (SELECT MAX(a.login_time) FROM login_audit_logs a
                    WHERE a.fk_member_id = m.pk_member_master_profile_id AND a.login_status = 'success') AS LastWebLogin,
                   m.LastMobileVisit AS LastAppVisit" + ActiveMembers + @"
            ORDER BY m.MemberName", new { clubId })).ToList();
    }
}
