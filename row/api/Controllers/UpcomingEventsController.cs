using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

[ApiController]
[Authorize]
public class UpcomingEventsController : ControllerBase
{
    private readonly IUpcomingEventService _service;
    private readonly string _connectionString;
    private readonly IClubSiteCachePurger _purger;

    private readonly AdminYearGuard _guard;
    public UpcomingEventsController(AdminYearGuard guard, IUpcomingEventService service, IConfiguration configuration, IClubSiteCachePurger purger)
    {
        _guard = guard;
        _service = service;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        _purger = purger;
    }

    private int GetUserId() => int.Parse(User.FindFirst("memberId")?.Value ?? "0");

    [HttpGet("api/clubs/{clubId}/upcoming-events")]
    public async Task<ActionResult> GetAll(int clubId, [FromQuery] string status = "", [FromQuery] string search = "", [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var (items, totalCount) = await _service.GetAllAsync(clubId, status, search, page, pageSize);
        return Ok(new { items, totalCount });
    }

    [HttpGet("api/clubs/{clubId}/upcoming-events/{id}")]
    [OwnedBy(Owns.ClubEvent, "id", "clubId")]
    public async Task<ActionResult<UpcomingEventDetailDto>> GetById(int clubId, int id)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var result = await _service.GetByIdAsync(id);
        if (result == null) return NotFound(new { message = "Event not found." });
        return Ok(result);
    }

    [HttpPost("api/clubs/{clubId}/upcoming-events")]
    public async Task<ActionResult> Create(int clubId, [FromBody] CreateUpcomingEventDto dto)
    {
        var denied = await _guard.ClubYearlessAsync(User, clubId);
        if (denied != null) return denied;

        var id = await _service.CreateAsync(clubId, dto, GetUserId());
        _purger.PurgeByClub(clubId);
        return Ok(new { id });
    }

    [HttpPut("api/clubs/{clubId}/upcoming-events/{id}")]
    [OwnedBy(Owns.ClubEvent, "id", "clubId")]
    public async Task<ActionResult> Update(int clubId, int id, [FromBody] UpdateUpcomingEventDto dto)
    {
        var denied = await _guard.ClubYearlessAsync(User, clubId);
        if (denied != null) return denied;

        await _service.UpdateAsync(id, dto, GetUserId());
        _purger.PurgeByClub(clubId);
        return Ok(new { message = "Event updated successfully." });
    }

    [HttpDelete("api/clubs/{clubId}/upcoming-events/{id}")]
    [OwnedBy(Owns.ClubEvent, "id", "clubId")]
    public async Task<ActionResult> Delete(int clubId, int id, [FromQuery] bool andLater = false)
    {
        var denied = await _guard.ClubYearlessAsync(User, clubId);
        if (denied != null) return denied;

        await _service.DeleteAsync(id, GetUserId(), andLater);
        _purger.PurgeByClub(clubId);
        return Ok(new { message = "Event deleted successfully." });
    }

    [HttpPost("api/clubs/{clubId}/upcoming-events/upload")]
    public async Task<ActionResult<object>> UploadImage(int clubId, IFormFile file)
    {
        var denied = await _guard.ClubYearlessAsync(User, clubId);
        if (denied != null) return denied;

        if (file == null || file.Length == 0)
            return BadRequest(new { message = "No file uploaded" });

        var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
        var extension = Path.GetExtension(file.FileName).ToLower();
        if (!allowedExtensions.Contains(extension))
            return BadRequest(new { message = "Invalid file type. Allowed: jpg, jpeg, png, gif, webp" });

        if (file.Length > 5 * 1024 * 1024)
            return BadRequest(new { message = "File size must be less than 5MB" });

        var path = await _service.UploadImageAsync(clubId, file);
        return Ok(new { path });
    }
}
