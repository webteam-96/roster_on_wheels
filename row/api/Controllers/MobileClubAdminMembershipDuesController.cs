using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.DTOs;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

// Mobile-facing twin of the web /api/membership-dues admin surface, scoped
// for the Flutter Club Admin app. Reuses IMembershipDuesService so behaviour
// — including the auto-approve-on-Pending logic inside UpdateOfflinePaymentAsync
// and the AlreadyHandledException short-circuit inside ApproveRejectPaymentAsync —
// stays single-sourced with the web. Authorisation mirrors the web controller:
// SuperAdmin or Admin only.
[ApiController]
[Route("api/mobile/club-admin/membership-dues")]
[Authorize]
public class MobileClubAdminMembershipDuesController : ControllerBase
{
    private readonly IMembershipDuesService _service;
    private readonly IWebHostEnvironment _env;

    // Year-wise Admin Rights. The web twin keeps this guard in the controller rather
    // than in the shared service, so these mobile routes had no year check at all —
    // and no club check either, since the roles claim says "Admin", not "Admin of
    // THIS club" (QA 2026-10-16, blocker B3).
    private readonly AdminYearGuard _guard;

    public MobileClubAdminMembershipDuesController(
        IMembershipDuesService service, IWebHostEnvironment env, AdminYearGuard guard)
    {
        _guard = guard;
        _service = service;
        _env = env;
    }

    private int GetUserId() => int.Parse(User.FindFirst("memberId")?.Value ?? "0");

    private bool IsSuperAdminOrAdmin()
    {
        return UserPermissionHelper.IsSuperAdmin(User) || UserPermissionHelper.IsAdmin(User);
    }

    private string ConnectionString => HttpContext.RequestServices
        .GetRequiredService<IConfiguration>().GetConnectionString("DefaultConnection")!;

    // Same rule as the web controller: a manager of the club that owns the campaign (or of the district, for a
    // campaign without a club); SuperAdmin always. Was: the "clubId" claim this relied on is never issued, so any
    // Admin could read any club's campaign.
    private async Task<bool> ManagesOwnerAsync(int clubId, int districtId) => clubId > 0
        ? await ScopeWriteGuardMiddleware.ReadAllowedAsync(ConnectionString, GetUserId(), true, clubId, members: false)
        : districtId > 0 && await ScopeWriteGuardMiddleware.AllowedAsync(ConnectionString, GetUserId(), false, districtId);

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

    // ── List / Detail ──────────────────────────────────────────────

    // GET /api/mobile/club-admin/membership-dues?clubId=&districtId=&search=&year=
    // A club or district the caller manages; only SuperAdmin lists everything.
    [HttpGet("")]
    public async Task<ActionResult> GetList([FromQuery] int? clubId, [FromQuery] int? districtId, [FromQuery] string? search, [FromQuery] string? year)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        var allowed = clubId is > 0 ? await ManagesOwnerAsync(clubId.Value, 0)
            : districtId is > 0 ? await ManagesOwnerAsync(0, districtId.Value)
            : UserPermissionHelper.IsSuperAdmin(User);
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

    // ── Members ────────────────────────────────────────────────────

    [HttpGet("{id}/members")]
    public async Task<ActionResult> GetMembers(int id, [FromQuery] string? search, [FromQuery] string? filter)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await ReadDeniedAsync(id) is { } no) return no;
        var result = await _service.GetMemberFeesAsync(id, search, filter);
        return Ok(result);
    }

    // ── Offline Payments ───────────────────────────────────────────

    // Record a new offline payment (admin-entered, defaults to Approved
    // server-side — matches web flow).
    [HttpPost("{id}/members/{memberFeeId}/offline-payment")]
    public async Task<ActionResult> RecordOfflinePayment(int id, int memberFeeId, [FromForm] RecordOfflineDuesPaymentDto dto, IFormFile? attachment)
    {
        var denied = await _guard.MembershipDuesYearAsync(User, id);
        if (denied != null) return denied;

        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        var err = ValidateAttachment(attachment);
        if (err != null) return BadRequest(new { message = err });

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

    // Pre-fill payload for the mobile Offline Entry editor — mirrors the
    // web /payments/{paymentId}/offline-details endpoint.
    [HttpGet("payments/{paymentId}/offline-details")]
    public async Task<ActionResult> GetOfflineDetails(int paymentId)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        using var conn = new MySqlConnector.MySqlConnection(HttpContext.RequestServices
            .GetRequiredService<IConfiguration>().GetConnectionString("DefaultConnection")!);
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

    // Update an existing offline payment. The underlying service handles the
    // Pending → Approved transition automatically: on save, if the row is
    // currently Pending, OfflineStatus/PaymentStatus flip to Approved,
    // ApprovedBy / ApprovedDate are set, ApprovalSource is 'admin-portal',
    // ApprovalRemark falls back to a default when blank, and a receipt email
    // fires. If CP/Secretary later clicks the email link, ApproveRejectPaymentAsync
    // returns AlreadyHandled. For already-Approved rows, this is a data edit;
    // sendReceiptOnUpdate re-sends the receipt with the corrected info.
    [HttpPut("payments/{paymentId}/update-offline")]
    public async Task<ActionResult> UpdateOfflinePayment(int paymentId, [FromForm] RecordOfflineDuesPaymentDto dto, IFormFile? attachment, [FromForm] bool sendReceiptOnUpdate = false)
    {
        var denied = await _guard.MembershipDuesYearAsync(User, paymentId, MembershipDuesIdKind.Payment);
        if (denied != null) return denied;

        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        var err = ValidateAttachment(attachment);
        if (err != null) return BadRequest(new { message = err });

        try
        {
            await _service.UpdateOfflinePaymentAsync(paymentId, dto, attachment, GetUserId(), _env, sendReceiptOnUpdate);
            return Ok(new { message = "Offline payment updated." });
        }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (ArgumentException ex)   { return BadRequest(new { message = ex.Message }); }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)            { return BadRequest(new { message = $"Failed: {ex.Message}" }); }
    }

    // ── Approve / Reject ───────────────────────────────────────────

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
            return Ok(new { alreadyHandled = true, message = ex.Message });
        }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException) { return BadRequest(new { message = $"Failed: {ex.Message}" }); }
    }

    // Dashboard alert — one row per dues that has at least one pending offline
    // approval. The web endpoint is scoped by {clubId}; here the clubId query
    // arg must be a club the caller manages.
    [HttpGet("pending-offline-approvals")]
    public async Task<ActionResult> GetPendingOfflineApprovals([FromQuery] int? clubId = null)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        var scopedClub = clubId;
        if (scopedClub == null || scopedClub <= 0) return BadRequest(new { message = "clubId is required." });
        if (!await ManagesOwnerAsync(scopedClub.Value, 0)) return Denied();

        using var conn = new MySqlConnector.MySqlConnection(HttpContext.RequestServices
            .GetRequiredService<IConfiguration>().GetConnectionString("DefaultConnection")!);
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
            new { ClubId = scopedClub });
        return Ok(rows);
    }

    // ── Receipts & Reminders ───────────────────────────────────────

    [HttpPost("payments/{paymentId}/receipt")]
    public async Task<ActionResult> SendReceipt(int paymentId)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(paymentId, MembershipDuesIdKind.Payment) is { } denied) return denied;
        BackgroundWork.Run("SendReceiptEmailAsync", () => _service.SendReceiptEmailAsync(paymentId));
        return Ok(new { message = "Receipt email is being sent." });
    }

    [HttpPost("{id}/members/{memberFeeId}/reminder-email")]
    public async Task<ActionResult> SendReminderEmail(int id, int memberFeeId, [FromBody] SendDuesReminderDto dto)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(memberFeeId, MembershipDuesIdKind.MemberFee, id) is { } denied) return denied;
        if (!await _service.EmailOnAsync(id)) return BadRequest(new { message = "Email is switched off for this dues." });
        BackgroundWork.Run("SendReminderEmailAsync", () => _service.SendReminderEmailAsync(memberFeeId, dto.FeeType, dto.Remark));
        return Ok(new { message = "Reminder email is being sent." });
    }

    // Bulk reminders skip fully-paid members inside BulkSendReminderEmailAsync — only unpaid members get notified.
    [HttpPost("{id}/bulk-reminder-email")]
    public async Task<ActionResult> BulkSendReminderEmail(int id, [FromBody] BulkDuesReminderDto? dto = null)
    {
        if (!IsSuperAdminOrAdmin()) return StatusCode(403, new { message = "Access denied." });
        if (await WriteDeniedAsync(id) is { } denied) return denied;
        if (!await _service.EmailOnAsync(id)) return BadRequest(new { message = "Email is switched off for this dues." });
        BackgroundWork.Run("BulkSendReminderEmailAsync", () => _service.BulkSendReminderEmailAsync(id, dto?.Remark));
        return Ok(new { message = "Bulk email reminders are being sent in background." });
    }

    // ── Helpers ───────────────────────────────────────────────────

    private static string? ValidateAttachment(IFormFile? attachment)
    {
        if (attachment == null || attachment.Length == 0) return null;
        var allowedExtensions = new[] { ".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp" };
        var extension = System.IO.Path.GetExtension(attachment.FileName).ToLowerInvariant();
        if (!allowedExtensions.Contains(extension))
            return "Invalid file type. Only images (JPG, JPEG, PNG, GIF, WEBP, BMP, SVG) or PDF are allowed.";
        return null;
    }
}
