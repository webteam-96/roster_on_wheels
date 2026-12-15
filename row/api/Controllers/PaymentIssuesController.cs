using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;
using RotaryApi.Services.Payments;

namespace RotaryApi.Controllers;

/// <summary>Super Admin > Payments to check: mismatched payments, refunds and disputes (Services/Payments/PaymentRefunds.cs).</summary>
[ApiController]
[Authorize]
[Route("api/payment-issues")]
public class PaymentIssuesController : ControllerBase
{
    private readonly PaymentIssues _issues;
    private readonly IAuditLogService _audit;
    public PaymentIssuesController(PaymentIssues issues, IAuditLogService audit) { _issues = issues; _audit = audit; }

    private bool IsSuperAdmin => (User.FindFirst("roles")?.Value ?? "").Contains("SuperAdmin");
    private int Me => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    public sealed record ResolveDto(string? Note);

    [HttpGet]
    public async Task<ActionResult> List() =>
        IsSuperAdmin ? Ok(await _issues.ListAsync()) : StatusCode(403, new { message = "Only a Super Admin sees these payments." });

    [HttpPost("{id:long}/resolve")]
    public async Task<ActionResult> Resolve(long id, [FromBody] ResolveDto dto)
    {
        if (!IsSuperAdmin) return StatusCode(403, new { message = "Only a Super Admin can do this." });
        var note = dto.Note?.Trim() ?? "";
        if (note.Length is 0 or > 500) return BadRequest(new { message = "Write what was done, up to 500 characters." });
        if (!await _issues.ResolveAsync(id, Me, note)) return NotFound(new { message = "This payment is already marked as done." });
        await _audit.LogAsync(Me, "UPDATE", "payment_issue", (int)id, "Payment checked", new { note }, HttpContext);
        return NoContent();
    }
}
