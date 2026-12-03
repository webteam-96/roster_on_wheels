using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>Club member reports: age distribution and login activity (Services/MemberInsightsService.cs). Club managers only.</summary>
[ApiController]
[Authorize]
public class MemberInsightsController : ControllerBase
{
    private const string Club = "api/clubs/{clubId:int}/member-insights";
    private readonly MemberInsightsService _insights;
    private readonly string _connectionString;

    public MemberInsightsController(MemberInsightsService insights, IConfiguration configuration)
    {
        _insights = insights;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
    }

    private int MemberId => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    private async Task<bool> ManagesAsync(int clubId) =>
        MemberId > 0 && await ScopeWriteGuardMiddleware.ReadAllowedAsync(_connectionString, MemberId, true, clubId, members: false);

    private ObjectResult NotManager() => StatusCode(403, new { message = "Only the club's admins can see member reports." });

    [HttpGet(Club + "/ages")]
    public async Task<IActionResult> Ages(int clubId) =>
        await ManagesAsync(clubId) ? Ok(await _insights.AgesAsync(clubId)) : NotManager();

    [HttpGet(Club + "/logins")]
    public async Task<IActionResult> Logins(int clubId) =>
        await ManagesAsync(clubId) ? Ok(await _insights.LoginsAsync(clubId)) : NotManager();
}
