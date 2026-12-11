using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

// Designation Master
public class DesignationDto
{
    public int Id { get; set; }
    public string DesignationName { get; set; } = "";
    public int SortOrder { get; set; }
    public int BodCount { get; set; }
    /// <summary>The RI officer title this designation maps to (build spec 3.12), one of RiCodes.OfficerTitles.</summary>
    public string? RiTitle { get; set; }
}

public class CreateDesignationDto
{
    [Required(AllowEmptyStrings = false), MaxLength(100)]
    public string DesignationName { get; set; } = "";
    public int SortOrder { get; set; }
}

public class UpdateDesignationDto
{
    [Required(AllowEmptyStrings = false), MaxLength(100)]
    public string DesignationName { get; set; } = "";
    public int SortOrder { get; set; }
    /// <summary>Null keeps the current mapping; "" clears it.</summary>
    public string? RiTitle { get; set; }
}

public class ReorderDesignationsDto
{
    public int Id1 { get; set; }
    public int Id2 { get; set; }
}

public class ReorderDesignationsAllDto
{
    public int[] OrderedIds { get; set; } = Array.Empty<int>();
}

// Board of Directors. A row is either a real member (MemberId set) or — for PAST years only —
// a non-member captured by free-text Name/Mobile/Email (kept separate from member_master_profile).
public class BoardDirectorDto
{
    public int Id { get; set; }
    public int ClubId { get; set; }
    public int? MemberId { get; set; }
    public bool IsMember { get; set; }
    public string MemberName { get; set; } = "";   // resolved: member name OR non-member name
    public string? ProfilePhotoPath { get; set; }
    public string? NonMemberName { get; set; }
    public string? NonMemberMobile { get; set; }
    public string? NonMemberEmail { get; set; }
    public int DesignationId { get; set; }
    public string DesignationName { get; set; } = "";   // resolved: custom text when designation is "Other", else master name
    public string? CustomDesignation { get; set; }       // raw free-text designation ("Other" only)
    public int YearId { get; set; }
    public string YearLabel { get; set; } = "";
}

public class CreateBoardDirectorDto
{
    public int? MemberId { get; set; }
    [MaxLength(200)]
    public string? NonMemberName { get; set; }
    [MaxLength(20)]
    [PhoneText]
    public string? NonMemberMobile { get; set; }
    [OptionalEmail, MaxLength(200)]
    public string? NonMemberEmail { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Designation is required.")]
    public int DesignationId { get; set; }
    public string? CustomDesignation { get; set; }   // required when the designation is "Other"
    [Range(1, int.MaxValue, ErrorMessage = "Year is required.")]
    public int YearId { get; set; }
}

public class UpdateBoardDirectorDto
{
    public int? MemberId { get; set; }
    [MaxLength(200)]
    public string? NonMemberName { get; set; }
    [MaxLength(20)]
    [PhoneText]
    public string? NonMemberMobile { get; set; }
    [OptionalEmail, MaxLength(200)]
    public string? NonMemberEmail { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Designation is required.")]
    public int DesignationId { get; set; }
    public string? CustomDesignation { get; set; }   // required when the designation is "Other"
    [Range(1, int.MaxValue, ErrorMessage = "Year is required.")]
    public int YearId { get; set; }
}

public class BoardYearDto
{
    public int Id { get; set; }
    public string YearLabel { get; set; } = "";
    public string StartDate { get; set; } = "";
    public string EndDate { get; set; } = "";
    public bool IsCurrent { get; set; }
}
