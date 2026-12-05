using System.ComponentModel.DataAnnotations;
using RotaryApi.DTOs;

namespace RotaryApi.Tests;

/// <summary>Live test 5 Dec: POST {} to a club's announcements saved a record with no title and no dates; only the
/// admin form checked them. [ApiController] now answers 400 for these.</summary>
public class AnnouncementValidationTests
{
    private static readonly DateTime Publish = new(2026, 12, 10, 9, 0, 0);

    private static List<string> Errors(object dto)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);
        return results.Select(r => r.ErrorMessage ?? "").ToList();
    }

    private static CreateAnnouncementDto Valid() => new()
    {
        Title = "Meeting moved", Description = "Thursday", PublishDateTime = Publish, ExpiryDateTime = Publish.AddDays(10),
    };

    [Fact]
    public void A_complete_announcement_is_accepted() => Assert.Empty(Errors(Valid()));

    [Fact]
    public void Expiry_equal_to_publish_is_accepted()
    {
        var dto = Valid();
        dto.ExpiryDateTime = dto.PublishDateTime;
        Assert.Empty(Errors(dto));
    }

    [Fact]
    public void An_empty_body_is_refused() => Assert.NotEmpty(Errors(new CreateAnnouncementDto()));

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void A_blank_title_is_refused(string title)
    {
        var dto = Valid();
        dto.Title = title;
        Assert.NotEmpty(Errors(dto));
    }

    [Fact]
    public void A_title_over_50_characters_is_refused()
    {
        var dto = Valid();
        dto.Title = new string('a', 51);
        Assert.NotEmpty(Errors(dto));
    }

    [Fact]
    public void Missing_dates_are_refused()
    {
        var dto = Valid();
        dto.PublishDateTime = default;
        dto.ExpiryDateTime = default;
        var errors = Errors(dto);
        Assert.Contains(errors, e => e.Contains("Publish"));
        Assert.Contains(errors, e => e.Contains("Expiry"));
    }

    [Fact]
    public void Expiry_before_publish_is_refused_on_update_too()
    {
        var dto = new UpdateAnnouncementDto
        {
            Title = "Meeting moved", PublishDateTime = Publish, ExpiryDateTime = Publish.AddDays(-2),
        };
        Assert.Contains(Errors(dto), e => e.Contains("on or after"));
    }
}

/// <summary>Same live finding for documents, newsletters and upcoming events: POST {} saved a blank record.</summary>
public class PublishWindowValidationTests
{
    private static readonly DateTime P = new(2026, 12, 10, 9, 0, 0);

    private static bool Valid(object dto) =>
        Validator.TryValidateObject(dto, new ValidationContext(dto), new List<ValidationResult>(), validateAllProperties: true);

    public static TheoryData<object> Empty => new()
    {
        new CreateDocumentDto(), new UpdateDocumentDto(), new CreateNewsletterDto(), new UpdateNewsletterDto(),
        new CreateUpcomingEventDto(), new UpdateUpcomingEventDto(),
    };

    [Theory]
    [MemberData(nameof(Empty))]
    public void An_empty_body_is_refused(object dto) => Assert.False(Valid(dto));

    [Fact]
    public void Complete_records_are_accepted()
    {
        Assert.True(Valid(new CreateDocumentDto { Title = "Bylaws", FilePath = "x.pdf", PublishDateTime = P, ExpiryDateTime = P.AddDays(30) }));
        // The admin sends 2099-12-31 for a newsletter that never expires.
        Assert.True(Valid(new CreateNewsletterDto { Title = "December", PublishDateTime = P, ExpiryDateTime = new DateTime(2099, 12, 31, 23, 59, 0) }));
        Assert.True(Valid(new CreateUpcomingEventDto { Title = "Fellowship", EventDate = P.AddDays(3), PublishDate = P, ExpiryDate = P.AddDays(4) }));
    }

    [Fact]
    public void Expiry_before_publish_is_refused()
    {
        Assert.False(Valid(new UpdateDocumentDto { Title = "Bylaws", PublishDateTime = P, ExpiryDateTime = P.AddHours(-1) }));
        Assert.False(Valid(new UpdateUpcomingEventDto { Title = "Fellowship", EventDate = P, PublishDate = P, ExpiryDate = P.AddDays(-1) }));
    }

    [Fact]
    public void An_event_needs_its_event_date() =>
        Assert.False(Valid(new CreateUpcomingEventDto { Title = "Fellowship", PublishDate = P, ExpiryDate = P.AddDays(4) }));

    [Fact]
    public void A_title_over_50_characters_is_refused() =>
        Assert.False(Valid(new CreateNewsletterDto { Title = new string('n', 51), PublishDateTime = P, ExpiryDateTime = P.AddDays(1) }));
}
