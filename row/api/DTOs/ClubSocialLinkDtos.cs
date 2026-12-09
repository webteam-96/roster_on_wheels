using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class ClubSocialLinkDto
{
    public int Id { get; set; }
    public int ClubId { get; set; }
    public string Platform { get; set; } = "";
    public string LinkUrl { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

public class CreateClubSocialLinkDto
{
    [Required(AllowEmptyStrings = false), MaxLength(50)]
    public string Platform { get; set; } = "";
    [Required(AllowEmptyStrings = false), MaxLength(500), SafeLink]
    public string LinkUrl { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UpdateClubSocialLinkDto
{
    [Required(AllowEmptyStrings = false), MaxLength(50)]
    public string Platform { get; set; } = "";
    [Required(AllowEmptyStrings = false), MaxLength(500), SafeLink]
    public string LinkUrl { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}
