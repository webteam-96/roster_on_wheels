using System.ComponentModel.DataAnnotations;
using System.Runtime.CompilerServices;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Http;
using Xunit;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>11 Dec, QA round 1: server-side rules for money, counts, phones, district award points, uploads,
/// stale sign-in tokens and the smaller duplicate / range checks (qa/fix/round1-api.md).</summary>
public class Round1ApiFixTests
{
    private static List<string> Errors(object dto)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);
        return results.Select(r => r.ErrorMessage ?? "").ToList();
    }

    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    private static readonly Dictionary<string, decimal> NoOptions = new();

    // ── shared value rules ──
    [Theory]
    [InlineData("-50", true, false)]
    [InlineData("0", true, true)]
    [InlineData("0", false, false)]
    [InlineData("25.50", true, true)]
    [InlineData("999999999.99", true, true)]
    [InlineData("1000000000", true, false)]
    public void Money_refuses_negative_and_absurd_amounts(string amount, bool zeroAllowed, bool ok) =>
        Assert.Equal(ok, ValueRules.Money(decimal.Parse(amount, System.Globalization.CultureInfo.InvariantCulture), "Amount", zeroAllowed) == null);

    [Theory]
    [InlineData(-1, false)] [InlineData(0, true)] [InlineData(10_000_000, true)] [InlineData(10_000_001, false)]
    public void Count_stays_in_range(long n, bool ok) => Assert.Equal(ok, ValueRules.Count(n, "Sort order") == null);

    [Theory]
    [InlineData(null, true)] [InlineData("", true)] [InlineData("+91 98200 12345", true)] [InlineData("(022) 2412-3456", true)]
    [InlineData("abcdefgh", false)] [InlineData("12345", false)] [InlineData("1234567890123456", false)] [InlineData("98200<script>", false)]
    public void Phone_is_digits_with_separators(string? value, bool ok) => Assert.Equal(ok, new PhoneTextAttribute().IsValid(value));

    // ── DTO rules ([ApiController] answers 400) ──
    [Fact]
    public void Dues_fees_rates_and_amounts_refuse_negatives()
    {
        Assert.NotEmpty(Errors(new CreateMembershipDuesDto { Purpose = "Dues", DefaultAnnualAmount = -1 }));
        Assert.NotEmpty(Errors(new CreateMembershipDuesDto { Purpose = " " }));
        Assert.NotEmpty(Errors(new UpdateMemberFeeDto { AnnualAmount = -5 }));
        Assert.NotEmpty(Errors(new UpdateClubDuesRateDto { PerMemberRate = -1 }));
        Assert.NotEmpty(Errors(new UpdateOcvDocumentDto { Amount = -50 }));
        Assert.NotEmpty(Errors(new GoalEntrySaveDto { NumericValue = 99_999_999_999_999m })); // negatives: GoalSettingService (MoneyApiFixTests)
        Assert.NotEmpty(Errors(new SaveGrantLightDto { ReportDate = new DateTime(1800, 1, 1) }));
        Assert.Empty(Errors(new SaveGrantLightDto { ReportDate = new DateTime(2026, 12, 1), GrantAmount = 10 }));
    }

    [Fact]
    public void Payment_link_needs_a_title_and_a_registration_type()
    {
        Assert.Contains("Title is required.", Errors(new CreateFullEventPaymentLinkDto { Title = " " }));
        Assert.Contains("Add at least one registration type.", Errors(new CreateFullEventPaymentLinkDto { Title = "Gala" }));
    }

    [Fact]
    public void Advert_link_board_mobile_district_number_and_sort_order_are_checked()
    {
        Assert.NotEmpty(Errors(new CreateBoardDirectorDto { NonMemberName = "A", NonMemberMobile = "abcdefgh" }));
        Assert.NotEmpty(Errors(new CreateDistrictDto { DistrictNumber = "QA_TEST_9901" }));
        Assert.DoesNotContain(Errors(new CreateDistrictDto { DistrictNumber = "5656" }), e => e.Contains("digits"));
        Assert.NotEmpty(Errors(new CreateAreaOfFocusDto { SortOrder = -3 }));
        Assert.NotEmpty(Errors(new CreateModuleCategoryDto { SortOrder = -3 }));
    }

    [Fact]
    public void Over_long_value_message_is_in_plain_words()
    {
        Assert.Equal("Member name must be at most 200 characters.",
            SafeErrors.Plain("The field MemberName must be a string or array type with a maximum length of '200'."));
        Assert.Equal("Title must be at most 50 characters.", SafeErrors.Plain("The field Title must be a string with a maximum length of 50."));
        Assert.Equal("Title is required.", SafeErrors.Plain("Title is required."));
    }

    // ── district awards (citation): points are worked out on the server ──
    [Fact]
    public void Citation_number_item_is_points_times_count_capped_at_the_range()
    {
        Assert.Equal((30m, 0m), CitationRules.Score("number", 10, false, 0, 0, 0, NoOptions, "3", out var e1));
        Assert.Null(e1);
        // bonus item with range 2..5: capped at 5 x 10, bonus once the lower value is reached
        Assert.Equal((50m, 7m), CitationRules.Score("number", 10, true, 7, 2, 5, NoOptions, "9", out _));
        Assert.Equal((10m, 0m), CitationRules.Score("number", 10, true, 7, 2, 5, NoOptions, "1", out _));
    }

    [Theory]
    [InlineData("-4")] [InlineData("abc")] [InlineData("100001")]
    public void Citation_number_item_refuses_bad_answers(string answer)
    {
        CitationRules.Score("number", 10, false, 0, 0, 0, NoOptions, answer, out var error);
        Assert.NotNull(error);
    }

    [Fact]
    public void Citation_yes_no_and_options_use_the_items_own_points()
    {
        Assert.Equal((25m, 0m), CitationRules.Score("yesno", 25, false, 0, 0, 0, NoOptions, "Yes", out _));
        Assert.Equal((0m, 0m), CitationRules.Score("yesno", 25, false, 0, 0, 0, NoOptions, "No", out _));
        var options = new Dictionary<string, decimal> { ["7"] = 15 };
        Assert.Equal((15m, 0m), CitationRules.Score("choose_one", 0, false, 0, 0, 0, options, "7", out _));
        CitationRules.Score("choose_one", 0, false, 0, 0, 0, options, "8", out var error);
        Assert.NotNull(error);
    }

    [Fact]
    public void Citation_setup_refuses_negative_points_and_a_reversed_bonus_range()
    {
        Assert.Null(CitationRules.Setup(10, 5, 2, 5));
        Assert.NotNull(CitationRules.Setup(-10, 0, 0, 0));
        Assert.NotNull(CitationRules.Setup(10, 5, 9, 3));
        Assert.True(CitationRules.KnownAnswerType("Yes/No"));
        Assert.False(CitationRules.KnownAnswerType("matrix"));
    }

    [Fact]
    public void Citation_save_ignores_points_sent_by_the_client_and_checks_the_district()
    {
        var src = Source("Controllers/DistrictModulesController.cs");
        Assert.Contains("CitationRules.Score(", src);
        Assert.Contains("This item is already an Auto question in this category.", src);
    }

    // ── credits, wallet ──
    [Fact]
    public void Credit_pack_needs_a_positive_count_and_a_live_expiry()
    {
        var now = new DateTime(2026, 12, 11, 10, 0, 0, DateTimeKind.Utc);
        Assert.Null(CreditManagementService.CreditPackError(100, now.AddDays(30), now));
        Assert.NotNull(CreditManagementService.CreditPackError(0, now.AddDays(30), now));
        Assert.NotNull(CreditManagementService.CreditPackError(-5, now.AddDays(30), now));
        Assert.NotNull(CreditManagementService.CreditPackError(100_000_000, now.AddDays(30), now));
        Assert.NotNull(CreditManagementService.CreditPackError(100, now.AddDays(-30), now));
    }

    [Fact]
    public void Wallet_top_up_has_no_maximum_only_the_storage_limit_and_the_total_skips_deleted_packs()
    {
        // As RIZones: no largest top-up. Only what the columns hold is refused (no 500 on a huge amount).
        Assert.False(WalletService.TooLargeToStore(100_000.01m, 0.3m));
        Assert.False(WalletService.TooLargeToStore(5_000_000m, 0.3m));
        Assert.True(WalletService.TooLargeToStore(ValueRules.MaxMoney + 0.01m, 1m));
        Assert.True(WalletService.TooLargeToStore(700_000_000m, 0.3m));   // credit count would not fit INT
        Assert.True(WalletService.TooLargeToStore(99999999999999999999m, 0.3m));
        Assert.DoesNotContain("largest single top-up", Source("Services/WalletService.cs"));
        Assert.Contains("WHERE COALESCE(cc.isdeleted, 0) = 0", Source("Services/WalletReportService.cs"));
    }

    // ── uploads: allow list ──
    private static IFormFile F(string name) => new FormFile(new MemoryStream(Encoding.ASCII.GetBytes("x")), 0, 1, "file", name);

    [Theory]
    [InlineData("x.xht")] [InlineData("x.xhtml")] [InlineData("x.xml")] [InlineData("x.svgz")] [InlineData("x.php")] [InlineData("noextension")]
    public void Upload_refuses_types_off_the_allow_list(string name) => Assert.NotNull(UploadContentFilter.Check(F(name)));

    [Theory]
    [InlineData("a.jpg", true)] [InlineData("a.PDF", true)] [InlineData("a.xht", false)] [InlineData("a.html", false)] [InlineData("a.docx", false)]
    public void Only_pictures_and_pdf_open_in_the_tab(string name, bool opens) => Assert.Equal(opens, UploadContentFilter.OpensInTab(name));

    // ── public sites: rich descriptions are cleaned, plain text is left as typed ──
    [Fact]
    public void Event_and_project_descriptions_lose_script()
    {
        var cleaned = PublicHtml.CleanIfMarkup("<p>qa</p><img src=x onerror=\"alert(1)\"><script>alert(2)</script>")!;
        Assert.DoesNotContain("onerror", cleaned);
        Assert.DoesNotContain("<script", cleaned);
        Assert.Contains("<p>qa</p>", cleaned);
        Assert.Equal("Tom & Jerry, 5 > 3", PublicHtml.CleanIfMarkup("Tom & Jerry, 5 > 3"));
    }

    // ── sign-in tokens end on password change / removed account ──
    [Fact]
    public void Token_from_before_a_password_change_is_stale()
    {
        var issued = new DateTime(2026, 12, 11, 10, 0, 0, DateTimeKind.Utc);
        Assert.False(TokenFreshness.Stale(issued, true, null));
        Assert.False(TokenFreshness.Stale(issued, true, issued));                  // signed in the same second as the change
        Assert.False(TokenFreshness.Stale(issued, true, issued.AddHours(-1)));
        Assert.True(TokenFreshness.Stale(issued, true, issued.AddMinutes(5)));
        Assert.True(TokenFreshness.Stale(issued, false, null));                    // account removed
    }

    [Fact]
    public void Token_issue_time_comes_from_iat_or_from_expiry_minus_lifetime()
    {
        var iat = new DateTimeOffset(2026, 12, 11, 10, 0, 0, TimeSpan.Zero);
        var withIat = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("iat", iat.ToUnixTimeSeconds().ToString()) }));
        Assert.Equal(iat.UtcDateTime, TokenFreshness.IssuedAtUtc(withIat, TimeSpan.FromDays(90)));
        var legacy = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("exp", iat.AddDays(90).ToUnixTimeSeconds().ToString()) }));
        Assert.Equal(iat.UtcDateTime, TokenFreshness.IssuedAtUtc(legacy, TimeSpan.FromDays(90)));
        Assert.Equal("iat", TokenFreshness.IssuedNow().Type);
        Assert.Contains("TokenFreshness.IssuedNow()", Source("Services/AuthService.cs"));
        Assert.Contains("TokenFreshness.IssuedNow()", Source("Services/MobileAuthService.cs"));
        Assert.Contains("TokenFreshness.IssuedNow()", Source("Services/MobileJwtRefreshMiddleware.cs"));
    }

    // ── rules that live in SQL: the guard is present ──
    [Fact]
    public void Guards_in_services_are_present()
    {
        Assert.True(StoryService.WithdrawRule(editor: true) == "1 = 1");
        Assert.Contains("status <> 'Approved'", StoryService.WithdrawRule(editor: false));
        Assert.Contains("MAX(x.isdeleted)", Source("Services/ClubDuesService.cs"));
        Assert.Contains("This member already has a paid entry for this registration type.", Source("Services/EventPaymentLinkService.cs"));
        Assert.Contains("Choose a valid Rotary year.", Source("Services/AdminYearGuard.cs"));
        Assert.Contains("This member already holds this office for the selected year.", Source("Services/BoardDirectorService.cs"));
        Assert.Contains("A committee with this name already exists for this year.", Source("Services/SubGroupService.cs"));
        Assert.Contains("Choose a valid project type.", Source("Services/ProjectService.cs"));
        Assert.Contains("OR m.RotaryId LIKE CONCAT('%', @Search, '%')", Source("Services/ClubService.cs"));
        Assert.Contains("CheckSubGroupAsync(c, o, d.SubGroupId, tx)", Source("Services/SurveyService.cs"));
        Assert.Contains("!IsSuperAdminOrAdmin() || !await ManagesOwnerAsync(clubId, 0)", Source("Controllers/MembershipDuesController.cs"));
    }
}
