using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>Super Admin > Background jobs: when each job last ran and whether it worked.</summary>
[ApiController]
[Authorize]
[Route("api/background-jobs")]
public class BackgroundJobsController(IConfiguration config) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get() => UserPermissionHelper.IsSuperAdmin(User) ? Ok(await JobRuns.ListAsync(config)) : Forbid();
}
