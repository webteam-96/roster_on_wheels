using RotaryApi.DTOs;

namespace RotaryApi.Services;

public interface IClubMassEmailService
{
    Task<(List<MassEmailListDto> Items, int TotalCount)> GetListAsync(int clubId, string? status, string? search, int page, int pageSize, int? districtId = null);
    Task<MassEmailDetailDto?> GetDetailAsync(int id);
    // True when campaign id belongs to the club (clubId) or the district (districtId) named in the URL.
    Task<bool> BelongsToAsync(int id, int? clubId, int? districtId);
    Task<int> CreateAsync(int clubId, CreateMassEmailDto dto, int userId, int? districtId = null);
    Task UpdateAsync(int id, CreateMassEmailDto dto, int userId);
    Task DeleteAsync(int id, int userId);
    Task SendAsync(int id, int userId);
    Task<List<MassEmailRecipientDto>> GetRecipientsAsync(int id);
    // Gap #6: recipients of a sent club campaign that were delivered but never opened, and a follow-up send to them.
    // districtId set (clubId 0): the same for a district campaign (DEEP-COM-DME-08).
    Task<int> CountNonOpenersAsync(int id, int clubId, int? districtId = null);
    Task<int> ResendToNonOpenersAsync(int id, int clubId, string? subject, int userId, int? districtId = null);
    Task<RecipientCountDto> GetRecipientCountAsync(int clubId, int recipientType, List<int>? subgroupIds, List<int>? memberIds, int? districtId = null, List<int>? clubIds = null, List<int>? contactGroupIds = null);
}
