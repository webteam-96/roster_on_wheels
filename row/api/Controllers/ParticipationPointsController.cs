using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>
/// Participation points (Services/ParticipationPointsService.cs). Club routes need someone who manages the club
/// (the leaderboard names members); the app route answers for the signed-in member only. Off until a SuperAdmin
/// switches on "participation_points" (FeatureGate).
/// </summary>
[ApiController]
[Authorize]
public class ParticipationPointsController : ControllerBase
{
    private const string Club = "api/clubs/{clubId:int}/participation-points";
    private readonly ParticipationPointsService _points;
    private readonly string _connectionString;

    public ParticipationPointsController(ParticipationPointsService points, IConfiguration configuration)
    {
        _points = points;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
    }

    private int MemberId => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    private async Task<bool> ManagesAsync(int clubId) =>
        MemberId > 0 && await ScopeWriteGuardMiddleware.ReadAllowedAsync(_connectionString, MemberId, true, clubId, members: false);

    private ObjectResult NotManager() => StatusCode(403, new { message = "Only the club's admins can manage participation points." });

    [HttpGet("api/mobile/participation-points")]
    public async Task<IActionResult> Mine() => MemberId > 0 ? Ok(await _points.MineAsync(MemberId)) : Unauthorized();

    [HttpGet(Club)]
    public async Task<IActionResult> Leaderboard(int clubId, [FromQuery] int yearId)
    {
        if (!await ManagesAsync(clubId)) return NotManager();
        if (await _points.LeaderboardAsync(clubId, yearId) is not { } board) return NotFound(new { message = "Unknown Rotary year." });
        return Ok(new { rules = board.Rules, members = board.Members });
    }

    [HttpGet(Club + "/rules")]
    public async Task<IActionResult> Rules(int clubId) =>
        await ManagesAsync(clubId) ? Ok(await _points.RulesAsync(clubId)) : NotManager();

    [HttpPut(Club + "/rules")]
    public async Task<IActionResult> SaveRules(int clubId, [FromBody] SavePointRulesDto dto)
    {
        if (!await ManagesAsync(clubId)) return NotManager();
        if (ParticipationPointsService.CheckRules(dto) is { } error) return BadRequest(new { message = error });
        return Ok(await _points.SaveRulesAsync(clubId, dto, MemberId));
    }

    [HttpGet(Club + "/awards")]
    public async Task<IActionResult> Awards(int clubId, [FromQuery] int yearId) =>
        await ManagesAsync(clubId) ? Ok(await _points.AwardsAsync(clubId, yearId)) : NotManager();

    [HttpPost(Club + "/awards")]
    public async Task<IActionResult> AddAward(int clubId, [FromBody] SavePointAwardDto dto)
    {
        if (!await ManagesAsync(clubId)) return NotManager();
        try { return Ok(new { id = await _points.AddAwardAsync(clubId, dto, MemberId) }); }
        catch (InvalidOperationException e) { return BadRequest(new { message = e.Message }); }
    }

    [HttpDelete(Club + "/awards/{id:int}")]
    public async Task<IActionResult> DeleteAward(int clubId, int id)
    {
        if (!await ManagesAsync(clubId)) return NotManager();
        return await _points.DeleteAwardAsync(clubId, id) ? NoContent() : NotFound(new { message = "Award not found." });
    }
}
