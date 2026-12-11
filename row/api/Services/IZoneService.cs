using RotaryApi.DTOs;

namespace RotaryApi.Services;

public interface IZoneService
{
    Task<PagedResult<ZoneListDto>> GetAllAsync(int page, int pageSize, string? search, int? isActive, bool includeInactive = false, System.Security.Claims.ClaimsPrincipal? viewer = null);
    Task<ZoneDetailDto?> GetByIdAsync(int id, System.Security.Claims.ClaimsPrincipal? viewer = null);
    Task<int> CreateAsync(CreateZoneDto dto, int createdBy);
    Task UpdateAsync(int id, UpdateZoneDto dto, int modifiedBy);
    Task DeleteAsync(int id, int deletedBy);
}
