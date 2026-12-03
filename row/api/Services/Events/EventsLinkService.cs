using Dapper;
using MySqlConnector;

namespace RotaryApi.Services.Events;

/// <summary>ModuleOn: the "Events and QR" module (events_qr) is assigned and enabled for this district or club.</summary>
public sealed record EventsOrgLink(string ScopeType, int ScopeId, string EventsOrgId, bool Enabled, int? ClubDistrictId, bool ModuleOn = true);

/// <summary>Enabled is null when the district or club was never linked.</summary>
public sealed record EventsLinkRow(string ScopeType, int ScopeId, string Name, string? EventsOrgId, bool? Enabled);

public sealed record EventsSyncResult(int Set, int Removed);

/// <summary>What the caller belongs to or administers, for the bridge's org guard. SuperAdmin: ROW SuperAdmin.</summary>
public sealed record EventsCallerScope(
    IReadOnlySet<int> Clubs, IReadOnlySet<int> Districts, IReadOnlySet<int> AllClubsDistricts, bool SuperAdmin = false);

/// <summary>Plan E5: ROW office -> Events org role. Never super_admin on an org (platform super_admin is separate).</summary>
public static class EventsRoleMap
{
    public const string OrgAdmin = "org_admin", Accountant = "accountant";
    public static readonly IReadOnlySet<string> SyncedRoles = new HashSet<string> { OrgAdmin, Accountant };

    public static string? Map(string scopeType, string office) => (scopeType, office) switch
    {
        ("district", "DG" or "DGE" or "District Secretary" or "District Admin") => OrgAdmin,
        ("district", "District Treasurer") => Accountant,
        ("club", "Club President" or "Club Secretary" or "Club Admin") => OrgAdmin,
        ("club", "Club Treasurer") => Accountant,
        _ => null,
    };

    /// <summary>Memberships to set and to remove so Events holds exactly <paramref name="desired"/> (synced roles only).</summary>
    public static (List<EventsMembership> Set, List<EventsMembership> Remove) Diff(
        IEnumerable<EventsMembership> desired, IEnumerable<EventsMembership> current)
    {
        var want = desired.ToHashSet();
        var have = current.Where(m => SyncedRoles.Contains(m.Role)).ToHashSet();
        return (want.Except(have).ToList(), have.Except(want).ToList());
    }

    /// <summary>ROW members to grant Events platform super_admin, and to revoke it from (only grants ROW made).</summary>
    public static (List<int> Grant, List<int> Revoke) PlatformAdminDiff(IEnumerable<int> superAdmins, IEnumerable<int> granted)
    {
        var want = superAdmins.ToHashSet();
        var have = granted.ToHashSet();
        return (want.Except(have).Order().ToList(), have.Except(want).Order().ToList());
    }
}

/// <summary>
/// Events and QR as a ROW module (owner 2026-12-01, plan E12). The one place that decides Events access: the platform
/// feature events_qr (FeatureGateMiddleware answers 404 while off), the events_qr module per district / club
/// (district_modules, club_modules), who may manage a scope (<see cref="ManagesAsync"/>) and who may use Events at all
/// (<see cref="CanUseEventsAsync"/>). Now: ROW SuperAdmin everything; a district's admins the district; a club's admins
/// (or a district admin with all-clubs access) the club; members the member side where the module is on. Finer
/// permissions go here later.
/// Links districts and clubs to Events organizations (E4) automatically on first use and keeps their org_admin /
/// accountant memberships in step with ROW's offices (E5).
/// </summary>
public class EventsLinkService(IEventsIdentityClient identity, EventsTokenService tokens, IConfiguration config,
    ILogger<EventsLinkService>? log = null)
{
    public const string District = "district", Club = "club";
    /// <summary>Platform feature key (FeatureGate) and module key (module_master.ModuleKey).</summary>
    public const string FeatureKey = "events_qr";
    private readonly string _cs = config.GetConnectionString("DefaultConnection") ?? "";

    public static bool ValidScope(string scopeType) => scopeType is District or Club;

    /// <summary>SQL: the events_qr module is assigned and enabled for the club <paramref name="clubId"/> (an SQL expression).</summary>
    public static string ClubModuleOnSql(string clubId) => $@"EXISTS (SELECT 1 FROM club_modules ecm
        JOIN module_master em ON em.pk_module_id = ecm.fk_module_id AND em.ModuleKey = '{FeatureKey}' AND em.isdeleted = 0 AND em.IsActive = 1
        WHERE ecm.fk_club_id = {clubId} AND ecm.IsEnabled = 1)";

    public static string DistrictModuleOnSql(string districtId) => $@"EXISTS (SELECT 1 FROM district_modules edm
        JOIN module_master em ON em.pk_module_id = edm.fk_module_id AND em.ModuleKey = '{FeatureKey}' AND em.isdeleted = 0 AND em.IsActive = 1
        WHERE edm.fk_district_id = {districtId} AND edm.IsEnabled = 1)";

    private static string LinkModuleOnSql(string alias) =>
        $"IF({alias}.row_scope_type = 'district', {DistrictModuleOnSql(alias + ".row_scope_id")}, {ClubModuleOnSql(alias + ".row_scope_id")})";

    /// <summary>Pure guard: may a caller with this scope reach the linked org?</summary>
    public static bool CanReach(EventsOrgLink link, EventsCallerScope caller) => link.Enabled && link.ModuleOn && (caller.SuperAdmin || link.ScopeType switch
    {
        District => caller.Districts.Contains(link.ScopeId),
        Club => caller.Clubs.Contains(link.ScopeId)
                || (link.ClubDistrictId is int d && caller.AllClubsDistricts.Contains(d)),
        _ => false,
    });

    /// <summary>Pure rule for the signed-in bridge: a SuperAdmin, or a caller with at least one district or club (their
    /// own, or one they administer) where the module is on. Events still decides per org and event.</summary>
    public static bool CanUse(EventsCallerScope caller, bool anyScopeModuleOn) => caller.SuperAdmin || anyScopeModuleOn;

    public virtual async Task<bool> CanReachOrgAsync(int memberId, string eventsOrgId)
    {
        await using var conn = RowDb.Connect(_cs);
        var link = await conn.QueryFirstOrDefaultAsync<LinkRow>($@"
            SELECT l.row_scope_type AS ScopeType, l.row_scope_id AS ScopeId, l.events_org_id AS EventsOrgId,
                   l.enabled AS Enabled, c.fk_district_id AS ClubDistrictId, {LinkModuleOnSql("l")} AS ModuleOn
            FROM events_org_links l
            LEFT JOIN club_master c ON l.row_scope_type = 'club' AND c.pk_club_id = l.row_scope_id
            WHERE l.events_org_id = @eventsOrgId", new { eventsOrgId });
        return link != null && CanReach(
            new EventsOrgLink(link.ScopeType, link.ScopeId, link.EventsOrgId, link.Enabled != 0, link.ClubDistrictId, link.ModuleOn != 0),
            await LoadCallerScopeAsync(conn, memberId));
    }

    private sealed class LinkRow
    {
        public string ScopeType { get; set; } = "";
        public int ScopeId { get; set; }
        public string EventsOrgId { get; set; } = "";
        public long Enabled { get; set; }
        public int? ClubDistrictId { get; set; }
        public long ModuleOn { get; set; }
    }

    /// <summary>May this member use Events at all (member side: me/**, event pages, registration, badge, scanner)?</summary>
    public virtual async Task<bool> CanUseEventsAsync(int memberId)
    {
        if (memberId <= 0) return false;
        await using var conn = RowDb.Connect(_cs);
        var caller = await LoadCallerScopeAsync(conn, memberId);
        if (caller.SuperAdmin) return true;
        // 0 keeps the IN lists non-empty; no club or district has id 0.
        int[] clubs = [.. caller.Clubs, 0], districts = [.. caller.Districts, 0], allClubs = [.. caller.AllClubsDistricts, 0];
        var on = await conn.ExecuteScalarAsync<long>($@"
            SELECT EXISTS (SELECT 1 FROM club_master c WHERE c.isdeleted = 0
                             AND (c.pk_club_id IN @clubs OR c.fk_district_id IN @allClubs) AND {ClubModuleOnSql("c.pk_club_id")})
                OR EXISTS (SELECT 1 FROM district_master d WHERE d.isdeleted = 0
                             AND d.pk_district_id IN @districts AND {DistrictModuleOnSql("d.pk_district_id")})",
            new { clubs, districts, allClubs });
        return CanUse(caller, on != 0);
    }

    public virtual async Task<bool> IsSuperAdminAsync(int memberId)
    {
        await using var conn = RowDb.Connect(_cs);
        return await ClubAdminAccessHelper.IsSuperAdminAsync(conn, memberId);
    }

    public virtual async Task<bool> ModuleOnAsync(string scopeType, int scopeId)
    {
        await using var conn = RowDb.Connect(_cs);
        var sql = scopeType == District ? DistrictModuleOnSql("@scopeId") : ClubModuleOnSql("@scopeId");
        return await conn.ExecuteScalarAsync<long>("SELECT " + sql, new { scopeId }) != 0;
    }

    private static async Task<EventsCallerScope> LoadCallerScopeAsync(MySqlConnection conn, int memberId)
    {
        var rows = (await conn.QueryAsync<(string Kind, int Id)>(@"
            SELECT 'club', cm.fk_club_id FROM club_members cm
            WHERE cm.fk_member_master_profile_id = @memberId AND cm.IsActive = 1 AND cm.isdeleted = 0
            UNION SELECT 'district', c.fk_district_id FROM club_members cm JOIN club_master c ON c.pk_club_id = cm.fk_club_id
            WHERE cm.fk_member_master_profile_id = @memberId AND cm.IsActive = 1 AND cm.isdeleted = 0
            UNION SELECT 'club', mr.fk_club_id FROM member_roles mr
            WHERE mr.fk_member_master_profile_id = @memberId AND mr.fk_role_id = 2 AND mr.fk_club_id > 0
              AND mr.IsActive = 1 AND mr.isdeleted = 0
            UNION SELECT IF(mr.AllClubsAccess = 1, 'allclubs', 'district'), mr.fk_district_id FROM member_roles mr
            WHERE mr.fk_member_master_profile_id = @memberId AND mr.fk_role_id = 2 AND mr.fk_district_id > 0
              AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0) AND mr.IsActive = 1 AND mr.isdeleted = 0",
            new { memberId })).ToList();
        HashSet<int> Of(params string[] kinds) => rows.Where(r => kinds.Contains(r.Kind)).Select(r => r.Id).ToHashSet();
        return new EventsCallerScope(Of("club"), Of("district", "allclubs"), Of("allclubs"),
            await ClubAdminAccessHelper.IsSuperAdminAsync(conn, memberId));
    }

    /// <summary>May this member manage Events for the district or club (admin side)? SuperAdmin: any.</summary>
    public virtual async Task<bool> ManagesAsync(int memberId, string scopeType, int scopeId)
    {
        if (memberId <= 0 || scopeId <= 0) return false;
        await using var conn = RowDb.Connect(_cs);
        if (await ClubAdminAccessHelper.IsSuperAdminAsync(conn, memberId)) return true;
        if (scopeType == Club)
        {
            try { await ClubAdminAccessHelper.EnsureClubAdminAsync(conn, memberId, scopeId); return true; }
            catch (UnauthorizedAccessException) { return false; }
        }
        return await conn.ExecuteScalarAsync<int>($@"
            SELECT COUNT(*) FROM member_roles mr
            WHERE mr.fk_member_master_profile_id = @memberId AND mr.fk_role_id = 2 AND mr.fk_district_id = @scopeId
              AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0) AND mr.IsActive = 1 AND mr.isdeleted = 0
              AND {HierarchyScopeSql.DistrictIdLive("@scopeId")}", new { memberId, scopeId }) > 0;
    }

    /// <summary>Hub list: districts and clubs the caller may manage where the module is on, with their link status.
    /// Rows not linked yet are linked here (auto-link); after one Events failure the rest are returned unlinked.</summary>
    public async Task<List<EventsLinkRow>> ListManageableAsync(int memberId, CancellationToken ct)
    {
        var result = new List<EventsLinkRow>();
        var eventsOk = true;
        foreach (var r in await ManageableRowsAsync(memberId))
        {
            var row = r;
            if (eventsOk && r.Enabled != true)
            {
                try { row = (await EnsureLinkedAsync(memberId, r.ScopeType, r.ScopeId, ct) ?? r) with { Name = r.Name }; }
                catch (Exception ex) when (ex is EventsException or HttpRequestException
                                           || (ex is OperationCanceledException && !ct.IsCancellationRequested))
                {
                    eventsOk = false;
                }
            }
            result.Add(row);
        }
        return result;
    }

    protected virtual async Task<List<EventsLinkRow>> ManageableRowsAsync(int memberId)
    {
        await using var conn = RowDb.Connect(_cs);
        var superAdmin = await ClubAdminAccessHelper.IsSuperAdminAsync(conn, memberId);
        // UNION drops enabled's TINYINT(1) type (it comes back as sbyte), so read into a row Dapper can convert.
        return (await conn.QueryAsync<ManageableRow>($@"
            SELECT 'district' AS ScopeType, d.pk_district_id AS ScopeId, CONCAT('District ', d.DistrictNumber) AS Name,
                   l.events_org_id AS EventsOrgId, l.enabled AS Enabled
            FROM district_master d
            LEFT JOIN events_org_links l ON l.row_scope_type = 'district' AND l.row_scope_id = d.pk_district_id
            WHERE d.isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("d")} AND {DistrictModuleOnSql("d.pk_district_id")}
              AND (@superAdmin OR EXISTS (
                SELECT 1 FROM member_roles mr WHERE mr.fk_member_master_profile_id = @memberId AND mr.fk_role_id = 2
                  AND mr.fk_district_id = d.pk_district_id AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0)
                  AND mr.IsActive = 1 AND mr.isdeleted = 0))
            UNION ALL
            SELECT 'club', c.pk_club_id, c.ClubName, l.events_org_id, l.enabled
            FROM club_master c
            LEFT JOIN events_org_links l ON l.row_scope_type = 'club' AND l.row_scope_id = c.pk_club_id
            WHERE c.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")} AND {ClubScopeSql.NotRotaract("c")}
              AND {ClubModuleOnSql("c.pk_club_id")}
              AND (@superAdmin OR EXISTS (
                SELECT 1 FROM member_roles mr WHERE mr.fk_member_master_profile_id = @memberId AND mr.fk_role_id = 2
                  AND mr.IsActive = 1 AND mr.isdeleted = 0
                  AND (mr.fk_club_id = c.pk_club_id
                       OR (mr.AllClubsAccess = 1 AND mr.fk_district_id = c.fk_district_id AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0)))))
            ORDER BY 1 DESC, 3", new { memberId, superAdmin }))
            .Select(r => new EventsLinkRow(r.ScopeType, r.ScopeId, r.Name, r.EventsOrgId, r.Enabled is long e ? e != 0 : null)).ToList();
    }

    private sealed class ManageableRow
    {
        public string ScopeType { get; set; } = "";
        public int ScopeId { get; set; }
        public string Name { get; set; } = "";
        public string? EventsOrgId { get; set; }
        public long? Enabled { get; set; }
    }

    public virtual async Task<EventsLinkRow?> StatusAsync(string scopeType, int scopeId)
    {
        await using var conn = RowDb.Connect(_cs);
        return await conn.QueryFirstOrDefaultAsync<EventsLinkRow>(@"
            SELECT row_scope_type AS ScopeType, row_scope_id AS ScopeId, '' AS Name, events_org_id AS EventsOrgId, enabled AS Enabled
            FROM events_org_links WHERE row_scope_type = @scopeType AND row_scope_id = @scopeId", new { scopeType, scopeId });
    }

    /// <summary>
    /// Makes the link follow the module (plan E12; replaces "Turn on Events"). Module on: creates the Events org the
    /// first time (an old link is reused), switches the link on and syncs roles. Module off: removes the synced
    /// memberships and marks the link off; the Events org and its data stay. Idempotent; the org is created under a
    /// per-scope lock, so concurrent first touches create one org. Null: module off and never linked.
    /// </summary>
    public virtual async Task<EventsLinkRow?> EnsureLinkedAsync(int memberId, string scopeType, int scopeId, CancellationToken ct)
    {
        var link = await StatusAsync(scopeType, scopeId);
        if (!await ModuleOnAsync(scopeType, scopeId))
            return link is { Enabled: true, EventsOrgId: not null } ? await DisableAsync(link, ct) : link;
        if (link is { Enabled: true, EventsOrgId: not null }) return link;

        var orgId = link?.EventsOrgId ?? await WithScopeLockAsync(scopeType, scopeId, async () =>
        {
            // Re-read under the lock: a concurrent first touch may have linked it already.
            if ((await StatusAsync(scopeType, scopeId))?.EventsOrgId is { } existing) return existing;
            var name = await ScopeNameAsync(scopeType, scopeId) ?? throw new KeyNotFoundException("District or club not found.");
            // Events org names are unique (409 on a duplicate): the ROW scope and id make this one unique.
            var orgName = $"{name} (ROW {scopeType} {scopeId})";
            await InsertLinkAsync(scopeType, scopeId, await identity.CreateOrgAsync(orgName, $"{scopeType}:{scopeId}", ct), memberId);
            return (await StatusAsync(scopeType, scopeId))!.EventsOrgId!;
        });
        await SetFlagAsync(scopeType, scopeId, true);
        await SyncRolesAsync(scopeType, scopeId, orgId, ct);
        return await StatusAsync(scopeType, scopeId);
    }

    /// <summary>Removes the synced memberships and marks the link off; the Events org and its data stay.</summary>
    public async Task<EventsLinkRow> DisableAsync(EventsLinkRow link, CancellationToken ct)
    {
        await ApplyAsync(link.EventsOrgId!, [], ct);
        await SetFlagAsync(link.ScopeType, link.ScopeId, false);
        return link with { Enabled = false };
    }

    /// <summary>MySQL named lock, so two requests (or two API processes) never create two orgs for one scope.</summary>
    protected virtual async Task<T> WithScopeLockAsync<T>(string scopeType, int scopeId, Func<Task<T>> body)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.OpenAsync();
        var name = $"row-events-link:{scopeType}:{scopeId}";
        if (await conn.ExecuteScalarAsync<long?>("SELECT GET_LOCK(@name, 20)", new { name }) != 1)
            throw new EventsException(503, "EVENTS_BUSY", "The Events link is being created. Try again.");
        try { return await body(); }
        finally { await conn.ExecuteAsync("DO RELEASE_LOCK(@name)", new { name }); }
    }

    protected virtual async Task InsertLinkAsync(string scopeType, int scopeId, string orgId, int memberId)
    {
        await using var conn = RowDb.Connect(_cs);
        // The unique key still guards a race the lock missed: the first org wins.
        await conn.ExecuteAsync(@"
            INSERT IGNORE INTO events_org_links (row_scope_type, row_scope_id, events_org_id, enabled, created_at, created_by)
            VALUES (@scopeType, @scopeId, @orgId, 1, UTC_TIMESTAMP(), @memberId)", new { scopeType, scopeId, orgId, memberId });
    }

    /// <summary>Every switched-on link, for the nightly re-sync; ModuleOn false: the module was removed since.</summary>
    public virtual async Task<List<(string ScopeType, int ScopeId, string EventsOrgId, bool ModuleOn)>> EnabledLinksAsync()
    {
        await using var conn = RowDb.Connect(_cs);
        return (await conn.QueryAsync<(string, int, string, long)>($@"
            SELECT l.row_scope_type, l.row_scope_id, l.events_org_id, {LinkModuleOnSql("l")}
            FROM events_org_links l WHERE l.enabled = 1
            ORDER BY l.row_scope_type, l.row_scope_id")).Select(r => (r.Item1, r.Item2, r.Item3, r.Item4 != 0)).ToList();
    }

    public virtual async Task<EventsSyncResult> SyncRolesAsync(string scopeType, int scopeId, string orgId, CancellationToken ct)
    {
        var desired = new List<EventsMembership>();
        var skipped = 0;
        foreach (var (memberId, office) in await OfficesAsync(scopeType, scopeId))
            if (EventsRoleMap.Map(scopeType, office) is { } role)
            {
                // One officer Events can't accept (bad data) is skipped; the rest still sync.
                try { desired.Add(new EventsMembership(await tokens.EnsureEventsUserIdAsync(memberId, ct), role)); }
                catch (EventsException e) when (e.Status is 400 or 409 or 422) { skipped++; }
            }
        if (skipped > 0) log?.LogWarning("Events role sync {Scope} {Id}: skipped {Count} officer(s) Events refused", scopeType, scopeId, skipped);
        return await ApplyAsync(orgId, desired, ct);
    }

    /// <summary>
    /// ROW SuperAdmin -> Events platform super_admin on ROW's own Events instance. <paramref name="grantOn"/> is
    /// Events:GrantSuperAdmin. On: current SuperAdmins get it, members who lost ROW SuperAdmin lose it. Off: ROW grants
    /// nobody and revokes what it granted before. Only grants ROW made (events_user_links.platform_admin) are revoked.
    /// </summary>
    /// <summary>A ROW SuperAdmin opening Events gets Events platform super_admin now instead of at the nightly sync
    /// (2026-12-02: a new setup left SuperAdmins without create rights until the night). Same diff as the nightly run,
    /// so nothing is sent to Events when nothing changed.</summary>
    public virtual async Task EnsureSuperAdminGrantedAsync(int memberId, bool grantOn, CancellationToken ct)
    {
        if (!grantOn || !await IsSuperAdminAsync(memberId)) return;
        await SyncPlatformAdminsAsync(grantOn: true, ct);
    }

    public virtual async Task<EventsSyncResult> SyncPlatformAdminsAsync(bool grantOn, CancellationToken ct)
    {
        var (superAdmins, granted) = await PlatformAdminStateAsync();
        var (grant, revoke) = EventsRoleMap.PlatformAdminDiff(grantOn ? superAdmins : [], granted.Keys);
        foreach (var m in grant)
        {
            await identity.SetPlatformAdminAsync(await tokens.EnsureEventsUserIdAsync(m, ct), true, ct);
            await MarkPlatformAdminAsync(m, true);
        }
        var revoked = 0;
        foreach (var m in revoke)
        {
            try { await identity.SetPlatformAdminAsync(granted[m], false, ct); }
            catch (EventsException e) when (e.Code == "LAST_SUPER_ADMIN")
            {
                // Events keeps its last super admin; the grant stays marked so the next run tries again.
                log?.LogWarning("Events kept platform super_admin for ROW member {MemberId}: last super admin", m);
                continue;
            }
            await MarkPlatformAdminAsync(m, false);
            revoked++;
        }
        return new EventsSyncResult(grant.Count, revoked);
    }

    protected virtual async Task<(List<int> SuperAdmins, Dictionary<int, string> Granted)> PlatformAdminStateAsync()
    {
        await using var conn = RowDb.Connect(_cs);
        var superAdmins = (await conn.QueryAsync<int>(@"
            SELECT DISTINCT mr.fk_member_master_profile_id FROM member_roles mr
            JOIN roles r ON r.pk_role_id = mr.fk_role_id AND r.RoleName = 'SuperAdmin'
            JOIN member_master_profile m ON m.pk_member_master_profile_id = mr.fk_member_master_profile_id AND m.isdeleted = 0
            WHERE mr.IsActive = 1 AND mr.isdeleted = 0")).ToList();
        var granted = (await conn.QueryAsync<(int, string)>(
            "SELECT row_user_id, events_user_id FROM events_user_links WHERE platform_admin = 1")).ToDictionary(r => r.Item1, r => r.Item2);
        return (superAdmins, granted);
    }

    protected virtual async Task MarkPlatformAdminAsync(int rowUserId, bool granted)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.ExecuteAsync("UPDATE events_user_links SET platform_admin = @granted WHERE row_user_id = @rowUserId",
            new { rowUserId, granted });
    }

    private async Task<EventsSyncResult> ApplyAsync(string orgId, List<EventsMembership> desired, CancellationToken ct)
    {
        var (set, remove) = EventsRoleMap.Diff(desired, await identity.ListMembershipsAsync(orgId, ct));
        foreach (var m in set) await identity.SetMembershipAsync(orgId, m.UserId, m.Role, ct);
        foreach (var m in remove) await identity.RemoveMembershipAsync(orgId, m.UserId, m.Role, ct);
        return new EventsSyncResult(set.Count, remove.Count);
    }

    /// <summary>ROW offices behind E5. District: DG (this year), DGE (next year), the district committee's
    /// "District Secretary" / "District Treasurer" this year (same rule as SubscriptionOfficers), District Admins.
    /// Club: this year's board President / Secretary / Treasurer, Club Admins.</summary>
    private async Task<List<(int MemberId, string Office)>> OfficesAsync(string scopeType, int scopeId)
    {
        await using var conn = RowDb.Connect(_cs);
        var thisStart = SubscriptionOfficers.RotaryYearStart(DateTime.UtcNow);
        var sql = scopeType == District ? @"
            SELECT g.fk_member_id AS MemberId, IF(y.StartDate = @thisStart, 'DG', 'DGE') AS Office FROM district_governors g
            JOIN rotary_year_master y ON y.pk_year_id = g.fk_year_id
            WHERE g.fk_district_id = @scopeId AND g.fk_member_id IS NOT NULL AND IFNULL(g.isdeleted,0) = 0
              AND y.StartDate IN (@thisStart, @nextStart)
            UNION ALL
            SELECT c.fk_member_id, IF(c.district_designation LIKE '%District Treasurer%', 'District Treasurer', 'District Secretary')
            FROM district_committee_member c JOIN rotary_year_master y ON y.pk_year_id = c.fk_year_id
            WHERE c.fk_district_id = @scopeId AND IFNULL(c.isdeleted,0) = 0 AND c.is_active = 1 AND y.StartDate = @thisStart
              AND (c.district_designation LIKE '%District Secretary%' OR c.district_designation LIKE '%District Treasurer%')
            UNION ALL
            SELECT mr.fk_member_master_profile_id, 'District Admin' FROM member_roles mr
            WHERE mr.fk_role_id = 2 AND mr.fk_district_id = @scopeId AND (mr.fk_club_id IS NULL OR mr.fk_club_id = 0)
              AND mr.IsActive = 1 AND mr.isdeleted = 0" : @"
            SELECT bod.fk_member_master_profile_id AS MemberId, dm.designation_name AS Office FROM board_of_directors bod
            JOIN designation_master dm ON dm.pk_designation_id = bod.fk_designation_id
            JOIN rotary_year_master y ON y.pk_year_id = bod.fk_year_id AND y.IsCurrent = 1
            WHERE bod.fk_club_id = @scopeId AND COALESCE(bod.isdeleted,0) = 0
              AND dm.designation_name IN ('Club President', 'Club Secretary', 'Club Treasurer')
            UNION ALL
            SELECT mr.fk_member_master_profile_id, 'Club Admin' FROM member_roles mr
            WHERE mr.fk_role_id = 2 AND mr.fk_club_id = @scopeId AND mr.IsActive = 1 AND mr.isdeleted = 0";
        // Only members who still exist get an Events account.
        return (await conn.QueryAsync<(int, string)>($@"
            SELECT o.MemberId, o.Office FROM ({sql}) o
            JOIN member_master_profile m ON m.pk_member_master_profile_id = o.MemberId AND m.isdeleted = 0",
            new { scopeId, thisStart, nextStart = thisStart.AddYears(1) })).ToList();
    }

    protected virtual async Task<string?> ScopeNameAsync(string scopeType, int scopeId)
    {
        await using var conn = RowDb.Connect(_cs);
        return await conn.ExecuteScalarAsync<string?>(scopeType == District
            ? "SELECT CONCAT('District ', DistrictNumber) FROM district_master WHERE pk_district_id = @scopeId AND isdeleted = 0"
            : "SELECT ClubName FROM club_master WHERE pk_club_id = @scopeId AND isdeleted = 0", new { scopeId });
    }

    protected virtual async Task SetFlagAsync(string scopeType, int scopeId, bool enabled)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.ExecuteAsync("UPDATE events_org_links SET enabled = @enabled WHERE row_scope_type = @scopeType AND row_scope_id = @scopeId",
            new { scopeType, scopeId, enabled });
    }
}
