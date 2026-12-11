using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Xunit;
using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>11 Dec, RIZones parity pass "port-A" (qa/fix/port-a.md): behaviour RIZones has and the ROW port had
/// lost. The fixes are calls inside database-backed actions, so these are source checks (as ModulesApiFixTests).</summary>
public class RizonesPortATests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    /// <summary>The body of one public action / method, from its name to the closing brace of the method.</summary>
    private static string Method(string src, string name)
    {
        var m = Regex.Match(src, @"public async Task[^\r\n]*\b" + Regex.Escape(name) + @"\(");
        Assert.True(m.Success, name + " not found");
        var end = Regex.Match(src[m.Index..], @"\r?\n    }\r?\n");
        return src.Substring(m.Index, end.Index);
    }

    // Finding 10: President / Secretary / Executive Secretary entered on the Board becomes Club Admin
    [Theory]
    [InlineData("Create")] [InlineData("Update")]
    public void Board_save_makes_the_office_holder_club_admin(string action) =>
        Assert.Contains("await EnsureOfficeHolderIsClubAdminAsync(dto.MemberId, clubId, dto.DesignationId);",
            Method(Source("Controllers/BoardOfDirectorsController.cs"), action));

    // As RIZones: the office holder gets the role even when the club is at ROW's club admin limit; the ordinary
    // grant paths keep the limit.
    [Fact]
    public void Board_office_holder_grant_skips_the_club_admin_limit()
    {
        var board = Source("Controllers/BoardOfDirectorsController.cs");
        Assert.Contains("EnsureActiveClubAdminRoleAsync(conn, mid, clubId, GetUserId(), officeHolder: true);", board);
        Assert.DoesNotContain("adminNote", board);
        Assert.Contains("if (!officeHolder) await ClubAdminLimit.EnsureCanGrantAsync(conn, memberId, clubId, tx);",
            Source("Services/ClubAdminAccessHelper.cs"));
        foreach (var file in new[] { "Services/RoleService.cs", "Controllers/ClubLeadershipController.cs", "Services/PlanningService.cs" })
            Assert.DoesNotContain("officeHolder: true", Source(file));
    }

    // As RIZones: a district's total clubs in the login scopes counts Rotary clubs only (no Rotaract clubs)
    [Fact]
    public void District_total_clubs_in_scopes_leaves_rotaract_clubs_out() =>
        Assert.Contains("SUM(CASE WHEN {ClubScopeSql.NotRotaract(\"club_master\")} THEN 1 ELSE 0 END) AS totalClubs",
            Source("Services/MemberScopesHelper.cs"));

    // Finding 1: the member list page and its count use the same hidden-member filter
    [Fact]
    public void Member_list_page_and_count_both_hide_members_of_inactive_clubs() =>
        Assert.Equal(2, Regex.Matches(Method(Source("Services/MemberService.cs"), "GetAllAsync"),
            @"scopeSql \+ hiddenMemberFilter").Count);

    // Finding 8: no payer -> club officers; nobody to mail -> false -> 400, never "Receipt sent."
    [Fact]
    public void District_dues_receipt_reports_when_nothing_was_sent()
    {
        Assert.Equal(typeof(Task<bool>), typeof(IClubDuesService).GetMethod("SendReceiptEmailAsync")!.ReturnType);
        var svc = Method(Source("Services/ClubDuesService.cs"), "SendReceiptEmailAsync");
        Assert.Contains("GetClubOfficerRecipientsAsync(conn, (int)info.ClubId", svc);
        Assert.Contains("if (officers.Count == 0) return false;", svc);
        Assert.DoesNotContain("if (string.IsNullOrWhiteSpace(toEmail)) return;", svc);
        var ctl = Method(Source("Controllers/ClubDuesController.cs"), "SendReceipt");
        Assert.Contains("if (!await _service.SendReceiptEmailAsync(paymentId))", ctl);
        Assert.Contains("return BadRequest(new { message = \"Receipt not sent:", ctl);
    }

    // Finding 3
    [Fact]
    public void Terminated_members_of_an_inactive_club_are_refused() =>
        Assert.Contains("if (!IsSuperAdmin() && !await IsClubDrillReachableAsync(id))",
            Method(Source("Controllers/ClubsController.cs"), "GetTerminatedMembers"));

    // Finding 11
    [Fact]
    public void Club_and_district_email_logs_list_only_their_wallet_types()
    {
        var src = Source("Controllers/EmailLogController.cs");
        Assert.Contains("\"email_type IN ('Announcement','Upcoming Event','Club Service','Project','Newsletter','Reminder','Club Dues','Mass Email')\"", src);
        Assert.Contains("\"email_type IN ('Announcement','Upcoming Event','Club Service','Project','Newsletter','Reminder','District Dues','Monthly Report','Mass Email')\"", src);
    }

    // Finding 13
    [Theory]
    [InlineData("GetDistrictDashboardAsync", "IsDistrictHiddenAsync(connection, districtId)")]
    [InlineData("GetDistrictDashboardForMemberAsync", "IsDistrictHiddenAsync(connection, districtId)")]
    [InlineData("GetClubDashboardAsync", "IsClubHiddenAsync(connection, clubId)")]
    [InlineData("GetClubDashboardForMemberAsync", "IsClubHiddenAsync(connection, clubId)")]
    public void Module_dashboard_of_a_hidden_club_or_district_is_not_found(string method, string check) =>
        Assert.Contains($"if (await {check}) return null;", Method(Source("Services/ModuleService.cs"), method));

    [Fact]
    public void Global_member_search_drops_roles_held_in_hidden_scopes() =>
        Assert.Contains("AND {RoleScopeLive(\"mr\")}", Source("Controllers/GlobalMemberSearchController.cs"));

    // Finding 12 (Foundation goals)
    [Theory]
    [InlineData("SaveAsync", "request.YearId")] [InlineData("DeleteAsync", "yearId")]
    public void Foundation_goal_writes_check_year_rights(string method, string year) =>
        Assert.Contains($"await EnsureYearRightsAsync(conn, memberId, clubId, {year});",
            Method(Source("Services/FoundationGoalsService.cs"), method));

    // Finding 2: the year-rights guard is back on every write RIZones guards. All of these guard on the current
    // year (yearless pages) or on the record's own stored year, so a request without a year is never refused for it.
    [Theory]
    [InlineData("ClubMassEmailsController.cs", "Update,Delete,Send", "_guard.ClubYearlessAsync(User, clubId)")]
    [InlineData("ClubMenuController.cs", "DeleteMenu,CreateSubMenu,UpdateSubMenu", "_guard.ClubYearlessAsync(User, clubId)")]
    [InlineData("ClubsController.cs", "AddMember,SetLogos,UploadClubLogo,UploadRotaryLogo", "_guard.ClubYearlessAsync(User, id)")]
    [InlineData("EventPaymentLinksController.cs", "CreatePaymentLink,CreateFullPaymentLink", "CreateYearGuardAsync(dto.FkClubId, dto.FkDistrictMasterId)")]
    [InlineData("MembershipDuesController.cs", "UpdateBasic,Delete,ToggleActive,AllocateDefaultFees,UpdateMemberFee,RecordOfflinePayment,SendReminderEmail,BulkSendReminderEmail,RefreshSettlements,CreateGoogleSheet,DeleteGoogleSheet", "_guard.MembershipDuesYearAsync(User, id)")]
    [InlineData("MembershipDuesController.cs", "ApproveRejectPayment,SendReceipt", "_guard.MembershipDuesYearAsync(User, paymentId, MembershipDuesIdKind.Payment)")]
    [InlineData("MobileClubAdminMembershipDuesController.cs", "ApproveRejectPayment", "_guard.MembershipDuesYearAsync(User, paymentId, MembershipDuesIdKind.Payment)")]
    [InlineData("OcvGovController.cs", "UpdateDocumentType,DeleteDocumentType", "_guard.ClubYearlessAsync(User, clubId)")]
    [InlineData("TrfContributionsController.cs", "UpdateFund,DeleteFund", "_guard.ClubYearlessAsync(User, clubId)")]
    [InlineData("WeblinksController.cs", "UpdateWeblink", "_guard.ClubYearlessAsync(User, clubId)")]
    public void Year_rights_guard_is_on_the_writes_rizones_guards(string file, string actions, string guard)
    {
        var src = Source("Controllers/" + file);
        foreach (var action in actions.Split(','))
            Assert.Contains(guard, Method(src, action));
    }
}
