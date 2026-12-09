using System.ComponentModel.DataAnnotations;
using RotaryApi.Controllers;
using RotaryApi.DTOs;

namespace RotaryApi.Tests;

/// <summary>7 Dec: after the 5 Dec pen test, the write DTOs check required fields, column lengths, number ranges,
/// emails and link schemes on the server ([ApiController] answers 400), not only in the web and app forms.</summary>
public class ServerValidationTests
{
    private static List<string> Errors(object dto)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);
        return results.Select(r => r.ErrorMessage ?? "").ToList();
    }

    private static bool Valid(object dto) => Errors(dto).Count == 0;

    [Theory]
    [InlineData(null, true)]
    [InlineData("", true)]
    [InlineData("www.rotary.org/club", true)]
    [InlineData("https://facebook.com/club", true)]
    [InlineData("mailto:club@x.org", true)]
    [InlineData("/about", true)]
    [InlineData("javascript:alert(1)", false)]
    [InlineData("  JavaScript:alert(1)", false)]
    [InlineData("java\tscript:alert(1)", false)]
    [InlineData("data:text/html,<script>", false)]
    public void Links_refuse_script_schemes(string? link, bool ok) =>
        Assert.Equal(ok, new SafeLinkAttribute().IsValid(link));

    [Theory]
    [InlineData(null, true)]
    [InlineData("", true)]
    [InlineData("a@b.org", true)]
    [InlineData("not-an-email", false)]
    [InlineData("x@example", false)]
    [InlineData("x@example.", false)]
    [InlineData("x@.org", false)]
    [InlineData("a b@c.org", false)]
    [InlineData("a@b@c.org", false)]
    [InlineData(" first.last@mail.example.co.in ", true)]
    public void Optional_email_allows_blank_but_not_junk(string? email, bool ok) =>
        Assert.Equal(ok, new OptionalEmailAttribute().IsValid(email));

    public static TheoryData<object> EmptyBodies => new()
    {
        new CreatePotentialMemberDto(), new CreateDesignationDto(), new CreateClubBannerDto(), new CreateClubAdvertisementDto(),
        new CreateClubSocialLinkDto(), new CreateClubMenuDto(), new CreateClubSubMenuDto(), new CreateSubGroupDto(),
        new CreateZoneDto(), new CreateMassEmailDto(), new CreateProjectDto(), new CreateTrfFundDto(),
        new CreateTrfContributionDto(), new CreateFundingDto(), new CreateWeblinkDto(), new CreateMemberDto(),
        new UpdateMemberDto(), new CreateBoardDirectorDto(), new CreateEventRegistrationDto(), new CreateEventDesignationDto(),
        new CreateEventTshirtSizeDto(), new CreateEventFoodPreferenceDto(), new DistrictBannerDto(), new DistrictSocialLinkDto(),
        new DistrictMenuDto(), new DistrictProjectDto(), new DistrictEventDto(), new DistrictCommitteeGroupDto(),
    };

    [Theory]
    [MemberData(nameof(EmptyBodies))]
    public void An_empty_body_is_refused(object dto) => Assert.False(Valid(dto));

    [Fact]
    public void Complete_records_are_accepted()
    {
        Assert.True(Valid(new CreatePotentialMemberDto { Name = "Asha", Email = "", MobileNumber = "9820000000" }));
        Assert.True(Valid(new CreateClubSocialLinkDto { Platform = "Facebook", LinkUrl = "https://facebook.com/club" }));
        Assert.True(Valid(new CreateMassEmailDto { FromName = "Club", Subject = "Meeting", ReplyEmail = "" }));
        Assert.True(Valid(new CreateProjectDto { Title = "Blood drive", ProjectCost = 0, AttendancePercentage = 100 }));
        Assert.True(Valid(new CreateBoardDirectorDto { MemberId = 5, DesignationId = 1, YearId = 3 }));
        Assert.True(Valid(new CreateMemberDto { MemberName = "Ravi", EmailId = "ravi@x.org", Website = "ravi.in" }));
        Assert.True(Valid(new DistrictContactDetailDto { Email = "", Phone = "" }));
    }

    [Fact]
    public void Values_past_their_column_are_refused()
    {
        Assert.False(Valid(new CreateProjectDto { Title = new string('t', 51) }));
        Assert.False(Valid(new CreateZoneDto { ZoneName = new string('z', 101) }));
        Assert.False(Valid(new CreateMemberDto { MemberName = "Ravi", PrimaryMobileNumber = new string('9', 21) }));
    }

    [Fact]
    public void Negative_numbers_and_bad_percentages_are_refused()
    {
        Assert.False(Valid(new CreateProjectDto { Title = "Drive", ProjectCost = -1 }));
        Assert.False(Valid(new CreateProjectDto { Title = "Drive", ManHours = -5 }));
        Assert.False(Valid(new CreateProjectDto { Title = "Drive", AttendancePercentage = 101 }));
        Assert.False(Valid(new CreateEventRegistrationDto { RegistrationName = "Delegate", Amount = -10 }));
    }

    // Batch 2 (7 Dec): goal messages, credits, citation / Disha, Super Admin modules, themes, districts, clubs.
    public static TheoryData<object> EmptyBodiesBatch2 => new()
    {
        new PostGoalCommentRequest(), new PostGoalDirectMessageRequest(), new PostGoalGroupMessageRequest(), new ManualDeductDto(),
        new DistrictModulesController.CitationCategoryDto(), new DistrictModulesController.CitationManualCriteriaDto(),
        new DishaAwardsController.CategoryDto(), new CreateModuleCategoryDto(), new CreateModuleDto { ModuleLevel = "" },
        new CreateThemeDto(), new CreateDistrictDto(), new CreateClubDto(), new UpdateClubDto(),
        new CreateAreaOfFocusDto(), new CreateWebsiteDataModuleDto(),
    };

    [Theory]
    [MemberData(nameof(EmptyBodiesBatch2))]
    public void An_empty_body_is_refused_batch2(object dto) => Assert.False(Valid(dto));

    [Fact]
    public void Complete_records_are_accepted_batch2()
    {
        Assert.True(Valid(new PostGoalCommentRequest { CommentText = "Target looks right" }));
        Assert.True(Valid(new ManualDeductDto { Count = 3, Reason = "Refund correction" }));
        Assert.True(Valid(new DistrictModulesController.CitationCategoryDto { CategoryName = "Membership" }));
        Assert.True(Valid(new CreateModuleDto { ModuleName = "Events", ModuleKey = "events", ModuleLevel = "club" }));
        Assert.True(Valid(new CreateDistrictDto { DistrictNumber = "3141", DefaultCurrency = "INR" }));
        // ClubRotaryId stays optional: saved clubs have none.
        Assert.True(Valid(new UpdateClubDto { ClubName = "Thane City View", ClubWebsite = "www.club.org", Latitude = 19.2m, Longitude = 72.9m }));
    }

    [Fact]
    public void Bad_values_are_refused_batch2()
    {
        Assert.False(Valid(new PostGoalDirectMessageRequest { CommentText = new string('m', 4001) }));
        Assert.False(Valid(new ManualDeductDto { Count = 0, Reason = "x" }));
        Assert.False(Valid(new CreateModuleDto { ModuleName = "Events", ModuleKey = "events", ModuleLevel = "Member" }));
        Assert.False(Valid(new CreateDistrictDto { DistrictNumber = "3141", DefaultCurrency = "RUPEES" }));
        Assert.False(Valid(new CreateClubDto { ClubName = "X", Latitude = 91 }));
        Assert.False(Valid(new CreateClubDto { ClubName = "X", ClubWebsite = "javascript:alert(1)" }));
        Assert.False(Valid(new GoalFlowController.DishaQuestionDto { QuestionText = new string('q', 501) }));
        Assert.False(Valid(new CreateAreaOfFocusDto { Name = new string('f', 201) }));
        Assert.True(Valid(new CreateWebsiteDataModuleDto { ModuleName = "Gallery", ModuleKey = "gallery" }));
        Assert.False(Valid(new GoalFlowController.DishaAnswerDto { AnswerValue = new string('a', 2001) }));
    }

    [Fact]
    public void Bad_emails_and_script_links_are_refused()
    {
        Assert.False(Valid(new CreatePotentialMemberDto { Name = "Asha", Email = "asha" }));
        Assert.False(Valid(new SaveContactDto { Name = "Asha", Email = "x@example" }));
        Assert.True(Valid(new SaveContactDto { Name = "Asha", Email = "" }));
        Assert.False(Valid(new CreateMemberDto { MemberName = "Ravi", Facebook = "javascript:alert(1)" }));
        Assert.False(Valid(new DistrictSocialLinkDto { Platform = "X", LinkUrl = "javascript:alert(1)" }));
    }
}
