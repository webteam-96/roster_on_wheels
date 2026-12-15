using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>Members of a club from a spreadsheet. Super Admin only, as adding one member is.</summary>
[ApiController]
[Authorize]
[Route("api/clubs/{clubId:int}/members/import")]
public class MemberImportController : ControllerBase
{
    private readonly MemberImportService _import;
    private readonly IAuditLogService _audit;

    public MemberImportController(MemberImportService import, IAuditLogService audit) => (_import, _audit) = (import, audit);

    private int Me => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    [HttpPost("preview")]
    public Task<IActionResult> Preview(int clubId, [FromBody] MemberImportRequest req) =>
        RunAsync(async () => await _import.PreviewAsync(clubId, req.Rows));

    [HttpPost]
    public Task<IActionResult> Import(int clubId, [FromBody] MemberImportRequest req) =>
        RunAsync(async () => await _import.ImportAsync(clubId, req,
            (id, dto) => _audit.LogAsync(Me, "CREATE", "member", id, dto.MemberName, dto, HttpContext)));

    private async Task<IActionResult> RunAsync(Func<Task<object?>> work)
    {
        if (!UserPermissionHelper.CanCrudDirectoryMember(User))
            return StatusCode(403, new { message = "Only SuperAdmin can add members to the directory." });
        try { return await work() is { } result ? Ok(result) : NotFound(new { message = "Club not found." }); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
    }
}
