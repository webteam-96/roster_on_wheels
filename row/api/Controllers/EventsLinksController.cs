using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services.Events;

namespace RotaryApi.Controllers;

public sealed record EventsLinkSwitchDto(bool Enabled);

/// <summary>
/// Events and QR links per district / club (plan E4, E5, E12). The link follows the events_qr module: it is created on
/// first touch (status) and switched off when the module is removed. Access: EventsLinkService (SuperAdmin
/// any; a district: its District Admins; a club: its Club Admins or a District Admin with all-clubs access).
/// </summary>
[ApiController]
[Authorize]
[Route("api/events-links")]
public class EventsLinksController(EventsLinkService links, ILogger<EventsLinksController> log) : ControllerBase
{
    private int MemberId => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    /// <summary>Districts and clubs the caller manages where the module is on. Opening one (below) links it;
    /// linkedOnly: just those already linked (a SuperAdmin's full list holds every club).</summary>
    [HttpGet]
    public async Task<IActionResult> List([FromServices] Microsoft.Extensions.Options.IOptions<EventsOptions> opt, CancellationToken ct,
        [FromQuery] bool linkedOnly = false)
    {
        await GrantSuperAdminAsync(opt.Value, ct);
        return Ok(await links.ListManageableAsync(MemberId, linkedOnly));
    }

    /// <summary>Link status; links the scope on first touch.</summary>
    [HttpGet("{scopeType}/{scopeId:int}")]
    public Task<IActionResult> Status(string scopeType, int scopeId, [FromServices] Microsoft.Extensions.Options.IOptions<EventsOptions> opt,
        CancellationToken ct) =>
        CallEventsAsync(scopeType, scopeId, async () =>
        {
            await GrantSuperAdminAsync(opt.Value, ct);
            return Ok(await links.EnsureLinkedAsync(MemberId, scopeType, scopeId, ct) ?? new EventsLinkRow(scopeType, scopeId, "", null, null));
        }, needsModule: true);

    /// <summary>A SuperAdmin opening Events gets Events super_admin now, not at the nightly sync. A failure only logs:
    /// the page still loads and the nightly sync tries again.</summary>
    private async Task GrantSuperAdminAsync(EventsOptions o, CancellationToken ct)
    {
        if (!o.Usable) return;
        try { await links.EnsureSuperAdminGrantedAsync(MemberId, o.GrantSuperAdmin, ct); }
        catch (Exception ex) when (ex is EventsException or HttpRequestException or OperationCanceledException)
        {
            log.LogWarning("Events super_admin grant on open failed: {Reason}", ex is EventsException e ? $"Events {e.Status} {e.Code}" : ex.GetType().Name);
        }
    }

    /// <summary>Follows module assignment: brings the link in line with the module (on: link + sync; off: link off,
    /// data stays in Events). enabled must match the module: turn Events on or off with the module itself.</summary>
    [HttpPut("{scopeType}/{scopeId:int}")]
    public Task<IActionResult> Switch(string scopeType, int scopeId, [FromBody] EventsLinkSwitchDto dto, CancellationToken ct) =>
        CallEventsAsync(scopeType, scopeId, async () =>
        {
            var moduleOn = await links.ModuleOnAsync(scopeType, scopeId);
            if (dto.Enabled && !moduleOn) return ModuleOff(scopeType);
            if (!dto.Enabled && moduleOn)
                return Conflict(new { code = "EVENTS_MODULE_ON", message = "Events and QR is on for every district and club. Turn it off for all in Settings > Features." });
            return Ok(await links.EnsureLinkedAsync(MemberId, scopeType, scopeId, ct) ?? new EventsLinkRow(scopeType, scopeId, "", null, null));
        }, needsModule: false);

    [HttpPost("{scopeType}/{scopeId:int}/sync")]
    public Task<IActionResult> Sync(string scopeType, int scopeId, CancellationToken ct) =>
        CallEventsAsync(scopeType, scopeId, async () =>
        {
            var link = await links.EnsureLinkedAsync(MemberId, scopeType, scopeId, ct);
            if (link?.EventsOrgId == null || link.Enabled != true)
                return BadRequest(new { message = "Events is not switched on here." });
            return Ok(await links.SyncRolesAsync(scopeType, scopeId, link.EventsOrgId, ct));
        }, needsModule: true);

    /// <summary>SuperAdmin: give ROW SuperAdmins Events super_admin now instead of at the nightly sync.</summary>
    [HttpPost("platform-admins/sync")]
    public async Task<IActionResult> SyncPlatformAdmins([FromServices] Microsoft.Extensions.Options.IOptions<EventsOptions> opt, CancellationToken ct)
    {
        if (!await links.IsSuperAdminAsync(MemberId)) return StatusCode(403, new { message = "Only a super admin can do this." });
        try { return Ok(await links.SyncPlatformAdminsAsync(opt.Value.GrantSuperAdmin, ct)); }
        catch (EventsException e)
        {
            log.LogWarning("Events platform admin sync failed: {Status} {Code}", e.Status, e.Code);
            return StatusCode(503, new { code = "EVENTS_UNAVAILABLE", message = "Events is unavailable right now. Try again in a few minutes." });
        }
    }

    private async Task<IActionResult?> GuardAsync(string scopeType, int scopeId, bool needsModule)
    {
        if (!EventsLinkService.ValidScope(scopeType)) return BadRequest(new { message = "Scope must be district or club." });
        if (!await links.ManagesAsync(MemberId, scopeType, scopeId))
            return StatusCode(403, new { message = scopeType == EventsLinkService.District
                ? "Only the district's admins can manage Events for the district."
                : "Only the club's admins can manage Events for the club." });
        if (needsModule && !await links.ModuleOnAsync(scopeType, scopeId)) return ModuleOff(scopeType);
        return null;
    }

    private ObjectResult ModuleOff(string scopeType) => StatusCode(403, new
    {
        code = "EVENTS_MODULE_OFF",
        message = $"Events and QR is not part of the plan of this {(scopeType == EventsLinkService.District ? "district" : "club")}.",
    });

    private async Task<IActionResult> CallEventsAsync(string scopeType, int scopeId, Func<Task<IActionResult>> action, bool needsModule)
    {
        if (await GuardAsync(scopeType, scopeId, needsModule) is { } no) return no;
        try { return await action(); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (Exception ex) when (ex is EventsException or HttpRequestException or OperationCanceledException)
        {
            log.LogWarning("Events link {ScopeType} {ScopeId} failed: {Reason}", scopeType, scopeId,
                ex is EventsException e ? $"Events {e.Status} {e.Code}" : ex.GetType().Name);
            return StatusCode(503, new { code = "EVENTS_UNAVAILABLE", message = "Events is unavailable right now. Try again in a few minutes." });
        }
    }
}
