using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using RotaryApi.Controllers;
using Xunit;

namespace RotaryApi.Tests;

/// <summary>List conditions brought back in line with RIZones, 11 Dec 2026 (qa/fix/web-rizones.md).</summary>
public class WebRizonesParityTests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    [Fact]
    public void Members_list_rows_hide_the_same_members_as_its_total()
    {
        var src = Source("Services/MemberService.cs");
        Assert.Contains("+ scopeSql + hiddenMemberFilter,", src);          // count
        Assert.Contains("+ scopeSql + hiddenMemberFilter + @\"", src);     // rows
    }

    [Fact]
    public void District_club_total_leaves_out_inactive_clubs()
    {
        var src = Source("Services/DistrictService.cs");
        Assert.Equal(2, Regex.Matches(src, Regex.Escape("c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubType,'') <> 'Rotaract Club') AS TotalClubs")).Count);
        Assert.DoesNotContain("c.isdeleted = 0 AND COALESCE(c.ClubType,'') <> 'Rotaract Club') AS TotalClubs", src);
    }

    [Fact]
    public void Membership_dues_lists_and_reports_skip_an_inactive_club_or_district()
    {
        var src = Source("Services/MembershipDuesService.cs");
        // the list, the member list, both reminders, the public page + member search, the report and the export
        Assert.Equal(8, Regex.Matches(src, @"DuesLiveSql\((""membership_dues"")?\)[,)]").Count);
        Assert.Contains("sql.Append(DuesLiveSql());", src);
    }

    [Fact]
    public void Weblink_edit_checks_year_rights_like_create_and_delete()
    {
        var src = Source("Controllers/WeblinksController.cs");
        var edit = src[src.IndexOf("public async Task<ActionResult> UpdateWeblink", StringComparison.Ordinal)..];
        edit = edit[..edit.IndexOf("[HttpDelete", StringComparison.Ordinal)];
        Assert.Contains("_guard.ClubYearlessAsync(User, clubId)", edit);
    }

    [Fact]
    public void Project_count_report_is_a_super_admin_get_route()
    {
        var m = typeof(ReportsController).GetMethod(nameof(ReportsController.ClubProjectCount))!;
        Assert.Equal("club-project-count", m.GetCustomAttribute<Microsoft.AspNetCore.Mvc.HttpGetAttribute>()!.Template);
        var body = Source("Controllers/ReportsController.cs");
        body = body[body.IndexOf("public async Task<ActionResult> ClubProjectCount", StringComparison.Ordinal)..];
        Assert.StartsWith("if (!IsSuperAdmin()) return Forbid();", body[(body.IndexOf('{') + 1)..].TrimStart());
    }
}
