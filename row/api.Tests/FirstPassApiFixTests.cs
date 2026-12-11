using System.Runtime.CompilerServices;
using System.Text.Json;
using Xunit;
using RotaryApi.Controllers;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>11 Dec, first-pass list plus the security and scale reports, Medium and Low (qa/fix/firstpass-api.md).</summary>
public class FirstPassApiFixTests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    // ── SEC-S-008 / BUG-139: the duplicate check names the holder only to someone who manages the holder's club ──
    [Fact]
    public void Duplicate_message_hides_the_holder_from_a_caller_who_does_not_manage_them()
    {
        var hidden = MembersController.DuplicateMessage("email", "QA Member Two", "QA Club B", callerManagesHolder: false);
        Assert.DoesNotContain("QA Member Two", hidden);
        Assert.DoesNotContain("QA Club B", hidden);
        Assert.Equal("This email is already in use. Please use a different email.", hidden);

        Assert.Equal("This mobile number is already used by QA Member Two in QA Club B. Please use a different mobile number.",
            MembersController.DuplicateMessage("mobile number", "QA Member Two", "QA Club B", callerManagesHolder: true));
    }

    // ── SEC-S-006 / BUG-029: a self edit cannot change Rotary ID, donor level, youth flag or joining date ──
    [Fact]
    public void Self_edit_keeps_the_identity_fields_as_stored()
    {
        var joined = new DateTime(2019, 7, 1);
        var existing = new MemberDetailDto { RotaryId = "1234567", DonorRecognition = "PHF", IsYouth = false, JoinedDate = joined };
        var dto = new UpdateMemberDto
        {
            MemberName = "New Name", RotaryId = "9999999", DonorRecognition = "QA-TEST", IsYouth = true, JoinedDate = new DateTime(1990, 1, 1),
        };
        MembersController.LockSelfIdentityFields(dto, existing);
        Assert.Equal("1234567", dto.RotaryId);
        Assert.Equal("PHF", dto.DonorRecognition);
        Assert.False(dto.IsYouth);
        Assert.Equal(joined, dto.JoinedDate);
        Assert.Equal("New Name", dto.MemberName); // everything else is the member's to edit

        // applied to every self edit that is not a Super Admin's, web and app alike
        Assert.Contains("if (isSelf && !isSA) LockSelfIdentityFields(dto, existing);", Source("Controllers/MembersController.cs"));
    }

    // ── API-SELF-001 / BUG-028: a settings flag that is not sent stays as it was ──
    [Fact]
    public void Settings_flags_that_are_not_sent_are_not_switched_off()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        var privacy = JsonSerializer.Deserialize<UpdateMobileMemberPrivacyDto>("{\"showPhoneInMyClub\":false}", options)!;
        Assert.False(privacy.ShowPhoneInMyClub);
        Assert.Null(privacy.ShowPhoneInAllClubs);
        Assert.Null(privacy.ShowEmailInMyClub);
        Assert.Null(privacy.ShowEmailInAllClubs);
        var notify = JsonSerializer.Deserialize<UpdateMobileMemberNotificationsDto>("{\"notifyDocuments\":true}", options)!;
        Assert.True(notify.NotifyDocuments);
        Assert.Null(notify.NotifyAnnouncements);

        var sql = Source("Controllers/MobileMemberSettingsController.cs");
        foreach (var flag in new[] { "ShowPhoneInMyClub", "ShowPhoneInAllClubs", "ShowEmailInMyClub", "ShowEmailInAllClubs",
                                     "NotifyUpcomingEvents", "NotifyAnnouncements", "NotifyNewsletters", "NotifyDocuments" })
            Assert.Contains($"COALESCE(@{flag}, {flag})", sql);
    }

    // ── SEC-S-011: runtime / driver exception text never reaches the client ──
    [Fact]
    public void Only_messages_written_by_the_api_are_shown()
    {
        Exception fromRuntime;
        try { _ = Array.Empty<int>().First(); throw new Xunit.Sdk.XunitException("unreachable"); }
        catch (InvalidOperationException ex) { fromRuntime = ex; }
        Assert.False(SafeErrors.IsOurMessage(fromRuntime)); // "Sequence contains no elements"

        // the rule is "thrown from the API's own assembly": this test assembly is not it either
        Exception fromElsewhere;
        try { throw new InvalidOperationException("x"); } catch (InvalidOperationException ex) { fromElsewhere = ex; }
        Assert.False(SafeErrors.IsOurMessage(fromElsewhere));
        // a business rule thrown by a service keeps its 400 and its words
        var rule = typeof(BoardDirectorService).GetMethod("ValidateExactlyOneOfMemberOrNonMember",
            System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!;
        var thrown = Assert.Throws<System.Reflection.TargetInvocationException>(() => rule.Invoke(null, new object?[] { null, null }));
        Assert.IsType<InvalidOperationException>(thrown.InnerException);
        Assert.True(SafeErrors.IsOurMessage(thrown.InnerException!));

        Assert.Contains("SafeErrors.IsOurMessage(ex)", Source("Program.cs"));
    }

    // ── SEC-S-013: setting a password closes the member's other open reset links ──
    [Fact]
    public void Reset_and_change_password_close_open_reset_links()
    {
        Assert.Contains("IsUsed = 1", AuthService.CloseOpenResetLinksSql);
        Assert.Contains("fk_member_master_profile_id = @Id AND IsUsed = 0", AuthService.CloseOpenResetLinksSql);
        var src = Source("Services/AuthService.cs");
        Assert.Equal(2, src.Split("await CloseOpenResetLinksAsync(connection, memberId);").Length - 1);
    }

    // ── SEC-S-017: CORS takes own hosts over https only ──
    [Fact]
    public void Cors_refuses_plain_http_origins_of_own_hosts()
    {
        var src = Source("Program.cs");
        Assert.Contains("u.Scheme != \"https\" && !(u.Scheme == \"http\" && u.IsLoopback)", src);
        Assert.DoesNotContain("u.Scheme != \"https\" && u.Scheme != \"http\"", src);
    }

    // ── SEC-S-010 / PERF-024: uploads are no longer held whole in memory ──
    [Fact]
    public void Uploads_are_spooled_to_disk_not_memory() =>
        Assert.DoesNotContain("o.MemoryBufferThreshold", Source("Program.cs"));

    // ── PERF-007: district e-governance attendance, same figures from one query ──
    [Fact]
    public void Average_attendance_is_the_mean_of_meeting_percentages()
    {
        Assert.Equal(0m, DistrictAdminDashboardService.AverageAttendancePercent(Array.Empty<(int, int)>()));
        Assert.Equal(0m, DistrictAdminDashboardService.AverageAttendancePercent(new[] { (0, 5) })); // club with no members
        Assert.Equal(62.5m, DistrictAdminDashboardService.AverageAttendancePercent(new[] { (20, 10), (20, 15), (0, 3) }));
        Assert.Equal(33.3m, DistrictAdminDashboardService.AverageAttendancePercent(new[] { (3, 1) }));
        Assert.DoesNotContain("max 100 clubs/district", Source("Services/DistrictAdminDashboardService.cs"));
    }

    // ── PERF-005: the scope check never holds one connection while opening a second ──
    [Fact]
    public void Scope_read_check_releases_its_connection_before_the_manager_check()
    {
        var src = Source("Services/ScopeWriteGuardMiddleware.cs");
        var core = src[src.IndexOf("private static async Task<bool> ReadAllowedCoreAsync", StringComparison.Ordinal)..];
        core = core[..core.IndexOf("private static async Task<bool> ClosedBySubscriptionAsync", StringComparison.Ordinal)];
        var usingEnd = core.IndexOf("        }\n", core.IndexOf("await using (var conn", StringComparison.Ordinal), StringComparison.Ordinal);
        if (usingEnd < 0) usingEnd = core.IndexOf("        }\r\n", core.IndexOf("await using (var conn", StringComparison.Ordinal), StringComparison.Ordinal);
        Assert.True(usingEnd > 0);
        Assert.DoesNotContain("AllowedAsync(", core[core.IndexOf("await using (var conn", StringComparison.Ordinal)..usingEnd]);
    }

    // ── AUTHZ-1643 / BUG-141: Rotary.org not answering is a 502 with a plain message, not a server error ──
    [Fact]
    public void Rotary_ping_failure_is_not_a_500() =>
        Assert.DoesNotContain("StatusCode(500", Source("Controllers/RotaryOrgSyncController.cs")
            [Source("Controllers/RotaryOrgSyncController.cs").IndexOf("[HttpGet(\"ping\")]", StringComparison.Ordinal)..]
            .Split("[Http")[1]);

    // ── change-password checks the current password, so it carries the sign-in guess limit ──
    [Fact]
    public void Change_password_is_rate_limited()
    {
        var limited = typeof(AuthController).GetMethod("ChangePassword")!
            .GetCustomAttributes(typeof(Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute), false)
            .Cast<Microsoft.AspNetCore.RateLimiting.EnableRateLimitingAttribute>().Single();
        Assert.Equal("auth", limited.PolicyName);
    }

    // ── PERF-007: club dashboard member growth, nine months from one query ──
    [Fact]
    public void Member_growth_buckets_joins_by_month_from_the_year_start()
    {
        var start = new DateTime(2026, 7, 1);
        var points = ClubAdminDashboardService.MemberGrowthPoints(start, new (DateTime, string?, long)[]
        {
            (new DateTime(2026, 7, 1), "Male", 0),        // first day counts in July
            (new DateTime(2026, 7, 31), "female", 1),     // honorary is counted beside gender
            (new DateTime(2026, 8, 1), "Female", 0),      // next month starts a new point
            (new DateTime(2027, 3, 31), null, 0),         // last month, gender not set
            (new DateTime(2027, 4, 1), "Male", 0),        // outside the nine months
            (new DateTime(2026, 6, 30), "Male", 0),       // before the year
        });
        Assert.Equal(9, points.Count);
        Assert.Equal("Jul 2026", points[0].Month);
        Assert.Equal("Mar 2027", points[8].Month);
        Assert.Equal((1, 1, 1), (points[0].Male, points[0].Female, points[0].Honorary));
        Assert.Equal((0, 1, 0), (points[1].Male, points[1].Female, points[1].Honorary));
        Assert.Equal((0, 0, 0), (points[8].Male, points[8].Female, points[8].Honorary));
        Assert.Equal(1, points.Sum(p => p.Male));
    }

    // ── BUG-143: every API answer carries Permissions-Policy, whatever the server's web.config holds ──
    [Fact]
    public void Api_sets_permissions_policy_in_code() =>
        Assert.Contains("headers[\"Permissions-Policy\"] = \"camera=(), microphone=(), geolocation=()\";", Source("Program.cs"));

    // ── PERF-007: AG dashboard month series, the same [month start, next month start) buckets as the SQL it replaces ──
    [Theory]
    [InlineData("2026-07-01", 0)]
    [InlineData("2026-07-31 23:59:59", 0)]
    [InlineData("2026-08-01", 1)]
    [InlineData("2027-06-30 23:59:59", 11)]
    [InlineData("2027-07-01", -1)]
    [InlineData("2026-06-30 23:59:59", -1)]
    public void Month_index_follows_the_year_start(string date, int expected) =>
        Assert.Equal(expected, AgDashboardService.MonthIndex(new DateTime(2026, 7, 1), DateTime.Parse(date, System.Globalization.CultureInfo.InvariantCulture)));

    // ── SEC-S-019: JSON answers carry default-src 'none'; pages, files and uploads keep their own policy ──
    [Theory]
    [InlineData("application/json; charset=utf-8", ApiHeaders.DefaultCsp, ApiHeaders.JsonCsp)]
    [InlineData("application/json", ApiHeaders.DefaultCsp, ApiHeaders.JsonCsp)]
    [InlineData("text/html", ApiHeaders.DefaultCsp, ApiHeaders.DefaultCsp)]
    [InlineData("application/pdf", ApiHeaders.DefaultCsp, ApiHeaders.DefaultCsp)]
    [InlineData(null, ApiHeaders.DefaultCsp, ApiHeaders.DefaultCsp)]
    [InlineData("application/json", "default-src 'none'; sandbox", "default-src 'none'; sandbox")]
    public void Json_answers_get_the_locked_csp(string? contentType, string current, string expected) =>
        Assert.Equal(expected, ApiHeaders.CspFor(contentType, current));

    // ── PERF-007: district directory reads board and members of all clubs in two queries ──
    [Fact]
    public void District_directory_has_no_query_inside_the_club_loop()
    {
        var src = Source("Controllers/DistrictDirectoryController.cs");
        var loop = src[src.IndexOf("foreach (var club in clubs)", StringComparison.Ordinal)..];
        loop = loop[..loop.IndexOf("clubResult.Add(", StringComparison.Ordinal)];
        Assert.DoesNotContain("conn.Query", loop);
        Assert.Contains("Remove(\"__clubId\")", src); // the split key never reaches the answer
    }

    // ── BUG-142: the API does not name its own server ──
    [Fact]
    public void Kestrel_server_header_is_off() => Assert.Contains("o.AddServerHeader = false;", Source("Program.cs"));
}
