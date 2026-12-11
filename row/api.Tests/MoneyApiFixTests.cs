using System.ComponentModel.DataAnnotations;
using System.Runtime.CompilerServices;
using Xunit;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Tests;

/// <summary>11 Dec, QA money pass (qa/fix/money-api.md): two-decimal amounts, email lists, required purpose,
/// credit pack delete, duplicate payee, invoices in aged balances, auto question edit.</summary>
public class MoneyApiFixTests
{
    private static List<string> Errors(object dto)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);
        return results.Select(r => r.ErrorMessage ?? "").ToList();
    }

    private static string Source(string relative, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "api", relative));

    [Theory]
    [InlineData("12.345", false)] [InlineData("1.005", false)] [InlineData("12.35", true)] [InlineData("12.350", true)] [InlineData("7", true)]
    public void Money_refuses_a_third_decimal(string amount, bool ok) =>
        Assert.Equal(ok, ValueRules.Money(decimal.Parse(amount, System.Globalization.CultureInfo.InvariantCulture), "Amount") == null);

    [Fact]
    public void Money_dtos_refuse_a_third_decimal()
    {
        Assert.Contains(Errors(new CreateMembershipDuesDto { Purpose = "Dues", DefaultAnnualAmount = 12.345m }), e => e.Contains("two decimal"));
        Assert.NotEmpty(Errors(new CreateClubDuesDto { Purpose = "Dues", DefaultPerMemberRate = 1.005m }));
        Assert.NotEmpty(Errors(new UpdateClubDuesRateDto { PerMemberRate = 1.005m }));
        Assert.NotEmpty(Errors(new CreateEventRegistrationDto { RegistrationName = "Standard", Amount = 25.505m }));
        Assert.NotEmpty(Errors(new CreateEventRegistrationDto { RegistrationName = "Standard", Amount = -1 }));
        Assert.Empty(Errors(new CreateEventRegistrationDto { RegistrationName = "Standard", Amount = 25.50m }));
        Assert.NotEmpty(Errors(new CreateTrfContributionDto { DonorName = "A", FundId = 1, AmountUSD = 10.005m }));
        Assert.NotEmpty(Errors(new CreateTrfContributionDto { DonorName = "A", FundId = 1, AmountUSD = 0 }));
        Assert.NotEmpty(Errors(new UpdateTrfContributionDto { DonorName = "A", FundId = 1, AmountUSD = 999_999_999_999m }));
        Assert.Empty(Errors(new CreateTrfContributionDto { DonorName = "A", FundId = 1, AmountUSD = 10.05m }));
    }

    // Coordinator review, 11 Dec: fields that are not strictly money keep their decimals.
    [Fact]
    public void Goal_figures_keep_their_decimals_and_share_the_district_goal_ceiling()
    {
        Assert.Empty(Errors(new GoalEntrySaveDto { NumericValue = 33.3333m }));   // percentage / decimal goal types
        Assert.Empty(Errors(new GoalEntrySaveDto { NumericValue = RotaryApi.Controllers.GoalFlowController.MaxGoalValue }));
        Assert.NotEmpty(Errors(new GoalEntrySaveDto { NumericValue = RotaryApi.Controllers.GoalFlowController.MaxGoalValue + 1 }));
        Assert.Empty(Errors(new GoalEntrySaveDto { NumericValue = -4 }));         // a computed net change sent back: ignored by the service
        Assert.Contains("A goal figure cannot be negative.", Source("Services/GoalSettingService.cs"));
    }

    [Theory]
    [InlineData("33.333", true, true)] [InlineData("100", true, true)] [InlineData("0", true, false)] [InlineData("100.01", true, false)]
    [InlineData("-5", true, false)] [InlineData("33.333", false, false)] [InlineData("250.50", false, true)] [InlineData("-1", false, false)]
    public void Link_vendor_split_is_a_percentage_or_an_amount(string value, bool isPercentage, bool ok) =>
        Assert.Equal(ok, ValueRules.Split(decimal.Parse(value, System.Globalization.CultureInfo.InvariantCulture), isPercentage) == null);

    [Fact]
    public void Dues_vendor_split_amount_is_not_judged_on_decimals()
    {
        Assert.Empty(Errors(new ClubDuesVendorDto { SplitAmount = 33.333m, SplitPercentage = 33.333m }));
        Assert.NotEmpty(Errors(new ClubDuesVendorDto { SplitAmount = -1 }));
    }

    [Theory]
    [InlineData(null, true)] [InlineData("", true)] [InlineData("a@club.org", true)] [InlineData("a@club.org, b@club.org;c@club.org", true)]
    [InlineData("not-an-email", false)] [InlineData("a@club.org, not-an-email", false)] [InlineData("a@club", false)]
    public void Email_list_takes_only_addresses(string? value, bool ok) => Assert.Equal(ok, new EmailListAttribute().IsValid(value));

    [Fact]
    public void Dues_and_link_forms_refuse_bad_emails_and_empty_purpose()
    {
        Assert.NotEmpty(Errors(new CreateMembershipDuesDto { Purpose = "Dues", EmailCC = "not-an-email" }));
        Assert.Empty(Errors(new CreateMembershipDuesDto { Purpose = "Dues", EmailCC = "a@club.org,b@club.org" }));
        Assert.NotEmpty(Errors(new CreateClubDuesDto { Purpose = "Dues", ApproverEmail = "not-an-email" }));
        Assert.NotEmpty(Errors(new CreateClubDuesDto { Purpose = "Dues", EmailCC = "not-an-email" }));
        Assert.NotEmpty(Errors(new UpdateClubDuesContentDto { EmailCC = "not-an-email" }));
        Assert.Contains(Errors(new CreateClubDuesDto { Purpose = " " }), e => e == "Purpose is required.");
        Assert.Empty(Errors(new CreateClubDuesDto { Purpose = "Dues", ApproverEmail = "dg@district.org" }));
        Assert.NotEmpty(Errors(new CreateEventPaymentLinkDto { Title = "Gala", EmailCc = "not-an-email" }));
    }

    [Fact]
    public void Donation_campaign_refuses_a_third_decimal()
    {
        Assert.Equal("Use at most two decimal places.", DonationRules.ValidateCampaign(new SaveDonationCampaignDto { Title = "Camp", GoalAmount = 10.005m }));
        Assert.Null(DonationRules.ValidateCampaign(new SaveDonationCampaignDto { Title = "Camp", GoalAmount = 10.05m }));
    }

    [Fact]
    public void Expired_credit_pack_can_be_deleted_only_when_unused()
    {
        var now = new DateTime(2026, 12, 11);
        Assert.Null(CreditManagementService.DeleteRefusal(true, new DateTime(2020, 1, 1), 0, now));     // mistyped expiry
        Assert.NotNull(CreditManagementService.DeleteRefusal(true, new DateTime(2020, 1, 1), 3, now));  // history stays
        Assert.NotNull(CreditManagementService.DeleteRefusal(false, new DateTime(2027, 1, 1), 0, now));
        Assert.Null(CreditManagementService.DeleteRefusal(true, new DateTime(2027, 1, 1), 0, now));
    }

    // The three below need a database to run; these pin the rule in the source (same way as Round1ApiFixTests).
    [Fact]
    public void Payee_name_is_unique_in_a_club() =>
        Assert.Contains("A payee with this name already exists.", Source("Services/ClubAccountsService.More.cs"));

    [Fact]
    public void Aged_balances_count_open_manual_invoices()
    {
        var src = Source("Services/ClubAccountsService.More.cs");
        Assert.Contains("FROM dues_invoices i", src);
        Assert.Contains("i.fk_member_fee_id IS NULL AND i.status IN ('open', 'part_paid')", src);
        // and the bucket maths takes an invoice charge like any other
        var r = ClubAccountsTools.BuildAging(new[] { new ClubAccountsTools.Charge(7, "Member One", "Invoice INV-00004", 25m, new DateTime(2026, 12, 31)) }, new DateTime(2026, 12, 11));
        Assert.Equal(25m, r.Totals.NotDue);
        Assert.Equal(25m, r.Totals.Total);
    }

    [Fact]
    public void Auto_question_edit_refuses_an_item_the_category_already_has() =>
        Assert.Contains("AND o.isdeleted = 0 AND o.pk_id <> @Id", Source("Controllers/DistrictModulesController.cs"));
}
