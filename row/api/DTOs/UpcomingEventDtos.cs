using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class UpcomingEventListDto
{
    public int? EventTypeId { get; set; }
    public string? EventTypeName { get; set; }
    public int? SeriesId { get; set; }
    public int Id { get; set; }
    public int ClubId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime EventDate { get; set; }
    public DateTime PublishDate { get; set; }
    public DateTime ExpiryDate { get; set; }
    public string? EventVenue { get; set; }
    public string? RegistrationLink { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public string Status { get; set; } = "";
    public int ReminderCount { get; set; }
    public DateTime? EmailSentDate { get; set; }
    public int EmailSentCount { get; set; }
    public int EmailFailedCount { get; set; }
}

public class UpcomingEventDetailDto
{
    public int? EventTypeId { get; set; }
    public string? EventTypeName { get; set; }
    public int? SeriesId { get; set; }
    public int Id { get; set; }
    public int ClubId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime EventDate { get; set; }
    public DateTime PublishDate { get; set; }
    public DateTime ExpiryDate { get; set; }
    public string? EventVenue { get; set; }
    public string? RegistrationLink { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public string Status { get; set; } = "";
    public List<EventReminderDto> Reminders { get; set; } = new();
}

public class EventReminderDto
{
    public int Id { get; set; }
    public DateTime ReminderDateTime { get; set; }
}

public class CreateUpcomingEventDto : IValidatableObject
{
    [Required(AllowEmptyStrings = false), MaxLength(50)] // Title column is varchar(50)
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime EventDate { get; set; }
    public DateTime PublishDate { get; set; }
    public DateTime ExpiryDate { get; set; }
    public string? EventVenue { get; set; }
    public string? RegistrationLink { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public List<DateTime>? Reminders { get; set; }
    public int? EventTypeId { get; set; }
    /// <summary>null: one event. "weekly", "fortnightly" or "monthly": RepeatCount events, linked by series_id.</summary>
    public string? Repeat { get; set; }
    public int RepeatCount { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext _) =>
        EventDate == default
            ? new[] { new ValidationResult("Event date is required.", new[] { nameof(EventDate) }) }
            : PublishWindow.Check(PublishDate, ExpiryDate, nameof(PublishDate), nameof(ExpiryDate));
}

public class UpdateUpcomingEventDto : IValidatableObject
{
    [Required(AllowEmptyStrings = false), MaxLength(50)] // Title column is varchar(50)
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime EventDate { get; set; }
    public DateTime PublishDate { get; set; }
    public DateTime ExpiryDate { get; set; }
    public string? EventVenue { get; set; }
    public string? RegistrationLink { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public List<DateTime>? Reminders { get; set; }
    /// <summary>Not sent: the event keeps its type. Sent: the new type, or 0 for none.</summary>
    public int? EventTypeId { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext _) =>
        EventDate == default
            ? new[] { new ValidationResult("Event date is required.", new[] { nameof(EventDate) }) }
            : PublishWindow.Check(PublishDate, ExpiryDate, nameof(PublishDate), nameof(ExpiryDate));
}
