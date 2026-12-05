using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class DocumentListDto
{
    public int Id { get; set; }
    public int ClubId { get; set; }
    public string Title { get; set; } = "";
    public string AccessType { get; set; } = "downloadable";
    public string FilePath { get; set; } = "";
    public string? OriginalFileName { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }
    public string Status { get; set; } = "";
}

public class DocumentDetailDto
{
    public int Id { get; set; }
    public int ClubId { get; set; }
    public string Title { get; set; } = "";
    public string AccessType { get; set; } = "downloadable";
    public string FilePath { get; set; } = "";
    public string? OriginalFileName { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }
    public string Status { get; set; } = "";
}

public class CreateDocumentDto : IValidatableObject
{
    [Required(AllowEmptyStrings = false), MaxLength(50)] // Title column is varchar(50)
    public string Title { get; set; } = "";
    public string AccessType { get; set; } = "downloadable";
    public string FilePath { get; set; } = "";
    public string? OriginalFileName { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext _) =>
        PublishWindow.Check(PublishDateTime, ExpiryDateTime);
}

public class UpdateDocumentDto : IValidatableObject
{
    [Required(AllowEmptyStrings = false), MaxLength(50)] // Title column is varchar(50)
    public string Title { get; set; } = "";
    public string AccessType { get; set; } = "downloadable";
    public string FilePath { get; set; } = "";
    public string? OriginalFileName { get; set; }
    public DateTime PublishDateTime { get; set; }
    public DateTime ExpiryDateTime { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext _) =>
        PublishWindow.Check(PublishDateTime, ExpiryDateTime);
}
