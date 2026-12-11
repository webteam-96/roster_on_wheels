using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ClubsController : ControllerBase
{
    private readonly IClubService _clubService;
    private readonly IAuditLogService _auditLog;
    private readonly string _connectionString;

    private readonly AdminYearGuard _guard;

    public ClubsController(AdminYearGuard guard, IClubService clubService, IAuditLogService auditLog, IConfiguration configuration)
    {
        _guard = guard;
        _clubService = clubService;
        _auditLog = auditLog;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
    }

    // Phase 4 kill-switch helper: drill-down into a club is blocked if the club, its
    // district, or its zone is inactive. Even SA must reactivate before managing — only
    // GetById and Update bypass so the Edit dialog still works.
    private async Task<bool> IsClubDrillReachableAsync(int clubId)
    {
        using var conn = RowDb.Connect(_connectionString);
        await conn.OpenAsync();
        var count = await conn.ExecuteScalarAsync<int>(@"
            SELECT COUNT(*) FROM club_master c
            JOIN district_master d ON d.pk_district_id = c.fk_district_id
            JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
            WHERE c.pk_club_id = @Id
              AND c.IsActive = 1 AND c.isdeleted = 0
              AND d.IsActive = 1 AND d.isdeleted = 0
              AND z.IsActive = 1 AND z.isdeleted = 0",
            new { Id = clubId });
        return count > 0;
    }

    [HttpGet]
    [MaxPageSize(PageClamp.TenantMax)] // only with districtId or zoneId (one district's or zone's clubs, for pickers); see below
    public async Task<ActionResult<PagedResult<ClubListDto>>> GetAll(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 12,
        [FromQuery] string? search = null,
        [FromQuery] int? districtId = null,
        [FromQuery] string? city = null,
        [FromQuery] string? meetingDay = null,
        [FromQuery] int? isActive = null,
        [FromQuery] int? zoneId = null,
        [FromQuery] bool includeInactive = false)
    {
        if (districtId is not > 0 && zoneId is not > 0) pageSize = PageClamp.Size(pageSize); // SEC-API-002: was every club in one response
        // user 2026-10-08: Rotaract clubs only for SuperAdmin (District / Club Admin screens hide them).
        var result = await _clubService.GetAllAsync(page, pageSize, search, districtId, city, meetingDay, isActive, zoneId,
            excludeRotaract: ClubScopeSql.HideRotaract(UserPermissionHelper.IsSuperAdmin(User)),
            // includeInactive = Club master listing only (SuperAdmin); everyone else sees live clubs.
            includeInactive: includeInactive && IsSuperAdmin(), viewer: User);
        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<ClubDetailDto>> GetById(int id)
    {
        var club = await _clubService.GetByIdAsync(id);
        if (club == null)
            return NotFound(new { message = "Club not found" });
        return Ok(club);
    }

    [HttpGet("{id}/members")]
    public async Task<ActionResult<PagedResult<ClubMemberDto>>> GetMembers(
        int id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null,
        [FromQuery] int? year = null,
        [FromQuery] string? email = null,
        [FromQuery] string? rotaryId = null,
        [FromQuery] string? districtNumber = null,
        [FromQuery] string? designation = null,
        [FromQuery] string? classification = null,
        [FromQuery] string? familyMemberName = null,
        [FromQuery] string? sort = null)
    {
        if (!string.IsNullOrWhiteSpace(sort) && ClubService.MemberSortSql(sort) == null)
            return BadRequest(new { message = "Sort must be one of: name, joined, type (a leading - for descending)." });

        var club = await _clubService.GetByIdAsync(id);
        if (club == null)
            return NotFound(new { message = "Club not found" });

        // Phase 4 kill-switch: block drill-down if club/district/zone chain has any inactive link.
        // upstream 2026-10-21: SuperAdmin may still SEE the members of an inactive club / district / zone
        // (read-only); everyone else stays blocked.
        if (!IsSuperAdmin() && !await IsClubDrillReachableAsync(id))
            return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access members." });

        var result = await _clubService.GetMembersAsync(id, page, pageSize, search, year,
            email, rotaryId, districtNumber, designation, classification, familyMemberName,
            MemberPrivacyHelper.GetViewerMemberId(User), sort);
        return Ok(result);
    }

    // Distinct years available for the members-page Year filter (COG/club 31598 use case).
    [HttpGet("{id}/members/years")]
    public async Task<ActionResult<List<int>>> GetMemberYears(int id)
    {
        var club = await _clubService.GetByIdAsync(id);
        if (club == null)
            return NotFound(new { message = "Club not found" });
        // upstream 2026-10-21: SuperAdmin may still SEE the members of an inactive club / district / zone
        // (read-only); everyone else stays blocked.
        if (!IsSuperAdmin() && !await IsClubDrillReachableAsync(id))
            return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access members." });

        var years = await _clubService.GetMemberDesignationYearsAsync(id);
        return Ok(years);
    }

    // Member directory download (Excel or printable PDF). Managers only — the club's Admin / AG, its district Admin,
    // SuperAdmin — not every member who may read the list: a whole-club file of contact details is a bulk export.
    // Same filters as GET {id}/members; rows keep each member's privacy flags. Every download is audit-logged.
    [HttpGet("{id}/members/export")]
    public async Task<IActionResult> ExportMembers(
        int id,
        [FromQuery] string format = "xlsx",
        [FromQuery] string? search = null,
        [FromQuery] int? year = null,
        [FromQuery] string? designation = null,
        [FromQuery] string? classification = null)
    {
        format = format.ToLowerInvariant();
        if (format is not ("xlsx" or "pdf"))
            return BadRequest(new { message = "format must be xlsx or pdf" });

        var club = await _clubService.GetByIdAsync(id);
        if (club == null)
            return NotFound(new { message = "Club not found" });
        if (!await ScopeWriteGuardMiddleware.AllowedAsync(_connectionString, GetCurrentMemberId(), true, id))
            return StatusCode(403, new { message = "Only the club's managers can download the member directory." });

        // shortcut: one page of up to 5,000 rows; the largest club (COG) holds about 1,100. Page it if a club ever passes 5,000.
        var members = (await _clubService.GetMembersAsync(id, 1, 5000, search, year, null, null, null, designation,
            classification, null, MemberPrivacyHelper.GetViewerMemberId(User))).Items;

        var bytes = format == "pdf"
            ? MemberDirectoryExportBuilder.BuildPdf(club.ClubName, members)
            : MemberDirectoryExportBuilder.BuildExcel(club.ClubName, members);

        await _auditLog.LogAsync(GetCurrentMemberId(), "EXPORT", "club_members", id, club.ClubName,
            new { format, count = members.Count, search, year, designation, classification }, HttpContext);

        var safeName = string.Concat(club.ClubName.Select(ch => Path.GetInvalidFileNameChars().Contains(ch) ? '_' : ch));
        var stem = $"{safeName} members {DateTime.UtcNow:yyyy-MM-dd}";
        return format == "pdf"
            ? File(bytes, "application/pdf", stem + ".pdf")
            : File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", stem + ".xlsx");
    }

    // Printable outputs for meetings and mailings: Avery mailing labels, name badges, folded table tents (PDF).
    // Same managers-only rule and audit log as the export. paper = a4 | letter. Labels skip members with no postal
    // address; the X-Members-Without-Address header says how many were skipped.
    [HttpGet("{id}/members/print")]
    public async Task<IActionResult> PrintMembers(int id, [FromQuery] string kind = "badges", [FromQuery] string paper = "a4",
        [FromQuery] string? search = null)
    {
        kind = kind.ToLowerInvariant();
        paper = paper.ToLowerInvariant();
        if (kind is not ("labels" or "badges" or "tents") || paper is not ("a4" or "letter"))
            return BadRequest(new { message = "kind must be labels, badges or tents; paper must be a4 or letter" });

        var club = await _clubService.GetByIdAsync(id);
        if (club == null)
            return NotFound(new { message = "Club not found" });
        if (!await ScopeWriteGuardMiddleware.AllowedAsync(_connectionString, GetCurrentMemberId(), true, id))
            return StatusCode(403, new { message = "Only the club's managers can print member labels and badges." });

        // shortcut: one page of up to 5,000 rows, as in ExportMembers.
        var list = (await _clubService.GetMembersAsync(id, 1, 5000, search, null, null, null, null, null, null, null,
            MemberPrivacyHelper.GetViewerMemberId(User))).Items
            .OrderBy(m => m.MemberName, StringComparer.OrdinalIgnoreCase).ToList();

        var addresses = new Dictionary<int, IReadOnlyList<string>>();
        if (kind == "labels" && list.Count > 0)
        {
            await using var conn = RowDb.Connect(_connectionString);
            // Home address first, business as the fallback; the newest row wins inside each type.
            var rows = await conn.QueryAsync<(int MemberId, string? AddressType, string? Address, string? City, string? State, string? PinCode, string? Country)>(@"
                SELECT a.fk_member_master_profile_id, a.AddressType, a.Address, a.City, a.State, a.PinCode, c.CountryName
                FROM member_address_details a
                LEFT JOIN country_master c ON c.pk_country_id = a.fk_country_id
                WHERE a.fk_member_master_profile_id IN @Ids AND IFNULL(a.isdeleted, 0) = 0
                ORDER BY a.fk_member_master_profile_id, (a.AddressType = 'Residential') DESC, a.pk_member_address_details_id DESC",
                new { Ids = list.Select(m => m.Id).ToArray() });
            foreach (var r in rows)
            {
                if (addresses.ContainsKey(r.MemberId)) continue;
                var lines = MemberPrintBuilder.AddressLines(r.Address, r.City, r.State, r.PinCode, r.Country);
                if (lines.Count > 0) addresses[r.MemberId] = lines;
            }
        }

        var people = list.Select(m => new PrintMember(
            m.MemberName,
            m.ClassificationProfession,
            string.Join(", ", m.Roles.Append(m.Designation ?? "")
                .Where(s => !string.IsNullOrWhiteSpace(s) && !s.Equals("Member", StringComparison.OrdinalIgnoreCase)).Distinct()),
            addresses.GetValueOrDefault(m.Id) ?? [])).ToList();

        var letter = paper == "letter";
        // No member has a postal address: say so instead of printing a blank sheet (QA 2026-11-23).
        if (kind == "labels" && people.All(p => p.AddressLines.Count == 0))
            return BadRequest(new { message = "None of these members has a postal address, so there are no labels to print. Add home or business addresses to member profiles first." });

        var bytes = kind switch
        {
            "labels" => MemberPrintBuilder.Labels(people, letter),
            "tents" => MemberPrintBuilder.TableTents(people, club.ClubName, letter),
            _ => MemberPrintBuilder.Badges(people, club.ClubName, letter),
        };

        await _auditLog.LogAsync(GetCurrentMemberId(), "EXPORT", "club_members", id, club.ClubName,
            new { kind, paper, count = people.Count, search }, HttpContext);

        if (kind == "labels")
            Response.Headers["X-Members-Without-Address"] = people.Count(p => p.AddressLines.Count == 0).ToString();
        var safeName = string.Concat(club.ClubName.Select(ch => Path.GetInvalidFileNameChars().Contains(ch) ? '_' : ch));
        return File(bytes, "application/pdf", $"{safeName} {kind} {DateTime.UtcNow:yyyy-MM-dd}.pdf");
    }

    // The "COG" catch-all club — its member rows carry a past-DG label in
    // club_members.Designation ("3292 Dg 2025 - 26") instead of a real classification.
    private static int CogClubId => RotaryApi.Services.Brand.CogClubId;

    // Current district + Rotary year for one COG member, so the member edit form can
    // pre-fill the two pickers. Open to any authenticated user — same access model as
    // GET honorary-status: the value isn't sensitive and Club Admins see it read-only.
    // Writing stays SuperAdmin-only (the PUT below).
    [HttpGet("{id}/members/{memberId}/cog-designation")]
    public async Task<ActionResult> GetCogDesignation(int id, int memberId)
    {
        if (id != CogClubId)
            return Ok(new { districtNumber = (string?)null, yearLabel = (string?)null });

        var (districtNumber, yearLabel) = await _clubService.GetCogDesignationAsync(id, memberId);
        return Ok(new { districtNumber, yearLabel });
    }

    // SuperAdmin sets a COG member's District Number + Rotary Year. The pair is
    // stored back into club_members.Designation (COG row only) in the canonical
    // "NNNN Dg YYYY - YY" shape — no new column, so nothing to apply by hand on prod.
    // Members only VIEW the result (GET {id}/members returns cogDistrictNumber +
    // cogYear); there is no mobile write path.
    [HttpPut("{id}/members/{memberId}/cog-designation")]
    public async Task<ActionResult> UpdateCogDesignation(int id, int memberId, [FromBody] UpdateCogDesignationDto dto)
    {
        var denied = await _guard.ClubYearlessAsync(User, id);
        if (denied != null) return denied;

        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can change the COG district and year." });

        if (id != CogClubId)
            return BadRequest(new { message = "District/year is only maintained for the COG club." });

        var districtNumber = (dto?.DistrictNumber ?? string.Empty).Trim();
        var yearLabel = (dto?.YearLabel ?? string.Empty).Trim();

        if (!System.Text.RegularExpressions.Regex.IsMatch(districtNumber, @"^\d{3,5}$"))
            return BadRequest(new { message = "District number must be 3-5 digits." });
        if (!System.Text.RegularExpressions.Regex.IsMatch(yearLabel, @"^\d{4}-\d{2}$"))
            return BadRequest(new { message = "Year must be a Rotary year label such as 2025-26." });

        var updated = await _clubService.UpdateCogDesignationAsync(id, memberId, districtNumber, yearLabel, GetCurrentMemberId());
        if (!updated)
            return NotFound(new { message = "This member has no COG membership row." });

        await _auditLog.LogAsync(GetCurrentMemberId(), "UPDATE", "club_member_cog_designation", memberId,
            $"{districtNumber} / {yearLabel}", new { clubId = id, memberId, districtNumber, yearLabel }, HttpContext);

        return Ok(new { districtNumber, yearLabel });
    }

    [HttpGet("{id}/terminated-members")]
    public async Task<ActionResult<PagedResult<TerminatedMemberDto>>> GetTerminatedMembers(
        int id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null)
    {
        // Inactive club / district / zone hides its members (terminated list too); Super Admin may still see them (RIZones 2026-10-21).
        if (!IsSuperAdmin() && !await IsClubDrillReachableAsync(id))
            return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access members." });
        var result = await _clubService.GetTerminatedMembersAsync(id, page, pageSize, search);
        return Ok(result);
    }

    [HttpPost]
    public async Task<ActionResult<object>> Create([FromBody] CreateClubDto dto)
    {
        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can create clubs." });

        try
        {
            var id = await _clubService.CreateAsync(dto, GetCurrentMemberId());
            await _auditLog.LogAsync(GetCurrentMemberId(), "CREATE", "club", id, dto.ClubName, dto, HttpContext);
            return CreatedAtAction(nameof(GetById), new { id }, new { id });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPut("{id}")]
    public async Task<ActionResult> Update(int id, [FromBody] UpdateClubDto dto)
    {
        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can update clubs." });

        var existing = await _clubService.GetByIdAsync(id);
        if (existing == null)
            return NotFound(new { message = "Club not found" });

        try
        {
            await _clubService.UpdateAsync(id, dto, GetCurrentMemberId());
            await _auditLog.LogAsync(GetCurrentMemberId(), "UPDATE", "club", id, dto.ClubName, dto, HttpContext);
            return NoContent();
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpDelete("{id}")]
    public async Task<ActionResult> Delete(int id)
    {
        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can delete clubs." });

        var existing = await _clubService.GetByIdAsync(id);
        if (existing == null)
            return NotFound(new { message = "Club not found" });

        await _clubService.DeleteAsync(id, GetCurrentMemberId());
        await _auditLog.LogAsync(GetCurrentMemberId(), "DELETE", "club", id, existing.ClubName, null, HttpContext);
        return NoContent();
    }

    [HttpPost("{id}/members")]
    public async Task<ActionResult<object>> AddMember(int id, [FromBody] AddClubMemberDto dto)
    {
        var denied = await _guard.ClubYearlessAsync(User, id);
        if (denied != null) return denied;
        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can add members to clubs." });

        var club = await _clubService.GetByIdAsync(id);
        if (club == null)
            return NotFound(new { message = "Club not found" });

        try
        {
            var memberId = await _clubService.AddMemberAsync(id, dto, GetCurrentMemberId());
            return Ok(new { id = memberId });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpDelete("{id}/members/{memberId}")]
    public async Task<ActionResult> RemoveMember(int id, int memberId, [FromQuery] string? reason = null, [FromQuery] string? reasonCode = null)
    {
        var denied = await _guard.ClubYearlessAsync(User, id);
        if (denied != null) return denied;

        if (!IsSuperAdminOrAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin or Club Admin can remove members from clubs." });

        var club = await _clubService.GetByIdAsync(id);
        if (club == null)
            return NotFound(new { message = "Club not found" });

        await using (var conn = new MySqlConnector.MySqlConnection(_connectionString))
        {
            // DEEP-MEM-MBD-01: someone who is not a member of this club answered 204 as if removed
            if (await conn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM club_members WHERE fk_club_id = @id AND fk_member_master_profile_id = @memberId AND isdeleted = 0",
                    new { id, memberId }) == 0)
                return NotFound(new { message = "This person is not a member of this club." });
            if (!await RiCodes.IsValidAsync(conn, "termination_reason", reasonCode))
                return BadRequest(new { message = "Pick a termination reason from the RI list." });
        }
        await _clubService.RemoveMemberAsync(id, memberId, GetCurrentMemberId(), reason, reasonCode);
        return NoContent();
    }

    // Returns what will be deleted across all modules if this member is removed from this club.
    // Frontend calls this BEFORE the actual delete to show a confirmation popup.
    [HttpGet("{id}/members/{memberId}/removal-preview")]
    public async Task<ActionResult<MemberRemovalPreviewDto>> GetRemovalPreview(int id, int memberId)
    {
        if (!IsSuperAdminOrAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin or Club Admin can preview member removal." });

        var preview = await _clubService.GetMemberRemovalPreviewAsync(id, memberId);
        if (preview == null)
            return NotFound(new { message = "Member or club not found." });

        return Ok(preview);
    }

    [HttpPost("upload")]
    public async Task<ActionResult<object>> Upload(IFormFile file)
    {
        if (!IsSuperAdmin())
            return StatusCode(403, new { message = "Only SuperAdmin can upload club logos." });

        if (file == null || file.Length == 0)
            return BadRequest(new { message = "No file uploaded" });

        var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
        var extension = Path.GetExtension(file.FileName).ToLower();
        if (!allowedExtensions.Contains(extension))
            return BadRequest(new { message = "Invalid file type. Allowed: jpg, jpeg, png, gif, webp" });

        if (file.Length > 5 * 1024 * 1024)
            return BadRequest(new { message = "File size must be less than 5MB" });

        var path = await _clubService.UploadLogoAsync(file);
        return Ok(new { path });
    }

    // ── Logos (Club + Rotary) — used by /clubs/{id}/website-data/logos ──
    // Two separate logo URLs per club, stored on club_master so the Club Logo
    // edited here automatically matches the Club Logo on the club add/edit page
    // (same column). Rotary Logo is a NEW per-club image — not the standard
    // Rotary International mark, but the club's branded variant.
    //
    // Upload flow: frontend POSTs the file bytes to /api/clubs/upload (existing
    // endpoint, returns a filename), then PUTs the filename here via setLogos.
    // We never receive the file bytes on this endpoint — only the saved filename.

    public class ClubLogosDto
    {
        public string? ClubLogoUrl   { get; set; }
        public string? RotaryLogoUrl { get; set; }
    }

    public class SetClubLogosDto
    {
        // Either field optional — null means "leave unchanged", empty string means "clear".
        public string? ClubLogoPath   { get; set; }
        public string? RotaryLogoPath { get; set; }
    }

    [HttpGet("{id:int}/logos")]
    public async Task<ActionResult<ClubLogosDto>> GetLogos(int id)
    {
        var (clubLogo, rotaryLogo) = await _clubService.GetLogosAsync(id);
        return Ok(new ClubLogosDto
        {
            ClubLogoUrl   = BuildClubLogoUrl(clubLogo),
            RotaryLogoUrl = BuildRotaryLogoUrl(id, rotaryLogo),
        });
    }

    [HttpPut("{id:int}/logos")]
    public async Task<ActionResult> SetLogos(int id, [FromBody] SetClubLogosDto dto)
    {
        var yearDenied = await _guard.ClubYearlessAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin())
            return StatusCode(403, new { message = "Access denied." });
        await _clubService.SetLogosAsync(id, dto.ClubLogoPath, dto.RotaryLogoPath, GetCurrentMemberId());
        return Ok(new { message = "Logos saved." });
    }

    // ── Per-logo upload endpoints (2026-06-25 per user) ─────────────────
    // Club logos go to /Documents/group/<file> — same folder legacy club
    // logos already live in. Edit on this page → reflects on club add/edit
    // page AND on the public website (one column, one folder).
    [HttpPost("{id:int}/upload-club-logo")]
    public async Task<ActionResult<object>> UploadClubLogo(int id, IFormFile file)
    {
        var yearDenied = await _guard.ClubYearlessAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin())
            return StatusCode(403, new { message = "Access denied." });
        var (err, _) = ValidateImage(file);
        if (err != null) return BadRequest(new { message = err });

        var fileName = await _clubService.UploadClubLogoToGroupAsync(file);
        return Ok(new { path = fileName });
    }

    // Rotary logos go to /Documents/WebsiteData/Group{clubId}/LOGO/<file>.
    [HttpPost("{id:int}/upload-rotary-logo")]
    public async Task<ActionResult<object>> UploadRotaryLogo(int id, IFormFile file)
    {
        var yearDenied = await _guard.ClubYearlessAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin())
            return StatusCode(403, new { message = "Access denied." });
        var (err, _) = ValidateImage(file);
        if (err != null) return BadRequest(new { message = err });

        var fileName = await _clubService.UploadRotaryLogoToGroupAsync(id, file);
        return Ok(new { path = fileName });
    }

    private static (string? Error, string? Ext) ValidateImage(IFormFile file)
    {
        if (file == null || file.Length == 0) return ("No file uploaded", null);
        var allowed = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
        var ext = Path.GetExtension(file.FileName).ToLower();
        if (!allowed.Contains(ext)) return ("Invalid file type. Allowed: jpg, jpeg, png, gif, webp", null);
        if (file.Length > 5 * 1024 * 1024) return ("File size must be less than 5 MB", null);
        return (null, ext);
    }

    // Club logo URL builder. Stored values can be:
    //   • Full path "/Documents/group/xxx.png" or "/uploads/club/xxx.jpg" → use as-is
    //   • http(s):// absolute → use as-is
    //   • Bare filename like "club_logo_xyz.png" → land in /Documents/group/<file>
    //     (the new convention; legacy "/uploads/club/" callers are NOT affected
    //     because they would have stored a slash-prefixed path)
    private static string? BuildClubLogoUrl(string? stored)
    {
        if (string.IsNullOrWhiteSpace(stored)) return null;
        if (stored.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return stored;
        if (stored.StartsWith("/")) return stored;
        return "/Documents/group/" + stored;
    }

    // Rotary logo URL builder — per-club folder convention.
    //   • Full path or URL → use as-is
    //   • Bare filename → /Documents/WebsiteData/Group{clubId}/LOGO/<file>
    private static string? BuildRotaryLogoUrl(int clubId, string? stored)
    {
        if (string.IsNullOrWhiteSpace(stored)) return null;
        if (stored.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return stored;
        if (stored.StartsWith("/")) return stored;
        return $"/Documents/WebsiteData/Group{clubId}/LOGO/" + stored;
    }

    private bool IsSuperAdmin()
    {
        return UserPermissionHelper.IsSuperAdmin(User);
    }

    private bool IsSuperAdminOrAdmin()
    {
        return UserPermissionHelper.IsSuperAdmin(User) || UserPermissionHelper.IsAdmin(User);
    }

    private int GetCurrentMemberId()
    {
        return int.Parse(User.FindFirst("memberId")?.Value ?? "0");
    }
}
