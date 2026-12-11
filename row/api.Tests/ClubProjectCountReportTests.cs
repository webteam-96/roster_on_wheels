using RotaryApi.Controllers;
using RotaryApi.Services;
using Xunit;

namespace RotaryApi.Tests;

// Super Admin report "Project Count" (ported from RIZones api/admin/reports/club-project-count).
public class ClubProjectCountReportTests
{
    private static readonly ProjectCountFilter F = new();

    [Fact]
    public void Counts_with_the_shared_project_rules_from_the_year_table()
    {
        var sql = ReportsController.ClubProjectCountSql("projects_2026_27", F, byDistrict: false);
        Assert.Contains("FROM `projects_2026_27` p", sql);
        Assert.Contains(ProjectCountFilter.ProjectModuleKeys, sql);
        Assert.Contains(F.CountsAsProject("projects_2026_27"), sql);
        Assert.Contains("COALESCE(pc.cnt, 0) AS projectCount", sql);
        Assert.DoesNotContain("club_service", sql);
    }

    [Fact]
    public void Covers_every_zone_and_only_live_clubs()
    {
        var sql = ReportsController.ClubProjectCountSql("projects_2026_27", F, byDistrict: false);
        Assert.DoesNotContain("ZoneName IN", sql);
        Assert.DoesNotContain("Zone 4", sql);
        Assert.Contains(HierarchyScopeSql.ClubLive("c"), sql);
        Assert.DoesNotContain("@DistrictId", sql);
        Assert.Contains("@DistrictId", ReportsController.ClubProjectCountSql("projects_2026_27", F, byDistrict: true));
    }

    [Fact]
    public void Seats_are_found_by_designation_name_for_the_picked_year()
    {
        var sql = ReportsController.ClubProjectCountSql("projects_2026_27", F, byDistrict: false);
        foreach (var seat in new[] { "Club President", "Club Secretary", "Club Public Image Chair" })
            Assert.Contains($"bd.designation_name = '{seat}'", sql);
        Assert.DoesNotContain("fk_designation_id = ", sql);
        Assert.Contains("b.fk_year_id = @Y", sql);
        Assert.Contains("COALESCE(prm.MemberName, pr.non_member_name) AS presidentName", sql);
    }

    [Fact]
    public void A_year_with_no_project_table_lists_the_clubs_with_zero()
    {
        var sql = ReportsController.ClubProjectCountSql(null, null, byDistrict: false);
        Assert.Contains("0 AS projectCount", sql);
        Assert.DoesNotContain("pc.cnt", sql);
    }
}
