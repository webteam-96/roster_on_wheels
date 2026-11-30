using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

/// <summary>
/// N08 (QA 2026-11-30): one definition of "members of a district" for every screen that shows a district total
/// (Home district card, district detail, district directory header). A person counts ONCE: distinct members with an
/// active membership in a live (club, district and zone active), non-deleted, non-Rotaract club of the district.
/// Someone who is a regular member in any of those clubs counts as a member; someone who is only honorary counts
/// under Honorary. Before this the Home card counted distinct people incl. honorary, the directory counted one per
/// membership, and the club list showed regular members per club, so the three never agreed.
/// </summary>
public static class DistrictMemberCounts
{
    public readonly record struct Totals(int Members, int Honorary);

    /// <summary>Classifies (member, isHonorary) memberships of one district; a person is counted once.</summary>
    public static Totals Tally(IEnumerable<(int MemberId, bool Honorary)> memberships)
    {
        var regular = new Dictionary<int, bool>();
        foreach (var (id, honorary) in memberships)
            regular[id] = (regular.TryGetValue(id, out var r) && r) || !honorary;
        var members = regular.Values.Count(r => r);
        return new Totals(members, regular.Count - members);
    }

    public static async Task<Dictionary<int, Totals>> LoadAsync(MySqlConnection conn, IEnumerable<int> districtIds)
    {
        var ids = districtIds.Distinct().ToList();
        if (ids.Count == 0) return new Dictionary<int, Totals>();
        var rows = await conn.QueryAsync<(long DistrictId, long MemberId, long Honorary)>($@"
            SELECT DISTINCT CAST(c.fk_district_id AS SIGNED), CAST(cm.fk_member_master_profile_id AS SIGNED),
                   CAST(COALESCE(cm.IsHonoraryMember, 0) AS SIGNED)
            FROM club_members cm
            JOIN club_master c ON c.pk_club_id = cm.fk_club_id
            JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id
            WHERE c.fk_district_id IN @Ids AND cm.IsActive = 1 AND cm.isdeleted = 0 AND c.isdeleted = 0 AND m.isdeleted = 0
              AND COALESCE(c.ClubType, '') <> 'Rotaract Club' AND {HierarchyScopeSql.ClubLive("c")}",
            new { Ids = ids });
        var byDistrict = rows.GroupBy(r => (int)r.DistrictId)
            .ToDictionary(g => g.Key, g => Tally(g.Select(r => ((int)r.MemberId, r.Honorary != 0))));
        foreach (var id in ids) byDistrict.TryAdd(id, new Totals(0, 0));
        return byDistrict;
    }

    /// <summary>The same once-per-person definition over a set of clubs (an AG's clubs): someone in two of the
    /// clubs counts once, so the AG total matches the district card instead of adding up per-club rows.</summary>
    public static async Task<Totals> LoadForClubsAsync(MySqlConnection conn, IEnumerable<int> clubIds)
    {
        var ids = clubIds.Distinct().ToList();
        if (ids.Count == 0) return new Totals(0, 0);
        var rows = await conn.QueryAsync<(long MemberId, long Honorary)>(@"
            SELECT DISTINCT CAST(cm.fk_member_master_profile_id AS SIGNED), CAST(COALESCE(cm.IsHonoraryMember, 0) AS SIGNED)
            FROM club_members cm
            JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id
            WHERE cm.fk_club_id IN @Ids AND cm.IsActive = 1 AND cm.isdeleted = 0 AND m.isdeleted = 0",
            new { Ids = ids });
        return Tally(rows.Select(r => ((int)r.MemberId, r.Honorary != 0)));
    }
}
