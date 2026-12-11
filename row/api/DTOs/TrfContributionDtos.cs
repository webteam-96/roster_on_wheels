using System.ComponentModel.DataAnnotations;
namespace RotaryApi.DTOs;

public class TrfFundDto
{
    public int Id { get; set; }
    public string FundName { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

public class CreateTrfFundDto
{
    [Required(AllowEmptyStrings = false), MaxLength(200)]
    public string FundName { get; set; } = "";
    public int SortOrder { get; set; }
}

public class UpdateTrfFundDto
{
    [Required(AllowEmptyStrings = false), MaxLength(200)]
    public string FundName { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

public class TrfContributionDto
{
    public int Id { get; set; }
    public int ClubId { get; set; }
    public int YearId { get; set; }
    public DateTime TrfDate { get; set; }
    public string DonorName { get; set; } = "";
    public decimal AmountUSD { get; set; }
    public int FundId { get; set; }
    public string FundType { get; set; } = "";
    public string? OtherFundName { get; set; }
}

public class CreateTrfContributionDto
{
    public int YearId { get; set; }
    public DateTime TrfDate { get; set; }
    [Required(AllowEmptyStrings = false), MaxLength(200)]
    public string DonorName { get; set; } = "";
    [Money(ZeroAllowed = false)] // sane ceiling (DEEP-MNY-TRF-04) and at most two decimals; column is decimal(15,2)
    public decimal AmountUSD { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Fund is required.")]
    public int FundId { get; set; }
    [MaxLength(200)]
    public string? OtherFundName { get; set; }
}

public class UpdateTrfContributionDto
{
    public DateTime TrfDate { get; set; }
    [Required(AllowEmptyStrings = false), MaxLength(200)]
    public string DonorName { get; set; } = "";
    [Money(ZeroAllowed = false)] // sane ceiling (DEEP-MNY-TRF-04) and at most two decimals; column is decimal(15,2)
    public decimal AmountUSD { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Fund is required.")]
    public int FundId { get; set; }
    [MaxLength(200)]
    public string? OtherFundName { get; set; }
}
