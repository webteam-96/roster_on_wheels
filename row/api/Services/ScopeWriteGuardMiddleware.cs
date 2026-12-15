using System.Text.RegularExpressions;
using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

/// <summary>
/// Writes (POST/PUT/PATCH/DELETE) under <c>api/clubs/{clubId}/…</c> and <c>api/districts/{districtId}/…</c> are
/// allowed only for people who manage that club or district (ROW security fix, 2026-10-19). Before this, those
/// endpoints only required a signed-in user, so any member could change any club's records.
///
/// Club: SuperAdmin, the club's Admin / AG, or a district Admin with access to all
/// clubs of the club's district. District: SuperAdmin, or the district's Admin. Roles are read from
/// member_roles on every write (not from the token), so a revoked role stops working at once. Anonymous requests
/// pass through; the endpoint's own [Authorize] answers them.
///
/// Reads (GET) under the same paths (2026-10-22): allowed for the people above, plus active members of that club
/// (club) or of any club in that district (district), so the app's member screens keep working. Before this, any
/// signed-in user could read any club's or district's records by changing the id in the URL.
/// </summary>
public class ScopeWriteGuardMiddleware
{
    // district-modules/{id} is a district scope too (citation settings had no check of their own).
    private static readonly Regex Scoped = new(@"^/api/(clubs|districts|district-modules)/(\d+)(?:/|$)", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    private readonly RequestDelegate _next;
    private readonly string _connectionString;

    public ScopeWriteGuardMiddleware(RequestDelegate next, IConfiguration config)
    {
        _next = next;
        _connectionString = config.GetConnectionString("DefaultConnection")!;
    }

    // Writes outside a club/district scope that only certain roles may make (role ids from the roles table:
    // 2 Admin, 3 SuperAdmin, 6 AG).
    private static readonly (string Prefix, int[] Roles)[] RoleOnly =
    {
        ("/api/area-of-focus", new[] { 3 }),
        ("/api/funding", new[] { 3 }),
        ("/api/website-data-modules", new[] { 3 }),
        ("/api/mass-email/image", new[] { 2, 3, 6 }),
        ("/api/tenants", new[] { 3 }),
        ("/api/editions", new[] { 3 }),
        ("/api/i18n", new[] { 3 }),
        ("/api/features", new[] { 3 }),
        ("/api/engagement/run", new[] { 3 }),
        ("/api/escalation/run", new[] { 3 }),
        ("/api/celebration/run", new[] { 3 }),
    };

    private static readonly System.Text.RegularExpressions.Regex ReadOnlyPost = new(
        @"^/api/clubs/\d+/monthly-reports/word-v2/\d+/\d+$",
        System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.Compiled);

    public async Task InvokeAsync(HttpContext ctx)
    {
        var path = ctx.Request.Path.Value ?? "";
        // A POST that only builds a file (the CMR Word export sends the screen's tables) is a read: a District Admin
        // who may read the club downloads it, as in RIZones (live QA 14 Dec: 403 "You do not manage this club").
        var write = !(HttpMethods.IsGet(ctx.Request.Method) || HttpMethods.IsHead(ctx.Request.Method) || HttpMethods.IsOptions(ctx.Request.Method))
            && !ReadOnlyPost.IsMatch(path);
        if (write && ctx.User.Identity?.IsAuthenticated == true)
        {
            var rule = RoleOnly.FirstOrDefault(r => path.Equals(r.Prefix, StringComparison.OrdinalIgnoreCase)
                || path.StartsWith(r.Prefix + "/", StringComparison.OrdinalIgnoreCase));
            // i18n/translate only reads UI text: every signed-in web and app user needs it. The rest of i18n is SuperAdmin.
            if (rule.Roles != null && !path.Equals("/api/i18n/translate", StringComparison.OrdinalIgnoreCase))
            {
                var member = int.TryParse(ctx.User.FindFirst("memberId")?.Value, out var mid) ? mid : 0;
                if (member <= 0 || !await HasAnyRoleAsync(member, rule.Roles))
                {
                    ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                    await ctx.Response.WriteAsJsonAsync(new { message = "You do not have permission to change this." });
                    return;
                }
            }
        }
        var m = HttpMethods.IsOptions(ctx.Request.Method) ? null : Scoped.Match(path);
        if (m is { Success: true } && ctx.User.Identity?.IsAuthenticated == true)
        {
            var memberId = int.TryParse(ctx.User.FindFirst("memberId")?.Value, out var id) ? id : 0;
            var isClub = m.Groups[1].Value.Equals("clubs", StringComparison.OrdinalIgnoreCase);
            var scopeId = int.Parse(m.Groups[2].Value);
            // N7: an elect role (DGE, DS, DT on its district; PE, SE on its club) writes only the year being planned.
            var allowed = memberId > 0 && (write
                ? await AllowedAsync(_connectionString, memberId, isClub, scopeId)
                  || await PlanningAccess.ElectMayWriteAsync(ctx, _connectionString, memberId, isClub, scopeId)
                : await ReadAllowedCoreAsync(_connectionString, memberId, isClub, scopeId, !IsManagersOnlyRead(isClub, path.Substring(m.Length))));
            // N02 (QA 2026-11-30): District > Clubs opens a sister club's public page; Club Finder already shows the
            // same data to any signed-in user. Members of the club's district may read those few paths only.
            if (!allowed && !write && memberId > 0 && isClub && IsPublicClubRead(path.Substring(m.Length))
                && !await ClosedBySubscriptionAsync(_connectionString, memberId, scopeId))
                allowed = await MemberOfClubDistrictAsync(_connectionString, memberId, scopeId);
            // A live cross-district grant (time-limited, audited). Writes only on its allow-listed district paths.
            if (!allowed && memberId > 0 && !(isClub && await ClosedBySubscriptionAsync(_connectionString, memberId, scopeId)))
                allowed = await CrossDistrictAccess.TryUseAsync(_connectionString, memberId, isClub, scopeId, write, ctx, path);
            if (!allowed)
            {
                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsJsonAsync(new { message = (write, isClub) switch
                {
                    (true, true) => "You do not manage this club.",
                    (true, false) => "You do not manage this district.",
                    (false, true) => "You do not have access to this club.",
                    _ => "You do not have access to this district.",
                } });
                return;
            }
        }
        await _next(ctx);
    }

    private static readonly Regex PublicClubPath = new(@"^(board-of-directors|board-of-directors/years|upcoming-events(/\d+)?)?$",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>The part after api/clubs/{id}/ names club data that Club Finder shows to any signed-in user: the club
    /// itself (not its member list: owner rule 10 Dec, members see only their own club's members), board (non-member contacts stripped in
    /// BoardOfDirectorsController) and upcoming events. Exports, prints, reports and admin data are not in it.</summary>
    public static bool IsPublicClubRead(string rest) => PublicClubPath.IsMatch(rest.Trim('/'));

    /// <summary>Owner rule 10 Dec: the district-wide member list is for the district's Admin and Super Admin only; a
    /// member (or AG) of one of its clubs no longer reads it. Members see the members of their own club(s).
    /// The district member map and business directory stay open to the district's members, because the app calls
    /// them for every member: MemberMapController narrows those to the caller's own clubs (DistrictReadScope).</summary>
    public static bool IsManagersOnlyRead(bool isClub, string rest) =>
        !isClub && rest.Trim('/').Split('/')[0].ToLowerInvariant() is "members";

    private static async Task<bool> MemberOfClubDistrictAsync(string connectionString, int memberId, int clubId)
    {
        await using var conn = RowDb.Connect(connectionString);
        await conn.OpenAsync();
        return await conn.ExecuteScalarAsync<int>(@"
            SELECT COUNT(*) FROM club_master target
            JOIN club_master mine ON mine.fk_district_id = target.fk_district_id AND mine.isdeleted = 0
            JOIN club_members cm ON cm.fk_club_id = mine.pk_club_id
            WHERE target.pk_club_id = @C AND target.fk_district_id > 0
              AND cm.fk_member_master_profile_id = @M AND cm.IsActive = 1 AND IFNULL(cm.isdeleted, 0) = 0",
            new { C = clubId, M = memberId }) > 0;
    }

    private async Task<bool> HasAnyRoleAsync(int memberId, int[] roles)
    {
        await using var conn = RowDb.Connect(_connectionString);
        await conn.OpenAsync();
        return await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM member_roles WHERE fk_member_master_profile_id = @M AND fk_role_id IN @R AND IsActive = 1 AND isdeleted = 0",
            new { M = memberId, R = roles }) > 0;
    }

    /// <summary>True when the member may read this club or district: a manager, or an active member of the club /
    /// of a club in the district. Managers are checked second so the common member case costs one query. Also used
    /// by controllers that read a club or district named outside api/clubs|districts/{id} (MobileCalendarController,
    /// the read review). members: false keeps the managers only (the club's managers and whoever manages its district).</summary>
    internal static async Task<bool> ReadAllowedAsync(string connectionString, int memberId, bool isClub, int scopeId, bool members = true)
    {
        if (await ReadAllowedCoreAsync(connectionString, memberId, isClub, scopeId, members)) return true;
        // members: false is manager-only data, which a cross-district read grant never opens.
        return members && !(isClub && await ClosedBySubscriptionAsync(connectionString, memberId, scopeId))
            && await CrossDistrictAccess.TryUseAsync(connectionString, memberId, isClub, scopeId, false, null, null);
    }

    private static async Task<bool> ReadAllowedCoreAsync(string connectionString, int memberId, bool isClub, int scopeId, bool members)
    {
        if (isClub && await ClosedBySubscriptionAsync(connectionString, memberId, scopeId)) return false;
        int? district = null;
        await using (var conn = RowDb.Connect(connectionString))
        {
            await conn.OpenAsync();
            var sql = isClub
                ? @"SELECT COUNT(*) FROM club_members cm
                    WHERE cm.fk_member_master_profile_id = @M AND cm.fk_club_id = @S AND cm.IsActive = 1 AND IFNULL(cm.isdeleted, 0) = 0"
                : @"SELECT COUNT(*) FROM club_members cm JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                    WHERE cm.fk_member_master_profile_id = @M AND c.fk_district_id = @S AND cm.IsActive = 1 AND IFNULL(cm.isdeleted, 0) = 0";
            if (members && await conn.ExecuteScalarAsync<int>(sql, new { M = memberId, S = scopeId }) > 0) return true;
            if (isClub)
                district = await conn.ExecuteScalarAsync<int?>(
                    "SELECT fk_district_id FROM club_master WHERE pk_club_id = @S", new { S = scopeId });
        }
        // PERF-005: the connection above is back in the pool before AllowedAsync opens its own (was: held across it).
        // whoever manages the club's district may read all of its clubs (district Admin)
        if (district is > 0 && await AllowedAsync(connectionString, memberId, false, district.Value)) return true;
        return await AllowedAsync(connectionString, memberId, isClub, scopeId);
    }

    /// <summary>
    /// KIS/ROW/SUB/01: a club with no working subscription is closed to everyone but a Super Admin. Asked by both
    /// scope checks, so controllers that take the club id from the request body (which the subscription gate cannot
    /// see) refuse a closed club too. Always false while Subscriptions:Enforce is off.
    /// </summary>
    private static async Task<bool> ClosedBySubscriptionAsync(string connectionString, int memberId, int clubId)
    {
        if (!await SubscriptionGateMiddleware.ClubClosedAsync(connectionString, clubId)) return false;
        await using var conn = RowDb.Connect(connectionString);
        return await conn.ExecuteScalarAsync<int>(@"SELECT COUNT(*) FROM member_roles WHERE fk_member_master_profile_id = @M
            AND fk_role_id = 3 AND IsActive = 1 AND isdeleted = 0", new { M = memberId }) == 0;
    }

    /// <summary>True when the member manages this club (isClub) or district; also used by controllers that write
    /// to a club or district named outside the URL.</summary>
    internal static async Task<bool> AllowedAsync(string connectionString, int memberId, bool isClub, int scopeId)
    {
        if (isClub && scopeId <= 0) return false; // club 0 is no club: district Admin rows carry fk_club_id = 0
        if (isClub && await ClosedBySubscriptionAsync(connectionString, memberId, scopeId)) return false;
        await using var conn = RowDb.Connect(connectionString);
        await conn.OpenAsync();
        const string active = "mr.fk_member_master_profile_id = @M AND mr.IsActive = 1 AND mr.isdeleted = 0";
        // District-level rows store fk_club_id as NULL or 0 (same rule as ClubAdminAccessHelper).
        // AG clubs come from district_ag, the AG module's own assignment table. A row of a year that has not started
        // does not count (N7: an AG appointed for the year being planned must not edit the current year).
        var sql = isClub
            ? $@"SELECT
                   (SELECT COUNT(*) FROM member_roles mr
                    LEFT JOIN club_master c ON c.pk_club_id = @S
                    WHERE {active} AND (
                          mr.fk_role_id = 3
                       OR (mr.fk_role_id = 2 AND mr.fk_club_id = @S)
                       OR (mr.fk_role_id = 2 AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0)
                           AND mr.AllClubsAccess = 1 AND mr.fk_district_id = c.fk_district_id)))
                 + (SELECT COUNT(*) FROM district_ag ag
                    LEFT JOIN rotary_year_master y ON y.pk_year_id = ag.fk_year_id
                    WHERE ag.fk_member_id = @M AND ag.fk_club_id = @S AND ag.is_active = 1 AND ag.isdeleted = 0
                      AND (y.StartDate IS NULL OR y.StartDate <= CURDATE()))"
            : $@"SELECT COUNT(*) FROM member_roles mr
                 WHERE {active} AND (
                       mr.fk_role_id = 3
                    OR (mr.fk_role_id = 2 AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0) AND mr.fk_district_id = @S))";
        return await conn.ExecuteScalarAsync<int>(sql, new { M = memberId, S = scopeId }) > 0;
    }
}
