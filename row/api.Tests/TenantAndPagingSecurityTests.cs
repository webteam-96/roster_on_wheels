using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using RotaryApi.Controllers;
using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>QA audit 10 Dec, Phase C1: SEC-IDOR-004 (membership dues), SEC-IDOR-001/002 (member list),
/// SEC-API-002 (page size). The database decisions themselves need a live
/// database; these cover the pure rules and that every action is wired to its check.</summary>
public class TenantAndPagingSecurityTests
{
    private static string ApiSource(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    /// <summary>Each action's own method (its [Http…] attribute to the closing brace of the method), by name.</summary>
    private static Dictionary<string, string> Actions(string source) =>
        Regex.Split(source.Replace("\r\n", "\n"), @"(?=^[ \t]*\[Http(?:Get|Post|Put|Patch|Delete))", RegexOptions.Multiline).Skip(1)
            .Select(chunk => (Name: Regex.Match(chunk, @"public\s+(?:async\s+)?[\w<>\[\]?., ]+?\s+(\w+)\(").Groups[1].Value,
                              Body: chunk[..(chunk.IndexOf("\n    }\n", StringComparison.Ordinal) is var end and >= 0 ? end : chunk.Length)]))
            .Where(a => a.Name != "") // a second [Http…] attribute on the same action
            .ToDictionary(a => a.Name, a => a.Body);

    // ── SEC-IDOR-004 ────────────────────────────────────────────────────────

    [Theory]
    [InlineData(null, null, true, 404)]  // the setup, member-fee or payment row does not exist
    [InlineData(0, null, true, 404)]
    [InlineData(7, 8, true, 404)]        // a fee of campaign 7 under campaign 8's URL
    [InlineData(7, null, false, 403)]    // another club's campaign
    [InlineData(7, 7, false, 403)]
    [InlineData(7, null, true, null)]
    [InlineData(7, 7, true, null)]
    public void A_dues_action_answers_404_for_an_unknown_id_and_403_for_another_tenant(int? owner, int? route, bool manages, int? status) =>
        Assert.Equal(status, AdminYearGuard.MembershipDuesDenial(owner, route, manages));

    private const string Web = "Controllers/MembershipDuesController.cs", Mobile = "Controllers/MobileClubAdminMembershipDuesController.cs";
    private const string Fee = "memberFeeId, MembershipDuesIdKind.MemberFee", Pay = "paymentId, MembershipDuesIdKind.Payment";

    // The check each action must make before it touches the service. Year = the year-wise rights guard that was
    // already there (it also proves the club); Write / Read = exists (404) + manages the owner (403), no year rule.
    public static TheoryData<string, string, string> DuesActions() => new()
    {
        { Web, "GetList", "ManagesOwnerAsync(" },
        { Web, "GetDetail", "ManagesOwnerAsync(result.FkClubId, result.FkDistrictId)" },
        { Web, "Create", "_guard.ClubYearByLabelAsync(User, dto.FkClubId, dto.RotaryYear)" },
        { Web, "Update", "_guard.MembershipDuesYearAsync(User, id)" },
        { Web, "UpdateBasic", "WriteDeniedAsync(id)" },
        { Web, "Delete", "WriteDeniedAsync(id)" },
        { Web, "ToggleActive", "WriteDeniedAsync(id)" },
        { Web, "GetMemberFees", "ReadDeniedAsync(id)" },
        { Web, "AllocateDefaultFees", "WriteDeniedAsync(id)" },
        { Web, "UpdateMemberFee", $"WriteDeniedAsync({Fee}, id)" },
        { Web, "RecordOfflinePayment", $"WriteDeniedAsync({Fee}, id)" },
        { Web, "GetOfflineDetails", "ReadDeniedAsync(duesId.Value)" },
        { Web, "UpdateOfflinePayment", $"_guard.MembershipDuesYearAsync(User, {Pay})" },
        { Web, "DeletePayment", $"_guard.MembershipDuesYearAsync(User, {Pay})" },
        { Web, "RevertMemberFeePayment", "_guard.MembershipDuesYearAsync(User, id)" },
        { Web, "ApproveRejectPayment", $"WriteDeniedAsync({Pay})" },
        { Web, "SendReceipt", $"WriteDeniedAsync({Pay})" },
        { Web, "SendReceiptByFeeId", $"_guard.MembershipDuesYearAsync(User, {Fee})" },
        { Web, "SendReminderEmail", $"WriteDeniedAsync({Fee}, id)" },
        { Web, "BulkSendReminderEmail", "WriteDeniedAsync(id)" },
        { Web, "RefreshSettlements", "WriteDeniedAsync(id)" },
        { Web, "GetSettlementReport", "ReadDeniedAsync(id)" },
        { Web, "GetReport", "ReadDeniedAsync(id)" },
        { Web, "ExportMembers", "ReadDeniedAsync(id)" },
        { Web, "CreateGoogleSheet", "WriteDeniedAsync(id)" },
        { Web, "DeleteGoogleSheet", "WriteDeniedAsync(id)" },
        { Mobile, "GetList", "ManagesOwnerAsync(" },
        { Mobile, "GetDetail", "ManagesOwnerAsync(result.FkClubId, result.FkDistrictId)" },
        { Mobile, "GetMembers", "ReadDeniedAsync(id)" },
        { Mobile, "RecordOfflinePayment", "_guard.MembershipDuesYearAsync(User, id)" },
        { Mobile, "GetOfflineDetails", "ReadDeniedAsync(duesId.Value)" },
        { Mobile, "UpdateOfflinePayment", $"_guard.MembershipDuesYearAsync(User, {Pay})" },
        { Mobile, "ApproveRejectPayment", $"WriteDeniedAsync({Pay})" },
        { Mobile, "GetPendingOfflineApprovals", "ManagesOwnerAsync(scopedClub.Value, 0)" },
        { Mobile, "SendReceipt", $"WriteDeniedAsync({Pay})" },
        { Mobile, "SendReminderEmail", $"WriteDeniedAsync({Fee}, id)" },
        { Mobile, "BulkSendReminderEmail", "WriteDeniedAsync(id)" },
    };

    [Theory]
    [MemberData(nameof(DuesActions))]
    public void A_dues_action_checks_the_owner_before_it_touches_the_service(string file, string action, string check)
    {
        Assert.True(Actions(ApiSource(file)).TryGetValue(action, out var body), $"{file}: no action {action}");
        var at = body!.IndexOf(check, StringComparison.Ordinal);
        Assert.True(at >= 0, $"{file}: {action} does not call {check}");
        // Nothing that reads or changes dues runs before the check, except the lookup the check itself needs.
        var before = body[..at];
        Assert.DoesNotMatch(@"_service\.(?!GetDetailAsync\()|BackgroundWork\.Run|QueryFirstOrDefaultAsync", before);
    }

    [Theory]
    [InlineData(Web)]
    [InlineData(Mobile)]
    public void No_dues_action_is_missing_from_the_table(string file)
    {
        var listed = DuesActions().Where(row => (string)row[0] == file).Select(row => (string)row[1]).ToHashSet();
        // The web pending-offline-approvals route is api/clubs/{clubId}/…, which ScopeWriteGuardMiddleware decides.
        var actual = Actions(ApiSource(file)).Where(a => !a.Value.Contains("[HttpGet(\"/api/clubs/{clubId}/")).Select(a => a.Key);
        Assert.Empty(actual.Except(listed));
    }

    [Fact]
    public void The_write_check_is_exists_then_manages_and_has_no_year_rule()
    {
        foreach (var file in new[] { Web, Mobile })
        {
            var source = ApiSource(file).Replace("\r\n", "\n");
            var helper = source[source.IndexOf("Task<ActionResult?> WriteDeniedAsync(", StringComparison.Ordinal)..];
            helper = helper[..helper.IndexOf("\n    }\n", StringComparison.Ordinal)];
            Assert.Contains("_guard.MembershipDuesOwnerAsync(id, kind)", helper);
            Assert.Contains("AdminYearGuard.MembershipDuesDenial(owner?.DuesId, routeDuesId,", helper);
            Assert.Contains("await ManagesOwnerAsync(o.ClubId, o.DistrictId)", helper);
            Assert.DoesNotContain("Year", helper.Replace("AdminYearGuard", ""));
        }
    }

    // ── SEC-IDOR-001/002 ────────────────────────────────────────────────────

    [Fact]
    public void Only_super_admin_lists_members_without_a_scope()
    {
        Assert.Null(MemberService.ListViewer(isSuperAdmin: true, memberId: 5));
        Assert.Equal(5, MemberService.ListViewer(isSuperAdmin: false, memberId: 5));
        Assert.Equal(0, MemberService.ListViewer(isSuperAdmin: false, memberId: 0)); // no member id: no clubs, empty list
        Assert.Equal(0, MemberService.ListViewer(isSuperAdmin: false, memberId: -1));
    }

    // Viewer: active member of club 10, manages club 20 (Admin, district Admin or AG).
    [Theory]
    [InlineData(10, true, false, true)]    // active member of the viewer's own club
    [InlineData(10, false, false, false)]  // former member of the viewer's own club: not for a plain member
    [InlineData(20, true, false, true)]    // managed club
    [InlineData(20, false, false, true)]   // managed club, former member: the add-member search must find them
    [InlineData(20, true, true, false)]    // deleted club row
    [InlineData(30, true, false, false)]   // another club
    public void A_member_is_listed_through_a_club_the_viewer_belongs_to_or_manages(int club, bool active, bool deleted, bool seen) =>
        Assert.Equal(seen, new ViewerScope { OwnClubs = new[] { 10 }, ManagedClubs = new[] { 20 } }.SeesClubRow(club, active, deleted));

    [Fact]
    public void A_viewer_without_clubs_sees_nobody()
    {
        Assert.False(new ViewerScope().SeesClubRow(10, true, false));
        Assert.Equal(new[] { -1 }, ViewerScope.InList(new List<int>()));   // never an empty IN list
        Assert.Equal(new[] { 4, 9 }, ViewerScope.InList(new List<int> { 4, 9 }));
    }

    [Fact]
    public void The_member_list_scope_filters_by_club_id_on_the_count_and_on_the_rows()
    {
        var sql = MemberService.ViewerScopeSql;
        Assert.DoesNotContain("@Viewer", sql);                                        // no per-row viewer subquery
        Assert.Matches(@"scm\.fk_club_id IN @ManagedClubs OR \(scm\.fk_club_id IN @OwnClubs AND scm\.IsActive = 1\)", sql);
        Assert.Contains("COALESCE(scm.isdeleted, 0) = 0", sql);
        var getAll = ApiSource("Services/MemberService.cs");
        getAll = getAll[getAll.IndexOf("Task<PagedResult<MemberListDto>> GetAllAsync", StringComparison.Ordinal)..];
        getAll = getAll[..getAll.IndexOf("GetByIdAsync", StringComparison.Ordinal)];
        Assert.Equal(2, Regex.Matches(getAll, @""" \+ scopeSql \+").Count);
        Assert.Equal(2, Regex.Matches(getAll, @"OwnClubs = ownClubs, ManagedClubs = managedClubs").Count);
        Assert.Contains("MemberService.ListViewer(UserPermissionHelper.IsSuperAdmin(User), GetCurrentMemberId())",
            Actions(ApiSource("Controllers/MembersController.cs"))["GetAll"]);
    }

    // ── SEC-API-002 ─────────────────────────────────────────────────────────

    [Theory]
    [InlineData(20, 20)]
    [InlineData(100, 100)]
    [InlineData(101, 100)]
    [InlineData(31758, 100)]
    [InlineData(int.MaxValue, 100)]
    [InlineData(0, 0)]   // below 1 is left as sent: actions read it as "use my default"
    [InlineData(-5, -5)]
    public void Page_size_is_held_to_100_and_left_alone_below_1(int asked, int given) => Assert.Equal(given, PageClamp.Size(asked));

    [Fact]
    public void Page_is_at_least_1_and_a_stated_ceiling_is_used()
    {
        Assert.Equal(1, PageClamp.Page(0));
        Assert.Equal(1, PageClamp.Page(-3));
        Assert.Equal(7, PageClamp.Page(7));
        Assert.Equal(500, PageClamp.Size(500, PageClamp.TenantMax));
        Assert.Equal(PageClamp.TenantMax, PageClamp.Size(int.MaxValue, PageClamp.TenantMax));
    }

    [Theory]
    [InlineData("/api/Clubs", 100)]
    [InlineData("/api/Members", 100)]
    [InlineData("/api/clubs/upload", 100)]
    [InlineData("/api/clubs/484/members", PageClamp.TenantMax)]
    [InlineData("/api/Districts/12/committee/groups", PageClamp.TenantMax)]
    [InlineData(null, 100)]
    public void Only_a_path_tied_to_one_club_or_district_gets_the_higher_ceiling(string? path, int max) =>
        Assert.Equal(max, PageClamp.MaxFor(path, null));

    private static IDictionary<string, object?> RunFilter(Type controller, string action, string path, Dictionary<string, object?> args)
    {
        var http = new DefaultHttpContext();
        http.Request.Path = path;
        var descriptor = new ControllerActionDescriptor { MethodInfo = controller.GetMethod(action)! };
        var ctx = new ActionExecutingContext(new ActionContext(http, new RouteData(), descriptor),
            new List<IFilterMetadata>(), args, controller: null!);
        new PageClampFilter().OnActionExecuting(ctx);
        return ctx.ActionArguments;
    }

    [Fact]
    public void The_member_list_action_gets_a_clamped_page_and_page_size()
    {
        var args = RunFilter(typeof(MembersController), nameof(MembersController.GetAll), "/api/Members",
            new() { ["page"] = 0, ["pageSize"] = 5000, ["search"] = "a" });
        Assert.Equal(1, args["page"]);
        Assert.Equal(100, args["pageSize"]);
        Assert.Equal("a", args["search"]);
    }

    [Fact]
    public void Limit_and_take_are_clamped_and_a_missing_optional_value_is_left_alone()
    {
        var args = RunFilter(typeof(MembersController), nameof(MembersController.GetAll), "/api/x",
            new() { ["limit"] = 100000, ["take"] = 0, ["pageSize"] = null, ["id"] = 100000 });
        Assert.Equal(100, args["limit"]);
        Assert.Equal(0, args["take"]);
        Assert.Null(args["pageSize"]);
        Assert.Equal(100000, args["id"]);
    }

    [Fact]
    public void A_club_scoped_list_keeps_a_full_picker_load()
    {
        var args = RunFilter(typeof(ClubsController), nameof(ClubsController.GetMembers), "/api/Clubs/484/members",
            new() { ["pageSize"] = 500 });
        Assert.Equal(500, args["pageSize"]);
    }

    [Fact]
    public void The_club_list_is_held_to_100_unless_it_is_one_districts_or_zones_clubs()
    {
        // The filter leaves the action's stated ceiling; the action itself clamps when no district is named.
        var args = RunFilter(typeof(ClubsController), nameof(ClubsController.GetAll), "/api/Clubs", new() { ["pageSize"] = 40000 });
        Assert.Equal(PageClamp.TenantMax, args["pageSize"]);
        Assert.Contains("if (districtId is not > 0 && zoneId is not > 0) pageSize = PageClamp.Size(pageSize);",
            Actions(ApiSource("Controllers/ClubsController.cs"))["GetAll"]);
    }

    [Fact]
    public void The_wallet_pricing_list_keeps_its_500()
    {
        var args = RunFilter(typeof(ClubWebsitesController), nameof(ClubWebsitesController.GetPricing),
            "/api/admin/club-websites/pricing", new() { ["pageSize"] = 500 });
        Assert.Equal(500, args["pageSize"]);
        args["pageSize"] = 501;
        Assert.Equal(500, RunFilter(typeof(ClubWebsitesController), nameof(ClubWebsitesController.GetPricing),
            "/api/admin/club-websites/pricing", new(args))["pageSize"]);
    }

    [Fact]
    public void The_clamp_runs_for_every_controller() =>
        Assert.Contains("o.Filters.Add<RotaryApi.Services.PageClampFilter>();", ApiSource("Program.cs"));

    // ── Owner rule 10 Dec: own club / own district only ─────────────────────

    // Club admin of club 10 (district 1, zone 7) who is also AG of club 20 in the same district.
    private static readonly ViewerScope ClubAdmin = new()
        { MemberId = 5, OwnClubs = new[] { 10 }, ManagedClubs = new[] { 10, 20 }, Districts = new[] { 1 }, Zones = new[] { 7 } };
    // Plain member of club 10.
    private static readonly ViewerScope Member = new() { MemberId = 6, OwnClubs = new[] { 10 }, Districts = new[] { 1 }, Zones = new[] { 7 } };
    private static readonly ViewerScope SuperAdmin = new() { All = true };

    [Fact]
    public void A_viewer_sees_own_and_managed_clubs_and_nothing_outside()
    {
        Assert.True(ClubAdmin.SeesClub(10));
        Assert.True(ClubAdmin.SeesClub(20));
        Assert.False(ClubAdmin.SeesClub(30));
        Assert.True(Member.SeesClub(10));
        Assert.False(Member.SeesClub(20));
        Assert.False(Member.ManagesClub(10));
        Assert.True(ClubAdmin.ManagesClub(20));
        Assert.False(new ViewerScope().SeesClub(10)); // no member id, no clubs
    }

    [Fact]
    public void A_viewer_sees_only_own_districts_and_their_zones()
    {
        Assert.True(ClubAdmin.SeesDistrict(1));
        Assert.False(ClubAdmin.SeesDistrict(2));
        Assert.True(Member.SeesZone(7));
        Assert.False(Member.SeesZone(8));
    }

    [Fact]
    public void Super_admin_has_no_limit_and_no_list_filter()
    {
        Assert.True(SuperAdmin.SeesClub(999));
        Assert.True(SuperAdmin.ManagesClub(999));
        Assert.True(SuperAdmin.SeesDistrict(999));
        Assert.True(SuperAdmin.SeesZone(999));
        Assert.True(SuperAdmin.SeesClubRow(999, false, true));
        Assert.Null(SuperAdmin.Only(SuperAdmin.Districts));          // lists add no clause
    }

    [Fact]
    public void A_list_filter_is_the_viewers_ids_and_never_empty()
    {
        Assert.Equal(new[] { 1 }, ClubAdmin.Only(ClubAdmin.Districts));
        Assert.Equal(new[] { -1 }, new ViewerScope().Only(Array.Empty<int>())); // someone with no club sees no row
        Assert.Equal(new[] { 10, 20 }, ClubAdmin.ClubList());
        Assert.Equal(new[] { 10 }, Member.ClubList());
    }

    [Theory]
    [InlineData("", true)]                      // a sister club's page (N02): the club itself, board, upcoming events
    [InlineData("board-of-directors", true)]
    [InlineData("upcoming-events/12", true)]
    [InlineData("members", false)]              // owner rule 10 Dec: member lists only of one's own club
    [InlineData("members/years", false)]
    [InlineData("terminated-members", false)]
    [InlineData("members/export", false)]
    public void A_sister_clubs_member_list_is_not_open_to_the_rest_of_the_district(string rest, bool open) =>
        Assert.Equal(open, ScopeWriteGuardMiddleware.IsPublicClubRead(rest));

    [Theory]
    [InlineData(false, "members", true)]        // api/districts/{id}/members: district Admin and Super Admin only
    [InlineData(false, "/members/", true)]
    [InlineData(false, "members/years", true)]
    [InlineData(false, "member-map", false)]        // open to members: MemberMapController narrows it to own clubs
    [InlineData(false, "business-directory", false)]
    [InlineData(false, "membership-dues", false)]
    [InlineData(true, "member-map", false)]
    [InlineData(false, "announcements", false)] // members still read their district's other pages
    [InlineData(false, "", false)]
    [InlineData(true, "members", false)]        // a club's own member list stays open to its members
    public void The_district_member_list_is_for_its_managers_only(bool isClub, string rest, bool managersOnly) =>
        Assert.Equal(managersOnly, ScopeWriteGuardMiddleware.IsManagersOnlyRead(isClub, rest));
}
