using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

// Year-wise project endpoints. Routes that target a specific project now carry yearId
// alongside the id, because each year-wise table starts its PK at 1 — the id alone is
// ambiguous (PK=5 could exist in 2024_25 AND 2025_26 as two different projects).
[ApiController]
[Authorize]
public class ProjectsController : ControllerBase
{
    private readonly IProjectService _service;
    private readonly string _connectionString;
    private readonly IClubSiteCachePurger _purger;


    private readonly AdminYearGuard _guard;

    public ProjectsController(IProjectService service, IConfiguration configuration, IClubSiteCachePurger purger, AdminYearGuard guard)
    {
        _guard = guard;
        _service = service;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        _purger = purger;
    }

    private int GetUserId() => int.Parse(User.FindFirst("memberId")?.Value ?? "0");

    [HttpGet("api/clubs/{clubId}/projects")]
    public async Task<ActionResult<PagedResult<ProjectListDto>>> GetByClub(
        int clubId,
        [FromQuery] int moduleId,
        [FromQuery] int yearId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null,
        [FromQuery] string? projectType = null)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var result = await _service.GetByClubAsync(clubId, moduleId, yearId, page, pageSize, search, projectType);
        return Ok(result);
    }

    [HttpGet("api/clubs/{clubId}/projects/{yearId}/{id}")]
    public async Task<ActionResult<ProjectDetailDto>> GetById(int clubId, int yearId, int id)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var result = await _service.GetByIdAsync(id, yearId, clubId);
        if (result == null) return NotFound(new { message = "Project not found." });
        return Ok(result);
    }

    [HttpPost("api/clubs/{clubId}/projects")]
    public async Task<ActionResult> Create(int clubId, [FromBody] CreateProjectDto dto)
    {
        if (dto.Photos == null || dto.Photos.Count == 0)
            return BadRequest(new { message = "At least 1 photo is required to save this project." });
        if (ProjectNumbers.Validate(dto.ProjectCost, dto.AmountSanctioned, dto.AmountReceived, dto.AmountSpent, dto.DirectBeneficiaries, dto.ManHours,
            dto.RotariansInvolved, dto.RotaractorsInvolved, dto.RccInvolved) is { } numberError) return BadRequest(new { message = numberError });
        if (ProjectNumbers.ValidateAttendance(dto.AttendancePercentage) is { } attendanceError) return BadRequest(new { message = attendanceError });

        // project_date decides the year-partitioned table, so a typo'd year creates a junk
        // rotary year that pollutes the public year filter. See Services/ProjectDateValidator.
        var dateError = ProjectDateValidator.Validate(dto.ProjectDate);
        if (dateError == null)
        {
            // The DATE decides the year, so the date is what gets authorised.
            var deniedCreate = await _guard.ClubYearForDateAsync(User, clubId, dto.ProjectDate);
            if (deniedCreate != null) return deniedCreate;
        }
        if (dateError != null) return BadRequest(new { message = dateError });

        var id = await _service.CreateAsync(clubId, dto, GetUserId());
        _purger.PurgeByClub(clubId);
        return Ok(new { id });
    }

    [HttpPut("api/clubs/{clubId}/projects/{yearId}/{id}")]
    public async Task<ActionResult> Update(int clubId, int yearId, int id, [FromBody] UpdateProjectDto dto)
    {
        // The {yearId} in the route IS the record's stored year — it selects the
        // year-partitioned table the row lives in, so it cannot be spoofed to
        // reach a row in another year.
        var deniedYear = await _guard.ClubYearAsync(User, clubId, yearId);
        if (deniedYear != null) return deniedYear;
        if (dto.Photos == null || dto.Photos.Count == 0)
            return BadRequest(new { message = "At least 1 photo is required to save this project." });
        if (ProjectNumbers.Validate(dto.ProjectCost, dto.AmountSanctioned, dto.AmountReceived, dto.AmountSpent, dto.DirectBeneficiaries, dto.ManHours,
            dto.RotariansInvolved, dto.RotaractorsInvolved, dto.RccInvolved) is { } numberError) return BadRequest(new { message = numberError });
        if (ProjectNumbers.ValidateAttendance(dto.AttendancePercentage) is { } attendanceError) return BadRequest(new { message = attendanceError });

        // Same year-table guard as Create. See Services/ProjectDateValidator.
        var dateError = ProjectDateValidator.Validate(dto.ProjectDate);
        if (dateError != null) return BadRequest(new { message = dateError });

        try
        {
            await _service.UpdateAsync(id, yearId, dto, GetUserId());
        }
        catch (RotaryApi.Services.CrossYearMoveRequiredException ex)
        {
            // Date now lands in a different rotary year. Don't update in place — tell the
            // frontend to confirm a cross-year move, which it triggers via the /move endpoint.
            return Conflict(new
            {
                requiresMove = true,
                fromYearId = ex.FromYearId,
                toYearId = ex.ToYearId,
                fromYearLabel = ex.FromYearLabel,
                toYearLabel = ex.ToYearLabel,
                message = $"This project's date moves it from {ex.FromYearLabel} to {ex.ToYearLabel}. " +
                          $"Move the project and its photos to {ex.ToYearLabel}? It will get a new ID there."
            });
        }

        _purger.PurgeByClub(clubId);
        return Ok(new { message = "Project updated successfully." });
    }

    // Cross-year move — called after the user confirms the dialog. The project (and its photos)
    // move from {yearId}'s tables to the year implied by dto.ProjectDate; it gets a new id there.
    // Returns the new location so the frontend can redirect.
    [HttpPost("api/clubs/{clubId}/projects/{yearId}/{id}/move")]
    public async Task<ActionResult> Move(int clubId, int yearId, int id, [FromBody] UpdateProjectDto dto)
    {
        if (dto.Photos == null || dto.Photos.Count == 0)
            return BadRequest(new { message = "At least 1 photo is required to save this project." });
        if (ProjectNumbers.Validate(dto.ProjectCost, dto.AmountSanctioned, dto.AmountReceived, dto.AmountSpent, dto.DirectBeneficiaries, dto.ManHours,
            dto.RotariansInvolved, dto.RotaractorsInvolved, dto.RccInvolved) is { } numberError) return BadRequest(new { message = numberError });
        if (ProjectNumbers.ValidateAttendance(dto.AttendancePercentage) is { } attendanceError) return BadRequest(new { message = attendanceError });

        // The move target year comes from this date — same guard. See Services/ProjectDateValidator.
        var dateError = ProjectDateValidator.Validate(dto.ProjectDate);
        if (dateError != null) return BadRequest(new { message = dateError });

        // ⚠️ A move changes the year, so BOTH ends must be yours: the year it is
        // leaving and the year it is going to. Checking only one would let a
        // single-year admin pull another year's project into theirs, or push one
        // of theirs somewhere they can no longer reach.
        var deniedFrom = await _guard.ClubYearAsync(User, clubId, yearId);
        if (deniedFrom != null) return deniedFrom;
        var deniedTo = await _guard.ClubYearForDateAsync(User, clubId, dto.ProjectDate);
        if (deniedTo != null) return deniedTo;

        try
        {
            var (newYearId, newId, newYearLabel) = await _service.MoveProjectAsync(id, yearId, dto, GetUserId());
            _purger.PurgeByClub(clubId);
            return Ok(new
            {
                message = $"Project moved to {newYearLabel} successfully.",
                newYearId,
                newId,
                newYearLabel
            });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("api/clubs/{clubId}/projects/{yearId}/{id}")]
    public async Task<ActionResult> Delete(int clubId, int yearId, int id)
    {
        // The {yearId} in the route IS the record's stored year — it selects the
        // year-partitioned table the row lives in, so it cannot be spoofed to
        // reach a row in another year.
        var deniedYear = await _guard.ClubYearAsync(User, clubId, yearId);
        if (deniedYear != null) return deniedYear;
        await _service.DeleteAsync(id, yearId, GetUserId());
        _purger.PurgeByClub(clubId);
        return Ok(new { message = "Project deleted successfully." });
    }

    [HttpGet("api/clubs/{clubId}/projects/years")]
    public async Task<ActionResult<List<ProjectYearDto>>> GetYears(int clubId, [FromQuery] int moduleId)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var result = await _service.GetYearsAsync(clubId, moduleId);
        return Ok(result);
    }

    [HttpGet("api/clubs/{clubId}/projects/ongoing")]
    public async Task<ActionResult<List<OngoingProjectDto>>> GetOngoing(
        int clubId,
        [FromQuery] int moduleId,
        [FromQuery] string? search = null,
        [FromQuery] int? yearId = null)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var result = await _service.GetOngoingAsync(clubId, moduleId, search, yearId);
        return Ok(result);
    }

    [HttpPost("api/clubs/{clubId}/projects/upload")]
    public async Task<ActionResult<object>> UploadImage(int clubId, IFormFile file, [FromQuery] int? projectId = null, [FromQuery] int? yearId = null, [FromQuery] bool strict = false)
    {
        // ⚠️ Honour the yearId the caller already sends. A 2025-26 admin editing
        // a 2025-26 project may add a photo to it — guarding the upload year-LESS
        // let them edit the project but refused its picture, which reads as a
        // broken upload rather than a permission rule. upload-document below
        // takes no year, so it stays year-less.
        var deniedUpload = yearId is int uy && uy > 0
            ? await _guard.ClubYearAsync(User, clubId, uy)
            : await _guard.ClubYearlessAsync(User, clubId);
        if (deniedUpload != null) return deniedUpload;

        // The web frontend shrinks photos in the browser before upload; the mobile app
        // sends the raw photo, so a large capture would fail the 5 MB size guard below.
        // Compress oversized images to ≤5 MB server-side FIRST (already-small uploads —
        // the web path — pass through untouched), so mobile behaves like web.
        file = RotaryApi.Services.ImageCompressor.EnsureWithinLimit(file);

        var v = RotaryApi.Services.ImageQualityValidator.Validate(file, strict);
        if (!v.Ok) return BadRequest(new { message = v.Error });

        var path = await _service.UploadImageAsync(file, clubId, projectId, yearId);
        return Ok(new { path, width = v.Width, height = v.Height, sizeBytes = v.SizeBytes });
    }

    [HttpPost("api/clubs/{clubId}/projects/upload-document")]
    public async Task<ActionResult<object>> UploadDocument(int clubId, IFormFile file)
    {
        var deniedUpload = await _guard.ClubYearlessAsync(User, clubId);
        if (deniedUpload != null) return deniedUpload;

        if (file == null || file.Length == 0)
            return BadRequest(new { message = "No file uploaded." });

        // Club Service Agenda / Minutes pages (web + mobile) also allow PNG / JPEG scans — keep in parity.
        var allowedExtensions = new[] { ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".png", ".jpg", ".jpeg" };
        var extension = Path.GetExtension(file.FileName).ToLower();
        if (!allowedExtensions.Contains(extension))
            return BadRequest(new { message = "Invalid file type. Allowed: pdf, doc, docx, xls, xlsx, ppt, pptx, txt, png, jpg, jpeg" });

        if (file.Length > 20 * 1024 * 1024)
            return BadRequest(new { message = "File size must be less than 10MB." });

        var path = await _service.UploadDocumentAsync(file, clubId);
        return Ok(new { path });
    }

    // A project (and photo) id from another club answers 404 (records live in year-wise tables).
    private async Task<bool> ProjectInClubAsync(int clubId, int yearId, int projectId, int? photoId = null)
    {
        await using var conn = new MySqlConnector.MySqlConnection(_connectionString);
        await conn.OpenAsync();
        var info = await HttpContext.RequestServices.GetRequiredService<IYearTableResolver>().ResolveByYearIdAsync(conn, yearId);
        if (info == null || await Dapper.SqlMapper.ExecuteScalarAsync<int?>(conn,
                $"SELECT 1 FROM `{info.ProjectsTable}` WHERE pk_project_id = @P AND fk_club_id = @C LIMIT 1", new { P = projectId, C = clubId }) != 1)
            return false;
        return photoId == null || await Dapper.SqlMapper.ExecuteScalarAsync<int?>(conn,
            $"SELECT 1 FROM `{info.PhotosTable}` WHERE pk_photo_id = @Ph AND fk_project_id = @P LIMIT 1", new { Ph = photoId, P = projectId }) == 1;
    }

    [HttpPost("api/clubs/{clubId}/projects/{yearId}/{id}/photos")]
    public async Task<ActionResult> AddPhoto(int clubId, int yearId, int id, [FromBody] ProjectPhotoInput dto)
    {
        // Photos live under the project, so they inherit the project's year.
        var deniedYear = await _guard.ClubYearAsync(User, clubId, yearId);
        if (deniedYear != null) return deniedYear;
        if (!await ProjectInClubAsync(clubId, yearId, id)) return NotFound(new { message = "Not found." });
        var photoId = await _service.AddPhotoAsync(id, yearId, dto.ImagePath, dto.Description, dto.IsPrimary, dto.SortOrder);
        return Ok(new { id = photoId });
    }

    [HttpDelete("api/clubs/{clubId}/projects/{yearId}/{projectId}/photos/{photoId}")]
    public async Task<ActionResult> DeletePhoto(int clubId, int yearId, int projectId, int photoId)
    {
        // Photos live under the project, so they inherit the project's year.
        var deniedYear = await _guard.ClubYearAsync(User, clubId, yearId);
        if (deniedYear != null) return deniedYear;
        if (!await ProjectInClubAsync(clubId, yearId, projectId, photoId)) return NotFound(new { message = "Not found." });
        await _service.DeletePhotoAsync(photoId, yearId);
        return Ok(new { message = "Photo deleted successfully." });
    }

    [HttpPut("api/clubs/{clubId}/projects/{yearId}/{projectId}/photos/{photoId}/primary")]
    public async Task<ActionResult> SetPrimaryPhoto(int clubId, int yearId, int projectId, int photoId)
    {
        // Photos live under the project, so they inherit the project's year.
        var deniedYear = await _guard.ClubYearAsync(User, clubId, yearId);
        if (deniedYear != null) return deniedYear;
        if (!await ProjectInClubAsync(clubId, yearId, projectId, photoId)) return NotFound(new { message = "Not found." });
        await _service.SetPrimaryPhotoAsync(projectId, photoId, yearId);
        return Ok(new { message = "Primary photo set successfully." });
    }

    // Public endpoint (no auth, with caching)
    [AllowAnonymous]
    [ResponseCache(Duration = 120)]
    [HttpGet("api/public/clubs/{clubId}/projects")]
    public async Task<ActionResult<PagedResult<ProjectPublicDto>>> GetPublic(
        int clubId,
        [FromQuery] int moduleId,
        [FromQuery] int yearId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var result = await _service.GetPublicAsync(clubId, moduleId, yearId, page, pageSize);
        return Ok(result);
    }
}
