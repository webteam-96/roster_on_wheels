using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class ThemeDto
{
    public int Id { get; set; }
    public string ThemeName { get; set; } = "";
    public string? ThemeImagePath { get; set; }
    public string? Description { get; set; }
}

public class CreateThemeDto
{
    [Required(AllowEmptyStrings = false), MaxLength(100)]
    public string ThemeName { get; set; } = "";
    [MaxLength(500)]
    public string? ThemeImagePath { get; set; }
    public string? Description { get; set; }
}

public class UpdateThemeDto
{
    [Required(AllowEmptyStrings = false), MaxLength(100)]
    public string ThemeName { get; set; } = "";
    [MaxLength(500)]
    public string? ThemeImagePath { get; set; }
    public string? Description { get; set; }
}
