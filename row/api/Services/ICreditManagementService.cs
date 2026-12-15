using RotaryApi.DTOs;

namespace RotaryApi.Services;

public interface ICreditManagementService
{
    Task<(List<CreditListDto> Items, int TotalCount)> GetCreditsAsync(int? districtId, int? clubId, string? creditType, string? status, int page, int pageSize, string? level = null);
    Task<int> AddCreditAsync(AddCreditDto dto, IFormFile? proofDocument, int userId, IWebHostEnvironment env);
    Task UpdateCreditAsync(int id, UpdateCreditDto dto, IFormFile? proofDocument, int userId, IWebHostEnvironment env);
    Task DeleteCreditAsync(int id, int userId);
    // Manual deduction + credit/debit history (Settings > Wallet, RIZones 2026-11-16).
    Task<(int BalanceBefore, int BalanceAfter)> ManualDeductAsync(int creditId, int count, string reason, int userId);
    Task<CreditHistoryDto> GetCreditHistoryAsync(int creditId);
    Task<CreditBalanceDto> GetClubCreditBalanceAsync(int clubId, bool isDistrict = false);
    Task<List<CreditNotificationDto>> CheckExpiringCreditsAsync(int clubId);
    Task<List<CreditUsageHistoryDto>> GetUsageHistoryAsync(int? clubId, int? districtId, string? creditType, int page, int pageSize, string? level = null);
    Task<CreditBalanceDto> GetDistrictCreditBalanceAsync(int districtId);
    // Sending email: EmailMeter (this month's allowance first, then bought credits). walletId = club id, or district id.
    Task<EmailMeter.Balance> GetEmailBalanceAsync(int walletId, bool isDistrict);
    /// <summary>Throws with what is left when count emails cannot be paid for.</summary>
    Task RequireEmailsAsync(int walletId, int count, bool isDistrict = false);
    /// <summary>Atomic check and take; false, with nothing taken, when the balance is short.</summary>
    Task<bool> TryTakeEmailsAsync(int walletId, int count, string source, int? sourceId, string? sourceDetail, int userId, bool isDistrict = false);
    Task GiveBackEmailsAsync(int walletId, int count, string source, int? sourceId, string? sourceDetail, int userId, bool isDistrict = false);
}
