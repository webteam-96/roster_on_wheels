using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.DTOs;
using RotaryApi.Services;
using System.Security.Claims;

namespace RotaryApi.Controllers;

[ApiController]
[Route("api/clubs/{clubId}/monthly-reports")]
[Authorize]
public class ClubMonthlyReportController : ControllerBase
{
    private readonly IClubMonthlyReportService _service;
    private readonly string _connectionString;
    private readonly IWebHostEnvironment _env;
    private readonly string? _mediaRedirectBase;
    private readonly IServiceScopeFactory _scopeFactory;

    private readonly AdminYearGuard _guard;

    public ClubMonthlyReportController(AdminYearGuard guard, IClubMonthlyReportService service, IConfiguration configuration, IWebHostEnvironment env, IServiceScopeFactory scopeFactory)
    {
        _guard = guard;
        _service = service;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        _env = env;
        _mediaRedirectBase = configuration["Media:RedirectBaseUrl"];
        _scopeFactory = scopeFactory;
    }

    private int GetUserId() => int.Parse(User.FindFirstValue("memberId") ?? "0");

    [HttpGet("years")]
    public async Task<IActionResult> GetYears(int clubId)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var years = await _service.GetYearsAsync(clubId);
        return Ok(years);
    }

    [HttpGet("months/{yearId:int}")]
    public async Task<IActionResult> GetMonths(int clubId, int yearId)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var months = await _service.GetMonthsAsync(clubId, yearId);
        return Ok(months);
    }

    [HttpGet("detail/{yearId:int}/{month:int}")]
    public async Task<IActionResult> GetReport(int clubId, int yearId, int month)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var report = await _service.GetReportAsync(clubId, yearId, month);
        return Ok(report);
    }

    [HttpPost("init/{yearId:int}/{month:int}")]
    public async Task<IActionResult> CreateOrGetReport(int clubId, int yearId, int month)
    {
        var denied = await _guard.ClubYearAsync(User, clubId, yearId);
        if (denied != null) return denied;

        var reportId = await _service.CreateOrGetReportAsync(clubId, yearId, month, GetUserId());
        return Ok(new { reportId });
    }

    private const string NotUploadedMessage = "This month's report is not uploaded to the District yet. Upload to District first, then download.";

    [HttpGet("meetings/{yearId:int}/{month:int}")]
    public async Task<IActionResult> GetMeetings(int clubId, int yearId, int month)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var meetings = await _service.GetMeetingsForMonthAsync(clubId, yearId, month);
        return Ok(meetings);
    }

    // Meetings recorded under Attendance that this report does not list yet, for whoever may edit the report.
    [HttpGet("recorded-meetings/{yearId:int}/{month:int}")]
    public async Task<IActionResult> GetRecordedMeetings(int clubId, int yearId, int month, [FromServices] RecordedMeetings recorded) =>
        await _guard.ClubYearAsync(User, clubId, yearId) is { } denied ? denied : Ok(await recorded.OffersAsync(clubId, yearId, month));

    [HttpPost("recorded-meetings/{yearId:int}/{month:int}/{attendanceId:int}")]
    public async Task<IActionResult> AddRecordedMeeting(int clubId, int yearId, int month, int attendanceId, [FromServices] RecordedMeetings recorded)
    {
        if (await _guard.ClubYearAsync(User, clubId, yearId) is { } denied) return denied;
        try
        {
            return await recorded.AddAsync(clubId, yearId, month, attendanceId, GetUserId()) is { } projectId
                ? Ok(new { projectId })
                : NotFound(new { message = "This meeting is already in the report, or it is not in this month." });
        }
        catch (RecordedMeetings.ReportSubmittedException ex) { return Conflict(new { message = ex.Message }); }
    }

    [HttpGet("projects/{yearId:int}/{month:int}")]
    public async Task<IActionResult> GetProjects(int clubId, int yearId, int month)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var projects = await _service.GetProjectsForMonthAsync(clubId, yearId, month);
        return Ok(projects);
    }

    // Detailed Word (.docx): Summary + Meetings + each service avenue rendered in full,
    // with every project's photos embedded. Members stay at the analytics/summary level.
    // NEW CMR Word (user 2026-11-13): the Design B layout. The browser sends the Foundation + Membership tables it
    // shows (so Word = screen = PDF); everything else is the saved report. The GET below (old layout) is kept.
    [HttpPost("word-v2/{yearId:int}/{month:int}")]
    public async Task<IActionResult> DownloadWordV2(int clubId, int yearId, int month, [FromBody] CmrWordV2Request? body)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        try
        {
            await _service.CreateOrGetReportAsync(clubId, yearId, month, GetUserId());
            var summary = await _service.GetPreviewAsync(clubId, yearId, month, GetUserId());
            // PDF / Word = the LAST UPLOADED copy only (user 2026-12-02): a month never uploaded has nothing to download.
            if (!summary.IsUploadedToDistrict)
                return BadRequest(new { message = NotUploadedMessage });
            var items = await _service.GetWordProjectsForMonthAsync(clubId, yearId, month);
            foreach (var it in items)
                foreach (var ph in it.Photos)
                    await CmrMediaLoader.LoadAsync(_env, _mediaRedirectBase, ph);
            var mediaBase = !string.IsNullOrWhiteSpace(_mediaRedirectBase)
                ? _mediaRedirectBase!
                : $"{Request.Scheme}://{Request.Host}{Request.PathBase}";

            var bytes = ClubMonthlyReportWordBuilder.BuildReportV2(summary, items, mediaBase, body ?? new CmrWordV2Request(), body?.CalendarYear);
            var fileName = $"{summary.ClubName}_Monthly_Report_{summary.MonthName}_{summary.YearLabel}.docx"
                .Replace(" ", "_").Replace("/", "-");
            return File(bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", fileName);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = $"Failed to generate Word report: {ex.Message}", detail = ex.InnerException?.Message });
        }
    }

    [HttpGet("word/{yearId:int}/{month:int}")]
    public async Task<IActionResult> DownloadWord(int clubId, int yearId, int month)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        try
        {
            // Ensure the report row exists so the summary (preview) can be built.
            await _service.CreateOrGetReportAsync(clubId, yearId, month, GetUserId());
            var summary = await _service.GetPreviewAsync(clubId, yearId, month, GetUserId());
            // PDF / Word = the LAST UPLOADED copy only (user 2026-12-02): a month never uploaded has nothing to download.
            if (!summary.IsUploadedToDistrict)
                return BadRequest(new { message = NotUploadedMessage });
            var items = await _service.GetWordProjectsForMonthAsync(clubId, yearId, month);

            // Load photo bytes (disk-first, then the configured media host). Best-effort —
            // a photo that can't be fetched is simply omitted; the doc still generates.
            foreach (var it in items)
                foreach (var ph in it.Photos)
                    await CmrMediaLoader.LoadAsync(_env, _mediaRedirectBase, ph);

            // Absolute base for clickable Agenda/MoM links in the doc (works wherever it's opened).
            var mediaBase = !string.IsNullOrWhiteSpace(_mediaRedirectBase)
                ? _mediaRedirectBase!
                : $"{Request.Scheme}://{Request.Host}{Request.PathBase}";

            var bytes = ClubMonthlyReportWordBuilder.BuildReport(summary, items, mediaBase);
            var fileName = $"{summary.ClubName}_Monthly_Report_{summary.MonthName}_{summary.YearLabel}.docx"
                .Replace(" ", "_").Replace("/", "-");
            return File(bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", fileName);
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to generate Word report: {ex.Message}" });
        }
    }

    // Live member stats (last-month count / deleted / added) derived from club_members.
    // Used by the Members Info step to pre-fill the fields (admin can still edit).
    [HttpGet("member-stats/{yearId:int}/{month:int}")]
    public async Task<IActionResult> GetMemberStats(int clubId, int yearId, int month)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        var stats = await _service.ComputeMemberInfoAsync(clubId, yearId, month);
        return Ok(stats);
    }

    [HttpPut("member-info/{reportId:int}")]
    [OwnedBy(Owns.ClubMonthlyReport, "reportId", "clubId")]
    public async Task<IActionResult> SaveMemberInfo(int clubId, int reportId, [FromBody] SaveMemberInfoDto dto)
    {
        var denied = await _guard.ClubRecordYearAsync(
            User, clubId, "club_monthly_reports", "pk_report_id", reportId);
        if (denied != null) return denied;

        try
        {
            await _service.SaveMemberInfoAsync(reportId, dto, GetUserId());
            return Ok(new { message = "Member info saved." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to save member info: {ex.Message}" });
        }
    }

    // ?live=true: the club's own preview shows TODAY's data even for an uploaded month. Only someone who may edit this
    // club's CMR gets it; everyone else (district / AG) always gets the last uploaded copy.
    [HttpGet("preview/{yearId:int}/{month:int}")]
    public async Task<IActionResult> GetPreview(int clubId, int yearId, int month, [FromQuery] bool live = false)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });
        try
        {
            if (live && await _guard.ClubYearAsync(User, clubId, yearId) != null) live = false;
            var preview = await _service.GetPreviewAsync(clubId, yearId, month, GetUserId(), live);
            return Ok(preview);
        }
        // a month with no report yet is not a server error (found while checking DEEP-MTG-CMR-02)
        catch (InvalidOperationException ex) when (ex.Message.StartsWith("Report not found", StringComparison.Ordinal))
        {
            return NotFound(new { message = "There is no report for this month yet." });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to load preview: {ex.Message}" });
        }
    }

    [HttpPost("upload-to-district/{reportId:int}")]
    public async Task<IActionResult> UploadToDistrict(int clubId, int reportId,
        [FromBody(EmptyBodyBehavior = Microsoft.AspNetCore.Mvc.ModelBinding.EmptyBodyBehavior.Allow)] CmrUploadToDistrictDto? body = null)
    {
        var denied = await _guard.ClubRecordYearAsync(
            User, clubId, "club_monthly_reports", "pk_report_id", reportId);
        if (denied != null) return denied;

        await _service.UploadToDistrictAsync(reportId, GetUserId());

        // New CMR: its Design B PDF (made in the browser) is the one emailed. Anything that is not a real PDF
        // is ignored and the server builds its own, as before.
        byte[]? clientPdf = null;
        if (!string.IsNullOrWhiteSpace(body?.PdfBase64))
        {
            try
            {
                var b64 = body!.PdfBase64!;
                var comma = b64.IndexOf(',');
                if (b64.StartsWith("data:", StringComparison.OrdinalIgnoreCase) && comma > 0) b64 = b64[(comma + 1)..];
                var bytes = Convert.FromBase64String(b64);
                if (bytes.Length > 5 && bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F') clientPdf = bytes;
            }
            catch (FormatException) { /* not base64 - use the server PDF */ }
        }

        // Fire-and-forget: build the detailed PDF and email it to DG / AG / President / Secretary.
        // Runs in the background (own DI scope) so the submit returns immediately and survives the
        // user leaving the page. Best-effort — the mailer swallows + logs any failure.
        var userId = GetUserId();
        BackgroundWork.Run("CMR submission emails", async () =>
        {
            using var scope = _scopeFactory.CreateScope();
            var mailer = scope.ServiceProvider.GetRequiredService<ICmrSubmissionMailer>();
            await mailer.SendSubmissionEmailsAsync(clubId, reportId, userId, clientPdf);
        });

        return Ok(new { message = "Report uploaded to district. The report PDF is being emailed to the DG, AG, President and Secretary." });
    }

    [HttpPost("send-report-email")]
    public async Task<IActionResult> SendReportEmail(int clubId, [FromBody] SendReportEmailDto dto)
    {
        if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club, its district, or its zone is inactive. Reactivate it first to access this data." });

        var denied = await _guard.ClubYearAsync(User, clubId, dto.YearId);
        if (denied != null) return denied;

        try
        {
            var result = await _service.SendReportEmailAsync(clubId, dto);
            return Ok(result);
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return StatusCode(500, new { message = $"Failed to send report email: {ex.Message}" });
        }
    }
}
