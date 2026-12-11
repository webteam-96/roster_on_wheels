using System.ComponentModel.DataAnnotations;
using System.Reflection;
using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Cors;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApplicationModels;
using Microsoft.AspNetCore.Mvc.Routing;
using RotaryApi.Controllers;
using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>Final review fixes, 11 Dec 2026 (qa/fix/final-api.md).</summary>
public class FinalApiFixTests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    // ── 1. CORS: the sites' anonymous read feeds use the open policy (the test sites run on plain http) ──
    private static bool OpenCors(Type controller)
    {
        var model = new ControllerModel(controller.GetTypeInfo(), controller.GetCustomAttributes(true));
        model.Selectors.Add(new SelectorModel());
        new PublicCorsControllerConvention().Apply(model);
        return model.Selectors.All(s => s.EndpointMetadata.OfType<EnableCorsAttribute>().Any(a => a.PolicyName == "PublicOpen"));
    }

    public static IEnumerable<object[]> SiteFeeds() => new[]
    {
        typeof(DistrictWebsitePublicDataController), typeof(PublicProjectStatsController), typeof(PublicBrandController),
        typeof(PublicWebsiteExtrasController), typeof(PublicWebsiteLanguagesController),
    }.Select(t => new object[] { t });

    [Theory, MemberData(nameof(SiteFeeds))]
    public void Site_feed_controllers_get_the_open_cors_policy(Type controller) => Assert.True(OpenCors(controller));

    // The open policy is safe only on anonymous reads: a write or an authorised action under one of these fails here.
    [Theory, MemberData(nameof(SiteFeeds))]
    public void Site_feed_controllers_hold_anonymous_gets_only(Type controller)
    {
        Assert.NotNull(controller.GetCustomAttribute<AllowAnonymousAttribute>());
        var actions = controller.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
            .Where(m => !m.IsSpecialName).ToList();
        Assert.NotEmpty(actions);
        foreach (var action in actions)
        {
            Assert.Empty(action.GetCustomAttributes<AuthorizeAttribute>());
            var verbs = action.GetCustomAttributes().OfType<IActionHttpMethodProvider>().SelectMany(v => v.HttpMethods).ToList();
            Assert.True(verbs.Count > 0 && verbs.All(v => v == "GET"), $"{controller.Name}.{action.Name} is not a GET");
        }
    }

    [Theory]
    [InlineData(typeof(PublicClubDuesController))]   // money pages keep the strict policy
    [InlineData(typeof(PublicWalletController))]
    [InlineData(typeof(WebsiteExtrasController))]    // the signed-in editor of the same feature
    [InlineData(typeof(DistrictDirectoryController))]
    public void Other_controllers_keep_the_strict_cors_policy(Type controller) => Assert.False(OpenCors(controller));

    // ── 2. District member map / business directory: a member gets own clubs only, a manager the district ──
    [Fact]
    public void District_map_and_directory_narrow_to_the_callers_clubs()
    {
        var member = new ViewerScope { MemberId = 9, OwnClubs = new[] { 341 }, Districts = new[] { 5 } };
        var clubAdmin = new ViewerScope { MemberId = 8, OwnClubs = new[] { 341 }, ManagedClubs = new[] { 341, 350 }, Districts = new[] { 5 } };
        var grantHolder = new ViewerScope { MemberId = 7, OwnClubs = new[] { 12 }, Districts = new[] { 2 } };

        // whoever manages the district: no narrowing
        Assert.Equal((true, null), MemberMapController.DistrictReadScope(true, true, member, 5));
        // a plain member of the district: 200, own club only
        var (allowed, only) = MemberMapController.DistrictReadScope(false, true, member, 5);
        Assert.True(allowed);
        Assert.Equal(new[] { 341 }, only);
        // a club admin / AG: the clubs they belong to or manage
        Assert.Equal(new[] { 341, 350 }, MemberMapController.DistrictReadScope(false, true, clubAdmin, 5).OnlyClubs!.OrderBy(x => x));
        // a member of another district: refused
        Assert.False(MemberMapController.DistrictReadScope(false, false, grantHolder, 5).Allowed);
        // a live cross-district grant (reads, is not of the district): the whole district, as before
        Assert.Equal((true, null), MemberMapController.DistrictReadScope(false, true, grantHolder, 5));
    }

    [Theory]
    [InlineData("members", true)]              // the district member list stays managers only
    [InlineData("members/export", true)]
    [InlineData("member-map", false)]          // the app calls these for every member: narrowed in the controller
    [InlineData("business-directory", false)]
    public void Only_the_district_member_list_is_refused_to_members_by_the_guard(string rest, bool managersOnly) =>
        Assert.Equal(managersOnly, ScopeWriteGuardMiddleware.IsManagersOnlyRead(false, rest));

    [Fact]
    public void Map_and_directory_queries_filter_by_the_narrowed_clubs()
    {
        var src = Source("Services/MemberMapService.cs");
        Assert.Contains("\" AND c.pk_club_id IN @onlyClubs\"", src);
        Assert.Contains("\"AND b.fk_club_id IN @onlyClubs\"", src);
    }

    // ── 3. api/district-directory/{number}: every member's profile in the district is for its managers ──
    [Fact]
    public void District_directory_is_read_by_managers_only() =>
        Assert.Contains("ReadAllowedAsync(_connectionString, me, false, districtId, members: false)",
            Source("Controllers/DistrictDirectoryController.cs"));

    // ── 4. Token freshness: 10 seconds of slack between the token's clock and the stamp's ──
    [Fact]
    public void A_token_issued_just_before_the_stamp_survives_the_clock_slack()
    {
        var issued = new DateTime(2026, 12, 11, 10, 0, 0, DateTimeKind.Utc);
        Assert.False(TokenFreshness.Stale(issued, true, issued.AddMilliseconds(900)));  // change and sign-in in the same moment
        Assert.False(TokenFreshness.Stale(issued, true, issued.AddSeconds(10)));        // the boundary is inside the slack
        Assert.True(TokenFreshness.Stale(issued, true, issued.AddSeconds(10).AddMilliseconds(1)));
        Assert.True(TokenFreshness.Stale(issued, true, issued.AddSeconds(11)));
        Assert.True(TokenFreshness.Stale(issued, false, null));                         // a removed account has no slack

        Assert.False(TokenFreshness.IssuedBefore(issued, issued.AddSeconds(10)));
        Assert.True(TokenFreshness.IssuedBefore(issued, issued.AddSeconds(11)));
        // the app's force re-login stamp compares the same way
        Assert.Contains("TokenFreshness.IssuedBefore(jwtIssuedAtUtc, forceAt.Value)", Source("Services/MobileJwtRefreshMiddleware.cs"));
    }

    // ── 5. District committee member: the phone rule is for a typed non-member only ──
    private static List<ValidationResult> Validate(object dto)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);
        return results;
    }

    [Fact]
    public void Committee_member_phone_rule_applies_to_non_members_only()
    {
        const string odd = "022-2543 ext. 12";
        Assert.Empty(Validate(new DistrictCommitteeMemberDto { IsMember = true, MemberId = 2060, Name = "A", Mobile = odd }));
        var refused = Validate(new DistrictCommitteeMemberDto { IsMember = false, Name = "A", Mobile = odd });
        Assert.Contains(refused, r => r.MemberNames.Contains("Mobile"));
        // "member" with no member picked is a typed person too
        Assert.NotEmpty(Validate(new DistrictCommitteeMemberDto { IsMember = true, MemberId = null, Name = "A", Mobile = odd }));
        Assert.Empty(Validate(new DistrictCommitteeMemberDto { IsMember = false, Name = "A", Mobile = "+91 98200 12345" }));
        Assert.Empty(Validate(new DistrictCommitteeMemberDto { IsMember = false, Name = "A", Mobile = null }));
    }

    [Fact]
    public void Committee_group_and_sub_group_members_use_the_same_dto()
    {
        var actions = typeof(DistrictModulesController).GetMethods()
            .Where(m => m.Name is "CreateCommitteeMember" or "UpdateCommitteeMember" or "CreateGroupMember" or "UpdateGroupMember"
                or "CreateSubGroupMember" or "UpdateSubGroupMember").ToList();
        Assert.Equal(6, actions.Count);
        Assert.All(actions, a => Assert.Contains(a.GetParameters(), p => p.ParameterType == typeof(DistrictCommitteeMemberDto)));
    }

    // ── 6. Citation setup accepts every answer-type spelling the scorer maps ──
    [Theory]
    [InlineData("number", "number")]
    [InlineData("text", "text")]
    [InlineData("Yes/No", "yesno")]
    [InlineData("yn", "yesno")]
    [InlineData("boolean", "yesno")]
    [InlineData("bool", "yesno")]
    [InlineData("Choose One", "choose_one")]
    [InlineData("choose", "choose_one")]
    [InlineData("radio", "choose_one")]
    [InlineData("select", "choose_one")]
    [InlineData("option", "choose_one")]
    [InlineData("options", "choose_one")]
    public void Every_mapped_answer_type_spelling_is_known(string raw, string mapped)
    {
        Assert.True(CitationRules.KnownAnswerType(raw));
        Assert.Equal(mapped, CitationRules.AnswerType(raw, false));
    }

    [Theory]
    [InlineData("matrix")]
    [InlineData("")]
    [InlineData(null)]
    public void An_unmapped_answer_type_is_still_refused(string? raw) => Assert.False(CitationRules.KnownAnswerType(raw));

    // ── 7. Duplicate-name checks also run on edit, skipping the row being edited (proved over HTTP: qa/fix/final-api.md) ──
    [Fact]
    public void Duplicate_checks_run_on_update_and_skip_the_edited_row()
    {
        var board = Source("Services/BoardDirectorService.cs");
        var update = board[board.IndexOf("public async Task UpdateAsync", StringComparison.Ordinal)..];
        Assert.Contains("AND pk_board_director_id <> @Id\",", update);
        Assert.Contains("This member already holds this office for the selected year.", update);

        var committees = Source("Services/SubGroupService.cs");
        var rename = committees[committees.IndexOf("public async Task<SubGroupListDto> UpdateSubGroupAsync", StringComparison.Ordinal)..];
        Assert.Contains("o.pk_sub_group_id <> me.pk_sub_group_id", rename);
        Assert.Contains("A committee with this name already exists for this year.", rename);

        var district = Source("Controllers/DistrictModulesController.cs");
        var group = district[district.IndexOf("public async Task<ActionResult> UpdateCommitteeGroup", StringComparison.Ordinal)..];
        group = group[..group.IndexOf("public async Task<ActionResult> DeleteCommitteeGroup", StringComparison.Ordinal)];
        Assert.Contains("o.id <> me.id AND o.group_name = @Name", group);
        Assert.Contains("already has a committee group with that name", group);
    }
}
