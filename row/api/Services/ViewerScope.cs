using System.Security.Claims;
using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

/// <summary>
/// What a signed-in user may see in lists that carry no club or district id in the URL (owner rule, 10 Dec 2026):
/// a Club Admin sees their own club, a District Admin their own district(s) and the clubs inside, an AG the clubs
/// assigned to them, Super Admin everything. Resolved once per request; lists then filter by plain ids.
/// Same role rows as ScopeWriteGuardMiddleware: role 2 = Admin (club row, or district row with club NULL / 0),
/// district_ag = AG clubs of a year that has started.
/// </summary>
public sealed class ViewerScope
{
    /// <summary>Super Admin: no limit. The id lists are empty and must not be used.</summary>
    public bool All { get; init; }
    public int MemberId { get; init; }
    /// <summary>Clubs the viewer is an active member of.</summary>
    public IReadOnlyCollection<int> OwnClubs { get; init; } = Array.Empty<int>();
    /// <summary>Clubs the viewer is Admin or AG of, and every club of a district the viewer is Admin of.</summary>
    public IReadOnlyCollection<int> ManagedClubs { get; init; } = Array.Empty<int>();
    /// <summary>Districts the viewer is Admin of, and the districts of the clubs above.</summary>
    public IReadOnlyCollection<int> Districts { get; init; } = Array.Empty<int>();
    /// <summary>The zones of those districts.</summary>
    public IReadOnlyCollection<int> Zones { get; init; } = Array.Empty<int>();

    public bool SeesClub(int clubId) => All || OwnClubs.Contains(clubId) || ManagedClubs.Contains(clubId);
    public bool ManagesClub(int clubId) => All || ManagedClubs.Contains(clubId);
    public bool SeesDistrict(int districtId) => All || Districts.Contains(districtId);
    public bool SeesZone(int zoneId) => All || Zones.Contains(zoneId);

    /// <summary>Own and managed clubs together, for an IN list.</summary>
    public List<int> ClubList() => InList(OwnClubs.Union(ManagedClubs).ToList());

    /// <summary>The rule for one club_members row of another member: any row in a managed club, an active row in an own club.</summary>
    public bool SeesClubRow(int rowClubId, bool rowIsActive, bool rowIsDeleted) =>
        All || (!rowIsDeleted && (ManagedClubs.Contains(rowClubId) || (rowIsActive && OwnClubs.Contains(rowClubId))));

    /// <summary>May the viewer open this member's card: themselves, or a member seen through a club row (SeesClubRow).</summary>
    public async Task<bool> SeesMemberAsync(MySqlConnection conn, int memberId) =>
        All || (memberId > 0 && memberId == MemberId) || await conn.ExecuteScalarAsync<int>(@"
            SELECT COUNT(*) FROM club_members
            WHERE fk_member_master_profile_id = @M AND COALESCE(isdeleted, 0) = 0
              AND (fk_club_id IN @Managed OR (fk_club_id IN @Own AND IsActive = 1))",
            new { M = memberId, Managed = InList(ManagedClubs), Own = InList(OwnClubs) }) > 0;

    /// <summary>The filter a list applies: null = no filter (Super Admin), otherwise the ids, never empty (-1 is no row).</summary>
    public List<int>? Only(IReadOnlyCollection<int> ids) => All ? null : InList(ids);

    /// <summary>An IN list is never sent empty: -1 matches no row.</summary>
    public static List<int> InList(IReadOnlyCollection<int> ids) => ids.Count > 0 ? ids.ToList() : new List<int> { -1 };

    public static async Task<ViewerScope> ResolveAsync(MySqlConnection conn, ClaimsPrincipal user) =>
        UserPermissionHelper.IsSuperAdmin(user)
            ? new ViewerScope { All = true }
            : await ResolveAsync(conn, int.TryParse(user.FindFirst("memberId")?.Value, out var id) ? id : 0);

    public static async Task<ViewerScope> ResolveAsync(MySqlConnection conn, int memberId)
    {
        if (memberId <= 0) return new ViewerScope();
        var own = (await conn.QueryAsync<int>(@"
            SELECT DISTINCT fk_club_id FROM club_members
            WHERE fk_member_master_profile_id = @V AND IsActive = 1 AND COALESCE(isdeleted, 0) = 0 AND fk_club_id > 0",
            new { V = memberId })).ToList();
        var adminDistricts = (await conn.QueryAsync<int>(@"
            SELECT DISTINCT mr.fk_district_id FROM member_roles mr
            WHERE mr.fk_member_master_profile_id = @V AND mr.fk_role_id = 2 AND mr.IsActive = 1 AND mr.isdeleted = 0
              AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0) AND mr.fk_district_id > 0",
            new { V = memberId })).ToList();
        var managed = (await conn.QueryAsync<int>(@"
            SELECT mr.fk_club_id FROM member_roles mr
            WHERE mr.fk_member_master_profile_id = @V AND mr.fk_role_id = 2 AND mr.IsActive = 1 AND mr.isdeleted = 0
              AND mr.fk_club_id > 0
            UNION
            SELECT c.pk_club_id FROM club_master c WHERE c.fk_district_id IN @D
            UNION
            SELECT ag.fk_club_id FROM district_ag ag
            LEFT JOIN rotary_year_master y ON y.pk_year_id = ag.fk_year_id
            WHERE ag.fk_member_id = @V AND ag.is_active = 1 AND ag.isdeleted = 0 AND ag.fk_club_id > 0
              AND (y.StartDate IS NULL OR y.StartDate <= CURDATE())",
            new { V = memberId, D = InList(adminDistricts) })).ToList();
        var districts = (await conn.QueryAsync<int>(
            "SELECT DISTINCT fk_district_id FROM club_master WHERE pk_club_id IN @C AND fk_district_id > 0",
            new { C = InList(own.Concat(managed).ToList()) })).Union(adminDistricts).ToList();
        var zones = (await conn.QueryAsync<int>(
            "SELECT DISTINCT fk_zone_id FROM district_master WHERE pk_district_id IN @D AND fk_zone_id > 0",
            new { D = InList(districts) })).ToList();
        return new ViewerScope { MemberId = memberId, OwnClubs = own, ManagedClubs = managed, Districts = districts, Zones = zones };
    }
}
