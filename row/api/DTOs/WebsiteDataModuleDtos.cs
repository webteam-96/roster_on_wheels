using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class WebsiteDataModuleDto
{
    public int Id { get; set; }
    public string ModuleName { get; set; } = "";
    public string ModuleKey { get; set; } = "";
    public string IconClass { get; set; } = "Globe";
    public int SortOrder { get; set; }
}

public class CreateWebsiteDataModuleDto
{
    [Required(AllowEmptyStrings = false), MaxLength(100)]
    public string ModuleName { get; set; } = "";
    [Required(AllowEmptyStrings = false), MaxLength(50)]
    public string ModuleKey { get; set; } = "";
    [MaxLength(50)]
    public string IconClass { get; set; } = "Globe";
}

public class UpdateWebsiteDataModuleDto
{
    [Required(AllowEmptyStrings = false), MaxLength(100)]
    public string ModuleName { get; set; } = "";
    [Required(AllowEmptyStrings = false), MaxLength(50)]
    public string ModuleKey { get; set; } = "";
    [MaxLength(50)]
    public string IconClass { get; set; } = "Globe";
}

public class ReorderWebsiteDataModuleDto
{
    public int Id1 { get; set; }
    public int Id2 { get; set; }
}
