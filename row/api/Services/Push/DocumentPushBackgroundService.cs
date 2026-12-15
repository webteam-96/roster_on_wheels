using Dapper;
using MySqlConnector;

namespace RotaryApi.Services.Push;

/// <summary>
/// Polls club_documents every 60 seconds — fires push when PublishDateTime is reached
/// (and ExpiryDateTime is in the future), once per document. Documents have NO reminders.
/// </summary>
public class DocumentPushBackgroundService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IConfiguration _config;
    private readonly ILogger<DocumentPushBackgroundService> _logger;

    public DocumentPushBackgroundService(IServiceScopeFactory scopeFactory, IConfiguration config, ILogger<DocumentPushBackgroundService> logger)
    {
        _scopeFactory = scopeFactory;
        _config = config;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("DocumentPushBackgroundService started.");
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await JobRuns.RunAsync("Document notifications", TimeSpan.FromMinutes(1), async () => { await ProcessDueDocsAsync(stoppingToken); }); }
            catch (Exception ex) { _logger.LogError(ex, "Error in DocumentPushBackgroundService loop"); }
            try { await Task.Delay(TimeSpan.FromSeconds(60), stoppingToken); }
            catch (TaskCanceledException) { break; }
        }
    }

    private async Task ProcessDueDocsAsync(CancellationToken ct)
    {
        var connStr = _config.GetConnectionString("DefaultConnection")!;
        using var conn = RowDb.Connect(connStr);
        await conn.OpenAsync(ct);

        var due = (await conn.QueryAsync<dynamic>(@"
            SELECT pk_document_id AS Id, fk_club_id AS ClubId, fk_district_id AS DistrictId, Title
            FROM club_documents
            WHERE isdeleted = 0
              AND IFNULL(PushNotificationSent, 0) = 0
              AND PublishDateTime <= NOW()
              AND (ExpiryDateTime IS NULL OR ExpiryDateTime > NOW())
              AND IFNULL(Status, 'Unpublished') = 'Published'
            ORDER BY PublishDateTime" + SubscriptionAccess.OwnerWorksSql("fk_club_id", "fk_district_id") + @"
            LIMIT 5")).ToList();
        if (due.Count == 0) return;

        using var scope = _scopeFactory.CreateScope();
        var push = scope.ServiceProvider.GetRequiredService<IFirebasePushService>();
        if (!push.IsAvailable)
        {
            _logger.LogWarning("Firebase not available — skipping {Count} due document(s)", due.Count);
            return;
        }

        foreach (var d in due)
        {
            ct.ThrowIfCancellationRequested();
            int docId = (int)d.Id;
            int clubId = (int)d.ClubId;
            int? districtId = d.DistrictId == null ? null : (int?)d.DistrictId;
            string title = (string)(d.Title ?? "");

            var marked = await conn.ExecuteAsync(@"
                UPDATE club_documents
                SET PushNotificationSent = 1, PushNotificationSentAt = NOW()
                WHERE pk_document_id = @Id AND IFNULL(PushNotificationSent, 0) = 0",
                new { Id = docId });
            if (marked == 0) continue;

            try { await SendForDocumentAsync(conn, push, docId, clubId, districtId, title, ct); }
            catch (Exception ex) { _logger.LogError(ex, "Failed document push {Id}", docId); }
        }
    }

    private static async Task SendForDocumentAsync(
        MySqlConnection conn, IFirebasePushService push,
        int documentId, int clubId, int? districtId, string title, CancellationToken ct)
    {
        var tokenToMember = await PushDispatcher.ResolveClubDistrictTokensAsync(conn, clubId, districtId, PushTokens.Documents);
        if (tokenToMember.Count == 0) return;

        var data = new Dictionary<string, string>
        {
            ["type"] = "document",
            ["documentId"] = documentId.ToString(),
            ["scope"] = districtId.HasValue ? "district" : "club",
            ["scopeId"] = (districtId ?? clubId).ToString(),
            ["isReminder"] = "false",
        };

        string body;
        using (RotaryApi.Services.Localization.MessageCulture.Use(await PushDispatcher.TenantLanguageAsync(conn, clubId, districtId)))
            body = RotaryApi.Services.Localization.DbStringLocalizer.Instance["New document published"];
        await PushDispatcher.SendLogCleanupAsync(conn, push, tokenToMember, title, body, data,
            "document_push_log", [("fk_document_id", documentId)], ct);
    }
}
