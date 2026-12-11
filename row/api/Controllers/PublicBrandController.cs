using System.Reflection;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>
/// GET api/public/brand (master plan WS1-03): the non-secret part of the instance brand. The admin web app
/// and the mobile app read it first. Same JSON as the NestJS edition.
/// </summary>
[ApiController]
[Route("api/public/brand")]
[AllowAnonymous]
public class PublicBrandController : ControllerBase
{
    [HttpGet]
    [ResponseCache(Duration = 3600, Location = ResponseCacheLocation.Any)]
    public IActionResult Get() => Ok(Brand.PublicView());

    /// <summary>The logo for email headers (embedded in the API), so emails do not depend on where the admin app is hosted.</summary>
    [HttpGet("email-logo.png")]
    [ResponseCache(Duration = 86400, Location = ResponseCacheLocation.Any)]
    public IActionResult EmailLogo() =>
        BrandAssets.PdfLogoOnDark is { } png ? File(png, "image/png") : NotFound();
}

/// <summary>
/// GET api/health (master plan WS0-01): status and whether the database answers. 503 when the database does not answer.
/// </summary>
[ApiController]
[Route("api/health")]
[AllowAnonymous]
public class HealthController : ControllerBase
{
    private readonly string _connectionString;

    public HealthController(IConfiguration config) => _connectionString = config.GetConnectionString("DefaultConnection") ?? "";

    /// <summary>PERF-028: "the process is up", no database call. For a load balancer's liveness probe; GET api/health stays the readiness check.</summary>
    [HttpGet("live")]
    public IActionResult Live() => Ok(new { status = "ok" });

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var dbOk = false;
        try
        {
            await using var conn = RowDb.Connect(_connectionString);
            dbOk = await conn.ExecuteScalarAsync<int>("SELECT 1") == 1;
        }
        catch { dbOk = false; }
        // Anonymous callers learn only whether it works (pen test 4 Dec: no version, commit or start time).
        var body = new { status = dbOk ? "ok" : "degraded", dbOk };
        return dbOk ? Ok(body) : StatusCode(503, body);
    }
}
