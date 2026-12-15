using System.Runtime.CompilerServices;
using Xunit;

namespace RotaryApi.Tests;

/// <summary>14 Dec, "every RIZones feature works with no error" (docs/plans/2026-12-14-rizones-zero-errors.md):
/// API fixes found by the local full-cycle runs.</summary>
public class RizonesZeroErrorsFixTests
{
    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    // A login announcement with no text showed an empty box at sign-in: create and edit both refuse it.
    [Fact]
    public void Login_announcement_text_is_required_on_create_and_edit()
    {
        var src = Source("Controllers/LoginAnnouncementController.cs");
        Assert.Equal(2, src.Split("if (string.IsNullOrWhiteSpace(dto.Content)) return BadRequest(").Length - 1);
    }

    // Re-creating (or renaming to) the name of a deleted zone hit the unique key and answered 500.
    [Fact]
    public void Zone_name_of_a_deleted_zone_is_a_409_not_a_500()
    {
        var src = Source("Services/ZoneService.cs");
        Assert.Equal(2, src.Split("when (ex.ErrorCode == MySqlConnector.MySqlErrorCode.DuplicateKeyEntry)").Length - 1);
        Assert.Contains("catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)", Source("Controllers/ZonesController.cs"));
    }

    // Same for a club Rotary ID held by a deleted club: create and edit both check it before writing.
    [Fact]
    public void Club_rotary_id_of_a_deleted_club_is_refused_before_the_write()
    {
        var src = Source("Services/ClubService.cs");
        Assert.Contains("ClubRotaryId = @R AND isdeleted = 1 AND pk_club_id <> @Id", src);
        Assert.Equal(2, src.Split("if (await DeletedClubUsesRotaryIdAsync(connection, dto.ClubRotaryId, ").Length - 1);
    }

    // OCV document types and TRF funds read a "roleName" claim ROW's token never carries: everyone got 403.
    [Theory]
    [InlineData("Controllers/OcvGovController.cs")]
    [InlineData("Controllers/TrfContributionsController.cs")]
    public void Ocv_and_trf_settings_use_the_shared_super_admin_check(string file)
    {
        var src = Source(file);
        Assert.DoesNotContain("\"roleName\"", src);
        Assert.Equal(3, src.Split("if (!UserPermissionHelper.IsSuperAdmin(User))").Length - 1);
    }

    // A club dues rejection with no reason was accepted by the API on both paths (only the page checked).
    [Theory]
    [InlineData("Controllers/ClubDuesController.cs")]
    [InlineData("Controllers/PublicClubDuesApprovalController.cs")]
    public void Club_dues_rejection_needs_a_reason(string file) =>
        Assert.Contains("if (!dto.IsApproved && string.IsNullOrWhiteSpace(dto.RejectionReason))", Source(file));

    [Fact]
    public void Cmr_email_settings_refuse_a_bad_cc_address() =>
        Assert.Contains("is not an email address.", Source("Controllers/DistrictCmrEmailSettingsController.cs"));

    [Fact]
    public void District_governor_create_needs_district_and_year() =>
        Assert.Contains("if (dto.DistrictId <= 0 || dto.YearId <= 0) return BadRequest(", Source("Controllers/DistrictGovernorController.cs"));

    // Make admin already gave the role when the email failed; a 400 read as "nothing happened".
    [Fact]
    public void Make_admin_email_failure_still_reports_the_role_given()
    {
        var src = Source("Controllers/ClubLeadershipController.cs");
        Assert.DoesNotContain("\"Email send failed.\"", src);
        Assert.Contains("emailSent = false", src);
    }

    // Live QA 14 Dec: the CMR Word export is a POST that only builds a file; the middleware called it a write, so a
    // District Admin who reads the club got 403. Only that exact path is treated as a read.
    [Fact]
    public void Cmr_word_export_post_is_a_read_for_the_scope_guard()
    {
        var src = Source("Services/ScopeWriteGuardMiddleware.cs");
        Assert.Contains("@\"^/api/clubs/\\d+/monthly-reports/word-v2/\\d+/\\d+$\"", src);
        Assert.Contains("&& !ReadOnlyPost.IsMatch(path);", src);
    }
}
