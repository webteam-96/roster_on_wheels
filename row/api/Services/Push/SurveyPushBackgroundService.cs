using Dapper;
using MySqlConnector;
using RotaryApi.Services.Localization;

namespace RotaryApi.Services.Push;

/// <summary>
/// Pushes a published survey to its audience once, when it opens: checked every 60 seconds, like announcements. The
/// people are the ones the bell shows it to (survey_notifications) who may still open it, so a tap never ends on
/// "not found". "Resend" in Push Logs clears push_sent_at and the next check sends again, while the survey is open.
/// </summary>
public class SurveyPushBackgroundService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly string _connectionString;
    private readonly ILogger<SurveyPushBackgroundService> _logger;

    public SurveyPushBackgroundService(IServiceScopeFactory scopeFactory, IConfiguration config, ILogger<SurveyPushBackgroundService> logger)
    {
        _scopeFactory = scopeFactory;
        _connectionString = config.GetConnectionString("DefaultConnection")!;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await JobRuns.RunAsync("Survey notifications", TimeSpan.FromMinutes(1), () => SendDueAsync(stoppingToken)); }
            catch (Exception ex) { _logger.LogError(ex, "Error in SurveyPushBackgroundService loop"); }
            try { await Task.Delay(TimeSpan.FromSeconds(60), stoppingToken); }
            catch (TaskCanceledException) { break; }
        }
    }

    public sealed record DueSurvey(int Id, int? ClubId, int? DistrictId, string Title, string? Description);

    /// <summary>Open surveys not pushed yet. opens_at and closes_at are UTC.</summary>
    public static async Task<List<DueSurvey>> DueAsync(MySqlConnection conn) =>
        (await conn.QueryAsync<DueSurvey>(@"
            SELECT s.pk_survey_id AS Id, s.fk_club_id AS ClubId, s.fk_district_id AS DistrictId, s.title AS Title, s.description AS Description
            FROM surveys s
            WHERE s.status = 'published' AND s.push_sent_at IS NULL
              AND s.opens_at <= UTC_TIMESTAMP() AND s.closes_at > UTC_TIMESTAMP()"
            + SubscriptionAccess.OwnerWorksSql("s.fk_club_id", "s.fk_district_id") + @"
            ORDER BY s.opens_at LIMIT 5")).ToList();

    /// <summary>Phone to member, for everyone asked who is still in the audience and did not switch push off.</summary>
    public static async Task<Dictionary<string, int>> TokensAsync(MySqlConnection conn, int surveyId)
    {
        var rows = await conn.QueryAsync<(int MemberId, string Token)>($@"
            SELECT DISTINCT m.pk_member_master_profile_id, t.FcmToken
            FROM survey_notifications n
            JOIN surveys s ON s.pk_survey_id = n.fk_survey_id
            JOIN member_master_profile m ON m.pk_member_master_profile_id = n.fk_member_id {PushTokens.JoinSignedInPhones}
            WHERE n.fk_survey_id = @surveyId AND m.isdeleted = 0 AND {SurveyService.InAudienceSql("n.fk_member_id")}
              {PushTokens.WantsPush(null)}{RotaryApi.Privacy.PrivacyConsent.BroadcastFilter()}", new { surveyId });
        var tokens = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var (memberId, token) in rows)
            if (!string.IsNullOrWhiteSpace(token)) tokens.TryAdd(token, memberId);
        return tokens;
    }

    private async Task SendDueAsync(CancellationToken ct)
    {
        await using var conn = RowDb.Connect(_connectionString);
        await conn.OpenAsync(ct);
        var due = await DueAsync(conn);
        if (due.Count == 0) return;

        using var scope = _scopeFactory.CreateScope();
        var push = scope.ServiceProvider.GetRequiredService<IFirebasePushService>();
        if (!push.IsAvailable)
        {
            _logger.LogWarning("Firebase not available, {Count} survey(s) wait for the next check", due.Count);
            return;
        }

        foreach (var s in due)
        {
            ct.ThrowIfCancellationRequested();
            // Marked first, so no other check can send the same survey twice.
            if (await conn.ExecuteAsync("UPDATE surveys SET push_sent_at = UTC_TIMESTAMP() WHERE pk_survey_id = @Id AND push_sent_at IS NULL", new { s.Id }) == 0) continue;
            try
            {
                var (sent, failed) = await SendAsync(conn, push, s, ct);
                _logger.LogInformation("Survey {Id} push: sent={Sent} failed={Failed}", s.Id, sent, failed);
            }
            catch (Exception ex) { _logger.LogError(ex, "Failed to push survey {Id}", s.Id); }
        }
    }

    public static async Task<(int Sent, int Failed)> SendAsync(MySqlConnection conn, IFirebasePushService push, DueSurvey s, CancellationToken ct)
    {
        var tokens = await TokensAsync(conn, s.Id);
        // A club survey goes out in the club's name, a district survey in the district's.
        var clubId = s.ClubId ?? 0;
        int? districtId = s.ClubId == null ? s.DistrictId : null;
        using var culture = MessageCulture.Use(await PushDispatcher.TenantLanguageAsync(conn, clubId, districtId));
        var title = PushDispatcher.SourceTitle("Survey", await PushDispatcher.ResolveSourceNameAsync(conn, clubId, districtId));
        var body = string.IsNullOrWhiteSpace(s.Description) ? s.Title : $"{s.Title}: {PushDispatcher.Trim(s.Description, 160)}";
        // The app opens /surveys/{surveyId} (deep_link_service.dart).
        var data = new Dictionary<string, string> { ["type"] = "survey", ["surveyId"] = s.Id.ToString() };
        return await PushDispatcher.SendLogCleanupAsync(conn, push, tokens, title, body, data,
            "survey_push_log", new[] { ("fk_survey_id", s.Id) }, ct);
    }
}
