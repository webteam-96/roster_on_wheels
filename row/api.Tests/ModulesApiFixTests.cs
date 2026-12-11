using System.Runtime.CompilerServices;
using Xunit;
using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>11 Dec, QA fix pass "modules" (qa/fix/modules-api.md): members, meetings, communication and district
/// cases whose fix is in the API.</summary>
public class ModulesApiFixTests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    // DEEP-MEM-SRT-02: the ORDER BY text comes from a fixed list, never from the request
    [Theory]
    [InlineData("name", "m.MemberName ASC, ")]
    [InlineData("-name", "m.MemberName DESC, ")]
    [InlineData(" Joined ", "cm.JoinedDate ASC, ")]
    [InlineData("-type", "IFNULL(cm.IsHonoraryMember, 0) DESC, ")]
    [InlineData(null, null)]
    [InlineData("", null)]
    [InlineData("email", null)]
    [InlineData("name; DROP TABLE club_members", null)]
    [InlineData("m.MemberName", null)]
    [InlineData("--name", null)]
    public void Member_sort_is_a_whitelist(string? sort, string? sql) => Assert.Equal(sql, ClubService.MemberSortSql(sort));

    // DEEP-MTG-DUT-05 / DUT-12
    [Theory]
    [InlineData(0, true)] [InlineData(-31, true)] [InlineData(-32, false)] [InlineData(-400, false)]
    [InlineData(700, true)] [InlineData(800, false)]
    public void Duty_date_window(int daysFromToday, bool ok)
    {
        var now = new DateTime(2026, 12, 11, 9, 0, 0, DateTimeKind.Utc);
        Assert.Equal(ok, SpeakerService.DutyDateOk(now.AddDays(daysFromToday), now));
    }

    // DEEP-MTG-YTH-12: only an entry that was never approved can be removed
    [Theory]
    [InlineData("applied", true)] [InlineData("withdrawn", true)] [InlineData("declined", true)]
    [InlineData("approved", false)] [InlineData("attended", false)] [InlineData("completed", false)] [InlineData("", false)]
    public void Youth_participant_delete_rule(string status, bool ok) => Assert.Equal(ok, YouthRules.MayDelete(status));

    // DEEP-MEM-INS-04
    [Fact]
    public void Login_activity_csv_has_a_row_per_member_and_defuses_formulas()
    {
        var csv = MemberInsightsService.LoginsCsv(new[]
        {
            new LoginActivityRow(1, "Silva, Ana", "ana@example.org", new DateTime(2026, 12, 1, 8, 5, 0), null),
            new LoginActivityRow(2, "=HYPERLINK(\"x\")", null, null, new DateTime(2026, 11, 30, 23, 59, 0)),
        });
        var lines = csv.Split("\r\n", StringSplitOptions.RemoveEmptyEntries);
        Assert.Equal("Member,Email,Last web sign-in (UTC),Last app visit (UTC)", lines[0]);
        Assert.Equal("\"Silva, Ana\",ana@example.org,2026-12-01 08:05,", lines[1]);
        Assert.StartsWith("\"'=HYPERLINK", lines[2]);
        Assert.EndsWith(",,2026-11-30 23:59", lines[2]);
    }

    // DEEP-COM-WLN-03: website languages are the product's eight
    [Theory]
    [InlineData("en", true)] [InlineData("pt-BR", true)] [InlineData("ja", true)]
    [InlineData("xx", false)] [InlineData("tlh", false)] [InlineData("", false)]
    public void Website_language_must_be_supported(string code, bool ok) => Assert.Equal(ok, CommsTemplates.IsSupported(code));

    // DEEP-DST-CIT-04: award category sort order
    [Theory]
    [InlineData(-5, false)] [InlineData(0, true)] [InlineData(12, true)]
    public void Citation_category_sort_order_is_not_negative(int sortOrder, bool ok)
    {
        var dto = new RotaryApi.Controllers.DistrictModulesController.CitationCategoryDto { YearId = 47, CategoryName = "Membership", SortOrder = sortOrder };
        var results = new List<System.ComponentModel.DataAnnotations.ValidationResult>();
        Assert.Equal(ok, System.ComponentModel.DataAnnotations.Validator.TryValidateObject(
            dto, new System.ComponentModel.DataAnnotations.ValidationContext(dto), results, validateAllProperties: true));
    }

    // DEEP-MEM-PRV-12, first half (round1's fix): a second ask while an erasure waits returns the open request
    [Fact]
    public void Second_erase_request_returns_the_open_one()
    {
        Assert.Equal(new[] { "awaiting_approval", "pending", "processing" }, RotaryApi.Privacy.PrivacyService.OpenErasureStatuses);
        var privacy = Source("Privacy/PrivacyService.cs");
        var check = privacy.IndexOf("if (!immediate && await OpenSelfErasureAsync(conn, memberId) is { } open) return ToDto(open);", StringComparison.Ordinal);
        var insert = privacy.IndexOf("await InsertRequestAsync(conn, \"erase\", m, user.Id", StringComparison.Ordinal);
        Assert.True(check > 0 && insert > check, "the open-request check must run before a new erase request is inserted");
    }

    // e2e triage: the governor-elect with the live planning role opens and sends onboarding kits, like the middleware allows
    [Fact]
    public void Onboarding_kit_counts_the_planning_role()
    {
        var kit = Source("Controllers/OnboardingKitController.cs");
        Assert.Contains("return await PlanningAccess.ElectYearAsync(c, Me, false, districtId) != null;", kit);
        Assert.Contains("!await FeatureGate.IsOnAsync(PlanningAccess.FeatureKey, _cs)) return false;", kit);
        Assert.Equal(2, System.Text.RegularExpressions.Regex.Matches(kit, @"if \(!await ManagesAsync\(districtId\)\)").Count);
        // no action is left on the managers-only check
        Assert.Single(System.Text.RegularExpressions.Regex.Matches(kit, @"ScopeWriteGuardMiddleware\.AllowedAsync\("));
    }

    // DEEP-COM-WBN-11 / WAD-11: Activate / Deactivate keeps the link and document it did not send
    [Theory]
    [InlineData(true, false, null, "https://example.org/a", "https://example.org/a")]   // deactivate, link not sent: kept
    [InlineData(false, true, null, "https://example.org/a", "https://example.org/a")]   // activate, link not sent: kept
    [InlineData(true, false, "", "https://example.org/a", null)]                        // sent empty: cleared
    [InlineData(true, true, null, "https://example.org/a", null)]                       // edit form cleared the box: cleared
    [InlineData(true, false, " https://example.org/b ", "https://example.org/a", "https://example.org/b")]
    [InlineData(true, true, "https://example.org/b", null, "https://example.org/b")]
    public void Status_flip_keeps_fields_it_did_not_send(bool storedActive, bool sentActive, string? sent, string? stored, string? expected) =>
        Assert.Equal(expected, ClubBannerService.KeepOnStatusFlip(storedActive, sentActive, sent, stored));

    // DEEP-COM-WAD-03: links saved before the rule do not reach the public site
    [Theory]
    [InlineData("javascript:alert(document.domain)", null)]
    [InlineData("java\tscript:alert(1)", null)]
    [InlineData("data:text/html,x", null)]
    [InlineData("https://example.org/a", "https://example.org/a")]
    [InlineData("www.example.org", "www.example.org")]
    [InlineData(null, null)]
    public void Public_feed_drops_unsafe_links(string? stored, string? shown)
    {
        Assert.Equal(shown, RotaryApi.DTOs.SafeLinkAttribute.OrNull(stored));
        Assert.Equal(2, System.Text.RegularExpressions.Regex.Matches(Source("Controllers/ClubWebsitePublicDataV2Controller.cs"), @"SafeLinkAttribute\.OrNull\(value\)").Count);
        Assert.Equal(2, System.Text.RegularExpressions.Regex.Matches(Source("Controllers/ClubWebsitePublicDataController.cs"), @"SafeLinkAttribute\.OrNull\(value\)").Count);
    }

    // DEEP-COM-WDM-04: the own-domain field must hold a domain name
    [Theory]
    [InlineData(null, true)] [InlineData("", true)]
    [InlineData("www.rcmadras.in", true)] [InlineData("rotary-club.example.org", true)] [InlineData("RCThane.ORG", true)]
    [InlineData("https://www.rcmadras.in/", true)]   // older rows hold the full address
    [InlineData("not a domain", false)] [InlineData("localhost", false)] [InlineData("club", false)]
    [InlineData("192.168.1.10", false)] [InlineData("-bad.example.org", false)] [InlineData("bad_.example.org", false)]
    [InlineData("example..org", false)] [InlineData("<script>.org", false)] [InlineData("javascript:alert(1)", false)]
    [InlineData("www.example.org extra", false)]
    public void Client_domain_must_be_a_domain_name(string? value, bool ok) =>
        Assert.Equal(ok, WebsiteDomainHelper.ValidateClientDomain(value) == null);

    // Email log: sent_at is written in UTC whatever clock the database server runs on
    [Fact]
    public void Email_log_times_are_utc()
    {
        var email = Source("Services/EmailService.cs");
        Assert.Equal(3, System.Text.RegularExpressions.Regex.Matches(email, @"email_log[^;]*UTC_TIMESTAMP\(\)").Count);
        Assert.DoesNotMatch(@"email_log[^;]*NOW\(\)", email);
    }

    // DEEP-COM-IMG-04: a library file counts as used by its file name or its media:id reference
    [Theory]
    [InlineData("[{\"type\":\"image\",\"url\":\"/uploads/website-pages/club-1/abc123.png\"}]", "/uploads/website-pages/club-1/abc123.png", 12, true)]
    [InlineData("[{\"type\":\"richtext\",\"html\":\"<p><img src=\\\"/uploads/website-pages/club-1/ABC123.png\\\"></p>\"}]", "/uploads/website-pages/club-1/abc123.png", 12, true)]
    [InlineData("[{\"type\":\"image\",\"url\":\"media:12\"}]", "private/club-1/zzz.pdf", 12, true)]
    [InlineData("[{\"type\":\"image\",\"url\":\"media:123\"}]", "private/club-1/zzz.pdf", 12, false)]
    [InlineData("[{\"type\":\"image\",\"url\":\"/uploads/website-pages/club-1/other.png\"}]", "/uploads/website-pages/club-1/abc123.png", 12, false)]
    [InlineData(null, "/uploads/website-pages/club-1/abc123.png", 12, false)]
    public void Library_file_in_use(string? sectionsJson, string url, int id, bool used) =>
        Assert.Equal(used, WebsitePageService.UsesMedia(sectionsJson, url, id));

    // DEEP-COM-DME-08: the district resend reuses the club code and stays inside the district's own campaigns
    [Fact]
    public void District_resend_to_non_openers_is_wired()
    {
        var api = Source("Controllers/DistrictModulesController.cs");
        Assert.Contains("[HttpPost(\"api/districts/{districtId}/mass-emails/{id}/resend-non-openers\")]", api);
        Assert.Contains("_massEmailService.ResendToNonOpenersAsync(id, 0, dto?.Subject, GetUserId(), districtId)", api);
        var service = Source("Services/ClubMassEmailService.cs");
        Assert.Contains("? $\"{alias}.fk_club_id = 0 AND {alias}.fk_district_id = @DistrictId\"", service);
        Assert.Contains("var targets = await NonOpenersAsync(connection, id, clubId, districtId);", service);
        // the rule itself is the club's
        Assert.True(ClubMassEmailService.IsNonOpener(new ClubMassEmailService.ResendCandidate { Status = "Sent", DeliveryStatus = "Delivered", Email = "a@example.org" }));
        Assert.False(ClubMassEmailService.IsNonOpener(new ClubMassEmailService.ResendCandidate { Status = "Sent", DeliveryStatus = "Delivered", Email = "a@example.org", OpenCount = 1 }));
    }

    // The rules that need a database are pinned at the source, like Round1ApiFixTests.
    [Fact]
    public void Database_rules_stay_in_place()
    {
        Assert.Contains("CommsTemplates.IsSupported(l)", Source("Services/WebsiteLanguageService.cs"));
        // DEEP-MEM-MBD-01: removing someone who is not in the club answers 404
        Assert.Contains("This person is not a member of this club.", Source("Controllers/ClubsController.cs"));
        // DEEP-MEM-PRV-12: an erasure closes the member's other waiting erasure requests, inside its transaction
        var privacy = Source("Privacy/PrivacyService.cs");
        Assert.Contains("conn.ExecuteAsync(CloseOtherErasuresSql", privacy);
        Assert.Contains("pk_request_id <> @Id AND status IN ('awaiting_approval', 'pending')", privacy);
        // DEEP-MTG-EVT-05: rename refuses another type's name and stays inside the club
        var types = Source("Controllers/ClubEventSetupController.cs");
        Assert.Contains("[HttpPut(Types + \"/{id:int}\")]", types);
        Assert.Contains("name = @name AND pk_event_type_id <> @id", types);
        // DEEP-MTG-YTH-12: delete is conditional on the status that was checked
        Assert.Contains("DELETE FROM youth_participants WHERE pk_participant_id = @id AND status = @from", Source("Services/YouthService.cs"));
        // DEEP-COM-WHL-01: a page with no section cannot be published
        Assert.Contains("Parse(json).Count == 0)", Source("Services/WebsitePageService.cs"));
        Assert.Empty(WebsitePageService.Parse("[]"));
        Assert.Empty(WebsitePageService.Parse(null));
        Assert.Single(WebsitePageService.Parse("[{\"id\":\"a\",\"type\":\"richtext\",\"html\":\"<p>x</p>\"}]"));
        // DEEP-DST-DCG-04: same district committee group name twice in a year
        Assert.Contains("FROM district_committee_group WHERE fk_district_id=@DistrictId AND fk_year_id=@YearId AND isdeleted=0 AND group_name=@Name", Source("Controllers/DistrictModulesController.cs"));
        // DEEP-DST-CGL-03: district set goals have a ceiling
        Assert.Contains("g.GoalValue > MaxGoalValue", Source("Controllers/GoalFlowController.cs"));
        Assert.Equal(999_999_999m, RotaryApi.Controllers.GoalFlowController.MaxGoalValue);
        // DEEP-DST-CIT-05: same award category name twice in a year, on create and on rename
        var awards = Source("Controllers/DistrictModulesController.cs");
        Assert.Contains("CitationCategoryNameTakenAsync(conn, districtId, dto.YearId, dto.CategoryName, 0)", awards);
        Assert.Contains("CitationCategoryNameTakenAsync(conn, districtId, y, dto.CategoryName, id)", awards);
        // DEEP-MTG-DUT-05 (round1's fix): add and edit share the date window
        Assert.Contains("!DutyDateOk(dto.MeetingDate, DateTime.UtcNow)", Source("Services/SpeakerService.cs"));
        // monthly report preview: a month with no report answers 404, not 500
        Assert.Contains("return NotFound(new { message = \"There is no report for this month yet.\" });", Source("Controllers/ClubMonthlyReportController.cs"));
        // DEEP-MTG-CMR-02: the report's attendance figure prefers recorded attendance
        Assert.Contains("AttendanceStandingService.ClubPercentAsync(connection, clubId, yearId, month)", Source("Services/ClubMonthlyReportService.cs"));
        // DEEP-DST-DCG-16: a rename without a year is judged by the group's own year only
        Assert.Contains("?? (dto.YearId > 0 ? await _guard.DistrictYearAsync(User, districtId, dto.YearId) : null);", Source("Controllers/DistrictModulesController.cs"));
        // DEEP-COM-IMG-04: delete of a file in use answers 409 unless forced
        Assert.Contains("if (!force && await _pages.MediaUsedByAsync(Owner(scope)!, ownerId, id) is { Count: > 0 } pages)", Source("Controllers/WebsitePagesController.cs"));
        // DEEP-MTG-DUT-12: the update cannot reach another club's duty
        Assert.Contains("WHERE pk_duty_id = @existing AND fk_club_id = @clubId", Source("Services/SpeakerService.cs"));
    }
}
