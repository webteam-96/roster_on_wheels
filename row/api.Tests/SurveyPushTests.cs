using Dapper;
using MySqlConnector;
using RotaryApi.Services.Push;

namespace RotaryApi.Tests;

/// <summary>
/// Which surveys are pushed and to whom, on a real ROW database: set ROW_TEST_DB to a LOCAL copy's connection string
/// (with 2026-12-16-survey-push.sql run); without it nothing runs. One transaction, rolled back.
/// </summary>
[Collection("push phones")] // both change the same members: one at a time
public sealed class SurveyPushTests
{
    private static readonly string? Db = Environment.GetEnvironmentVariable("ROW_TEST_DB");

    [Fact]
    public async Task An_open_survey_goes_once_to_the_members_asked()
    {
        if (string.IsNullOrEmpty(Db)) return;
        await using var conn = new MySqlConnection(Db + ";IgnoreCommandTransaction=true");
        await conn.OpenAsync();
        await conn.ExecuteAsync("SET time_zone = '+00:00'");
        await using var tx = await conn.BeginTransactionAsync();

        var club = await conn.ExecuteScalarAsync<int>(@"SELECT cm.fk_club_id FROM club_members cm
            JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND c.IsActive = 1
            JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id AND m.isdeleted = 0
            WHERE cm.IsActive = 1 AND cm.isdeleted = 0 GROUP BY cm.fk_club_id HAVING COUNT(DISTINCT cm.fk_member_master_profile_id) >= 4 LIMIT 1");
        var ids = (await conn.QueryAsync<int>(@"SELECT DISTINCT cm.fk_member_master_profile_id FROM club_members cm
            JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id AND m.isdeleted = 0
            WHERE cm.fk_club_id = @club AND cm.IsActive = 1 AND cm.isdeleted = 0 LIMIT 4", new { club })).ToArray();
        var (asked, noPush, left, notAsked) = (ids[0], ids[1], ids[2], ids[3]);
        await conn.ExecuteAsync(@"DELETE FROM member_fcm_tokens WHERE fk_member_master_profile_id IN @ids;
            DELETE FROM member_channel_consents WHERE fk_member_id IN @ids;
            UPDATE member_credentials SET LastPasswordChangeDate = NULL WHERE fk_member_master_profile_id IN @ids;
            UPDATE member_master_profile SET mobile_force_relogin_at = NULL WHERE pk_member_master_profile_id IN @ids;
            UPDATE surveys SET push_sent_at = UTC_TIMESTAMP()", new { ids });
        foreach (var m in ids) await PushTokens.RegisterAsync(conn, m, $"sv-{m}", $"sv-dev-{m}");
        await conn.ExecuteAsync("INSERT INTO member_channel_consents (fk_member_id, channel, consented, changed_at_utc, source) VALUES (@noPush, 'push', 0, UTC_TIMESTAMP(), 'test')", new { noPush });

        Task<int> Survey(string status, int opens, int closes) => conn.ExecuteScalarAsync<int>(@"
            INSERT INTO surveys (fk_club_id, title, status, opens_at, closes_at, created_by)
            VALUES (@club, 'push test', @status, UTC_TIMESTAMP() + INTERVAL @opens MINUTE, UTC_TIMESTAMP() + INTERVAL @closes MINUTE, @asked);
            SELECT LAST_INSERT_ID();", new { club, status, opens, closes, asked });
        async Task<int[]> Due() => (await SurveyPushBackgroundService.DueAsync(conn)).Select(s => s.Id).ToArray();

        var open = await Survey("published", -1, 60);
        await Survey("draft", -1, 60);
        var later = await Survey("published", 30, 60);
        await Survey("published", -60, -1);
        await Survey("closed", -60, 60);
        Assert.Equal([open], await Due());

        foreach (var m in new[] { asked, noPush, left })
            await conn.ExecuteAsync("INSERT INTO survey_notifications (fk_survey_id, fk_member_id, notify_at) VALUES (@open, @m, UTC_TIMESTAMP())", new { open, m });
        await conn.ExecuteAsync("UPDATE club_members SET IsActive = 0 WHERE fk_club_id = @club AND fk_member_master_profile_id = @left", new { club, left });
        var tokens = await SurveyPushBackgroundService.TokensAsync(conn, open);
        Assert.Equal(new Dictionary<string, int> { [$"sv-{asked}"] = asked }, tokens);
        Assert.DoesNotContain($"sv-{notAsked}", tokens.Keys);

        // What the phone gets, and the line Push Logs shows. Nothing leaves this PC.
        var phone = new FakePush();
        Assert.Equal((1, 0), await SurveyPushBackgroundService.SendAsync(conn, phone, (await SurveyPushBackgroundService.DueAsync(conn)).Single(), default));
        Assert.Equal("push test", phone.Body);
        Assert.Contains((await conn.ExecuteScalarAsync<string>("SELECT ClubName FROM club_master WHERE pk_club_id = @club", new { club }))!, phone.Title);
        Assert.Equal(new Dictionary<string, string> { ["type"] = "survey", ["surveyId"] = open.ToString() }, phone.Data);
        Assert.Equal(asked, await conn.ExecuteScalarAsync<int>("SELECT fk_member_master_profile_id FROM survey_push_log WHERE fk_survey_id = @open AND Status = 'Sent'", new { open }));

        // Sent once; a scheduled survey follows when it opens.
        await conn.ExecuteAsync("UPDATE surveys SET push_sent_at = UTC_TIMESTAMP() WHERE pk_survey_id = @open", new { open });
        Assert.Empty(await Due());
        await conn.ExecuteAsync("UPDATE surveys SET opens_at = UTC_TIMESTAMP() WHERE pk_survey_id = @later", new { later });
        Assert.Equal([later], await Due());
    }

    private sealed class FakePush : IFirebasePushService
    {
        public string Title = "", Body = "";
        public IDictionary<string, string>? Data;
        public bool IsAvailable => true;
        public Task<List<PushSendResult>> SendMulticastAsync(IEnumerable<string> tokens, string title, string body, IDictionary<string, string>? data, CancellationToken ct = default)
        {
            (Title, Body, Data) = (title, body, data);
            return Task.FromResult(tokens.Select(t => new PushSendResult { Token = t, Success = true, FirebaseMessageId = "fake" }).ToList());
        }
    }
}
