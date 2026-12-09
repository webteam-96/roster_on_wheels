using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class FamilyMemberDto
{
    public int Id { get; set; }
    public int FkMemberMasterProfileId { get; set; }
    [MaxLength(200)]
    public string Name { get; set; } = string.Empty;
    [MaxLength(100)]
    public string? Relation { get; set; }
    [MaxLength(10)]
    public string? BloodGroup { get; set; }
    public int FkCountryId { get; set; }   // ROW: no default country (the original: 1 = India)
    public string? Country { get; set; }   // optional: a relative with no country picked. Not stored; fk_country_id is.
    public string? CountryPhoneCode { get; set; }
    [MaxLength(20)]
    public string? PhoneNumber { get; set; }
    [OptionalEmail, MaxLength(200)]
    public string? EmailId { get; set; }
    public DateTime? BirthDate { get; set; }
    public DateTime? AnniversaryDate { get; set; }
    [MaxLength(500)]
    public string? PhotoPath { get; set; }
}
