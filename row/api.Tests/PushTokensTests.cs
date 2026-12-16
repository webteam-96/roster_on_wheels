using Dapper;
using MySqlConnector;
using RotaryApi.Services.Push;

namespace RotaryApi.Tests;

/// <summary>
/// Which phones get a push, on a real ROW database: set ROW_TEST_DB to a LOCAL copy's connection string; without it
/// nothing runs. Everything happens in one transaction that is rolled back.
/// </summary>
[Collection("push phones")] // both change the same members: one at a time
public sealed class PushTokensTests
{
    private static readonly string? Db = Environment.GetEnvironmentVariable("ROW_TEST_DB");

    [Fact]
    public async Task Every_signed_in_phone_gets_what_its_member_wants()
    {
        if (string.IsNullOrEmpty(Db)) return;
        await using var conn = new MySqlConnection(Db + ";IgnoreCommandTransaction=true");
        await conn.OpenAsync();
        await conn.ExecuteAsync("SET time_zone = '+00:00'");
        await using var tx = await conn.BeginTransactionAsync();

        var (member, club) = await conn.QueryFirstAsync<(int, int)>(@"
            SELECT m.pk_member_master_profile_id, cm.fk_club_id FROM member_master_profile m
            JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id AND cm.IsActive = 1 AND cm.isdeleted = 0
            JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND c.IsActive = 1
            JOIN district_master d ON d.pk_district_id = c.fk_district_id AND d.isdeleted = 0 AND d.IsActive = 1
            JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id AND z.isdeleted = 0 AND z.IsActive = 1
            JOIN member_credentials pc ON pc.fk_member_master_profile_id = m.pk_member_master_profile_id AND pc.isdeleted = 0
            WHERE m.isdeleted = 0 LIMIT 1");
        var other = await conn.ExecuteScalarAsync<int>(@"SELECT pk_member_master_profile_id FROM member_master_profile
            WHERE isdeleted = 0 AND pk_member_master_profile_id <> @member LIMIT 1", new { member });
        await conn.ExecuteAsync(@"DELETE FROM member_fcm_tokens WHERE fk_member_master_profile_id IN (@member, @other);
            DELETE FROM member_channel_consents WHERE fk_member_id IN (@member, @other);
            UPDATE member_credentials SET LastPasswordChangeDate = NULL WHERE fk_member_master_profile_id IN (@member, @other);
            UPDATE member_master_profile SET mobile_force_relogin_at = NULL, NotifyAnnouncements = 1, NotifyUpcomingEvents = 1
            WHERE pk_member_master_profile_id IN (@member, @other)", new { member, other });

        async Task<string[]> Audience(string? kind) =>
            (await PushDispatcher.ResolveClubDistrictTokensAsync(conn, club, null, kind)).Where(x => x.Value == member).Select(x => x.Key).Order().ToArray();
        async Task<string[]> Direct(int id) => (await PushTokens.ForMemberAsync(conn, id)).Order().ToArray();

        // Two phones: both.
        await PushTokens.RegisterAsync(conn, member, "t-phone", "phone");
        await PushTokens.RegisterAsync(conn, member, "t-tablet", "tablet");
        Assert.Equal(["t-phone", "t-tablet"], await Audience(PushTokens.Announcements));

        // A reinstalled app gets a new token on the same phone; registering twice adds nothing.
        await PushTokens.RegisterAsync(conn, member, "t-phone-2", "phone");
        await PushTokens.RegisterAsync(conn, member, "t-phone-2", "phone");
        Assert.Equal(["t-phone-2", "t-tablet"], await Direct(member));

        // Their switches: announcements off stops only announcements; push off stops everything.
        await conn.ExecuteAsync("UPDATE member_master_profile SET NotifyAnnouncements = 0 WHERE pk_member_master_profile_id = @member", new { member });
        Assert.Empty(await Audience(PushTokens.Announcements));
        Assert.Equal(2, (await Audience(PushTokens.Events)).Length);
        await conn.ExecuteAsync(@"INSERT INTO member_channel_consents (fk_member_id, channel, consented, changed_at_utc, source)
            VALUES (@member, 'push', 0, UTC_TIMESTAMP(), 'test')", new { member });
        Assert.Empty(await Audience(PushTokens.Events));
        Assert.Empty(await Direct(member));
        await conn.ExecuteAsync("DELETE FROM member_channel_consents WHERE fk_member_id = @member", new { member });

        // Signing out on one phone leaves the other.
        await PushTokens.SignOutAsync(conn, member, "phone");
        Assert.Equal(["t-tablet"], await Direct(member));

        // A phone handed to another member follows the new member.
        await PushTokens.RegisterAsync(conn, other, "t-tablet", "tablet");
        Assert.Empty(await Direct(member));
        Assert.Equal(["t-tablet"], await Direct(other));

        // A forced sign-in or a password change stops push until the phone signs in again.
        foreach (var sql in new[]
        {
            "UPDATE member_master_profile SET mobile_force_relogin_at = UTC_TIMESTAMP() + INTERVAL 1 MINUTE WHERE pk_member_master_profile_id = @member",
            "UPDATE member_credentials SET LastPasswordChangeDate = UTC_TIMESTAMP() + INTERVAL 1 MINUTE WHERE fk_member_master_profile_id = @member",
        })
        {
            await PushTokens.RegisterAsync(conn, member, "t-new", "new");
            Assert.Equal(["t-new"], await Direct(member));
            await conn.ExecuteAsync(sql, new { member });
            Assert.Empty(await Direct(member));
            await conn.ExecuteAsync(@"UPDATE member_fcm_tokens SET last_used_date = UTC_TIMESTAMP() + INTERVAL 2 MINUTE WHERE FcmToken = 't-new'");
            Assert.Equal(["t-new"], await Direct(member));
            await conn.ExecuteAsync(@"UPDATE member_master_profile SET mobile_force_relogin_at = NULL WHERE pk_member_master_profile_id = @member;
                UPDATE member_credentials SET LastPasswordChangeDate = NULL WHERE fk_member_master_profile_id = @member", new { member });
        }

        // Firebase says the app is gone.
        await PushTokens.DropAsync(conn, "t-new");
        Assert.Empty(await Direct(member));
        await tx.RollbackAsync();
    }
}
