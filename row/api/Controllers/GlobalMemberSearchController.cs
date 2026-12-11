using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

[ApiController]
[Route("api/admin/global-member-search")]
[Authorize]
public class GlobalMemberSearchController : ControllerBase
{
    private readonly string _connectionString;
    private readonly IClubService _clubService;

    public GlobalMemberSearchController(IConfiguration config, IClubService clubService)
    {
        _connectionString = config.GetConnectionString("DefaultConnection")!;
        _clubService = clubService;
    }

    private MySqlConnection CreateConnection() => RowDb.Connect(_connectionString);

    // A member_roles row whose zone / district / club scope is not hidden (0 / NULL = unscoped).
    private static string RoleScopeLive(string a) =>
        $"{HierarchyScopeSql.ClubIdLive(a + ".fk_club_id")} AND {HierarchyScopeSql.DistrictIdLive(a + ".fk_district_id")}"
        + $" AND NOT EXISTS (SELECT 1 FROM zone_master hz2 WHERE hz2.pk_zone_id = {a}.fk_zone_id AND COALESCE(hz2.IsActive,1) = 0)";
    private bool IsSuperAdmin() => User.FindFirst("roles")?.Value?.Contains("SuperAdmin") == true;
    private int GetUserId() => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    [HttpGet]
    public async Task<ActionResult> Search([FromQuery] string? search)
    {
        if (!IsSuperAdmin()) return Forbid();
        if (string.IsNullOrWhiteSpace(search) || search.Trim().Length < 2)
            return Ok(Array.Empty<object>());

        using var conn = CreateConnection();
        await conn.OpenAsync();

        // Search members — SELECT * for future-proof.
        // Two legs UNION-ed:
        //   A) members with an ACTIVE club membership (matched by profile fields OR club name).
        //   B) members holding an ACTIVE admin role (SuperAdmin / AG / Admin) matched by profile
        //      fields — EVEN IF they have no active club membership, which leg A alone would drop.
        //      Plain members with no club and no role stay hidden (soft-delete behaviour preserved).
        var members = (await conn.QueryAsync<dynamic>($@"
            SELECT * FROM (
                SELECT m.*, CASE WHEN EXISTS (SELECT 1 FROM club_members lcm WHERE lcm.fk_member_master_profile_id = m.pk_member_master_profile_id
                                    AND lcm.isdeleted = 0 AND lcm.IsActive = 1 AND {HierarchyScopeSql.ClubIdLive("lcm.fk_club_id")})
                       THEN 0 ELSE 1 END AS isHiddenMember
                FROM member_master_profile m
                INNER JOIN club_members cm ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id AND cm.isdeleted = 0
                INNER JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0
                WHERE m.isdeleted = 0
                  AND (
                      m.MemberName LIKE @Search
                      OR m.EmailId LIKE @Search
                      OR m.PrimaryMobileNumber LIKE @Search
                      OR m.SecondaryMobileNumber LIKE @Search
                      OR m.RotaryId LIKE @Search
                      OR c.ClubName LIKE @Search
                  )
                UNION
                SELECT m.*, CASE WHEN EXISTS (SELECT 1 FROM club_members lcm WHERE lcm.fk_member_master_profile_id = m.pk_member_master_profile_id
                                    AND lcm.isdeleted = 0 AND lcm.IsActive = 1 AND {HierarchyScopeSql.ClubIdLive("lcm.fk_club_id")})
                       THEN 0 ELSE 1 END AS isHiddenMember
                FROM member_master_profile m
                INNER JOIN member_roles mr ON mr.fk_member_master_profile_id = m.pk_member_master_profile_id
                     AND mr.isdeleted = 0 AND mr.IsActive = 1
                INNER JOIN roles r ON r.pk_role_id = mr.fk_role_id
                     AND r.RoleName IN ('Admin','SuperAdmin','AG')
                WHERE m.isdeleted = 0
                  AND (
                      m.MemberName LIKE @Search
                      OR m.EmailId LIKE @Search
                      OR m.PrimaryMobileNumber LIKE @Search
                      OR m.SecondaryMobileNumber LIKE @Search
                      OR m.RotaryId LIKE @Search
                  )
            ) u
            ORDER BY u.MemberName
            LIMIT 50",
            new { Search = $"%{search.Trim()}%" })).ToList();

        // One query per kind of detail for ALL members shown (was ~16 queries PER member - 800 for a
        // common name, which passed the 30 s client timeout; user 2026-10-08). Each row carries __mid
        // (its member id), which is removed again before the row is returned, so the JSON is unchanged.
        var ids = members.Select(m => (int)m.pk_member_master_profile_id).ToArray();
        async Task<ILookup<int, dynamic>> BatchAsync(string sql)
        {
            if (ids.Length == 0) return Array.Empty<(int, dynamic)>().ToLookup(x => x.Item1, x => x.Item2);
            var rows = await conn.QueryAsync<dynamic>(sql, new { Ids = ids });
            return rows.Select(r =>
            {
                var d = (IDictionary<string, object>)r;
                int id = Convert.ToInt32(d["__mid"]);
                d.Remove("__mid");
                return (Id: id, Row: (dynamic)r);
            }).ToLookup(x => x.Id, x => x.Row);
        }


        // Club memberships
        var clubsBy = await BatchAsync(@"
            SELECT cm.fk_member_master_profile_id AS __mid, c.pk_club_id AS clubId, c.ClubName AS clubName, c.ClubRotaryId AS clubRotaryId,
                   c.City AS city, c.State AS state,
                   d.pk_district_id AS districtId, d.DistrictNumber AS districtNumber,
                   z.pk_zone_id AS zoneId, z.ZoneName AS zoneName,
                   " + CogDesignationHelper.JoinedDateExpr("cm") + @" AS joinedDate, cm.IsActive AS isActive,
                   CASE WHEN " + HierarchyScopeSql.ClubLive("c") + @" THEN 0 ELSE 1 END AS chainInactive,
               " + CogDesignationHelper.SelectColumns("cm") + @",
                   cm.TerminationDate AS terminationDate, cm.TerminationReason AS terminationReason
            FROM club_members cm
            JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0
            JOIN district_master d ON d.pk_district_id = c.fk_district_id
            LEFT JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
            WHERE cm.fk_member_master_profile_id IN @Ids AND cm.isdeleted = 0
            ORDER BY cm.IsActive DESC, c.ClubName");

        // Roles
        var rolesBy = await BatchAsync($@"
            SELECT mr.fk_member_master_profile_id AS __mid, r.RoleName AS roleName,
                   CASE
                       WHEN r.RoleName = 'Admin' AND mr.fk_district_id > 0 AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0) THEN 'District Admin'
                       WHEN r.RoleName = 'Admin' AND mr.fk_club_id > 0 THEN 'Club Admin'
                       ELSE r.RoleName
                   END AS displayRole,
                   mr.fk_club_id AS clubId, mr.fk_district_id AS districtId, mr.fk_zone_id AS zoneId,
                   mr.IsActive AS isActive
            FROM member_roles mr
            JOIN roles r ON r.pk_role_id = mr.fk_role_id
            WHERE mr.fk_member_master_profile_id IN @Ids AND mr.isdeleted = 0 AND mr.IsActive = 1
              AND {RoleScopeLive("mr")}");

        // BOD designations (all years)
        var designationsBy = await BatchAsync($@"
            SELECT b.fk_member_master_profile_id AS __mid, dm.designation_name AS designationName, c.ClubName AS clubName,
                   y.YearLabel AS yearLabel, y.IsCurrent AS isCurrent
            FROM board_of_directors b
            JOIN designation_master dm ON dm.pk_designation_id = b.fk_designation_id
            JOIN club_master c ON c.pk_club_id = b.fk_club_id
            JOIN rotary_year_master y ON y.pk_year_id = b.fk_year_id
            WHERE b.fk_member_master_profile_id IN @Ids AND b.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")}
            ORDER BY y.pk_year_id DESC, dm.sort_order");

        // District Committee member entries
        var districtCommitteeBy = await BatchAsync($@"
            SELECT dcm.fk_member_id AS __mid, dcm.district_designation AS designation, dcm.district_remark AS remark,
                   d.DistrictNumber AS districtNumber, y.YearLabel AS yearLabel
            FROM district_committee_member dcm
            JOIN district_master d ON d.pk_district_id = dcm.fk_district_id
            JOIN rotary_year_master y ON y.pk_year_id = dcm.fk_year_id
            WHERE dcm.fk_member_id IN @Ids AND dcm.isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("d")}
            ORDER BY y.pk_year_id DESC");

        // Group Committee member entries
        var groupCommitteeBy = await BatchAsync($@"
            SELECT gm.fk_member_id AS __mid, gm.district_designation AS designation, gm.district_remark AS remark,
                   g.group_name AS groupName, d.DistrictNumber AS districtNumber, y.YearLabel AS yearLabel
            FROM district_committee_group_member gm
            JOIN district_committee_group g ON g.id = gm.fk_group_id
            JOIN district_master d ON d.pk_district_id = g.fk_district_id
            JOIN rotary_year_master y ON y.pk_year_id = g.fk_year_id
            WHERE gm.fk_member_id IN @Ids AND gm.isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("d")}
            ORDER BY y.pk_year_id DESC");

        // Sub Group Committee member entries
        var subGroupCommitteeBy = await BatchAsync($@"
            SELECT sgm.fk_member_id AS __mid, sgm.district_designation AS designation, sgm.district_remark AS remark,
                   sg.sub_group_name AS subGroupName, g.group_name AS groupName,
                   d.DistrictNumber AS districtNumber, y.YearLabel AS yearLabel
            FROM district_committee_sub_group_member sgm
            JOIN district_committee_sub_group sg ON sg.id = sgm.fk_sub_group_id
            JOIN district_committee_group g ON g.id = sg.fk_group_id
            JOIN district_master d ON d.pk_district_id = g.fk_district_id
            JOIN rotary_year_master y ON y.pk_year_id = g.fk_year_id
            WHERE sgm.fk_member_id IN @Ids AND sgm.isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("d")}
            ORDER BY y.pk_year_id DESC");

        // District Governor entries
        var districtGovernorBy = await BatchAsync($@"
            SELECT dg.fk_member_id AS __mid, d.DistrictNumber AS districtNumber, y.YearLabel AS yearLabel
            FROM district_governors dg
            JOIN district_master d ON d.pk_district_id = dg.fk_district_id
            JOIN rotary_year_master y ON y.pk_year_id = dg.fk_year_id
            WHERE dg.fk_member_id IN @Ids AND dg.isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("d")}
            ORDER BY y.pk_year_id DESC");

        // Past Presidents
        var pastPresidentBy = await BatchAsync($@"
            SELECT pp.fk_member_master_profile_id AS __mid, c.ClubName AS clubName, y.YearLabel AS yearLabel
            FROM past_presidents pp
            JOIN club_master c ON c.pk_club_id = pp.fk_club_id
            JOIN rotary_year_master y ON y.pk_year_id = pp.fk_year_id
            WHERE pp.fk_member_master_profile_id IN @Ids AND pp.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")}
            ORDER BY y.pk_year_id DESC");

        // Assistant Governor assignments (one per club/year). member_roles carries the 'AG'
        // role flag; this table carries WHICH club + year the member is AG for.
        var assistantGovernorBy = await BatchAsync($@"
            SELECT ag.fk_member_id AS __mid, c.ClubName AS clubName, d.DistrictNumber AS districtNumber,
                   y.YearLabel AS yearLabel, y.IsCurrent AS isCurrent
            FROM district_ag ag
            JOIN club_master c ON c.pk_club_id = ag.fk_club_id
            JOIN district_master d ON d.pk_district_id = ag.fk_district_id
            LEFT JOIN rotary_year_master y ON y.pk_year_id = ag.fk_year_id
            WHERE ag.fk_member_id IN @Ids AND ag.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")}
            ORDER BY y.pk_year_id DESC");

        // Club-level sub-groups / committees (includes CP/CS auto-groups) — year-wise.
        var clubSubGroupsBy = await BatchAsync($@"
            SELECT sgm.fk_member_master_profile_id AS __mid, sg.GroupName AS groupName, c.ClubName AS clubName,
                   y.YearLabel AS yearLabel, y.IsCurrent AS isCurrent
            FROM sub_group_members sgm
            JOIN sub_groups sg ON sg.pk_sub_group_id = sgm.fk_sub_group_id AND sg.isdeleted = 0
            JOIN club_master c ON c.pk_club_id = sg.fk_club_id
            LEFT JOIN rotary_year_master y ON y.pk_year_id = sg.fk_year_id
            WHERE sgm.fk_member_master_profile_id IN @Ids AND sgm.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")}
            ORDER BY y.pk_year_id DESC");

        // ── Tier 2: transactional participation ──

        // Events the member registered/paid for (event payment links).
        var eventsBy = await BatchAsync(@"
            SELECT epm.fk_member_profile_id AS __mid, el.Title AS eventTitle, epm.Amount AS amount, epm.IsPaid AS isPaid,
                   epm.PaymentDate AS paymentDate, epm.ClubName AS clubName,
                   epm.DistrictNumber AS districtNumber
            FROM event_payment_members epm
            JOIN event_payment_links el ON el.pk_id = epm.fk_payment_link_id
            WHERE epm.fk_member_profile_id IN @Ids AND epm.isdeleted = 0
            ORDER BY epm.created_date DESC");

        // Membership dues instalments billed to / paid by the member.
        var membershipDuesBy = await BatchAsync($@"
            SELECT dp.fk_member_profile_id AS __mid, COALESCE(NULLIF(md.Purpose, ''), 'Membership Dues') AS purpose,
                   md.RotaryYear AS rotaryYear, c.ClubName AS clubName,
                   dp.FeeType AS feeType, dp.Amount AS amount, dp.IsPaid AS isPaid,
                   dp.PaymentStatus AS paymentStatus, dp.PaymentDate AS paymentDate
            FROM membership_dues_payments dp
            JOIN membership_dues md ON md.pk_membership_dues_id = dp.fk_membership_dues_id
            JOIN club_master c ON c.pk_club_id = md.fk_club_id
            WHERE dp.fk_member_profile_id IN @Ids AND dp.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")}
            ORDER BY dp.created_date DESC");

        var result = new List<object>();

        foreach (var member in members)
        {
            int memberId = (int)member.pk_member_master_profile_id;
            var clubs = clubsBy[memberId];
            var roles = rolesBy[memberId];
            var designations = designationsBy[memberId];
            var districtCommittee = districtCommitteeBy[memberId];
            var groupCommittee = groupCommitteeBy[memberId];
            var subGroupCommittee = subGroupCommitteeBy[memberId];
            var districtGovernor = districtGovernorBy[memberId];
            var pastPresident = pastPresidentBy[memberId];
            var assistantGovernor = assistantGovernorBy[memberId];
            var clubSubGroups = clubSubGroupsBy[memberId];
            var events = eventsBy[memberId];
            var membershipDues = membershipDuesBy[memberId];

            result.Add(new
            {
                member,
                clubs,
                roles,
                designations,
                districtCommittee,
                groupCommittee,
                subGroupCommittee,
                districtGovernor,
                pastPresident,
                assistantGovernor,
                clubSubGroups,
                events,
                membershipDues
            });
        }

        return Ok(result);
    }

    // One member's contact card, by id — name, photo, contacts and the clubs (with their district and
    // zone) they belong to. Used where a screen shows a member's NAME and wants to open their details
    // on click: the search action above only matches on a string, so it cannot answer "who is id 123".
    // SuperAdmin only, like the rest of this controller, so contacts are returned unmasked.
    [HttpGet("{memberId:int}/card")]
    public async Task<ActionResult> GetCard(int memberId)
    {
        if (!IsSuperAdmin()) return Forbid();
        using var conn = CreateConnection();
        await conn.OpenAsync();

        var member = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT m.pk_member_master_profile_id AS memberId, m.MemberName AS memberName,
                   m.RotaryId AS rotaryId, m.EmailId AS email,
                   m.PrimaryMobileNumber AS mobile, pc.PhoneCode AS mobileCode,
                   m.SecondaryMobileNumber AS secondaryMobile,
                   CASE
                       WHEN m.ProfilePhotoPath IS NULL OR m.ProfilePhotoPath = '' THEN NULL
                       WHEN m.ProfilePhotoPath LIKE 'http%' THEN m.ProfilePhotoPath
                       WHEN m.ProfilePhotoPath LIKE '/Documents/%' THEN m.ProfilePhotoPath
                       ELSE CONCAT('/Documents/directory/', SUBSTRING_INDEX(m.ProfilePhotoPath, '/', -1))
                   END AS profilePhoto
            FROM member_master_profile m
            LEFT JOIN country_master pc ON pc.pk_country_id = m.fk_primary_country_id
            WHERE m.pk_member_master_profile_id = @Id AND COALESCE(m.isdeleted, 0) = 0",
            new { Id = memberId });

        if (member == null) return NotFound(new { message = "Member not found." });

        // Active memberships first; a terminated one still says where they were.
        var clubs = await conn.QueryAsync<dynamic>($@"
            SELECT c.pk_club_id AS clubId, c.ClubName AS clubName, c.ClubRotaryId AS clubRotaryId,
                   c.City AS city, c.State AS state,
                   d.pk_district_id AS districtId, d.DistrictNumber AS districtNumber,
                   z.ZoneName AS zoneName, cm.IsActive AS isActive,
                   CASE WHEN {HierarchyScopeSql.ClubLive("c")} THEN 0 ELSE 1 END AS chainInactive
            FROM club_members cm
            JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0
            JOIN district_master d ON d.pk_district_id = c.fk_district_id
            LEFT JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
            WHERE cm.fk_member_master_profile_id = @Id AND cm.isdeleted = 0
            ORDER BY cm.IsActive DESC, c.ClubName",
            new { Id = memberId });

        return Ok(new { member, clubs });
    }

    // Delete a member globally, using the SAME removal logic as the Club Dashboard / rotary-org
    // delete (ClubService.RemoveMemberAsync) applied to EVERY club the member is active in. Result:
    // all club-scoped rows soft-deleted, and on the LAST club the primary mobile is freed
    // (Primary -> Secondary) + address & family soft-deleted. The profile row itself is KEPT
    // (never soft-deleted — Family Login + re-sync survive). Because the search INNER-JOINs active
    // club_members, a member with no active clubs no longer appears here, so removing every club
    // membership effectively "deletes" them from this screen without touching the profile.
    [HttpPost("{id:int}/soft-delete")]
    public async Task<ActionResult> SoftDelete(int id)
    {
        if (!IsSuperAdmin()) return Forbid();
        using var conn = CreateConnection();
        await conn.OpenAsync();

        var exists = await conn.ExecuteScalarAsync<int?>(
            "SELECT pk_member_master_profile_id FROM member_master_profile WHERE pk_member_master_profile_id = @Id AND isdeleted = 0",
            new { Id = id });
        if (exists == null) return NotFound(new { message = "Member not found or already deleted." });

        // Every club this member is still active in.
        var clubIds = (await conn.QueryAsync<int>(
            "SELECT DISTINCT fk_club_id FROM club_members WHERE fk_member_master_profile_id = @Id AND isdeleted = 0",
            new { Id = id })).ToList();

        if (clubIds.Count > 0)
        {
            // Remove from each club via the shared logic. Because each call recomputes "last club"
            // from the remaining active memberships, the FINAL removal frees the mobile + soft-deletes
            // address/family. Profile is kept throughout.
            foreach (var clubId in clubIds)
                await _clubService.RemoveMemberAsync(clubId, id, GetUserId());
        }
        else
        {
            // Orphaned member (no active club): apply the same person-scoped cleanup directly so the
            // number is freed and stale personal data is soft-deleted. Profile is still kept.
            var by = GetUserId();
            await conn.ExecuteAsync(@"
                UPDATE member_master_profile
                SET SecondaryMobileNumber = CASE WHEN SecondaryMobileNumber IS NULL OR SecondaryMobileNumber = ''
                                                 THEN PrimaryMobileNumber ELSE SecondaryMobileNumber END,
                    PrimaryMobileNumber = NULL,
                    modified_by = @By, modified_date = NOW()
                WHERE pk_member_master_profile_id = @Id AND PrimaryMobileNumber IS NOT NULL",
                new { Id = id, By = by });
            await conn.ExecuteAsync(
                "UPDATE member_address_details SET isdeleted = 1, modified_date = NOW() WHERE fk_member_master_profile_id = @Id AND isdeleted = 0",
                new { Id = id });
            await conn.ExecuteAsync(
                "UPDATE member_family_details SET isdeleted = 1, modified_date = NOW() WHERE fk_member_master_profile_id = @Id AND isdeleted = 0",
                new { Id = id });
        }

        return Ok(new { message = "Member removed. Mobile freed, address/family soft-deleted; profile kept." });
    }

    public class UpdateContactRequest
    {
        public string? PrimaryMobileNumber { get; set; }
        public string? SecondaryMobileNumber { get; set; }
        public string? EmailId { get; set; }
    }

    // Edit ONLY the mobile numbers + email of a member (Global Member Search inline edit).
    [HttpPut("{id:int}/contact")]
    public async Task<ActionResult> UpdateContact(int id, [FromBody] UpdateContactRequest req)
    {
        if (!IsSuperAdmin()) return Forbid();
        using var conn = CreateConnection();
        await conn.OpenAsync();

        var exists = await conn.ExecuteScalarAsync<int?>(
            "SELECT pk_member_master_profile_id FROM member_master_profile WHERE pk_member_master_profile_id = @Id AND isdeleted = 0",
            new { Id = id });
        if (exists == null) return NotFound(new { message = "Member not found." });

        var primary = string.IsNullOrWhiteSpace(req.PrimaryMobileNumber) ? null : req.PrimaryMobileNumber.Trim();
        var secondary = string.IsNullOrWhiteSpace(req.SecondaryMobileNumber) ? null : req.SecondaryMobileNumber.Trim();
        var email = string.IsNullOrWhiteSpace(req.EmailId) ? null : req.EmailId.Trim();
        var by = GetUserId();

        // Email is UNIQUE with no alternate slot to move it to — a clash with another ACTIVE member
        // is a hard stop (we can't silently steal someone's login email).
        if (email != null)
        {
            var emailClash = await conn.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM member_master_profile WHERE EmailId = @E AND isdeleted = 0 AND pk_member_master_profile_id <> @Id",
                new { E = email, Id = id });
            if (emailClash > 0)
                return Conflict(new { message = "This email is already used by another active member." });
        }

        using var tx = await conn.BeginTransactionAsync();
        try
        {
            // An email still held by a DELETED profile is freed first (user 2026-12-02).
            await RotaryApi.Services.MemberService.ReleaseSoftDeletedEmailAsync(conn, email, id, tx);
            // Whoever else currently holds this primary number — ACTIVE or soft-deleted — gives it up:
            // move THEIR Primary -> Secondary (only when their secondary is empty, so nothing is lost)
            // and null their Primary. This is the deliberate SuperAdmin consolidation: the number is
            // reassigned to THIS member; the old holder keeps it as their secondary.
            if (primary != null)
            {
                await conn.ExecuteAsync(@"
                    UPDATE member_master_profile
                    SET SecondaryMobileNumber = CASE WHEN SecondaryMobileNumber IS NULL OR SecondaryMobileNumber = ''
                                                     THEN PrimaryMobileNumber ELSE SecondaryMobileNumber END,
                        PrimaryMobileNumber = NULL,
                        modified_by = @By, modified_date = NOW()
                    WHERE PrimaryMobileNumber = @M AND pk_member_master_profile_id <> @Id",
                    new { M = primary, Id = id, By = by }, tx);
            }

            await conn.ExecuteAsync(@"
                UPDATE member_master_profile
                SET PrimaryMobileNumber   = @Primary,
                    SecondaryMobileNumber = @Secondary,
                    EmailId               = @Email,
                    modified_by = @By, modified_date = NOW()
                WHERE pk_member_master_profile_id = @Id",
                new { Id = id, Primary = primary, Secondary = secondary, Email = email, By = by }, tx);

            await tx.CommitAsync();
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }

        return Ok(new { message = "Contact details updated." });
    }
}
