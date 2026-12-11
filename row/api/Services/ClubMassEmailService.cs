using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

public class ClubMassEmailService : IClubMassEmailService
{
    private readonly string _connectionString;
    private readonly IEmailService _emailService;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ICreditManagementService _creditService;
    private readonly CommsService _comms;
    private readonly ILogger<ClubMassEmailService> _logger;
    private readonly MassEmailComposeService _compose; // merge fields + attachments at send time

    public ClubMassEmailService(
        IConfiguration configuration,
        IEmailService emailService,
        IServiceScopeFactory scopeFactory,
        ICreditManagementService creditService,
        CommsService comms,
        ILogger<ClubMassEmailService> logger,
        MassEmailComposeService compose)
    {
        _compose = compose;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        _emailService = emailService;
        _scopeFactory = scopeFactory;
        _creditService = creditService;
        _comms = comms;
        _logger = logger;
    }

    private MySqlConnection CreateConnection() => RowDb.Connect(_connectionString);

    // Sub-group / hand-picked recipients: drop a member whose every active membership is in an
    // inactive club (or a club of an inactive district / zone). Members with no club row stay.
    private static readonly string MemberLiveSql =
        " AND (NOT EXISTS (SELECT 1 FROM club_members hx WHERE hx.fk_member_master_profile_id = m.pk_member_master_profile_id AND hx.IsActive = 1 AND hx.isdeleted = 0)"
        + " OR EXISTS (SELECT 1 FROM club_members hx WHERE hx.fk_member_master_profile_id = m.pk_member_master_profile_id AND hx.IsActive = 1 AND hx.isdeleted = 0 AND "
        + HierarchyScopeSql.ClubIdLive("hx.fk_club_id") + "))";

    private static readonly System.Text.RegularExpressions.Regex TemplateKeyFormat = new(@"^[a-z0-9][a-z0-9_-]{0,49}$");

    /// <summary>N5: the optional template key whose language versions a send uses; null when blank.</summary>
    private static string? TemplateKeyOf(CreateMassEmailDto dto)
    {
        var key = string.IsNullOrWhiteSpace(dto.TemplateKey) ? null : dto.TemplateKey.Trim().ToLowerInvariant();
        if (key != null && !TemplateKeyFormat.IsMatch(key)) throw new InvalidOperationException("Unknown template key.");
        return key;
    }

    /// <summary>True when the campaign belongs to this club (clubId) or district (districtId); guards every id route.</summary>
    public async Task<bool> BelongsToAsync(int id, int? clubId, int? districtId)
    {
        using var connection = CreateConnection();
        return await connection.ExecuteScalarAsync<int>(clubId.HasValue
            ? "SELECT COUNT(*) FROM club_mass_emails WHERE pk_mass_email_id = @Id AND fk_club_id = @ClubId AND fk_club_id > 0 AND isdeleted = 0"
            : "SELECT COUNT(*) FROM club_mass_emails WHERE pk_mass_email_id = @Id AND fk_club_id = 0 AND fk_district_id = @DistrictId AND isdeleted = 0",
            new { Id = id, ClubId = clubId, DistrictId = districtId }) > 0;
    }

    /// <summary>False when a sub group, member or club named as a recipient is not this club's (clubId) or this
    /// district's (districtId), so a campaign can only reach its own people. Members must be current (a member who has
    /// left is outside the club; the compose screens clear a stale pick when the recipient type is switched).</summary>
    private static async Task<bool> RecipientsInScopeAsync(MySqlConnection connection, int clubId, int? districtId, CreateMassEmailDto dto)
    {
        var d = districtId.HasValue;
        if (!d && clubId <= 0) return false;
        var subgroupIds = (dto.SubgroupIds ?? new List<int>()).Concat(dto.FkSubgroupId is int one ? new[] { one } : Array.Empty<int>()).ToList();
        var checks = new (List<int>? Ids, string Sql)[]
        {
            (subgroupIds, d
                ? "SELECT COUNT(*) FROM sub_groups WHERE pk_sub_group_id IN @Ids AND fk_club_id = 0 AND fk_district_id = @D AND isdeleted = 0"
                : "SELECT COUNT(*) FROM sub_groups WHERE pk_sub_group_id IN @Ids AND fk_club_id = @C AND isdeleted = 0"),
            (dto.MemberIds, d
                ? @"SELECT COUNT(DISTINCT cm.fk_member_master_profile_id) FROM club_members cm JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                    WHERE cm.fk_member_master_profile_id IN @Ids AND c.fk_district_id = @D AND cm.IsActive = 1 AND cm.isdeleted = 0"
                : @"SELECT COUNT(DISTINCT fk_member_master_profile_id) FROM club_members
                    WHERE fk_member_master_profile_id IN @Ids AND fk_club_id = @C AND IsActive = 1 AND isdeleted = 0"),
            (dto.ClubIds, "SELECT COUNT(*) FROM club_master WHERE pk_club_id IN @Ids AND IFNULL(isdeleted, 0) = 0 AND "
                + (d ? "fk_district_id = @D" : "pk_club_id = @C")),
        };
        foreach (var (ids, sql) in checks)
        {
            var distinct = ids?.Distinct().ToList();
            if (distinct is { Count: > 0 }
                && await connection.ExecuteScalarAsync<int>(sql, new { Ids = distinct, C = clubId, D = districtId ?? 0 }) != distinct.Count)
                return false;
        }
        return true;
    }

    public async Task<(List<MassEmailListDto> Items, int TotalCount)> GetListAsync(
        int clubId, string? status, string? search, int page, int pageSize, int? districtId = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        var ownerCondition = districtId.HasValue ? "me.fk_district_id = @OwnerId" : "me.fk_club_id = @OwnerId";
        var ownerId = districtId.HasValue ? districtId.Value : clubId;

        var conditions = new List<string> { ownerCondition, "me.isdeleted = 0",
            districtId.HasValue ? HierarchyScopeSql.DistrictIdLive("me.fk_district_id") : HierarchyScopeSql.ClubIdLive("me.fk_club_id") };
        if (!string.IsNullOrEmpty(status)) conditions.Add("me.Status = @Status");
        if (!string.IsNullOrEmpty(search)) conditions.Add("me.Subject LIKE CONCAT('%', @Search, '%')");

        var whereClause = string.Join(" AND ", conditions);

        var sql = $@"
            SELECT me.pk_mass_email_id AS Id, me.Subject, me.Status, me.RecipientType,
                   me.TotalRecipients, me.SentCount, me.FailedCount, me.SentDate,
                   me.created_date AS CreatedDate
            FROM club_mass_emails me
            WHERE {whereClause}
            ORDER BY me.created_date DESC
            LIMIT @PageSize OFFSET @Offset;

            SELECT COUNT(*) FROM club_mass_emails me
            WHERE {whereClause};";

        using var multi = await connection.QueryMultipleAsync(sql, new
        {
            OwnerId = ownerId,
            Status = status ?? "",
            Search = search ?? "",
            PageSize = pageSize,
            Offset = (page - 1) * pageSize
        });

        var items = (await multi.ReadAsync<MassEmailListDto>()).ToList();
        var totalCount = await multi.ReadSingleAsync<int>();
        return (items, totalCount);
    }

    public async Task<MassEmailDetailDto?> GetDetailAsync(int id)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        var detail = await connection.QueryFirstOrDefaultAsync<MassEmailDetailDto>(
            @"SELECT me.pk_mass_email_id AS Id, me.fk_club_id AS FkClubId, me.RecipientType,
                     me.fk_subgroup_id AS FkSubgroupId, sg.GroupName AS SubgroupName, me.ContactGroupIds AS ContactGroupIdsCsv,
                     me.FromName, me.ReplyName, me.ReplyEmail, me.Subject, me.EmailBody,
                     me.Status, me.TotalRecipients, me.SentCount, me.FailedCount,
                     me.SentDate, me.created_date AS CreatedDate, me.TemplateKey,
                     (SELECT COUNT(*) FROM club_mass_email_recipients o WHERE o.fk_mass_email_id = me.pk_mass_email_id AND o.isdeleted = 0 AND o.OpenCount > 0) AS OpenedCount,
                     (SELECT COUNT(*) FROM club_mass_email_recipients o WHERE o.fk_mass_email_id = me.pk_mass_email_id AND o.isdeleted = 0 AND o.ClickCount > 0) AS ClickedCount
              FROM club_mass_emails me
              LEFT JOIN sub_groups sg ON sg.pk_sub_group_id = me.fk_subgroup_id
              WHERE me.pk_mass_email_id = @Id AND me.isdeleted = 0",
            new { Id = id });

        if (detail != null)
        {
            detail.Recipients = (await connection.QueryAsync<MassEmailRecipientDto>(
                @"SELECT r.fk_member_id AS MemberId, r.MemberName, r.Email, r.Status,
                         r.SentDate, r.ErrorMessage
                  FROM club_mass_email_recipients r
                  WHERE r.fk_mass_email_id = @Id AND r.isdeleted = 0
                  ORDER BY r.MemberName",
                new { Id = id })).ToList();
        }

        return detail;
    }

    public async Task<int> CreateAsync(int clubId, CreateMassEmailDto dto, int userId, int? districtId = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        if (!await RecipientsInScopeAsync(connection, clubId, districtId, dto))
            throw new ArgumentException("Some recipients are not part of this club or district.");

        var status = dto.SaveAsDraft ? "Draft" : "Draft"; // Always start as draft, send is separate

        var emailId = await connection.ExecuteScalarAsync<int>(
            @"INSERT INTO club_mass_emails (fk_club_id, fk_district_id, RecipientType, fk_subgroup_id, ContactGroupIds, FromName,
                  ReplyName, ReplyEmail, Subject, EmailBody, Status, TotalRecipients, TemplateKey,
                  created_by, created_date, isdeleted)
              VALUES (@ClubId, @DistrictId, @RecipientType, @SubgroupId, @ContactGroupIds, @FromName,
                  @ReplyName, @ReplyEmail, @Subject, @EmailBody, @Status, 0, @TemplateKey,
                  @UserId, NOW(), 0);
              SELECT LAST_INSERT_ID();",
            new
            {
                ClubId = districtId.HasValue ? 0 : clubId,
                DistrictId = districtId,
                dto.RecipientType,
                SubgroupId = dto.SubgroupIds?.Count > 0 ? dto.SubgroupIds[0] : dto.FkSubgroupId,
                ContactGroupIds = ContactGroupCsv(dto),
                dto.FromName,
                dto.ReplyName,
                dto.ReplyEmail,
                dto.Subject,
                dto.EmailBody,
                Status = status,
                TemplateKey = TemplateKeyOf(dto),
                UserId = userId
            });

        // Add recipients
        var sgIds = dto.SubgroupIds ?? (dto.FkSubgroupId.HasValue ? new List<int> { dto.FkSubgroupId.Value } : null);
        await AddRecipientsAsync(connection, emailId, clubId, dto.RecipientType, sgIds, dto.MemberIds, districtId, dto.ClubIds, dto.ContactGroupIds);

        return emailId;
    }

    private static string? ContactGroupCsv(CreateMassEmailDto dto)
        => dto.RecipientType == 4 && dto.ContactGroupIds?.Count > 0 ? string.Join(",", dto.ContactGroupIds.Distinct()) : null;

    public async Task UpdateAsync(int id, CreateMassEmailDto dto, int userId)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // District emails are stored with fk_club_id 0: pass the district so its recipients resolve.
        var (clubId, districtId) = await connection.QueryFirstAsync<(int, int?)>(
            "SELECT fk_club_id, fk_district_id FROM club_mass_emails WHERE pk_mass_email_id = @Id",
            new { Id = id });
        var ownerDistrict = clubId == 0 && districtId > 0 ? districtId : null;
        if (!await RecipientsInScopeAsync(connection, clubId, ownerDistrict, dto))
            throw new ArgumentException("Some recipients are not part of this club or district.");

        // Reset status to Draft on edit, reset counts
        await connection.ExecuteAsync(
            @"UPDATE club_mass_emails SET RecipientType = @RecipientType, fk_subgroup_id = @SubgroupId, ContactGroupIds = @ContactGroupIds,
                  FromName = @FromName, ReplyName = @ReplyName, ReplyEmail = @ReplyEmail,
                  Subject = @Subject, EmailBody = @EmailBody, TemplateKey = @TemplateKey,
                  Status = 'Draft', SentCount = 0, FailedCount = 0, SentDate = NULL,
                  modified_by = @UserId, modified_date = NOW()
              WHERE pk_mass_email_id = @Id AND isdeleted = 0",
            new
            {
                dto.RecipientType,
                SubgroupId = dto.SubgroupIds?.Count > 0 ? dto.SubgroupIds[0] : dto.FkSubgroupId,
                ContactGroupIds = ContactGroupCsv(dto),
                dto.FromName,
                dto.ReplyName,
                dto.ReplyEmail,
                dto.Subject,
                dto.EmailBody,
                TemplateKey = TemplateKeyOf(dto),
                UserId = userId,
                Id = id
            });

        // Remove old recipients and add new
        await connection.ExecuteAsync(
            "UPDATE club_mass_email_recipients SET isdeleted = 1 WHERE fk_mass_email_id = @Id",
            new { Id = id });

        var sgIds = dto.SubgroupIds ?? (dto.FkSubgroupId.HasValue ? new List<int> { dto.FkSubgroupId.Value } : null);
        await AddRecipientsAsync(connection, id, clubId, dto.RecipientType, sgIds, dto.MemberIds,
            ownerDistrict, dto.ClubIds, dto.ContactGroupIds);
    }

    public async Task DeleteAsync(int id, int userId)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        var currentStatus = await connection.ExecuteScalarAsync<string>(
            "SELECT Status FROM club_mass_emails WHERE pk_mass_email_id = @Id AND isdeleted = 0",
            new { Id = id });

        if (currentStatus != "Draft")
            throw new InvalidOperationException("Only draft emails can be deleted.");

        await connection.ExecuteAsync(
            @"UPDATE club_mass_emails SET isdeleted = 1, modified_by = @UserId, modified_date = NOW()
              WHERE pk_mass_email_id = @Id",
            new { Id = id, UserId = userId });

        await connection.ExecuteAsync(
            "UPDATE club_mass_email_recipients SET isdeleted = 1 WHERE fk_mass_email_id = @Id",
            new { Id = id });
    }

    public async Task SendAsync(int id, int userId)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Get email details
        var commsOn = await _comms.IsOnAsync();
        var email = await connection.QueryFirstOrDefaultAsync<dynamic>(
            @"SELECT pk_mass_email_id AS Id, fk_club_id AS ClubId, fk_district_id AS DistrictId, FromName, ReplyName, ReplyEmail,
                     Subject, EmailBody, Status, TemplateKey
              FROM club_mass_emails WHERE pk_mass_email_id = @Id AND isdeleted = 0",
            new { Id = id });

        if (email == null) throw new KeyNotFoundException("Mass email not found.");
        // Inactive club / district / zone: hidden everywhere, so nothing is sent for it.
        var hidden = await HierarchyScopeSql.LoadHiddenAsync(connection);
        if (hidden.ClubHidden((int?)email.ClubId) || hidden.DistrictHidden((int?)email.DistrictId))
            throw new InvalidOperationException("This club or district is inactive. Emails cannot be sent.");
        if ((string)email.Status != "Draft" && (string)email.Status != "Failed")
            throw new InvalidOperationException("Only draft or failed emails can be sent.");

        // Get recipients with email (and their language, for the N5 language versions)
        var recipients = (await connection.QueryAsync<CommsService.CampaignRecipient>(
            @"SELECT r.pk_id AS Id, r.fk_member_id AS MemberId, r.MemberName, r.Email, m.PrimaryLanguage AS Language
              FROM club_mass_email_recipients r
              LEFT JOIN member_master_profile m ON m.pk_member_master_profile_id = r.fk_member_id
              WHERE r.fk_mass_email_id = @Id AND r.isdeleted = 0
                AND r.Email IS NOT NULL AND r.Email != ''
                AND (r.Status = 'Pending' OR r.Status = 'Failed')",
            new { Id = id })).ToList();

        if (recipients.Count == 0)
            throw new InvalidOperationException("No recipients with valid email addresses.");

        // N5 (module on): unsubscribed and suppressed members are skipped, the monthly allowance replaces credits,
        // each member gets the template version in their language with an unsubscribe link, Brevo's id is kept.
        // Merge values and attachments load before anything is reserved, so a missing file fails the send cleanly.
        var extras = await _compose.LoadSendExtrasAsync(connection, id, (int)email.ClubId, (int?)email.DistrictId, recipients);
        CommsService.CampaignPlan? plan = null;
        if (commsOn)
        {
            var prevStatus = (string)email.Status;
            if (await connection.ExecuteAsync("UPDATE club_mass_emails SET Status = 'Sending' WHERE pk_mass_email_id = @Id AND Status = @Prev",
                    new { Id = id, Prev = prevStatus }) == 0)
                throw new InvalidOperationException("This email is already being sent.");
            try
            {
                var tenant = (int)email.ClubId > 0
                    ? new CommsService.Tenant((int)email.ClubId, 0)
                    : new CommsService.Tenant(0, (int?)email.DistrictId ?? 0);
                plan = await _comms.PlanCampaignAsync(connection, tenant, (string?)email.TemplateKey, recipients);
            }
            catch
            {
                await connection.ExecuteAsync("UPDATE club_mass_emails SET Status = @Prev WHERE pk_mass_email_id = @Id", new { Id = id, Prev = prevStatus });
                throw;
            }
        }
        else
        {
            // Check credits. A district email is stored with club id 0: it spends its own district's wallet only
            // (the club-wallet lookup would match every district's wallet for id 0).
            int clubId = (int)email.ClubId;
            int districtId = (int?)email.DistrictId ?? 0;
            var hasCreds = clubId > 0
                ? await _creditService.HasSufficientCreditsAsync(clubId, "Email", recipients.Count)
                : (await _creditService.GetDistrictCreditBalanceAsync(districtId)).EmailRemaining >= recipients.Count;
            if (!hasCreds)
                throw new InvalidOperationException($"Insufficient email credits. Need {recipients.Count}, check your credit balance.");

            // Deduct credits upfront with history
            var detail = $"Mass Email: {(string)email.Subject}";
            if (clubId > 0)
                await _creditService.DeductWithHistoryAsync(clubId, "Email", recipients.Count, "MassEmail", id, detail, userId);
            else
                await _creditService.DeductDistrictWithHistoryAsync(districtId, "Email", recipients.Count, "MassEmail", id, detail, userId);
        }

        // Update status to Sending
        await connection.ExecuteAsync(
            @"UPDATE club_mass_emails SET Status = 'Sending', TotalRecipients = @Total,
                  modified_by = @UserId, modified_date = NOW()
              WHERE pk_mass_email_id = @Id",
            new { Total = recipients.Count, UserId = userId, Id = id });

        // Fire-and-forget email sending
        var emailId = id;
        var subject = (string)email.Subject;
        var body = (string?)email.EmailBody ?? "";
        var fromName = (string)email.FromName;
        var replyName = (string?)email.ReplyName;
        var replyEmail = (string?)email.ReplyEmail;
        if (plan != null)
        {
            if (string.IsNullOrWhiteSpace(fromName)) fromName = plan.FromName ?? fromName;
            if (string.IsNullOrWhiteSpace(replyEmail)) { replyEmail = plan.ReplyTo; replyName = null; }
        }
        var recipientsCopy = plan?.ToSend ?? recipients;
        var connStr = _connectionString;

        _ = Task.Run(async () =>
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var emailSvc = scope.ServiceProvider.GetRequiredService<IEmailService>();
                using var conn = RowDb.Connect(connStr);
                await conn.OpenAsync();

                int sentCount = 0;
                int failedCount = 0;

                foreach (var r in recipientsCopy)
                {
                    try
                    {
                        if (plan == null)
                        {
                            var (ms, mh) = extras.Merge(r, subject, body);
                            await emailSvc.SendMassEmailAsync(r.Email, ms, mh, fromName, replyName, replyEmail, attachments: extras.AttachmentsOrNull);
                            await conn.ExecuteAsync(
                                "UPDATE club_mass_email_recipients SET Status = 'Sent', SentDate = NOW() WHERE pk_id = @Id",
                                new { r.Id });
                        }
                        else
                        {
                            var (s, html, language) = plan.Render(r, subject, body);
                            (s, html) = extras.Merge(r, s, html);
                            var messageId = await emailSvc.SendMassEmailAsync(r.Email, s, html, fromName, replyName, replyEmail, plan.FromEmail, plan.Headers(r), extras.AttachmentsOrNull);
                            await conn.ExecuteAsync(
                                "UPDATE club_mass_email_recipients SET Status = 'Sent', SentDate = NOW(), MessageId = @MessageId, Language = @Language WHERE pk_id = @Id",
                                new { r.Id, MessageId = messageId, Language = language });
                        }
                        sentCount++;
                    }
                    catch (Exception ex)
                    {
                        await conn.ExecuteAsync(
                            "UPDATE club_mass_email_recipients SET Status = 'Failed', ErrorMessage = @Error WHERE pk_id = @Id",
                            new { Error = ex.Message.Length > 500 ? ex.Message[..500] : ex.Message, r.Id });
                        failedCount++;
                    }
                }

                if (plan != null) await CommsService.ReleaseAsync(conn, plan, failedCount);
                var finalStatus = failedCount == recipientsCopy.Count ? "Failed" : "Sent";
                await conn.ExecuteAsync(
                    @"UPDATE club_mass_emails SET Status = @Status, SentCount = @Sent, FailedCount = @Failed,
                          SentDate = NOW(), modified_date = NOW()
                      WHERE pk_mass_email_id = @Id",
                    new { Status = finalStatus, Sent = sentCount, Failed = failedCount, Id = emailId });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending mass email {EmailId}", emailId);
                try
                {
                    using var conn = RowDb.Connect(connStr);
                    await conn.OpenAsync();
                    await conn.ExecuteAsync(
                        "UPDATE club_mass_emails SET Status = 'Failed', modified_date = NOW() WHERE pk_mass_email_id = @Id",
                        new { Id = emailId });
                }
                catch { /* ignore */ }
            }
        });
    }

    // ── Resend to non-openers (gap #6) ───────────────────────────────────────────────────────

    public sealed class ResendCandidate
    {
        public int? MemberId { get; set; }
        public int? ContactId { get; set; }
        public string? MemberName { get; set; }
        public string? Email { get; set; }
        public string? Status { get; set; }
        public string? DeliveryStatus { get; set; }
        public int OpenCount { get; set; }
        public int ClickCount { get; set; }
        public bool Suppressed { get; set; }
        public bool OptedOut { get; set; }
    }

    /// <summary>A follow-up goes to a recipient whose copy was sent and reported delivered by Brevo, who never opened
    /// or clicked it, and who has not since unsubscribed or had the address suppressed (bounce, block, complaint).
    /// "Delivered" is the webhook's Delivered status, the same number the tracking card shows.</summary>
    public static bool IsNonOpener(ResendCandidate r) =>
        r.Status == "Sent" && r.DeliveryStatus == "Delivered" && r.OpenCount == 0 && r.ClickCount == 0
        && !r.Suppressed && !r.OptedOut && !string.IsNullOrWhiteSpace(r.Email);

    /// <summary>SQL for "this campaign row belongs to the club, or (DEEP-COM-DME-08) to the district": a district
    /// campaign is stored with club id 0.</summary>
    private static string OwnedSql(string alias, int? districtId) => districtId.HasValue
        ? $"{alias}.fk_club_id = 0 AND {alias}.fk_district_id = @DistrictId"
        : $"{alias}.fk_club_id = @ClubId AND {alias}.fk_club_id > 0";

    /// <summary>Non-openers of a sent club (or district) campaign, one per address; members who left the club
    /// (district: who are in none of its active clubs any more) are dropped.</summary>
    private static async Task<List<ResendCandidate>> NonOpenersAsync(MySqlConnection connection, int id, int clubId, int? districtId = null)
    {
        var suppressedFor = districtId.HasValue ? "s.fk_club_id = 0 AND s.fk_district_id = @DistrictId" : "s.fk_club_id = @ClubId AND s.fk_district_id = 0";
        var stillMember = districtId.HasValue
            ? @"SELECT 1 FROM club_members cm JOIN club_master cl ON cl.pk_club_id = cm.fk_club_id AND cl.IsActive = 1 AND cl.isdeleted = 0
                   WHERE cm.fk_member_master_profile_id = r.fk_member_id AND cl.fk_district_id = @DistrictId AND cm.IsActive = 1 AND cm.isdeleted = 0"
            : @"SELECT 1 FROM club_members cm WHERE cm.fk_member_master_profile_id = r.fk_member_id
                   AND cm.fk_club_id = @ClubId AND cm.IsActive = 1 AND cm.isdeleted = 0";
        var rows = await connection.QueryAsync<ResendCandidate>($@"
            SELECT r.fk_member_id AS MemberId, r.fk_contact_id AS ContactId, r.MemberName, r.Email, r.Status, r.DeliveryStatus,
                   IFNULL(r.OpenCount, 0) AS OpenCount, IFNULL(r.ClickCount, 0) AS ClickCount,
                   EXISTS (SELECT 1 FROM comm_suppressions s WHERE s.email = LOWER(TRIM(r.Email))
                           AND (({suppressedFor}) OR (s.fk_club_id = 0 AND s.fk_district_id = 0))) AS Suppressed,
                   EXISTS (SELECT 1 FROM member_channel_consents c WHERE c.fk_member_id = r.fk_member_id
                           AND c.channel = 'email' AND c.consented = 0) AS OptedOut
            FROM club_mass_email_recipients r
            JOIN club_mass_emails me ON me.pk_mass_email_id = r.fk_mass_email_id
            WHERE r.fk_mass_email_id = @Id AND r.isdeleted = 0 AND {OwnedSql("me", districtId)} AND me.isdeleted = 0
              AND (IFNULL(r.fk_member_id, 0) = 0 OR EXISTS ({stillMember}))",
            new { Id = id, ClubId = clubId, DistrictId = districtId });
        return rows.Where(IsNonOpener)
            .GroupBy(r => r.Email!.Trim().ToLowerInvariant()).Select(g => g.First()).ToList();
    }

    public async Task<int> CountNonOpenersAsync(int id, int clubId, int? districtId = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        return (await NonOpenersAsync(connection, id, clubId, districtId)).Count;
    }

    /// <summary>Copies the campaign (content, sender, template) into a new campaign addressed to the non-openers and
    /// sends it through <see cref="SendAsync"/>. Returns the new campaign id; it stays a Draft if the send is refused.</summary>
    public async Task<int> ResendToNonOpenersAsync(int id, int clubId, string? subject, int userId, int? districtId = null)
    {
        subject = string.IsNullOrWhiteSpace(subject) ? null : subject.Trim();
        if (subject?.Length > 500) throw new ArgumentException("The subject can be at most 500 characters.");
        int newId;
        using (var connection = CreateConnection())
        {
            await connection.OpenAsync();
            var status = await connection.ExecuteScalarAsync<string?>(
                $"SELECT Status FROM club_mass_emails e WHERE pk_mass_email_id = @Id AND {OwnedSql("e", districtId)} AND isdeleted = 0",
                new { Id = id, ClubId = clubId, DistrictId = districtId });
            if (status != "Sent") throw new InvalidOperationException("Only a sent email can be resent to members who did not open it.");
            var targets = await NonOpenersAsync(connection, id, clubId, districtId);
            if (targets.Count == 0) throw new InvalidOperationException("Everyone who received this email has opened it, or cannot be emailed again.");

            await using var tx = await connection.BeginTransactionAsync();
            newId = await connection.ExecuteScalarAsync<int>(@"
                INSERT INTO club_mass_emails (fk_club_id, fk_district_id, RecipientType, FromName, ReplyName, ReplyEmail, Subject, EmailBody,
                    Status, TotalRecipients, TemplateKey, created_by, created_date, isdeleted)
                SELECT fk_club_id, fk_district_id, 3, FromName, ReplyName, ReplyEmail, COALESCE(@Subject, Subject), EmailBody,
                    'Draft', 0, TemplateKey, @UserId, NOW(), 0
                FROM club_mass_emails WHERE pk_mass_email_id = @Id;
                SELECT LAST_INSERT_ID();", new { Id = id, Subject = subject, UserId = userId }, tx);
            foreach (var t in targets)
                await connection.ExecuteAsync(@"
                    INSERT INTO club_mass_email_recipients (fk_mass_email_id, fk_member_id, fk_contact_id, MemberName, Email, Status, isdeleted)
                    VALUES (@NewId, @MemberId, @ContactId, @MemberName, @Email, 'Pending', 0)",
                    new { NewId = newId, t.MemberId, t.ContactId, t.MemberName, t.Email }, tx);
            await _compose.CopyAttachmentsAsync(connection, tx, id, newId, userId);
            await tx.CommitAsync();
        }
        try { await SendAsync(newId, userId); }
        catch (InvalidOperationException ex)
        {
            throw new InvalidOperationException(ex.Message + " The follow-up is saved as a draft in Mass Email.", ex);
        }
        return newId;
    }

    public async Task<List<MassEmailRecipientDto>> GetRecipientsAsync(int id)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        return (await connection.QueryAsync<MassEmailRecipientDto>(
            @"SELECT r.fk_member_id AS MemberId, r.MemberName, r.Email, r.Status,
                     r.SentDate, r.ErrorMessage
              FROM club_mass_email_recipients r
              WHERE r.fk_mass_email_id = @Id AND r.isdeleted = 0
              ORDER BY r.MemberName",
            new { Id = id })).ToList();
    }

    public async Task<RecipientCountDto> GetRecipientCountAsync(int clubId, int recipientType, List<int>? subgroupIds, List<int>? memberIds, int? districtId = null, List<int>? clubIds = null, List<int>? contactGroupIds = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        string sql;
        object param;

        // Ids of another club or district count nobody.
        if (!await RecipientsInScopeAsync(connection, clubId, districtId,
                new CreateMassEmailDto { SubgroupIds = subgroupIds, MemberIds = memberIds, ClubIds = clubIds }))
            return new RecipientCountDto();

        if (recipientType == 4) // Contact groups (club or district) - only groups of this owner count
        {
            if (contactGroupIds == null || contactGroupIds.Count == 0) return new RecipientCountDto();
            return await connection.QueryFirstAsync<RecipientCountDto>(
                $"SELECT COUNT(DISTINCT c.pk_contact_id) AS TotalMembers, {ContactEmailCount} AS MembersWithEmail {ContactGroupFrom}",
                ContactGroupArgs(clubId, districtId, contactGroupIds));
        }

        // Kill-switch: skip recipients whose chain (club→district→zone) has any inactive link.
        if (recipientType == 1) // All Members
        {
            if (districtId.HasValue)
            {
                sql = @"SELECT COUNT(DISTINCT m.pk_member_master_profile_id) AS TotalMembers,
                               COUNT(DISTINCT CASE WHEN m.EmailId IS NOT NULL AND m.EmailId != '' THEN LOWER(TRIM(m.EmailId)) END) AS MembersWithEmail
                        FROM member_master_profile m
                        INNER JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id
                        INNER JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                        INNER JOIN district_master d ON d.pk_district_id = c.fk_district_id
                        INNER JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                        WHERE c.fk_district_id = @DistrictId
                          AND cm.IsActive = 1 AND cm.isdeleted = 0
                          AND c.IsActive = 1 AND c.isdeleted = 0
                          AND d.IsActive = 1 AND d.isdeleted = 0
                          AND z.IsActive = 1 AND z.isdeleted = 0
                          AND m.isdeleted = 0";
                param = new { DistrictId = districtId.Value };
            }
            else
            {
                sql = @"SELECT COUNT(DISTINCT m.pk_member_master_profile_id) AS TotalMembers,
                               COUNT(DISTINCT CASE WHEN m.EmailId IS NOT NULL AND m.EmailId != '' THEN LOWER(TRIM(m.EmailId)) END) AS MembersWithEmail
                        FROM member_master_profile m
                        INNER JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id
                        INNER JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                        INNER JOIN district_master d ON d.pk_district_id = c.fk_district_id
                        INNER JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                        WHERE cm.fk_club_id = @ClubId
                          AND cm.IsActive = 1 AND cm.isdeleted = 0
                          AND c.IsActive = 1 AND c.isdeleted = 0
                          AND d.IsActive = 1 AND d.isdeleted = 0
                          AND z.IsActive = 1 AND z.isdeleted = 0
                          AND m.isdeleted = 0";
                param = new { ClubId = clubId };
            }
        }
        else if (recipientType == 2 && clubIds != null && clubIds.Count > 0) // Selected Clubs (district level)
        {
            sql = @"SELECT COUNT(DISTINCT m.pk_member_master_profile_id) AS TotalMembers,
                           COUNT(DISTINCT CASE WHEN m.EmailId IS NOT NULL AND m.EmailId != '' THEN LOWER(TRIM(m.EmailId)) END) AS MembersWithEmail
                    FROM member_master_profile m
                    INNER JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id
                    INNER JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                    INNER JOIN district_master d ON d.pk_district_id = c.fk_district_id
                    INNER JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                    WHERE cm.fk_club_id IN @ClubIds
                      AND cm.IsActive = 1 AND cm.isdeleted = 0
                      AND c.IsActive = 1 AND c.isdeleted = 0
                      AND d.IsActive = 1 AND d.isdeleted = 0
                      AND z.IsActive = 1 AND z.isdeleted = 0
                      AND m.isdeleted = 0";
            param = new { ClubIds = clubIds };
        }
        else if (recipientType == 2 && subgroupIds != null && subgroupIds.Count > 0) // Subgroups (club level)
        {
            sql = @"SELECT COUNT(DISTINCT m.pk_member_master_profile_id) AS TotalMembers,
                           COUNT(DISTINCT CASE WHEN m.EmailId IS NOT NULL AND m.EmailId != '' THEN LOWER(TRIM(m.EmailId)) END) AS MembersWithEmail
                    FROM member_master_profile m
                    INNER JOIN sub_group_members sgm ON sgm.fk_member_master_profile_id = m.pk_member_master_profile_id
                    WHERE sgm.fk_sub_group_id IN @SubgroupIds AND sgm.isdeleted = 0 AND m.isdeleted = 0" + MemberLiveSql;
            param = new { SubgroupIds = subgroupIds };
        }
        else if (recipientType == 3 && subgroupIds != null && subgroupIds.Count > 0) // Subgroups (district level)
        {
            sql = @"SELECT COUNT(DISTINCT m.pk_member_master_profile_id) AS TotalMembers,
                           COUNT(DISTINCT CASE WHEN m.EmailId IS NOT NULL AND m.EmailId != '' THEN LOWER(TRIM(m.EmailId)) END) AS MembersWithEmail
                    FROM member_master_profile m
                    INNER JOIN sub_group_members sgm ON sgm.fk_member_master_profile_id = m.pk_member_master_profile_id
                    WHERE sgm.fk_sub_group_id IN @SubgroupIds AND sgm.isdeleted = 0 AND m.isdeleted = 0" + MemberLiveSql;
            param = new { SubgroupIds = subgroupIds };
        }
        else if (recipientType == 3 && memberIds != null && memberIds.Count > 0) // Manual (club level)
        {
            sql = @"SELECT COUNT(*) AS TotalMembers,
                           COUNT(DISTINCT CASE WHEN m.EmailId IS NOT NULL AND m.EmailId != '' THEN LOWER(TRIM(m.EmailId)) END) AS MembersWithEmail
                    FROM member_master_profile m
                    WHERE m.pk_member_master_profile_id IN @MemberIds AND m.isdeleted = 0" + MemberLiveSql;
            param = new { MemberIds = memberIds };
        }
        else
        {
            return new RecipientCountDto();
        }

        var result = await connection.QueryFirstOrDefaultAsync<RecipientCountDto>(sql, param);
        return result ?? new RecipientCountDto();
    }

    // Contact groups (recipient type 4): only groups owned by the email's club or district are read, so a group id
    // of another club adds nobody.
    private const string ContactGroupFrom = @"
        FROM contact_group_members gm
        JOIN contact_groups g ON g.pk_contact_group_id = gm.fk_contact_group_id
        JOIN contacts c ON c.pk_contact_id = gm.fk_contact_id
        WHERE gm.fk_contact_group_id IN @Ids AND g.fk_club_id = @ClubId AND g.fk_district_id = @DistrictId";
    private const string ContactEmailCount = "COUNT(DISTINCT CASE WHEN c.email IS NOT NULL AND c.email != '' THEN LOWER(TRIM(c.email)) END)";
    private static object ContactGroupArgs(int clubId, int? districtId, List<int> ids)
        => new { Ids = ids, ClubId = districtId.HasValue ? 0 : clubId, DistrictId = districtId ?? 0 };

    private async Task AddRecipientsAsync(MySqlConnection connection, int emailId, int clubId,
        int recipientType, List<int>? subgroupIds, List<int>? memberIds, int? districtId = null, List<int>? clubIds = null,
        List<int>? contactGroupIds = null)
    {
        List<dynamic> members;

        if (recipientType == 4 && contactGroupIds?.Count > 0) // Contact groups (club or district)
        {
            // shortcut: contacts get no unsubscribe link yet; add it with the communication upgrades module
            // (unsubscribe on every bulk message, plan module 6).
            if (!await FeatureGate.IsOnAsync("contacts_growth", _connectionString))
                throw new InvalidOperationException("Contacts are switched off.");
            members = (await connection.QueryAsync<dynamic>(
                $"SELECT DISTINCT 0 AS MemberId, c.pk_contact_id AS ContactId, c.name AS MemberName, c.email AS Email {ContactGroupFrom}",
                ContactGroupArgs(clubId, districtId, contactGroupIds))).ToList();
        }
        // Kill-switch: skip recipients whose chain (club→district→zone) has any inactive link.
        else if (recipientType == 1) // All Members
        {
            if (districtId.HasValue)
            {
                members = (await connection.QueryAsync<dynamic>(
                    @"SELECT DISTINCT m.pk_member_master_profile_id AS MemberId, m.MemberName, m.EmailId AS Email
                      FROM member_master_profile m
                      INNER JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id
                      INNER JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                      INNER JOIN district_master d ON d.pk_district_id = c.fk_district_id
                      INNER JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                      WHERE c.fk_district_id = @DistrictId
                        AND cm.IsActive = 1 AND cm.isdeleted = 0
                        AND c.IsActive = 1 AND c.isdeleted = 0
                        AND d.IsActive = 1 AND d.isdeleted = 0
                        AND z.IsActive = 1 AND z.isdeleted = 0
                        AND m.isdeleted = 0",
                    new { DistrictId = districtId.Value })).ToList();
            }
            else
            {
                members = (await connection.QueryAsync<dynamic>(
                    @"SELECT m.pk_member_master_profile_id AS MemberId, m.MemberName, m.EmailId AS Email
                      FROM member_master_profile m
                      INNER JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id
                      INNER JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                      INNER JOIN district_master d ON d.pk_district_id = c.fk_district_id
                      INNER JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                      WHERE cm.fk_club_id = @ClubId
                        AND cm.IsActive = 1 AND cm.isdeleted = 0
                        AND c.IsActive = 1 AND c.isdeleted = 0
                        AND d.IsActive = 1 AND d.isdeleted = 0
                        AND z.IsActive = 1 AND z.isdeleted = 0
                        AND m.isdeleted = 0",
                    new { ClubId = clubId })).ToList();
            }
        }
        else if (recipientType == 2 && clubIds != null && clubIds.Count > 0) // Selected Clubs (district level)
        {
            members = (await connection.QueryAsync<dynamic>(
                @"SELECT DISTINCT m.pk_member_master_profile_id AS MemberId, m.MemberName, m.EmailId AS Email
                  FROM member_master_profile m
                  INNER JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id
                  INNER JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                  INNER JOIN district_master d ON d.pk_district_id = c.fk_district_id
                  INNER JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                  WHERE cm.fk_club_id IN @ClubIds
                    AND cm.IsActive = 1 AND cm.isdeleted = 0
                    AND c.IsActive = 1 AND c.isdeleted = 0
                    AND d.IsActive = 1 AND d.isdeleted = 0
                    AND z.IsActive = 1 AND z.isdeleted = 0
                    AND m.isdeleted = 0",
                new { ClubIds = clubIds })).ToList();
        }
        else if (recipientType == 2 && subgroupIds != null && subgroupIds.Count > 0) // Subgroups (club level)
        {
            members = (await connection.QueryAsync<dynamic>(
                @"SELECT DISTINCT m.pk_member_master_profile_id AS MemberId, m.MemberName, m.EmailId AS Email
                  FROM member_master_profile m
                  INNER JOIN sub_group_members sgm ON sgm.fk_member_master_profile_id = m.pk_member_master_profile_id
                  WHERE sgm.fk_sub_group_id IN @SubgroupIds AND sgm.isdeleted = 0 AND m.isdeleted = 0" + MemberLiveSql,
                new { SubgroupIds = subgroupIds })).ToList();
        }
        else if (recipientType == 3 && subgroupIds != null && subgroupIds.Count > 0) // Subgroups (district level)
        {
            members = (await connection.QueryAsync<dynamic>(
                @"SELECT DISTINCT m.pk_member_master_profile_id AS MemberId, m.MemberName, m.EmailId AS Email
                  FROM member_master_profile m
                  INNER JOIN sub_group_members sgm ON sgm.fk_member_master_profile_id = m.pk_member_master_profile_id
                  WHERE sgm.fk_sub_group_id IN @SubgroupIds AND sgm.isdeleted = 0 AND m.isdeleted = 0" + MemberLiveSql,
                new { SubgroupIds = subgroupIds })).ToList();
        }
        else if (recipientType == 3 && memberIds != null && memberIds.Count > 0) // Manual
        {
            members = (await connection.QueryAsync<dynamic>(
                @"SELECT m.pk_member_master_profile_id AS MemberId, m.MemberName, m.EmailId AS Email
                  FROM member_master_profile m
                  WHERE m.pk_member_master_profile_id IN @MemberIds AND m.isdeleted = 0" + MemberLiveSql,
                new { MemberIds = memberIds })).ToList();
        }
        else
        {
            return;
        }

        // Only insert recipients with a valid email AND deduplicate by email
        // address (case-insensitive, trimmed). This matches the compose
        // recipient-count query which uses COUNT(DISTINCT LOWER(TRIM(email))).
        //
        // Two reasons to dedupe by email, not just member_id:
        //   1. Cross-club: same member in N clubs → JOIN produces N rows.
        //   2. Shared mailbox: 2 members using the same email (spouse-of-
        //      spouse, family address) — sending twice is wasted credit and
        //      spammy for the recipient.
        //
        // Keeps Compose count == Detail Total == Sent + Failed == credits
        // deducted — zero mismatch across the whole flow.
        var seenEmails = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var rows = new List<(int MemberId, object? ContactId, string? Name, string Email)>();
        foreach (var m in members)
        {
            var email = (string?)m.Email;
            if (string.IsNullOrWhiteSpace(email)) continue;
            var normalized = email.Trim();
            if (!seenEmails.Add(normalized.ToLowerInvariant())) continue;
            // Contact rows carry fk_member_id 0 and their contact id.
            ((IDictionary<string, object>)m).TryGetValue("ContactId", out var contactId);
            rows.Add((Convert.ToInt32(m.MemberId), contactId, (string?)m.MemberName, normalized));
        }

        // Queued 1,000 rows per INSERT in one transaction (build spec 5: 50,000 emails queued in under 5 minutes).
        // One insert per row took 92 s for 50,000 on a local database, before any network time; batched: under 1 s.
        await using (var tx = await connection.BeginTransactionAsync())
        {
            foreach (var chunk in rows.Chunk(1000))
            {
                var p = new DynamicParameters();
                p.Add("EmailId", emailId);
                var values = new List<string>(chunk.Length);
                for (var i = 0; i < chunk.Length; i++)
                {
                    values.Add($"(@EmailId, @m{i}, @c{i}, @n{i}, @e{i}, 'Pending', 0)");
                    p.Add($"m{i}", chunk[i].MemberId);
                    p.Add($"c{i}", chunk[i].ContactId);
                    p.Add($"n{i}", chunk[i].Name);
                    p.Add($"e{i}", chunk[i].Email);
                }
                await connection.ExecuteAsync(
                    "INSERT INTO club_mass_email_recipients (fk_mass_email_id, fk_member_id, fk_contact_id, MemberName, Email, Status, isdeleted) VALUES "
                    + string.Join(", ", values), p, tx);
            }
            await tx.CommitAsync();
        }
        var inserted = rows.Count;

        // Update total recipients count — reflects distinct email addresses
        // that will actually receive the email, matching what compose promised.
        await connection.ExecuteAsync(
            "UPDATE club_mass_emails SET TotalRecipients = @Total WHERE pk_mass_email_id = @Id",
            new { Total = inserted, Id = emailId });
    }

    private static async Task DeductCreditsInternalAsync(MySqlConnection connection, int clubId, string creditType, int count)
    {
        var credits = (await connection.QueryAsync<dynamic>(
            @"SELECT pk_credit_id AS Id, CreditCount, UsedCount
              FROM club_credits
              WHERE fk_club_id = @ClubId AND CreditType = @CreditType
                AND IsActive = 1 AND isdeleted = 0
                AND NOW() BETWEEN FromDate AND ToDate
                AND (CreditCount - UsedCount) > 0
              ORDER BY ToDate ASC",
            new { ClubId = clubId, CreditType = creditType })).ToList();

        var remaining = count;
        foreach (var c in credits)
        {
            if (remaining <= 0) break;
            var available = (int)c.CreditCount - (int)c.UsedCount;
            var deduct = Math.Min(available, remaining);
            await connection.ExecuteAsync(
                "UPDATE club_credits SET UsedCount = UsedCount + @Deduct WHERE pk_credit_id = @Id",
                new { Deduct = deduct, Id = (int)c.Id });
            remaining -= deduct;
        }
    }
}
