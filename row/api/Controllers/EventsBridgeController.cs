using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.RateLimiting;
using RotaryApi.Services.Events;

namespace RotaryApi.Controllers;

/// <summary>
/// Kaizen Events through ROW (plan 2026-12-01 E1-E3): the admin and the app call these routes, ROW forwards to Events
/// api/v1 with the caller's Events token. Route rules: EventsRoutes. Signed-in routes need a ROW member; the public
/// routes are anonymous and rate limited (reads public-read, writes public-form).
/// </summary>
[ApiController]
[BufferFormBody]
public class EventsBridgeController(EventsBridge bridge) : ControllerBase
{
    private int MemberId => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    /// <summary>Public routes: the member when the request carries a valid ROW sign-in (the default JWT scheme still
    /// authenticates on anonymous routes), else null. Events uses it for invite-only matching and the own invoice.</summary>
    private int? SignedInMemberId => User.Identity?.IsAuthenticated == true && MemberId > 0 ? MemberId : null;

    [Authorize]
    [AcceptVerbs("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", Route = "api/events/{**path}")]
    public async Task<IActionResult> Forward(string path)
    {
        if (MemberId <= 0) return Unauthorized();
        await bridge.ForwardAsync(HttpContext, path, MemberId);
        return new EmptyResult();
    }

    [AllowAnonymous]
    [EnableRateLimiting("public-read")]
    [AcceptVerbs("GET", "HEAD", Route = "api/events/public/{**path}")]
    public async Task<IActionResult> PublicRead(string path)
    {
        await bridge.ForwardAsync(HttpContext, "public/" + path, SignedInMemberId, isPublic: true);
        return new EmptyResult();
    }

    /// <summary>POSTs that only read (live price preview, badge page and files, the /scan badge lookup) are called on
    /// every field change or page open, so they get the read limit; the 10-per-10-minutes form limit would block them.</summary>
    [AllowAnonymous]
    [EnableRateLimiting("public-read")]
    [HttpPost("api/events/public/events/{slug}/form/evaluate")]
    [HttpPost("api/events/public/badges/lookup")]
    [HttpPost("api/events/public/badge-page")]
    [HttpPost("api/events/public/badge-page/{file}")]
    public async Task<IActionResult> PublicReadPost()
    {
        await bridge.ForwardAsync(HttpContext, Request.Path.Value!["/api/events/".Length..], SignedInMemberId, isPublic: true);
        return new EmptyResult();
    }

    /// <summary>Registration submit, uploads, contact form: the form limit.</summary>
    [AllowAnonymous]
    [EnableRateLimiting("public-form")]
    [AcceptVerbs("POST", "PUT", "PATCH", "DELETE", Route = "api/events/public/{**path}")]
    public async Task<IActionResult> PublicWrite(string path)
    {
        await bridge.ForwardAsync(HttpContext, "public/" + path, SignedInMemberId, isPublic: true);
        return new EmptyResult();
    }

    /// <summary>Whether Events answers its health route (ROW's own health stays at api/health).</summary>
    [AllowAnonymous]
    [HttpGet("api/health/events")]
    public async Task<IActionResult> Health(CancellationToken ct) => await bridge.HealthyAsync(ct)
        ? Ok(new { status = "ok" })
        : StatusCode(503, new { status = "unavailable" });
}

/// <summary>
/// Runs before the global UploadContentFilter reads a form: buffering keeps the body readable afterwards, so ROW's
/// upload checks still run and the bridge forwards the original bytes.
/// </summary>
public sealed class BufferFormBodyAttribute : Attribute, IResourceFilter
{
    public void OnResourceExecuting(ResourceExecutingContext context)
    {
        if (context.HttpContext.Request.HasFormContentType) context.HttpContext.Request.EnableBuffering();
    }

    public void OnResourceExecuted(ResourceExecutedContext context) { }
}
