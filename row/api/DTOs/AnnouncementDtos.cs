using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class AnnouncementListDto
{
    public int Id { get; set; }
    public int ClubId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }
    public bool IsDisplayOnBanner { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public string Status { get; set; } = "";
    public int ReminderCount { get; set; }
    // Per-channel send outcome (for the listing status chips: Pending / Sent X · Failed Y).
    public DateTime? EmailSentDate { get; set; }
    public int EmailSentCount { get; set; }
    public int EmailFailedCount { get; set; }
}

public class AnnouncementDetailDto
{
    public int Id { get; set; }
    public int ClubId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }
    public bool IsDisplayOnBanner { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public string Status { get; set; } = "";
    public List<AnnouncementReminderDto> Reminders { get; set; } = new();
}

public class AnnouncementReminderDto
{
    public int Id { get; set; }
    public DateTime ReminderDateTime { get; set; }
}

// Live test 5 Dec: the API saved an announcement with no title and no dates; only the form checked them.
public class CreateAnnouncementDto : IValidatableObject
{
    [Required(AllowEmptyStrings = false), MaxLength(50)] // announcements.Title is varchar(50)
    public string Title { get; set; } = "";
    [MaxLength(1000)] // announcements.Description is varchar(1000)
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }
    public bool IsDisplayOnBanner { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public List<DateTime>? Reminders { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext _) =>
        PublishWindow.Check(PublishDateTime, ExpiryDateTime);
}

// Live test 5 Dec: the API saved an announcement with no title and no dates; only the form checked them.
public class UpdateAnnouncementDto : IValidatableObject
{
    [Required(AllowEmptyStrings = false), MaxLength(50)] // announcements.Title is varchar(50)
    public string Title { get; set; } = "";
    [MaxLength(1000)] // announcements.Description is varchar(1000)
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }
    public bool IsDisplayOnBanner { get; set; }
    public bool IsSendEmail { get; set; }
    public bool IsRepeatNotification { get; set; }
    public List<DateTime>? Reminders { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext _) =>
        PublishWindow.Check(PublishDateTime, ExpiryDateTime);
}
