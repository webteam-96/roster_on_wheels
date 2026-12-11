using Dapper;

namespace RotaryApi.Services;

public sealed record LoginActivityRow(int MemberId, string MemberName, string? Email, DateTime? LastWebLogin, DateTime? LastAppVisit);

/// <summary>
/// Club member report ClubRunner has and ROW lacked (docs/plans/2026-12-03-clubrunner-gaps.md): member login activity
/// over the club's active members (owner 9 Dec: no age groups anywhere, so the age report is gone). Login times are UTC as stored: the web login from login_audit_logs, the app from member_master_profile.LastMobileVisit.
/// </summary>
public class MemberInsightsService
{
    private readonly string _cs;

    public MemberInsightsService(IConfiguration config) => _cs = config.GetConnectionString("DefaultConnection")!;

    // The club dashboard's Active Members rule (ClubAdminDashboardService overview): live member records, honorary not
    // counted, so both pages show the same number (side menu fix, 4 Dec: 24 on the dashboard, 26 here).
    private const string ActiveMembers = @"
        FROM club_members cm
        JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id AND m.isdeleted = 0
        WHERE cm.fk_club_id = @clubId AND cm.IsActive = 1 AND cm.isdeleted = 0 AND IFNULL(cm.IsHonoraryMember, 0) <> 1";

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

    public static string LoginsCsv(IEnumerable<LoginActivityRow> rows)
    {
        static string When(DateTime? t) => t?.ToString("yyyy-MM-dd HH:mm") ?? "";
        var sb = new System.Text.StringBuilder("Member,Email,Last web sign-in (UTC),Last app visit (UTC)\r\n");
        foreach (var r in rows)
            sb.Append(ContactMergeRules.CsvCell(r.MemberName)).Append(',').Append(ContactMergeRules.CsvCell(r.Email)).Append(',')
              .Append(When(r.LastWebLogin)).Append(',').Append(When(r.LastAppVisit)).Append("\r\n");
        return sb.ToString();
    }
}
