using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class UpdateMemberDto
{
    [Required(AllowEmptyStrings = false), MaxLength(200)]
    public string MemberName { get; set; } = string.Empty;
    [MaxLength(500)]
    public string? ProfilePhotoPath { get; set; }
    public int FkPrimaryCountryId { get; set; }   // ROW: no default country (the original: 1 = India)
    [MaxLength(20)]
    public string? PrimaryMobileNumber { get; set; }
    [OptionalEmail, MaxLength(200)]
    public string? EmailId { get; set; }
    public DateTime? BirthDate { get; set; }
    public DateTime? AnniversaryDate { get; set; }
    [MaxLength(10)]
    public string? BloodGroup { get; set; }
    // T-shirt size (upstream 2026-11-06): id from event_tshirt_sizes. Optional. NEVER public.
    // null = not sent (keep as is: older apps), 0 = clear, >0 = set.
    public int? TshirtSizeId { get; set; }
    public int FkSecondaryCountryId { get; set; }   // ROW: no default country (the original: 1 = India)
    [MaxLength(20)]
    public string? SecondaryMobileNumber { get; set; }
    public bool IsPersonalDetailsVisible { get; set; } = true;
    [MaxLength(20)]
    public string? Gender { get; set; }
    [MaxLength(50)]
    public string PrimaryLanguage { get; set; } = "English";
    public bool IsYouth { get; set; } = false;
    public string? MemberIntroduction { get; set; }
    [MaxLength(300), SafeLink]
    public string? Facebook { get; set; }
    [MaxLength(300), SafeLink]
    public string? Instagram { get; set; }
    [MaxLength(300), SafeLink]
    public string? LinkedIn { get; set; }
    [MaxLength(300), SafeLink]
    public string? Twitter { get; set; }
    [MaxLength(300), SafeLink]
    public string? Youtube { get; set; }
    [MaxLength(300), SafeLink]
    public string? Website { get; set; }
    [MaxLength(50)]
    public string? RotaryId { get; set; }
    [MaxLength(200)]
    public string? DonorRecognition { get; set; }
    [MaxLength(500)]
    public string? FamilyPhotoPath { get; set; }
    public bool IsFamilyDetailsVisible { get; set; } = true;
    public List<MemberAddressDto>? Addresses { get; set; }
    public List<FamilyMemberDto>? FamilyMembers { get; set; }
    public int? ClubId { get; set; }
    public DateTime? JoinedDate { get; set; }
    // Member-level — written to club_members across all active memberships (Step 11B 2026-06-18).
    public string? Designation { get; set; }
    public string? ClassificationProfession { get; set; }
}
