using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Xunit;

namespace RotaryApi.Tests;

/// <summary>11 Dec, RIZones parity pass "port-B" (qa/fix/port-b.md): source checks that the RIZones behaviour
/// found missing by qa/fix/rizones-compare-api.md (findings 2, 6, 9, 9b, 12) stays ported.</summary>
public class PortBTests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    private static string Method(string src, string name)
    {
        var start = Regex.Match(src, @"public async Task<[^\n]*>\s+" + name + @"\(").Index;
        Assert.True(start > 0, name + " not found");
        var next = src.IndexOf("\n    [Http", start, StringComparison.Ordinal);
        return next < 0 ? src[start..] : src[start..next];
    }

    // Finding 6: editing a manual criteria keeps the ids of its sub-criteria and options, so club answers survive
    [Fact]
    public void Manual_criteria_edit_updates_rows_in_place()
    {
        var body = Method(Source("Controllers/DistrictModulesController.cs"), "UpdateCitationManualCriteria");
        Assert.Contains("keptSubIds", body);
        Assert.Contains("keptOptIds", body);
        Assert.Contains("UPDATE district_citation_manual_sub_criteria SET sub_criteria_title=@Title", body);
        Assert.DoesNotContain("SET isdeleted=1 WHERE fk_criteria_id=@Id", body);   // the old "delete all, insert again"
        Assert.Contains("CitationManualError(dto)", body);                          // today's validation stays
    }

    // Finding 9: an inactive club is out of every District Admin dashboard query
    [Fact]
    public void District_dashboard_club_joins_skip_inactive_clubs()
    {
        var lines = Source("Services/DistrictAdminDashboardService.cs").Split('\n');
        var bare = lines.Select((l, i) => (l, i))
            .Where(x => x.l.Contains("JOIN club_master c ON") && !x.l.Contains("IsActive")
                        && !lines[x.i + 1].Contains("IsActive")
                        // per-club attendance lookup: only read for the clubs of the filtered club list
                        && !x.l.Contains("c.pk_club_id = a.fk_club_id\r") && !x.l.TrimEnd().EndsWith("c.pk_club_id = a.fk_club_id"))
            .Select(x => x.i + 1).ToList();
        Assert.Empty(bare);
        Assert.DoesNotContain(lines, l => l.Contains("fk_district_id = @DistrictId AND") && l.Contains("ClubType") && !l.Contains("IsActive"));
    }

    [Fact]
    public void Zone_totals_daily_stats_reports_and_mass_email_use_the_live_rule()
    {
        var zone = Source("Services/ZoneService.cs");
        Assert.Contains("COALESCE(d.IsActive,1) = 1) AS TotalDistricts", zone);
        Assert.Contains("COALESCE(c2.IsActive,1) = 1", zone);

        var daily = Source("Services/DailyStatsReportService.cs");
        Assert.Contains("AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1", daily);
        Assert.Contains("AND COALESCE(c2.IsActive,1) = 1) AS MemberCount", daily);
        Assert.Contains("AND {HierarchyScopeSql.ClubLive(\"c\")}\n              AND (@AllZones = 1", daily.Replace("\r", ""));

        var report = Source("Controllers/DistrictReportController.cs");
        Assert.Equal(1, Regex.Matches(report, @"NotRotaractUnlessSa\(").Count - 1);   // its definition + ClubVisible only
        Assert.True(Regex.Matches(report, @"\{ClubVisible\(").Count >= 6);

        Assert.Equal(6, Regex.Matches(Source("Services/ClubMassEmailService.cs"), @"m\.isdeleted = 0"" \+ MemberLiveSql").Count);
    }

    // Finding 12: the district goal writes ask for year rights
    [Fact]
    public void District_goal_writes_check_year_rights() =>
        Assert.Equal(6, Regex.Matches(Source("Services/DistrictAdminDashboardService.cs"), @"await EnsureDistrictYearAsync\(").Count);

    // Finding 2: the district actions RIZones guards by year rights are guarded here too
    [Theory]
    [InlineData("UploadDistrictAnnouncementImage")] [InlineData("UploadDistrictDocumentFile")] [InlineData("UpdateDistrictWeblink")]
    [InlineData("UpdateDistrictMassEmail")] [InlineData("DeleteDistrictMassEmail")] [InlineData("SendDistrictMassEmail")]
    [InlineData("DeleteDistrictEventItem")] [InlineData("UploadDistrictEventPhoto")] [InlineData("DeleteDistrictBanner")]
    [InlineData("UploadDistrictBannerImage")] [InlineData("CreateDistrictAdvertisement")] [InlineData("DeleteDistrictAdvertisement")]
    [InlineData("UploadDistrictAdvertisementDocument")] [InlineData("UploadDistrictAdvertisementImage")]
    [InlineData("UpdateDistrictSocialLink")] [InlineData("DeleteDistrictSocialLink")] [InlineData("UploadDistrictLogo")]
    [InlineData("CreateDistrictMenu")] [InlineData("UpdateDistrictMenu")] [InlineData("DeleteDistrictMenu")]
    [InlineData("ReorderDistrictMenus")] [InlineData("CreateDistrictSubMenu")] [InlineData("UpdateDistrictSubMenu")]
    [InlineData("DeleteDistrictSubMenu")] [InlineData("ReorderDistrictSubMenus")] [InlineData("ReorderDistrictMenusBulk")]
    [InlineData("ReorderDistrictSubMenusBulk")] [InlineData("DeleteDistrictContactDetail")] [InlineData("CreateDistrictAbout")]
    [InlineData("UpdateDistrictAbout")] [InlineData("DeleteDistrictAbout")] [InlineData("UploadDistrictAboutImage")]
    [InlineData("UploadDistrictMenuDocument")] [InlineData("SaveCitationDescription")] [InlineData("CreateCitationAutoQuestion")]
    [InlineData("CreateCitationManualCriteria")]
    public void District_write_has_the_year_rights_guard(string action)
    {
        var body = Method(Source("Controllers/DistrictModulesController.cs"), action);
        var head = string.Join("\n", body.Split('\n').Take(8));
        Assert.Contains("_guard.District", head);
        Assert.Contains("if (denied != null) return denied;", head);
        // a write that names no year is never refused for the missing year (DCG-16)
        Assert.DoesNotContain("dto.YearId ?? 0", head);
    }
}
