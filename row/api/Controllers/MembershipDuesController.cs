using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

[ApiController]
[Route("api/membership-dues")]
[Authorize]
public class MembershipDuesController : ControllerBase
{
    private readonly IMembershipDuesService _service;
    private readonly IWebHostEnvironment _env;
    private readonly string _connectionString;

    private readonly AdminYearGuard _guard;

    public MembershipDuesController(IMembershipDuesService service, IWebHostEnvironment env, IConfiguration configuration, AdminYearGuard guard)
    {
        _guard = guard;
        _service = service;
        _env = env;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
    }

    private int GetUserId() => int.Parse(User.FindFirst("memberId")?.Value ?? "0");

    private bool IsSuperAdminOrAdmin()
    {
        return UserPermissionHelper.IsSuperAdmin(User) || UserPermissionHelper.IsAdmin(User);
    }

    private bool IsSuperAdmin()
    {
        return UserPermissionHelper.IsSuperAdmin(User);
    }

    // Reads need a manager of the club that owns the campaign (its admins and AGs, its district's admins) or, for a
    // campaign without a club, of the district; SuperAdmin always. Was: any Admin could read any club's campaign (the
    // "clubId" claim this relied on is never issued).
    private async Task<bool> ManagesOwnerAsync(int clubId, int districtId) => clubId > 0
        ? await ScopeWriteGuardMiddleware.ReadAllowedAsync(_connectionString, GetUserId(), true, clubId, members: false)
        : districtId > 0 && await ScopeWriteGuardMiddleware.AllowedAsync(_connectionString, GetUserId(), false, districtId);

    // 404 for a campaign that does not exist, 403 for one the caller does not manage.
    private async Task<ActionResult?> ReadDeniedAsync(int duesId) =>
        await _service.GetDetailAsync(duesId) is not { } d ? NotFound(new { message = "Club dues not found." })
        : await ManagesOwnerAsync(d.FkClubId, d.FkDistrictId) ? null : Denied();

    private ObjectResult Denied() => StatusCode(403, new { message = "Access denied." });

    // SEC-IDOR-004: every action on a campaign, member fee or payment first proves the id exists (404) and that the
    // caller manages the club or district that owns it (403), by the same rule as the reads. No year rule here.
    private async Task<ActionResult?> WriteDeniedAsync(int id, MembershipDuesIdKind kind = MembershipDuesIdKind.Setup, int? routeDuesId = null)
    {
        var owner = await _guard.MembershipDuesOwnerAsync(id, kind);
        return AdminYearGuard.MembershipDuesDenial(owner?.DuesId, routeDuesId,
                owner is { } o && await ManagesOwnerAsync(o.ClubId, o.DistrictId)) switch
        {
            404 => NotFound(new { message = "Club dues not found." }),
            403 => Denied(),
            _ => null,
        };
    }

    // Email / currency flags are Super Admin only (RIZones 2026-11-09): anyone else's values are dropped,
    // so a club admin save keeps what Super Admin set.
    private void KeepSuperAdminFlags(CreateMembershipDuesDto dto)
    {
        if (IsSuperAdmin()) return;
        dto.NotifyEmail = null; dto.Currency = null;
    }

    private static string? ValidateImageFile(IFormFile? file)
    {
        if (file == null || file.Length == 0) return null;
        var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
        var extension = System.IO.Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!allowedExtensions.Contains(extension))
            return "Invalid image file type. Allowed: JPG, JPEG, PNG, GIF, WEBP";
        return null;
    }

    // ── CRUD ───────────────────────────────────────────────────────

    [HttpGet("")]
    public async Task<ActionResult> GetList([FromQuery] int? clubId, [FromQuery] int? districtId, [FromQuery] string? search, [FromQuery] string? year)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        // only SuperAdmin lists every club's campaigns
        var allowed = clubId is > 0 ? await ManagesOwnerAsync(clubId.Value, 0)
            : districtId is > 0 ? await ManagesOwnerAsync(0, districtId.Value)
            : IsSuperAdmin();
        if (!allowed) return Denied();
        var result = await _service.GetListAsync(clubId, districtId, search, year);
        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult> GetDetail(int id)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        var result = await _service.GetDetailAsync(id);
        if (result == null) return NotFound(new { message = "Club dues not found." });
        if (!await ManagesOwnerAsync(result.FkClubId, result.FkDistrictId)) return Denied();
        return Ok(result);
    }

    [HttpPost("")]
    public async Task<ActionResult> Create([FromForm] CreateMembershipDuesDto dto, IFormFile? logo, IFormFile? bgImage, IFormFile? emailLogo)
    {
        // A new setup lands in the club and year the caller names.
        var denied = await _guard.ClubYearByLabelAsync(User, dto.FkClubId, dto.RotaryYear);
        if (denied != null) return denied;

        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        KeepSuperAdminFlags(dto);
        var imgErr = ValidateImageFile(logo) ?? ValidateImageFile(bgImage) ?? ValidateImageFile(emailLogo);
        if (imgErr != null) return BadRequest(new { message = imgErr });
        try
        {
            var id = await _service.CreateAsync(dto, logo, bgImage, emailLogo, GetUserId(), _env);
            return Ok(new { id, message = "Club dues created." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed to create club dues: {ex.Message}" });
        }
    }

    [HttpPut("{id}")]
    public async Task<ActionResult> Update(int id, [FromForm] CreateMembershipDuesDto dto, IFormFile? logo, IFormFile? bgImage, IFormFile? emailLogo)
    {
        var denied = await _guard.MembershipDuesYearAsync(User, id);
        if (denied != null) return denied;

        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        KeepSuperAdminFlags(dto);
        var imgErr = ValidateImageFile(logo) ?? ValidateImageFile(bgImage) ?? ValidateImageFile(emailLogo);
        if (imgErr != null) return BadRequest(new { message = imgErr });
        try
        {
            await _service.UpdateAsync(id, dto, logo, bgImage, emailLogo, GetUserId(), _env);
            return Ok(new { message = "Club dues updated." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed to update club dues: {ex.Message}" });
        }
    }

    [HttpPatch("{id}/basic")]
    public async Task<ActionResult> UpdateBasic(int id, [FromForm] string? purpose, [FromForm] string? purposeDescription,
        [FromForm] string? emailCC, [FromForm] string? emailSubject, [FromForm] string? emailBody,
        [FromForm] string? emailReminderSubject, [FromForm] string? emailReminderBody,
        IFormFile? logo, IFormFile? bgImage, IFormFile? emailLogo)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        var imgErr = ValidateImageFile(logo) ?? ValidateImageFile(bgImage) ?? ValidateImageFile(emailLogo);
        if (imgErr != null) return BadRequest(new { message = imgErr });
        try
        {
            await _service.UpdateBasicAsync(id, purpose, purposeDescription, emailCC, emailSubject, emailBody,
                emailReminderSubject, emailReminderBody, logo, bgImage, emailLogo, GetUserId(), _env);
            return Ok(new { message = "Club dues updated." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed to update: {ex.Message}" });
        }
    }

    [HttpDelete("{id}")]
    public async Task<ActionResult> Delete(int id)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        try
        {
            await _service.DeleteAsync(id, GetUserId());
            return Ok(new { message = "Club dues deleted." });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return StatusCode(500, new { message = $"Failed to delete club dues: {ex.Message}" });
        }
    }

    [HttpPatch("{id}/toggle-active")]
    public async Task<ActionResult> ToggleActive(int id)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        try
        {
            await _service.ToggleActiveAsync(id, GetUserId());
            return Ok(new { message = "Club dues toggled." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed to toggle: {ex.Message}" });
        }
    }

    // ── Member Fees ────────────────────────────────────────────────

    [HttpGet("{id}/members")]
    public async Task<ActionResult> GetMemberFees(int id, [FromQuery] string? search, [FromQuery] string? filter)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await ReadDeniedAsync(id) is { } no) return no;
        var result = await _service.GetMemberFeesAsync(id, search, filter);
        return Ok(result);
    }

    [HttpPost("{id}/allocate")]
    public async Task<ActionResult> AllocateDefaultFees(int id)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        try
        {
            await _service.AllocateDefaultFeesAsync(id, GetUserId());
            return Ok(new { message = "Default fees allocated." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed to allocate fees: {ex.Message}" });
        }
    }

    [HttpPut("{id}/members/{memberFeeId}")]
    public async Task<ActionResult> UpdateMemberFee(int id, int memberFeeId, [FromBody] UpdateMemberFeeDto dto)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(memberFeeId, MembershipDuesIdKind.MemberFee, id) is { } denied) return denied;
        try
        {
            Console.WriteLine($"[UpdateMemberFee] id={id}, memberFeeId={memberFeeId}, Cat={dto.CategoryType}, Annual={dto.AnnualAmount}, Semi1={dto.Semi1Amount}, Semi2={dto.Semi2Amount}");
            await _service.UpdateMemberFeeAsync(id, memberFeeId, dto, GetUserId());
            return Ok(new { message = "Member fee updated.", debug = new { dto.CategoryType, dto.AnnualAmount, dto.Semi1Amount, dto.Semi2Amount } });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed to update member fee: {ex.Message}" });
        }
    }

    // ── Offline Payments ───────────────────────────────────────────

    [HttpPost("{id}/members/{memberFeeId}/offline-payment")]
    public async Task<ActionResult> RecordOfflinePayment(int id, int memberFeeId, [FromForm] RecordOfflineDuesPaymentDto dto, IFormFile? attachment)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(memberFeeId, MembershipDuesIdKind.MemberFee, id) is { } denied) return denied;

        if (attachment != null && attachment.Length > 0)
        {
            var allowedExtensions = new[] { ".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp" };
            var extension = System.IO.Path.GetExtension(attachment.FileName).ToLowerInvariant();
            if (!allowedExtensions.Contains(extension))
                return BadRequest(new { message = "Invalid file type. Only images (JPG, JPEG, PNG, GIF, WEBP, BMP, SVG) or PDF are allowed." });
        }

        try
        {
            var paymentId = await _service.RecordOfflinePaymentAsync(id, memberFeeId, dto, attachment, GetUserId(), _env);
            return Ok(new { id = paymentId, message = "Offline payment recorded." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed: {ex.Message}" });
        }
    }

    // Pre-fill for the Update Offline dialog. Returns every field needed to
    // populate the form: txn type/id, given to, bank, cheque, date, amount,
    // remark, attachment + the row's current status so the UI knows whether
    // to show "Send updated receipt" (only meaningful when the payment is
    // Approved / Paid).
    [HttpGet("payments/{paymentId}/offline-details")]
    public async Task<ActionResult> GetOfflineDetails(int paymentId)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        using var conn = new MySqlConnector.MySqlConnection(_connectionString);
        await conn.OpenAsync();
        var duesId = await Dapper.SqlMapper.ExecuteScalarAsync<int?>(conn,
            "SELECT fk_membership_dues_id FROM membership_dues_payments WHERE pk_id = @Id AND isdeleted = 0", new { Id = paymentId });
        if (duesId == null) return NotFound(new { message = "Payment not found." });
        if (await ReadDeniedAsync(duesId.Value) is { } no) return no;
        var row = await Dapper.SqlMapper.QueryFirstOrDefaultAsync<dynamic>(conn, @"
            SELECT pk_id                      AS paymentId,
                   fk_member_fee_id           AS memberFeeId,
                   fk_member_profile_id       AS memberId,
                   FeeType                    AS feeType,
                   Amount                     AS amount,
                   IsPaid                     AS isPaid,
                   IsOnline                   AS isOnline,
                   PaymentStatus              AS paymentStatus,
                   OfflineStatus              AS offlineStatus,
                   OfflineTransactionType     AS transactionType,
                   OfflineTransactionId       AS transactionId,
                   OfflineGivenTo             AS givenTo,
                   OfflineBankName            AS bankName,
                   OfflineChequeNumber        AS chequeNumber,
                   OfflineRemark              AS remark,
                   PaymentDate                AS paymentDate,
                   Attachment                 AS attachment
            FROM membership_dues_payments
            WHERE pk_id = @Id AND isdeleted = 0",
            new { Id = paymentId });
        if (row == null) return NotFound(new { message = "Payment not found." });
        var fields = (IDictionary<string, object?>)row;
        fields["attachment"] = PrivateFiles.Sign(fields["attachment"] as string);
        return Ok(row);
    }

    // Update an existing offline payment row WITHOUT changing IsPaid /
    // OfflineStatus / PaymentStatus / IsOnline. Used by the "Update Offline"
    // button on the admin members page — covers both Pending (member-submitted)
    // and Approved (paid) offline payments. If sendReceiptOnUpdate is true AND
    // the row is currently Approved, the receipt email is re-sent so the
    // member gets the corrected version.
    [HttpPut("payments/{paymentId}/update-offline")]
    public async Task<ActionResult> UpdateOfflinePayment(int paymentId, [FromForm] RecordOfflineDuesPaymentDto dto, IFormFile? attachment, [FromForm] bool sendReceiptOnUpdate = false)
    {
        var denied = await _guard.MembershipDuesYearAsync(User, paymentId, MembershipDuesIdKind.Payment);
        if (denied != null) return denied;

        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });

        if (attachment != null && attachment.Length > 0)
        {
            var allowedExtensions = new[] { ".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp" };
            var extension = System.IO.Path.GetExtension(attachment.FileName).ToLowerInvariant();
            if (!allowedExtensions.Contains(extension))
                return BadRequest(new { message = "Invalid file type. Only images (JPG, JPEG, PNG, GIF, WEBP, BMP, SVG) or PDF are allowed." });
        }

        try
        {
            await _service.UpdateOfflinePaymentAsync(paymentId, dto, attachment, GetUserId(), _env, sendReceiptOnUpdate);
            return Ok(new { message = "Offline payment updated." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed: {ex.Message}" });
        }
    }

    // SuperAdmin-only — removes a mistakenly-recorded offline payment (e.g. entered
    // against the wrong member). Club/district admins do NOT get this: they can still
    // correct a payment's details via update-offline, but only a SuperAdmin can make one
    // disappear entirely, since that flips a member back to Unpaid.
    [HttpDelete("payments/{paymentId}")]
    public async Task<ActionResult> DeletePayment(int paymentId)
    {
        var denied = await _guard.MembershipDuesYearAsync(User, paymentId, MembershipDuesIdKind.Payment);
        if (denied != null) return denied;

        if (!IsSuperAdmin()) return StatusCode(403, new { message = "Only a SuperAdmin can remove a payment entry." });
        try
        {
            await _service.DeleteOfflinePaymentAsync(paymentId, GetUserId());
            return Ok(new { message = "Payment removed." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    // SuperAdmin-only payment-status correction — flips a member fee that is currently
    // Paid back to Unpaid. This is NOT a refund: no money moves and no gateway call is
    // made. It exists for the "offline payment approved against the wrong member" case.
    // Same SuperAdmin gate as DeletePayment above, but the payment row is preserved
    // (soft-deleted + PaymentStatus='Reverted' + reason/who/when) instead of just being
    // removed, and a reason is mandatory. IAuditLogService is resolved per-action via
    // [FromServices] so the shared controller constructor stays untouched.
    [HttpPost("{id}/members/{memberFeeId}/revert-payment")]
    public async Task<ActionResult> RevertMemberFeePayment(int id, int memberFeeId, [FromBody] RevertDuesPaymentDto dto,
        [FromServices] IAuditLogService auditLog)
    {
        var denied = await _guard.MembershipDuesYearAsync(User, id);
        if (denied != null) return denied;

        if (!IsSuperAdmin()) return StatusCode(403, new { message = "Only a SuperAdmin can change a member's payment status." });
        try
        {
            var result = await _service.RevertMemberFeePaymentAsync(id, memberFeeId, dto, GetUserId());
            await auditLog.LogAsync(GetUserId(), "Revert Payment", "Club Dues", memberFeeId, result.MemberName,
                new
                {
                    duesId = id,
                    memberFeeId,
                    result.MemberId,
                    result.RevertedFeeTypes,
                    result.RevertedPaymentIds,
                    previousAmount = result.RevertedAmount,
                    reason = (dto.Reason ?? "").Trim(),
                    note = "Status correction only — no refund issued."
                },
                HttpContext);
            return Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed to revert payment: {ex.Message}" });
        }
    }

    // Lightweight dashboard alert — returns one row per membership_dues that has at
    // least one offline payment in OfflineStatus='Pending'. Powers the club dashboard
    // popup that prompts the admin to review approvals before navigating elsewhere.
    [HttpGet("/api/clubs/{clubId}/membership-dues/pending-offline-approvals")]
    public async Task<ActionResult> GetPendingOfflineApprovals(int clubId)
    {
        if (clubId <= 0) return BadRequest(new { message = "clubId is required." });
        // DEEP-MNY-MEM-17: same rule as the other reads here (was open to any signed-in member of the club).
        if (!IsSuperAdminOrAdmin() || !await ManagesOwnerAsync(clubId, 0)) return Denied();
        using var conn = new MySqlConnector.MySqlConnection(_connectionString);
        await conn.OpenAsync();
        var rows = await Dapper.SqlMapper.QueryAsync<dynamic>(conn, @"
            SELECT md.pk_membership_dues_id AS duesId,
                   md.Purpose                AS purpose,
                   COUNT(p.pk_id)            AS pendingCount
            FROM membership_dues md
            INNER JOIN membership_dues_payments p
                ON p.fk_membership_dues_id = md.pk_membership_dues_id
               AND p.OfflineStatus = 'Pending'
               AND p.isdeleted = 0
            WHERE md.fk_club_id = @ClubId
              AND md.isdeleted = 0
            GROUP BY md.pk_membership_dues_id, md.Purpose
            HAVING COUNT(p.pk_id) > 0
            ORDER BY md.pk_membership_dues_id DESC",
            new { ClubId = clubId });
        return Ok(rows);
    }

    [HttpPost("payments/{paymentId}/approve-reject")]
    public async Task<ActionResult> ApproveRejectPayment(int paymentId, [FromBody] ApproveDuesPaymentDto dto)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, paymentId, MembershipDuesIdKind.Payment);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(paymentId, MembershipDuesIdKind.Payment) is { } denied) return denied;
        try
        {
            await _service.ApproveRejectPaymentAsync(paymentId, dto, GetUserId());
            return Ok(new { message = dto.IsApproved ? "Payment approved." : "Payment rejected." });
        }
        catch (AlreadyHandledException ex)
        {
            // Idempotent — return 200 with the explanatory message so the UI shows
            // "already approved/rejected" instead of "Failed".
            return Ok(new { alreadyHandled = true, message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = $"Failed: {ex.Message}" });
        }
    }

    // ── Receipts & Reminders ───────────────────────────────────────

    // Synchronous: we want failures to surface to the UI (member has no
    // paid payment, missing email address, SMTP error, etc.) instead of
    // silently dropping them. The previous fire-and-forget hid all errors
    // behind a 200 OK toast.
    [HttpPost("payments/{paymentId}/receipt")]
    public async Task<ActionResult> SendReceipt(int paymentId)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, paymentId, MembershipDuesIdKind.Payment);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(paymentId, MembershipDuesIdKind.Payment) is { } denied) return denied;
        try
        {
            await _service.SendReceiptEmailAsync(paymentId);
            return Ok(new { message = "Receipt email sent." });
        }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return BadRequest(new { message = ex.Message }); }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException) { return StatusCode(500, new { message = $"Failed to send receipt: {ex.Message}" }); }
    }

    // Fee-id-based receipt endpoint. Introduced 2026-07-08 as the safe
    // replacement for the "Send Receipt" button on the members list — the
    // UI has a memberFeeId, not a paymentId. The old code was passing the
    // fee id into /payments/{paymentId}/receipt which occasionally hit an
    // unrelated payment row that happened to share the same pk_id, sending
    // the receipt to the wrong member.
    [HttpPost("member-fees/{memberFeeId}/send-receipt")]
    public async Task<ActionResult> SendReceiptByFeeId(int memberFeeId)
    {
        var denied = await _guard.MembershipDuesYearAsync(User, memberFeeId, MembershipDuesIdKind.MemberFee);
        if (denied != null) return denied;

        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        try
        {
            await _service.SendReceiptEmailByFeeIdAsync(memberFeeId);
            return Ok(new { message = "Receipt email sent." });
        }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return BadRequest(new { message = ex.Message }); }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException) { return StatusCode(500, new { message = $"Failed to send receipt: {ex.Message}" }); }
    }

    [HttpPost("{id}/members/{memberFeeId}/reminder-email")]
    public async Task<ActionResult> SendReminderEmail(int id, int memberFeeId, [FromBody] SendDuesReminderDto dto)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(memberFeeId, MembershipDuesIdKind.MemberFee, id) is { } denied) return denied;
        if (!await _service.EmailOnAsync(id)) return BadRequest(new { message = "Email is switched off for this dues." });
        BackgroundWork.Run("SendReminderEmailAsync", () => _service.SendReminderEmailAsync(memberFeeId, dto.FeeType, dto.Remark));
        return Ok(new { message = "Reminder email is being sent." });
    }

    [HttpPost("{id}/bulk-reminder-email")]
    public async Task<ActionResult> BulkSendReminderEmail(int id, [FromBody] BulkDuesReminderDto? dto = null)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        if (!await _service.EmailOnAsync(id)) return BadRequest(new { message = "Email is switched off for this dues." });
        BackgroundWork.Run("BulkSendReminderEmailAsync", () => _service.BulkSendReminderEmailAsync(id, dto?.Remark));
        return Ok(new { message = "Bulk email reminders are being sent in background." });
    }

    // ── Settlements ───────────────────────────────────────────────

    [HttpPost("{id}/settlement-refresh")]
    public async Task<ActionResult> RefreshSettlements(int id)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        try
        {
            await _service.RefreshSettlementsAsync(id);
            return Ok(new { message = "Settlements refreshed." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to refresh settlements: {ex.Message}" });
        }
    }

    [HttpGet("{id}/settlement-report")]
    public async Task<ActionResult> GetSettlementReport(int id)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await ReadDeniedAsync(id) is { } no) return no;
        try
        {
            var result = await _service.GetSettlementReportAsync(id);
            return Ok(result);
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to get settlement report: {ex.Message}" });
        }
    }

    // ── Export ───────────────────────────────────────────────────

    // The report page's data: the campaign's managers only (was anonymous under api/public/membership-dues).
    [HttpGet("{id}/report")]
    public async Task<ActionResult> GetReport(int id)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await ReadDeniedAsync(id) is { } no) return no;
        var result = await _service.GetPublicReportAsync(id);
        if (result == null) return NotFound(new { message = "Club dues not found." });
        return Ok(result);
    }

    [HttpGet("{id}/export")]
    public async Task<ActionResult> ExportMembers(int id)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await ReadDeniedAsync(id) is { } no) return no;
        try
        {
            var bytes = await _service.ExportMembersCsvAsync(id);
            // Switched from CSV to XLSX on 2026-06-24 to support green/red Status
            // backgrounds + Settled (after 2.95%) / Payment Mode / Payment Date columns
            // that the user requested. Method name kept for backward-compat — the body
            // builds an XLSX workbook via ClosedXML.
            var ts = DateTime.UtcNow.ToString("ddMMyyyy_HHmmss");
            return File(bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"membership_dues_report_{id}_{ts}.xlsx");
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to export: {ex.Message}" });
        }
    }

    // ── Google Sheets ──────────────────────────────────────────────

    [HttpPost("{id}/create-google-sheet")]
    public async Task<ActionResult> CreateGoogleSheet(int id)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        try
        {
            var sheetId = await _service.CreateGoogleSheetAsync(id);
            return Ok(new { googleSheetId = sheetId, message = "Google Sheet created successfully." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to create Google Sheet: {ex.Message}" });
        }
    }

    [HttpDelete("{id}/delete-google-sheet")]
    public async Task<ActionResult> DeleteGoogleSheet(int id)
    {
        var yearDenied = await _guard.MembershipDuesYearAsync(User, id);
        if (yearDenied != null) return yearDenied;
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        try
        {
            await _service.DeleteGoogleSheetAsync(id);
            return Ok(new { message = "Google Sheet deleted from Drive." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to delete Google Sheet: {ex.Message}" });
        }
    }
}
