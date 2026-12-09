using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class MemberAddressDto
{
    public int Id { get; set; }
    public int FkMemberMasterProfileId { get; set; }
    [MaxLength(20)]
    public string AddressType { get; set; } = string.Empty;
    public int FkCountryId { get; set; }   // ROW: no default country (the original: 1 = India)
    public string? Country { get; set; }   // optional: no country picked yet (an empty Business tab). Not stored; fk_country_id is.
    public string? CountryPhoneCode { get; set; }
    [MaxLength(20)]
    public string? PhoneNumber { get; set; }
    public string? Address { get; set; }
    [MaxLength(100)]
    public string? State { get; set; }
    [MaxLength(100)]
    public string? City { get; set; }
    [MaxLength(100)]
    public string? PinCode { get; set; }
    [MaxLength(300)]
    public string? BusinessName { get; set; }
    [OptionalEmail, MaxLength(200)]
    public string? BusinessEmailId { get; set; }
    [MaxLength(500)]
    public string? Keywords { get; set; }
}
