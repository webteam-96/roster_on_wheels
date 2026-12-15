using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>A club's members where ROW and Rotary.org differ, for whoever manages that club.</summary>
[ApiController]
[Authorize]
[Route("api/clubs/{clubId:int}/rotary-differences")]
public class RotaryDifferencesController : ControllerBase
{
    private readonly RotaryDifferences _differences;
    private readonly AdminYearGuard _guard;
    private readonly IAuditLogService _audit;

    public RotaryDifferencesController(RotaryDifferences differences, AdminYearGuard guard, IAuditLogService audit) =>
        (_differences, _guard, _audit) = (differences, guard, audit);

    public record AcceptRequest(int MemberId, string Field);

    [HttpGet]
    public async Task<IActionResult> Get(int clubId) =>
        await _guard.ClubYearlessAsync(User, clubId) is { } denied ? denied
            : await _differences.ForClubAsync(clubId) is { } report ? Ok(report) : NotFound(new { message = "Club not found." });

    /// <summary>Fetches the club's list from Rotary.org again: one call per member, so once a day for a club.</summary>
    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh(int clubId)
    {
        if (await _guard.ClubYearlessAsync(User, clubId) is { } denied) return denied;
        if (!UserPermissionHelper.IsSuperAdmin(User) && (await _differences.ForClubAsync(clubId))?.FetchedAt > DateTime.UtcNow.AddDays(-1))
            return Conflict(new { message = "The list was fetched less than a day ago. Please try again tomorrow." });
        try
        {
            return await _differences.RefreshAsync(clubId) is null
                ? BadRequest(new { message = "This club has no Rotary.org club number in ROW." }) : NoContent();
        }
        catch (RotaryDifferences.RotaryUnavailableException)
        {
            return StatusCode(502, new { message = "Rotary.org did not answer. Please try again later." });
        }
    }

    /// <summary>Takes one Rotary.org value into ROW.</summary>
    [HttpPost("accept")]
    public async Task<IActionResult> Accept(int clubId, [FromBody] AcceptRequest req)
    {
        if (await _guard.ClubYearlessAsync(User, clubId) is { } denied) return denied;
        try
        {
            if (await _differences.AcceptAsync(clubId, req.MemberId, req.Field) is not { } done)
                return NotFound(new { message = "There is no such difference any more. Please reload the page." });
            await _audit.LogAsync(int.TryParse(User.FindFirst("memberId")?.Value, out var me) ? me : 0, "UPDATE", "member", done.MemberId, done.Name,
                new { source = "Rotary.org", clubId, field = done.Field, before = done.Before, after = done.After }, HttpContext);
            return NoContent();
        }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }
}
