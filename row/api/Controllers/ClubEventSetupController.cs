using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

public sealed record EventTypeDto(int Id, string Name);

public sealed class SaveEventTypeDto
{
    public string Name { get; set; } = "";
}

public sealed class EventTemplateDto
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImagePath { get; set; }
    public string? EventVenue { get; set; }
    public string? RegistrationLink { get; set; }
    public int? EventTypeId { get; set; }
    /// <summary>"HH:mm", the time of day events made from it start; the date is picked on the form.</summary>
    public string? StartTime { get; set; }
}

/// <summary>
/// A club's event types and event templates for its calendar (upcoming events; docs/plans/2026-12-03-clubrunner-gaps.md).
/// Reads: anyone who may see the club's events. Writes: the club's admins (AdminYearGuard, like the events themselves).
/// Deleting a type hides it from the pickers; events keep showing the name they were saved with.
/// </summary>
[ApiController]
[Authorize]
public class ClubEventSetupController : ControllerBase
{
    private const string Types = "api/clubs/{clubId:int}/event-types", Templates = "api/clubs/{clubId:int}/event-templates";
    private readonly AdminYearGuard _guard;
    private readonly string _cs;

    public ClubEventSetupController(AdminYearGuard guard, IConfiguration configuration)
    {
        _guard = guard;
        _cs = configuration.GetConnectionString("DefaultConnection")!;
    }

    private int MemberId => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    private async Task<ObjectResult?> UnreachableAsync(int clubId) =>
        await KillSwitchHelper.IsClubDrillReachableAsync(_cs, clubId) ? null
            : StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });

    private static string Clean(string? value, int max, string what)
    {
        var v = (value ?? "").Trim();
        if (v.Length == 0) throw new InvalidOperationException($"{what} is required.");
        if (v.Length > max) throw new InvalidOperationException($"{what} must be {max} characters or fewer.");
        return v;
    }

    // ===== Types =====

    [HttpGet(Types)]
    public async Task<IActionResult> ListTypes(int clubId)
    {
        if (await UnreachableAsync(clubId) is { } no) return no;
        await using var c = RowDb.Connect(_cs);
        return Ok(await c.QueryAsync<EventTypeDto>(
            "SELECT pk_event_type_id AS Id, name AS Name FROM upcoming_event_types WHERE fk_club_id = @clubId AND isdeleted = 0 ORDER BY name",
            new { clubId }));
    }

    [HttpPost(Types)]
    public async Task<IActionResult> AddType(int clubId, [FromBody] SaveEventTypeDto dto)
    {
        if (await _guard.ClubYearlessAsync(User, clubId) is { } denied) return denied;
        var name = Clean(dto.Name, 60, "The type name");
        await using var c = RowDb.Connect(_cs);
        if (await c.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM upcoming_event_types WHERE fk_club_id = @clubId AND isdeleted = 0 AND name = @name",
                new { clubId, name }) > 0)
            return BadRequest(new { message = "This club already has that type." });
        var id = await c.ExecuteScalarAsync<int>(@"
            INSERT INTO upcoming_event_types (fk_club_id, name, created_by, created_at) VALUES (@clubId, @name, @by, UTC_TIMESTAMP());
            SELECT LAST_INSERT_ID();", new { clubId, name, by = MemberId });
        return Ok(new EventTypeDto(id, name));
    }

    /// <summary>DEEP-MTG-EVT-05: rename a type. Events keep the name they were saved with.</summary>
    [HttpPut(Types + "/{id:int}")]
    public async Task<IActionResult> RenameType(int clubId, int id, [FromBody] SaveEventTypeDto dto)
    {
        if (await _guard.ClubYearlessAsync(User, clubId) is { } denied) return denied;
        var name = Clean(dto.Name, 60, "The type name");
        await using var c = RowDb.Connect(_cs);
        if (await c.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM upcoming_event_types WHERE fk_club_id = @clubId AND isdeleted = 0 AND name = @name AND pk_event_type_id <> @id",
                new { clubId, name, id }) > 0)
            return BadRequest(new { message = "This club already has that type." });
        // the SELECT, not the affected-row count, says whether it exists: saving the same name changes no row
        if (await c.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM upcoming_event_types WHERE pk_event_type_id = @id AND fk_club_id = @clubId AND isdeleted = 0",
                new { id, clubId }) == 0)
            return NotFound(new { message = "Type not found." });
        await c.ExecuteAsync("UPDATE upcoming_event_types SET name = @name WHERE pk_event_type_id = @id AND fk_club_id = @clubId",
            new { name, id, clubId });
        return Ok(new EventTypeDto(id, name));
    }

    [HttpDelete(Types + "/{id:int}")]
    public async Task<IActionResult> DeleteType(int clubId, int id)
    {
        if (await _guard.ClubYearlessAsync(User, clubId) is { } denied) return denied;
        await using var c = RowDb.Connect(_cs);
        return await c.ExecuteAsync(
            "UPDATE upcoming_event_types SET isdeleted = 1 WHERE pk_event_type_id = @id AND fk_club_id = @clubId AND isdeleted = 0",
            new { id, clubId }) > 0 ? NoContent() : NotFound(new { message = "Type not found." });
    }

    // ===== Templates =====

    private const string TemplateSelect = @"
        SELECT pk_template_id AS Id, name AS Name, title AS Title, description AS Description, image_path AS ImagePath,
               venue AS EventVenue, registration_link AS RegistrationLink, fk_event_type_id AS EventTypeId,
               DATE_FORMAT(start_time, '%H:%i') AS StartTime
        FROM upcoming_event_templates";

    [HttpGet(Templates)]
    public async Task<IActionResult> ListTemplates(int clubId)
    {
        if (await UnreachableAsync(clubId) is { } no) return no;
        await using var c = RowDb.Connect(_cs);
        return Ok(await c.QueryAsync<EventTemplateDto>(TemplateSelect + " WHERE fk_club_id = @clubId ORDER BY name", new { clubId }));
    }

    [HttpPost(Templates)]
    public async Task<IActionResult> AddTemplate(int clubId, [FromBody] EventTemplateDto dto)
    {
        if (await _guard.ClubYearlessAsync(User, clubId) is { } denied) return denied;
        var name = Clean(dto.Name, 100, "The template name");
        var title = Clean(dto.Title, CommsLimits.EventTitle, "Title");
        CommsLimits.Require(dto.EventVenue, CommsLimits.EventVenue, "Event Venue");
        CommsLimits.Require(dto.Description, CommsLimits.EventDescription, "Description");
        TimeSpan? start = null;
        if (!string.IsNullOrWhiteSpace(dto.StartTime))
        {
            if (!TimeSpan.TryParseExact(dto.StartTime, @"hh\:mm", null, out var t) || t >= TimeSpan.FromDays(1))
                return BadRequest(new { message = "Start time must look like 18:30." });
            start = t;
        }
        await using var c = RowDb.Connect(_cs);
        if (dto.EventTypeId is > 0 && await c.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM upcoming_event_types WHERE pk_event_type_id = @t AND fk_club_id = @clubId AND isdeleted = 0",
                new { t = dto.EventTypeId, clubId }) == 0)
            return BadRequest(new { message = "Pick one of this club's event types." });
        var id = await c.ExecuteScalarAsync<int>(@"
            INSERT INTO upcoming_event_templates (fk_club_id, name, title, description, image_path, venue, registration_link,
                fk_event_type_id, start_time, created_by, created_at)
            VALUES (@clubId, @name, @title, @Description, @ImagePath, @EventVenue, @RegistrationLink, @type, @start, @by, UTC_TIMESTAMP());
            SELECT LAST_INSERT_ID();",
            new
            {
                clubId, name, title, dto.Description, dto.ImagePath, dto.EventVenue, dto.RegistrationLink,
                type = dto.EventTypeId is > 0 ? dto.EventTypeId : null, start, by = MemberId,
            });
        return Ok(await c.QueryFirstAsync<EventTemplateDto>(TemplateSelect + " WHERE pk_template_id = @id", new { id }));
    }

    [HttpDelete(Templates + "/{id:int}")]
    public async Task<IActionResult> DeleteTemplate(int clubId, int id)
    {
        if (await _guard.ClubYearlessAsync(User, clubId) is { } denied) return denied;
        await using var c = RowDb.Connect(_cs);
        return await c.ExecuteAsync("DELETE FROM upcoming_event_templates WHERE pk_template_id = @id AND fk_club_id = @clubId",
            new { id, clubId }) > 0 ? NoContent() : NotFound(new { message = "Template not found." });
    }
}
