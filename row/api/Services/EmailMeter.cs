using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

/// <summary>
/// The one balance behind every email a club or district sends: this month's allowance first, then bought credits.
/// Shared with workers/GreetingsWorker. walletId is the club id, or the district id when isDistrict.
/// </summary>
public static class EmailMeter
{
    /// <summary>AllowanceLeft null = the edition sets no limit.</summary>
    public readonly record struct Balance(int? AllowanceLeft, int Credits)
    {
        /// <summary>How many emails can go out now; null = no limit.</summary>
        public int? Left => AllowanceLeft + Credits;
        public bool Covers(int count) => Left == null || Left >= count;

        public string Short(int count) =>
            $"This needs {count} emails, but only {Left} are left: {AllowanceLeft} from this month's allowance and {Credits} bought credits. Send to fewer people, save without email, or wait for next month's allowance.";
    }

    // One wallet only: a club's (fk_club_id = id) or a district's (fk_club_id = 0, fk_district_id = id). Matching both
    // let club 5 spend district 5's credits. Constant SQL fragments, never input.
    public static string WalletWhere(bool isDistrict) =>
        isDistrict ? "fk_club_id = 0 AND fk_district_id = @ClubId" : "fk_club_id = @ClubId";

    private static string Month => DateTime.UtcNow.ToString("yyyy-MM", System.Globalization.CultureInfo.InvariantCulture);

    /// <summary>Edition, emails per member per month (null: not limited) and active members.</summary>
    public static async Task<(string Edition, int? PerMember, int Members)> AllowanceAsync(MySqlConnection conn, int walletId, bool isDistrict, MySqlTransaction? tx = null)
    {
        var p = new { Id = walletId };
        var edition = await conn.ExecuteScalarAsync<string?>(isDistrict
            ? "SELECT edition_code FROM tenant_subscriptions WHERE fk_club_id = 0 AND fk_district_id = @Id LIMIT 1"
            : "SELECT edition_code FROM tenant_subscriptions WHERE fk_club_id = @Id LIMIT 1", p, tx) ?? (isDistrict ? "district" : "club");
        var perMember = await conn.ExecuteScalarAsync<int?>(
            "SELECT email_allowance_per_member FROM edition_catalogue WHERE code = @edition", new { edition }, tx);
        var members = await conn.ExecuteScalarAsync<int>(isDistrict
            ? @"SELECT COUNT(DISTINCT cm.fk_member_master_profile_id) FROM club_members cm
                JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND c.IsActive = 1
                WHERE c.fk_district_id = @Id AND cm.IsActive = 1 AND cm.isdeleted = 0"
            : @"SELECT COUNT(DISTINCT cm.fk_member_master_profile_id) FROM club_members cm
                WHERE cm.fk_club_id = @Id AND cm.IsActive = 1 AND cm.isdeleted = 0", p, tx);
        return (edition, perMember, members);
    }

    public static async Task<Balance> BalanceAsync(MySqlConnection conn, int walletId, bool isDistrict)
    {
        var (allowance, used) = await AllowanceUseAsync(conn, walletId, isDistrict, null);
        var credits = await conn.ExecuteScalarAsync<int>($@"
            SELECT COALESCE(SUM(GREATEST(0, CreditCount - UsedCount)), 0) FROM club_credits WHERE {WalletWhere(isDistrict)} AND {Usable}", new { ClubId = walletId });
        return new(allowance == null ? null : Math.Max(0, allowance.Value - used), credits);
    }

    /// <summary>
    /// Checks and takes in one transaction. The month's usage row and the credit rows stay locked until commit, so two
    /// senders cannot both spend the same emails. False, with nothing taken, when the balance is short.
    /// </summary>
    public static async Task<bool> TakeAsync(MySqlConnection conn, int walletId, bool isDistrict, int count, string source, int? sourceId, string? detail, int userId)
    {
        if (count <= 0) return true;
        await using var tx = await conn.BeginTransactionAsync();
        var (allowance, used) = await AllowanceUseAsync(conn, walletId, isDistrict, tx);
        var rows = (await conn.QueryAsync<(int Id, int Available)>($@"
            SELECT pk_credit_id, CreditCount - UsedCount FROM club_credits WHERE {WalletWhere(isDistrict)} AND {Usable}
            ORDER BY ToDate, pk_credit_id FOR UPDATE", new { ClubId = walletId }, tx)).ToList();

        var fromAllowance = allowance == null ? count : Math.Min(count, Math.Max(0, allowance.Value - used));
        var fromCredits = count - fromAllowance;
        var plan = CreditAllocation.Allocate(rows, fromCredits);
        if (plan == null) return false; // disposing the transaction rolls it back

        if (fromAllowance > 0) await AddUseAsync(conn, walletId, isDistrict, fromAllowance, tx);
        foreach (var (id, take) in plan)
            await conn.ExecuteAsync("UPDATE club_credits SET UsedCount = UsedCount + @take WHERE pk_credit_id = @id", new { take, id }, tx);
        var before = CreditAllocation.Available(rows);
        // Written for an allowance-only send too, with 0 credits: GiveBackAsync reads what the last send took from credits.
        await HistoryAsync(conn, walletId, isDistrict, fromCredits, source, sourceId,
            fromAllowance > 0 ? $"{detail} ({fromAllowance} from the monthly allowance)" : detail, before, userId, tx);
        await tx.CommitAsync();
        return true;
    }

    /// <summary>Returns emails that were taken but not sent: credits first (they were spent last), the rest to the allowance.</summary>
    public static async Task GiveBackAsync(MySqlConnection conn, int walletId, bool isDistrict, int count, string source, int? sourceId, string? detail, int userId)
    {
        if (count <= 0) return;
        await using var tx = await conn.BeginTransactionAsync();
        var p = new { ClubId = walletId, source, sourceId };
        await AllowanceUseAsync(conn, walletId, isDistrict, tx); // same lock order as TakeAsync
        var spent = await conn.ExecuteScalarAsync<int>($@"
            SELECT COALESCE(SUM(DeductedCount), 0) FROM club_credit_usage_history h
            WHERE {WalletWhere(isDistrict)} AND Source = @source AND SourceId <=> @sourceId
              AND h.pk_id >= (SELECT MAX(x.pk_id) FROM club_credit_usage_history x
                              WHERE {WalletWhere(isDistrict)} AND x.Source = @source AND x.SourceId <=> @sourceId AND x.DeductedCount >= 0)", p, tx);
        var left = Math.Min(count, Math.Max(0, spent));
        var toCredits = left;
        var before = await conn.ExecuteScalarAsync<int>($"SELECT COALESCE(SUM(GREATEST(0, CreditCount - UsedCount)), 0) FROM club_credits WHERE {WalletWhere(isDistrict)} AND {Usable}", p, tx);
        var rows = await conn.QueryAsync<(int Id, int Used)>($@"
            SELECT pk_credit_id, UsedCount FROM club_credits WHERE {WalletWhere(isDistrict)} AND CreditType = 'Email' AND isdeleted = 0 AND UsedCount > 0
            ORDER BY pk_credit_id DESC FOR UPDATE", p, tx);
        foreach (var (id, used) in rows.ToList())
        {
            if (left == 0) break;
            var back = Math.Min(left, used);
            await conn.ExecuteAsync("UPDATE club_credits SET UsedCount = UsedCount - @back, modified_by = @userId, modified_date = NOW() WHERE pk_credit_id = @id",
                new { back, userId, id }, tx);
            left -= back;
        }
        toCredits -= left;
        if (toCredits > 0) await HistoryAsync(conn, walletId, isDistrict, -toCredits, source, sourceId, "[Refund] " + detail, before, userId, tx);
        // shortcut: goes back to this month, also for a send that started just before midnight on the last day.
        if (count > toCredits) await AddUseAsync(conn, walletId, isDistrict, toCredits - count, tx);
        await tx.CommitAsync();
    }

    private const string Usable = "CreditType = 'Email' AND IsActive = 1 AND isdeleted = 0 AND NOW() <= ToDate";

    /// <summary>The month's allowance (null: no limit, 0: the communication module is off) and what is used of it.</summary>
    private static async Task<(int? Allowance, int Used)> AllowanceUseAsync(MySqlConnection conn, int walletId, bool isDistrict, MySqlTransaction? tx)
    {
        if (await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM platform_features WHERE feature_key = 'communication' AND enabled = 1", null, tx) == 0) return (0, 0);
        var (_, perMember, members) = await AllowanceAsync(conn, walletId, isDistrict, tx);
        var p = Row(walletId, isDistrict);
        if (tx != null) await conn.ExecuteAsync("INSERT IGNORE INTO comm_usage (fk_club_id, fk_district_id, usage_month, emails_used) VALUES (@Club, @District, @Month, 0)", p, tx);
        var used = await conn.ExecuteScalarAsync<int?>("SELECT emails_used FROM comm_usage WHERE fk_club_id = @Club AND fk_district_id = @District AND usage_month = @Month"
            + (tx != null ? " FOR UPDATE" : ""), p, tx);
        return (perMember * members, used ?? 0);
    }

    private static Task AddUseAsync(MySqlConnection conn, int walletId, bool isDistrict, int count, MySqlTransaction tx) => conn.ExecuteAsync(@"
        UPDATE comm_usage SET emails_used = GREATEST(0, emails_used + @count)
        WHERE fk_club_id = @Club AND fk_district_id = @District AND usage_month = @Month",
        new { Club = isDistrict ? 0 : walletId, District = isDistrict ? walletId : 0, Month, count }, tx);

    private static object Row(int walletId, bool isDistrict) => new { Club = isDistrict ? 0 : walletId, District = isDistrict ? walletId : 0, Month };

    private static async Task HistoryAsync(MySqlConnection conn, int walletId, bool isDistrict, int credits, string source, int? sourceId, string? detail, int before, int userId, MySqlTransaction tx)
    {
        int? districtId = isDistrict ? walletId
            : await conn.ExecuteScalarAsync<int?>("SELECT fk_district_id FROM club_master WHERE pk_club_id = @walletId", new { walletId }, tx);
        await conn.ExecuteAsync(@"
            INSERT INTO club_credit_usage_history (fk_club_id, fk_district_id, CreditType, DeductedCount, Source, SourceId, SourceDetail, BalanceBefore, BalanceAfter, created_by, created_date)
            VALUES (@Club, @districtId, 'Email', @credits, @source, @sourceId, LEFT(@detail, 500), @before, @After, @userId, NOW())",
            new { Club = isDistrict ? 0 : walletId, districtId, credits, source, sourceId, detail, before, After = before - credits, userId }, tx);
    }
}

/// <summary>Which wallet rows pay for a send: oldest expiry first, never more than a row has left.</summary>
public static class CreditAllocation
{
    public static int Available(IEnumerable<(int Id, int Available)> rows) => rows.Sum(r => Math.Max(0, r.Available));

    /// <summary>The (row id, amount) takes that cover count, or null when the rows hold less than count.</summary>
    public static List<(int Id, int Take)>? Allocate(IEnumerable<(int Id, int Available)> rows, int count)
    {
        var plan = new List<(int Id, int Take)>();
        var remaining = count;
        foreach (var (id, available) in rows)
        {
            if (remaining <= 0) break;
            if (available <= 0) continue;
            var take = Math.Min(available, remaining);
            plan.Add((id, take));
            remaining -= take;
        }
        return remaining > 0 ? null : plan;
    }
}
