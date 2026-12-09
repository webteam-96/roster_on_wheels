using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

// AG Reports: which clubs an Assistant Governor's report export may read (AG web test bugs 10 and 11).
public static class AgReportScope
{
    // Clubs the AG holds in this district for this year (live clubs only).
    public static async Task<List<int>> GroupClubIdsAsync(MySqlConnection conn, int districtId, int yearId, int agMemberId) =>
        (await conn.QueryAsync<int>($@"
            SELECT DISTINCT a.fk_club_id
            FROM district_ag a
            JOIN club_master c ON c.pk_club_id = a.fk_club_id AND c.isdeleted = 0
            WHERE a.fk_member_id = @Ag AND a.fk_year_id = @YearId
              AND a.isdeleted = 0 AND a.is_active = 1
              AND c.fk_district_id = @D
              AND {HierarchyScopeSql.ClubLive("c")}",
            new { Ag = agMemberId, YearId = yearId, D = districtId })).ToList();

    // The AG's own request only (agMemberId is the caller): every group club, or just the club asked for when it is one
    // of them. Null = refused (someone else's AG id, no group clubs here, or a club outside the group).
    public static List<int>? ClubsFor(int me, int? agMemberId, IReadOnlyCollection<int> groupClubs, int? clubId)
    {
        if (me <= 0 || agMemberId != me || groupClubs.Count == 0) return null;
        if (clubId is > 0) return groupClubs.Contains(clubId.Value) ? new List<int> { clubId.Value } : null;
        return groupClubs.ToList();
    }
}
