using Dapper;
using MySqlConnector;

namespace RotaryApi.Services.Push;

/// <summary>
/// The phones that get push notifications: member_fcm_tokens, one row per phone (2026-12-15; it was one token per member
/// in member_master_profile.LastDeviceToken, so a second phone silenced the first and sign-out did not stop anything).
/// A phone belongs to the member who signed in on it last. Shared with workers/GreetingsWorker.
/// </summary>
public static class PushTokens
{
    /// <summary>The member_master_profile column behind a switch in the app's settings; null = no switch for it.</summary>
    public const string Events = "NotifyUpcomingEvents", Announcements = "NotifyAnnouncements", Newsletters = "NotifyNewsletters", Documents = "NotifyDocuments";

    /// <summary>
    /// Join (t) from members (m) to the phones still signed in: not after a sign-out, a forced sign-in, or a password
    /// change. The 10 seconds match TokenFreshness.ClockSlack.
    /// </summary>
    public const string JoinSignedInPhones = @"
        JOIN member_fcm_tokens t ON t.fk_member_master_profile_id = m.pk_member_master_profile_id AND t.IsActive = 1 AND t.isdeleted = 0
             AND t.last_used_date >= COALESCE(m.mobile_force_relogin_at, '1970-01-01') - INTERVAL 10 SECOND
             AND t.last_used_date >= COALESCE((SELECT MAX(pc.LastPasswordChangeDate) FROM member_credentials pc
                  WHERE pc.fk_member_master_profile_id = m.pk_member_master_profile_id AND pc.isdeleted = 0), '1970-01-01') - INTERVAL 10 SECOND";

    /// <summary>AND-condition on members (m): they did not switch this kind, or push as a whole, off.</summary>
    public static string WantsPush(string? notifyColumn) =>
        $" AND NOT {CommsTemplates.PushBlockedSql("m.pk_member_master_profile_id")}" + (notifyColumn == null ? "" : $" AND COALESCE(m.{notifyColumn}, 1) = 1");

    public static async Task<List<string>> ForMemberAsync(MySqlConnection conn, int memberId) =>
        (await conn.QueryAsync<string>($@"SELECT t.FcmToken FROM member_master_profile m {JoinSignedInPhones}
            WHERE m.pk_member_master_profile_id = @memberId AND m.isdeleted = 0{WantsPush(null)}", new { memberId })).ToList();

    /// <summary>The token of the phone that registered last, or null.</summary>
    public static Task<string?> LatestAsync(MySqlConnection conn, int memberId) =>
        conn.ExecuteScalarAsync<string?>($@"SELECT t.FcmToken FROM member_master_profile m {JoinSignedInPhones}
            WHERE m.pk_member_master_profile_id = @memberId ORDER BY t.last_used_date DESC, t.pk_id DESC LIMIT 1", new { memberId });

    /// <summary>
    /// Puts a phone on a member. The token is unique, so a phone handed to another member moves with them; a new token on
    /// a known phone (reinstall) replaces the old one. A blank token changes nothing.
    /// </summary>
    public static async Task RegisterAsync(MySqlConnection conn, int memberId, string? token, string? deviceId, string? deviceType = null)
    {
        token = token?.Trim();
        if (string.IsNullOrEmpty(token) || token == "0" || token.Length > 500) return;
        deviceId = string.IsNullOrWhiteSpace(deviceId) ? null : deviceId.Trim() is { Length: > 200 } d ? d[..200] : deviceId.Trim();
        await conn.ExecuteAsync(@"
            INSERT INTO member_fcm_tokens (fk_member_master_profile_id, FcmToken, DeviceType, DeviceId, IsActive, isdeleted, created_date, last_used_date)
            VALUES (@memberId, @token, @deviceType, @deviceId, 1, 0, UTC_TIMESTAMP(), UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE fk_member_master_profile_id = @memberId, DeviceType = COALESCE(@deviceType, DeviceType),
                DeviceId = COALESCE(@deviceId, DeviceId), IsActive = 1, isdeleted = 0, last_used_date = UTC_TIMESTAMP()",
            new { memberId, token, deviceType, deviceId });
        if (deviceId != null)
            await conn.ExecuteAsync("UPDATE member_fcm_tokens SET IsActive = 0 WHERE DeviceId = @deviceId AND FcmToken <> @token AND IsActive = 1", new { deviceId, token });
    }

    /// <summary>
    /// Stops push to the phone that signed out. Phones whose id was never recorded, or all of them when the app sends no
    /// id, stop too: a member who is still signed in there registers again the next time the app opens.
    /// </summary>
    public static Task SignOutAsync(MySqlConnection conn, int memberId, string? deviceId) => conn.ExecuteAsync(@"
        UPDATE member_fcm_tokens SET IsActive = 0
        WHERE fk_member_master_profile_id = @memberId AND IsActive = 1 AND (@deviceId IS NULL OR DeviceId IS NULL OR DeviceId = @deviceId)",
        new { memberId, deviceId = string.IsNullOrWhiteSpace(deviceId) ? null : deviceId.Trim() });

    /// <summary>Firebase says the app is gone from this phone.</summary>
    public static Task DropAsync(MySqlConnection conn, string token) =>
        conn.ExecuteAsync("UPDATE member_fcm_tokens SET IsActive = 0 WHERE FcmToken = @token", new { token });
}
