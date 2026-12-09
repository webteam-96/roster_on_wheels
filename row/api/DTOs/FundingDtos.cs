using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class FundingDto
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

public class CreateFundingDto
{
    [Required(AllowEmptyStrings = false), MaxLength(200)]
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UpdateFundingDto
{
    [Required(AllowEmptyStrings = false), MaxLength(200)]
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}
