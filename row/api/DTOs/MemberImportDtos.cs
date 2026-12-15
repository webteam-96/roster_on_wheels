namespace RotaryApi.DTOs;

/// <summary>One spreadsheet row as text; MemberImportService checks every value. Row is the line in the file.</summary>
public class MemberImportRowDto
{
    public int Row { get; set; }
    public string? Name { get; set; }
    public string? Email { get; set; }
    public string? Mobile { get; set; }
    public string? Country { get; set; }
    public string? RotaryId { get; set; }
    public string? JoinedDate { get; set; }
    public string? BirthDate { get; set; }
    public string? Gender { get; set; }
    public string? Classification { get; set; }
    public string? Honorary { get; set; }
}

public class MemberImportRequest
{
    public List<MemberImportRowDto> Rows { get; set; } = new();
    public bool SendWelcomeEmail { get; set; }
}

public class MemberImportPreviewRowDto
{
    public int Row { get; set; }
    public string Name { get; set; } = "";
    public string? Email { get; set; }
    public string? Mobile { get; set; }
    /// <summary>new, duplicate or invalid.</summary>
    public string Status { get; set; } = "new";
    public string? Reason { get; set; }
}

public class MemberImportResultDto
{
    public int Created { get; set; }
    /// <summary>The rows that were not added, each with its reason.</summary>
    public List<MemberImportPreviewRowDto> NotAdded { get; set; } = new();
}
