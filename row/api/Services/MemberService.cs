using System.Data;
using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

public class MemberService : IMemberService
{
    private readonly string _connectionString;
    private readonly IWebHostEnvironment _env;
    private readonly IRoleService _roleService;
    private readonly IEmailService _emailService;
    private readonly ILogger<MemberService> _logger;
    private readonly ICitationRecalcTrigger _citationRecalc;

    public MemberService(IConfiguration configuration, IWebHostEnvironment env, IRoleService roleService, IEmailService emailService, ILogger<MemberService> logger, ICitationRecalcTrigger citationRecalc)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        _env = env;
        _roleService = roleService;
        _emailService = emailService;
        _logger = logger;
        _citationRecalc = citationRecalc;
    }

    private MySqlConnection CreateConnection() => RowDb.Connect(_connectionString);

    // The forms ask for a birthday or anniversary without a year, so an incoming year means nothing: the stored
    // date keeps its real year (Rotary.org sync, imports), and a date with no real year is stored in 1900.
    /// <summary>A country id, or null when none was chosen (0). Same as the NestJS edition's countryOrNull.</summary>
    private static int? CountryOrNull(int id) => id > 0 ? id : null;

    private static Task<(DateTime? Birth, DateTime? Anniversary)> StoredDatesAsync(MySqlConnection connection, MySqlTransaction transaction, int memberId) =>
        connection.QueryFirstOrDefaultAsync<(DateTime? Birth, DateTime? Anniversary)>(
            "SELECT BirthDate, AnniversaryDate FROM member_master_profile WHERE pk_member_master_profile_id = @Id", new { Id = memberId }, transaction);

    public static DateTime? NormalizeBirthAnnivYear(DateTime? d, DateTime? stored = null)
    {
        if (d == null) return null;
        var v = d.Value;
        // Defensive: any sentinel-style year (SQL Server's 1753 minimum, .NET's
        // 0001, or anything else pre-1900) is NOT a real date — coerce to NULL
        // so it never lands in the DB.
        if (v.Year < 1900) return null;
        var year = stored is { Year: > 1900 } s ? s.Year : 1900;
        // 29 Feb in a year that is not a leap year (1900 is not): 28 Feb rather than throw.
        return new DateTime(year, v.Month, Math.Min(v.Day, DateTime.DaysInMonth(year, v.Month)));
    }

    // One active club of the member, for naming them in a duplicate message.
    private const string ClubOfMember = @"(SELECT c.ClubName FROM club_members cm JOIN club_master c ON c.pk_club_id = cm.fk_club_id
          WHERE cm.fk_member_master_profile_id = m.pk_member_master_profile_id AND cm.IsActive = 1 AND IFNULL(cm.isdeleted, 0) = 0
          ORDER BY cm.pk_club_member_id LIMIT 1)";

    // Refuses a mobile, email or Rotary ID that an active profile already holds and names that member and a club of
    // theirs, so the admin knows who it is (build spec 3.12). Shared by add, edit and the Rotary.org import.
    internal static async Task CheckDuplicatesAsync(MySqlConnection connection, string? mobile, string? email, string? rotaryId, int? excludeId = null)
    {
        // Inline SQL — looks at ACTIVE profiles only. Soft-deleted profiles with same mobile/email
        // are handled separately in CreateAsync via FindSoftDeletedMatchAsync (re-activation flow).
        const string notSelf = "AND (@ExcludeId IS NULL OR m.pk_member_master_profile_id <> @ExcludeId)";
        var sql = $@"
            SELECT 'mobile number' AS Field, m.MemberName AS Name, {ClubOfMember} AS Club FROM member_master_profile m
            WHERE m.isdeleted = 0 AND @Mobile <> '' AND m.PrimaryMobileNumber = @Mobile {notSelf}
            UNION ALL
            SELECT 'email ID', m.MemberName, {ClubOfMember} FROM member_master_profile m
            WHERE m.isdeleted = 0 AND @Email <> '' AND m.EmailId = @Email {notSelf}
            UNION ALL
            SELECT 'Rotary ID', m.MemberName, {ClubOfMember} FROM member_master_profile m
            WHERE m.isdeleted = 0 AND @RotaryId <> '' AND m.RotaryId = @RotaryId {notSelf}";

        var hits = (await connection.QueryAsync<(string Field, string? Name, string? Club)>(sql,
            new { Mobile = mobile ?? "", Email = email ?? "", RotaryId = rotaryId ?? "", ExcludeId = excludeId })).ToList();

        if (hits.Count > 0)
            throw new DuplicateMemberException(string.Join("; ", hits.Select(h =>
                $"This {h.Field} already exists (used by {h.Name}{(string.IsNullOrEmpty(h.Club) ? "" : $", {h.Club}")})")));
    }

    // A member has one spouse. Every save re-inserts the whole family list, so a second "Spouse" card
    // became a second spouse row - and the Club Directory and the member profile then
    // each showed a different one. The form stops picking Spouse twice; this is the API-side guard.
    private static void CheckSingleSpouse(IEnumerable<FamilyMemberDto>? family)
    {
        if (family == null) return;
        var spouses = family.Count(f => string.Equals(f.Relation?.Trim(), "Spouse", StringComparison.OrdinalIgnoreCase));
        if (spouses > 1)
            throw new InvalidOperationException("Only one family member can be the Spouse.");

    }

    // The same person (name + relation) sent more than once in one save - the mobile app does this
    // (21 of 24 such saves since 2026-09-08) - is kept ONCE: the last copy, carrying the id of any
    // copy that already exists so it updates in place. The web form blocks this before saving.
    private static List<FamilyMemberDto> MergeDuplicateFamily(List<FamilyMemberDto> family)
    {
        var result = new List<FamilyMemberDto>();
        var index = new Dictionary<(string, string), int>();
        foreach (var f in family)
        {
            if (string.IsNullOrWhiteSpace(f.Name)) { result.Add(f); continue; }
            var key = (f.Name.Trim().ToLowerInvariant(), (f.Relation ?? "").Trim().ToLowerInvariant());
            if (index.TryGetValue(key, out var at))
            {
                if (f.Id <= 0 && result[at].Id > 0) f.Id = result[at].Id;
                result[at] = f;
            }
            else
            {
                index[key] = result.Count;
                result.Add(f);
            }
        }
        return result;
    }

    // Family details are UPDATE-in-place / INSERT-new / soft-delete-removed - never "delete all and
    // re-insert". The old way wrote a fresh copy of the whole list on every save (one member reached
    // 1,075 rows), and while the soft-delete step was broken on the server (until 2026-10-05) every
    // save ADDED the list again, so the same people showed many times.
    // A row is updated only when its id belongs to THIS member and is still active; anything else
    // (id 0 - a new card, or a client that sends no ids) is inserted. Active rows whose id is not in
    // the submitted list were removed on the form, so they are soft-deleted.
    private static async Task UpsertFamilyMembersAsync(MySqlConnection connection, int memberId,
        List<FamilyMemberDto> family, MySqlTransaction transaction)
    {
        var existing = (await connection.QueryAsync<int>(@"
            SELECT pk_member_family_details_id FROM member_family_details
            WHERE fk_member_master_profile_id = @MemberId AND COALESCE(isdeleted, 0) = 0",
            new { MemberId = memberId }, transaction)).ToHashSet();

        var kept = new HashSet<int>();
        foreach (var fm in MergeDuplicateFamily(family))
        {
            fm.FkMemberMasterProfileId = memberId;
            if (fm.Id > 0 && existing.Contains(fm.Id) && kept.Add(fm.Id))
            {
                await connection.ExecuteAsync(@"
                    UPDATE member_family_details
                    SET Name = @Name, Relation = @Relation, BloodGroup = @BloodGroup, fk_country_id = @FkCountryId,
                        PhoneNumber = @PhoneNumber, EmailId = @EmailId, BirthDate = @BirthDate,
                        AnniversaryDate = @AnniversaryDate, PhotoPath = @PhotoPath, modified_date = NOW()
                    WHERE pk_member_family_details_id = @Id AND fk_member_master_profile_id = @MemberId",
                    new
                    {
                        fm.Id, MemberId = memberId, fm.Name, fm.Relation, fm.BloodGroup, FkCountryId = CountryOrNull(fm.FkCountryId),
                        fm.PhoneNumber, fm.EmailId,
                        BirthDate = NormalizeBirthAnnivYear(fm.BirthDate),
                        AnniversaryDate = NormalizeBirthAnnivYear(fm.AnniversaryDate),
                        fm.PhotoPath,
                    }, transaction);
            }
            else
            {
                await InsertFamilyMember(connection, fm, transaction);
            }
        }

        var removed = existing.Where(x => !kept.Contains(x)).ToList();
        if (removed.Count > 0)
            await connection.ExecuteAsync(@"
                UPDATE member_family_details SET isdeleted = 1, modified_date = NOW()
                WHERE pk_member_family_details_id IN @Ids AND fk_member_master_profile_id = @MemberId",
                new { Ids = removed, MemberId = memberId }, transaction);
    }

    // Returns the pk_id of a soft-deleted profile that matches by mobile, email, or rotaryId — if any.
    // Used to re-activate previously deleted members instead of failing on the UNIQUE constraint.
    private async Task<int?> FindSoftDeletedMatchAsync(MySqlConnection connection, string? mobile, string? email, string? rotaryId)
    {
        if (string.IsNullOrWhiteSpace(mobile) && string.IsNullOrWhiteSpace(email) && string.IsNullOrWhiteSpace(rotaryId))
            return null;

        var sql = @"
            SELECT pk_member_master_profile_id
            FROM member_master_profile
            WHERE isdeleted = 1
              AND ((PrimaryMobileNumber = @Mobile AND @Mobile <> '')
                OR (EmailId = @Email AND @Email <> '')
                OR (RotaryId = @RotaryId AND @RotaryId <> ''))
            ORDER BY pk_member_master_profile_id DESC
            LIMIT 1";

        return await connection.QueryFirstOrDefaultAsync<int?>(sql,
            new { Mobile = mobile ?? "", Email = email ?? "", RotaryId = rotaryId ?? "" });
    }

    // Free `mobile` from any SOFT-DELETED profile (other than excludeId) that still owns it, so a
    // reused number doesn't trip UNIQUE(PrimaryMobileNumber). Moves that deleted row's Primary ->
    // Secondary (only when Secondary is empty, so nothing is lost) and nulls its Primary. ACTIVE
    // rows are never touched — a live duplicate still fails, as it should.
    internal static async Task ReleaseSoftDeletedMobileAsync(MySqlConnection conn, string? mobile, int excludeId, MySqlTransaction? tx = null)
    {
        if (string.IsNullOrWhiteSpace(mobile)) return;
        await conn.ExecuteAsync(@"
            UPDATE member_master_profile
            SET SecondaryMobileNumber = PrimaryMobileNumber,
                PrimaryMobileNumber = NULL,
                modified_date = NOW()
            WHERE PrimaryMobileNumber = @Mobile
              AND isdeleted = 1
              AND pk_member_master_profile_id <> @ExcludeId",
            new { Mobile = mobile.Trim(), ExcludeId = excludeId }, tx);
    }

    // Email twin (user 2026-12-02): EmailId is UNIQUE across ALL rows, deleted ones too, so an email still held by a
    // SOFT-DELETED profile blocked saving it on the member's current profile ("Duplicate entry ... EmailId"). Moves that
    // deleted row's EmailId -> SecondaryEmailId (replacing what is there, user 2026-12-02) and empties its EmailId. ACTIVE
    // rows are never touched.
    internal static async Task ReleaseSoftDeletedEmailAsync(MySqlConnection conn, string? email, int excludeId, MySqlTransaction? tx = null)
    {
        if (string.IsNullOrWhiteSpace(email)) return;
        await conn.ExecuteAsync(@"
            UPDATE member_master_profile
            SET SecondaryEmailId = EmailId,
                EmailId = NULL,
                modified_date = NOW()
            WHERE LOWER(TRIM(EmailId)) = LOWER(TRIM(@Email))
              AND isdeleted = 1
              AND pk_member_master_profile_id <> @ExcludeId",
            new { Email = email.Trim(), ExcludeId = excludeId }, tx);
    }

    // The rule when a profile is DELETED (user 2026-12-02): its mobile and email move to Secondary and the main ones
    // are emptied, so they can be used again on another profile. Nothing is deleted.
    internal const string FreeContactsOfDeletedSql = @"
            SecondaryMobileNumber = PrimaryMobileNumber,
            PrimaryMobileNumber = NULL,
            SecondaryEmailId = EmailId,
            EmailId = NULL";

    // SEC-IDOR-001/002: what a viewer who is not Super Admin may list. The viewer's clubs are resolved once
    // (ViewerScope), so the member query filters on club_members by club id instead of a per-row subquery.
    // Managed clubs (Admin of the club, Admin of its district, AG) show former members too: the add-member search
    // must find them or admins re-create people. A plain member sees only active members of their own club(s).
    internal const string ViewerScopeSql = @"
              AND m.pk_member_master_profile_id IN (
                    SELECT scm.fk_member_master_profile_id FROM club_members scm
                    WHERE COALESCE(scm.isdeleted, 0) = 0
                      AND (scm.fk_club_id IN @ManagedClubs OR (scm.fk_club_id IN @OwnClubs AND scm.IsActive = 1)))"; // = ViewerScope.SeesClubRow

    /// <summary>Null = no scope (Super Admin); otherwise the member id the list is scoped to (0 matches nobody).</summary>
    internal static int? ListViewer(bool isSuperAdmin, int memberId) => isSuperAdmin ? null : Math.Max(memberId, 0);

    public async Task<PagedResult<MemberListDto>> GetAllAsync(int page, int pageSize, string? search, string? bloodGroup, string? gender, int? viewerMemberId = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Super Admin (viewerMemberId null): no scope clause at all.
        var scopeSql = "";
        List<int> ownClubs = new(), managedClubs = new();
        if (viewerMemberId is int viewer)
        {
            var scope = await ViewerScope.ResolveAsync(connection, viewer);
            if (scope.OwnClubs.Count == 0 && scope.ManagedClubs.Count == 0)
                return new PagedResult<MemberListDto> { Page = page, PageSize = pageSize };
            (ownClubs, managedClubs, scopeSql) = (ViewerScope.InList(scope.OwnClubs), ViewerScope.InList(scope.ManagedClubs), ViewerScopeSql);
        }

        // Hierarchy scope (2026-10-21): a member whose only active club rows sit in an inactive
        // club / district / zone is hidden. Members with no active club row stay visible.
        var hiddenMemberFilter = $@"
              AND NOT (EXISTS (SELECT 1 FROM club_members hcm
                               WHERE hcm.fk_member_master_profile_id = m.pk_member_master_profile_id
                                 AND hcm.IsActive = 1 AND COALESCE(hcm.isdeleted, 0) = 0)
                       AND NOT EXISTS (SELECT 1 FROM club_members hcm2
                               WHERE hcm2.fk_member_master_profile_id = m.pk_member_master_profile_id
                                 AND hcm2.IsActive = 1 AND COALESCE(hcm2.isdeleted, 0) = 0
                                 AND {HierarchyScopeSql.ClubIdLive("hcm2.fk_club_id")}))";

        // Inline count (was sp_member_get_all_count) so the total uses the same filter as the list.
        var totalCount = await connection.ExecuteScalarAsync<int>(@"
            SELECT COUNT(*)
            FROM member_master_profile m
            WHERE m.isdeleted = 0
              AND (@Search IS NULL
                   OR m.MemberName LIKE CONCAT('%', @Search, '%')
                   OR m.EmailId LIKE CONCAT('%', @Search, '%')
                   OR m.PrimaryMobileNumber LIKE CONCAT('%', @Search, '%')
                   OR m.RotaryId LIKE CONCAT('%', @Search, '%'))
              AND (@BloodGroup IS NULL OR m.BloodGroup = @BloodGroup)
              AND (@Gender IS NULL OR m.Gender = @Gender)" + scopeSql + hiddenMemberFilter,
            new { Search = string.IsNullOrWhiteSpace(search) ? null : search, BloodGroup = string.IsNullOrWhiteSpace(bloodGroup) ? null : bloodGroup, Gender = string.IsNullOrWhiteSpace(gender) ? null : gender, OwnClubs = ownClubs, ManagedClubs = managedClubs });

        var offset = (page - 1) * pageSize;

        // Inline SQL — sp_member_get_all_paginated cannot be recreated by current DB user (SYSTEM_USER privilege).
        // Designation now sourced from club_members via JOIN (Step 11B 2026-06-18).
        var items = (await connection.QueryAsync<MemberListDto>(@"
            SELECT
                m.pk_member_master_profile_id AS Id,
                m.MemberName,
                CASE
                    WHEN m.ProfilePhotoPath IS NULL OR m.ProfilePhotoPath = '' THEN NULL
                    WHEN m.ProfilePhotoPath LIKE '/Documents/directory/%' THEN m.ProfilePhotoPath
                    ELSE CONCAT('/Documents/directory/', SUBSTRING_INDEX(m.ProfilePhotoPath, '/', -1))
                END AS ProfilePhotoPath,
                m.EmailId,
                m.PrimaryMobileNumber,
                pc.PhoneCode AS PrimaryCountryPhoneCode,
                m.BloodGroup,
                m.Gender,
                m.RotaryId,
                ba.BusinessName,
                cmd.Designation,
                ra.City AS ResCity,
                ra.State AS ResState
            FROM member_master_profile m
            LEFT JOIN country_master pc ON pc.pk_country_id = m.fk_primary_country_id
            -- One card per member (upstream 2026-11-02): the newest Business and the newest home row only,
            -- however many address rows the member has.
            LEFT JOIN member_address_details ba
                ON ba.pk_member_address_details_id = (
                    SELECT MAX(x.pk_member_address_details_id) FROM member_address_details x
                    WHERE x.fk_member_master_profile_id = m.pk_member_master_profile_id
                      AND x.AddressType = 'Business' AND x.isdeleted = 0)
            LEFT JOIN member_address_details ra
                ON ra.pk_member_address_details_id = (
                    SELECT MAX(x.pk_member_address_details_id) FROM member_address_details x
                    WHERE x.fk_member_master_profile_id = m.pk_member_master_profile_id
                      AND x.AddressType IN ('Residential','Residence') AND x.isdeleted = 0)
            LEFT JOIN (
                SELECT fk_member_master_profile_id,
                       MAX(Designation) AS Designation
                FROM club_members
                WHERE COALESCE(isdeleted, 0) = 0
                GROUP BY fk_member_master_profile_id
            ) cmd ON cmd.fk_member_master_profile_id = m.pk_member_master_profile_id
            WHERE m.isdeleted = 0
              AND (@Search IS NULL
                   OR m.MemberName LIKE CONCAT('%', @Search, '%')
                   OR m.EmailId LIKE CONCAT('%', @Search, '%')
                   OR m.PrimaryMobileNumber LIKE CONCAT('%', @Search, '%')
                   OR m.RotaryId LIKE CONCAT('%', @Search, '%'))
              AND (@BloodGroup IS NULL OR m.BloodGroup = @BloodGroup)
              AND (@Gender IS NULL OR m.Gender = @Gender)" + scopeSql + hiddenMemberFilter + @"
            ORDER BY m.pk_member_master_profile_id DESC
            LIMIT @PageSize OFFSET @Offset",
            new {
                OwnClubs = ownClubs, ManagedClubs = managedClubs,
                Search = string.IsNullOrWhiteSpace(search) ? null : search,
                BloodGroup = string.IsNullOrWhiteSpace(bloodGroup) ? null : bloodGroup,
                Gender = string.IsNullOrWhiteSpace(gender) ? null : gender,
                PageSize = pageSize,
                Offset = offset
            })).ToList();

        return new PagedResult<MemberListDto>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        };
    }

    public async Task<MemberDetailDto?> GetByIdAsync(int id, int? clubId = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Hierarchy scope (2026-10-21): opened in a club's context and that club (or its
        // district / zone) is inactive -> not found. No-club calls (existence checks before
        // update / delete) stay unfiltered so writes by id keep working.
        if (clubId.HasValue && clubId.Value > 0)
        {
            var clubLive = await connection.ExecuteScalarAsync<int>(
                $"SELECT CASE WHEN {HierarchyScopeSql.ClubIdLive("@ClubId")} THEN 1 ELSE 0 END",
                new { ClubId = clubId.Value });
            if (clubLive == 0) return null;
        }

        // Inline SQL instead of sp_member_get_by_id so we can wrap FamilyPhotoPath in a CASE/CONCAT
        // that emits a /Documents/directory/<filename> URL (rewritten via Media:RedirectBaseUrl
        // to example.org when the API can't serve the file locally). SP can't be modified —
        // owned by a higher-privilege MySQL user.
        var member = await connection.QueryFirstOrDefaultAsync<MemberDetailDto>(@"
            SELECT
                m.pk_member_master_profile_id AS Id,
                m.MemberName,
                CASE
                    WHEN m.ProfilePhotoPath IS NULL OR m.ProfilePhotoPath = '' THEN NULL
                    WHEN m.ProfilePhotoPath LIKE '/Documents/directory/%' THEN m.ProfilePhotoPath
                    ELSE CONCAT('/Documents/directory/', SUBSTRING_INDEX(m.ProfilePhotoPath, '/', -1))
                END AS ProfilePhotoPath,
                m.fk_primary_country_id AS FkPrimaryCountryId,
                pc.CountryName AS PrimaryCountry,
                pc.PhoneCode AS PrimaryCountryPhoneCode,
                m.PrimaryMobileNumber,
                m.EmailId,
                m.BirthDate,
                m.AnniversaryDate,
                m.BloodGroup,
                m.fk_tshirt_size_id AS TshirtSizeId,
                (SELECT ts.SizeName FROM event_tshirt_sizes ts WHERE ts.pk_id = m.fk_tshirt_size_id) AS TshirtSize,
                m.fk_secondary_country_id AS FkSecondaryCountryId,
                sc.CountryName AS SecondaryCountry,
                sc.PhoneCode AS SecondaryCountryPhoneCode,
                m.SecondaryMobileNumber,
                m.IsPersonalDetailsVisible,
                m.Gender,
                m.PrimaryLanguage,
                m.IsYouth,
                m.MemberIntroduction,
                m.Facebook,
                m.Instagram,
                m.LinkedIn,
                m.Twitter,
                m.Youtube,
                m.Website,
                m.RotaryId,
                m.DonorRecognition,
                CASE
                    WHEN m.FamilyPhotoPath IS NULL OR m.FamilyPhotoPath = '' THEN NULL
                    WHEN m.FamilyPhotoPath LIKE '/Documents/directory/%' THEN m.FamilyPhotoPath
                    ELSE CONCAT('/Documents/directory/', SUBSTRING_INDEX(m.FamilyPhotoPath, '/', -1))
                END AS FamilyPhotoPath,
                m.IsFamilyDetailsVisible,
                m.created_by AS CreatedBy,
                m.created_date AS CreatedDate,
                m.modified_by AS ModifiedBy,
                m.modified_date AS ModifiedDate
            FROM member_master_profile m
            LEFT JOIN country_master pc ON pc.pk_country_id = m.fk_primary_country_id
            LEFT JOIN country_master sc ON sc.pk_country_id = m.fk_secondary_country_id
            WHERE m.pk_member_master_profile_id = @Id
              AND m.isdeleted = 0",
            new { Id = id });

        if (member == null) return null;

        // Inline SQL — sp_member_address_get_by_member_id cannot be recreated by current DB user (SYSTEM_USER privilege).
        var addresses = (await connection.QueryAsync<MemberAddressDto>(@"
            SELECT
                a.pk_member_address_details_id AS Id,
                a.fk_member_master_profile_id AS FkMemberMasterProfileId,
                a.AddressType,
                a.fk_country_id AS FkCountryId,
                c.CountryName AS Country,
                c.PhoneCode AS CountryPhoneCode,
                a.PhoneNumber,
                a.Address,
                a.State,
                a.City,
                a.PinCode,
                a.BusinessName,
                a.BusinessEmailId,
                a.Keywords
            FROM member_address_details a
            LEFT JOIN country_master c ON c.pk_country_id = a.fk_country_id
            WHERE a.fk_member_master_profile_id = @Id
              AND a.isdeleted = 0",
            new { Id = id })).ToList();
        member.Addresses = addresses;

        // Designation + ClassificationProfession now live ONLY on club_members (Step 11B 2026-06-18).
        // Member-level — same value across all active memberships, so MAX() picks the populated one.
        var clubDesig = await connection.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT MAX(Designation) AS Designation,
                   MAX(ClassificationProfession) AS ClassificationProfession
            FROM club_members
            WHERE fk_member_master_profile_id = @Id
              AND COALESCE(isdeleted, 0) = 0",
            new { Id = id });
        if (clubDesig != null)
        {
            member.Designation = clubDesig.Designation;
            member.ClassificationProfession = clubDesig.ClassificationProfession;
        }

        // Inline SQL instead of sp_member_family_get_by_member_id so family-member PhotoPath gets
        // the /Documents/FaimilyMembersPhoto/ URL prefix (intentional legacy typo "Faimily").
        var familyMembers = (await connection.QueryAsync<FamilyMemberDto>(@"
            SELECT
                f.pk_member_family_details_id AS Id,
                f.fk_member_master_profile_id AS FkMemberMasterProfileId,
                f.Name,
                f.Relation,
                f.BloodGroup,
                f.fk_country_id AS FkCountryId,
                c.CountryName AS Country,
                c.PhoneCode AS CountryPhoneCode,
                f.PhoneNumber,
                f.EmailId,
                f.BirthDate,
                f.AnniversaryDate,
                CASE
                    WHEN f.PhotoPath IS NULL OR f.PhotoPath = '' THEN NULL
                    WHEN f.PhotoPath LIKE '/%' THEN f.PhotoPath
                    ELSE CONCAT('/Documents/FaimilyMembersPhoto/', SUBSTRING_INDEX(f.PhotoPath, '/', -1))
                END AS PhotoPath
            FROM member_family_details f
            LEFT JOIN country_master c ON c.pk_country_id = f.fk_country_id
            WHERE f.fk_member_master_profile_id = @MemberId
              AND f.isdeleted = 0",
            new { MemberId = id })).ToList();
        member.FamilyMembers = familyMembers;

        // Active club membership for edit-form prefill. A member can hold multiple active
        // club_members rows (each a different club), and the join date is per-club. When the
        // edit form is opened in a club's context (clubId passed), use THAT club's JoinedDate.
        // Fallback (no clubId): pick a row that actually has a date — `(JoinedDate IS NULL)`
        // pushes null-date rows last, since MySQL otherwise sorts NULLs first on "JoinedDate ASC"
        // and would blank the form even when another club row has the real date.
        var clubMembership = await connection.QueryFirstOrDefaultAsync<(int clubId, DateTime? joinedDate)>(@"
            SELECT fk_club_id AS clubId, JoinedDate AS joinedDate
            FROM club_members
            WHERE fk_member_master_profile_id = @Id AND isdeleted = 0
              AND (@ClubId IS NULL OR fk_club_id = @ClubId)
            ORDER BY (JoinedDate IS NULL), JoinedDate ASC, pk_club_member_id ASC
            LIMIT 1",
            new { Id = id, ClubId = clubId });
        if (clubMembership.clubId > 0)
        {
            member.ClubId = clubMembership.clubId;
            member.JoinedDate = clubMembership.joinedDate;
        }

        return member;
    }

    public async Task<int> CreateAsync(CreateMemberDto dto, bool welcomeEmail = true)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // 1. Block if duplicate on an ACTIVE profile (data integrity)
        await CheckDuplicatesAsync(connection, dto.PrimaryMobileNumber, dto.EmailId, dto.RotaryId);
        CheckSingleSpouse(dto.FamilyMembers);

        // 2. If a SOFT-DELETED profile matches, re-activate it instead of inserting new.
        //    This handles the "delete then re-add" workflow without hitting UNIQUE-constraint errors
        //    on PrimaryMobileNumber / EmailId / RotaryId.
        var softDeletedId = await FindSoftDeletedMatchAsync(connection, dto.PrimaryMobileNumber, dto.EmailId, dto.RotaryId);
        if (softDeletedId.HasValue)
        {
            using var reactivateTx = await connection.BeginTransactionAsync();
            try
            {
                // A DIFFERENT soft-deleted row may still hold this mobile (matched here by email/rotaryId).
                // Release it so the re-activation UPDATE doesn't hit UNIQUE(PrimaryMobileNumber).
                await ReleaseSoftDeletedMobileAsync(connection, dto.PrimaryMobileNumber, excludeId: softDeletedId.Value, reactivateTx);
                await ReleaseSoftDeletedEmailAsync(connection, dto.EmailId, excludeId: softDeletedId.Value, reactivateTx);
                var stored = await StoredDatesAsync(connection, reactivateTx, softDeletedId.Value);

                await connection.ExecuteAsync(@"
                    UPDATE member_master_profile SET
                        MemberName = @MemberName,
                        ProfilePhotoPath = @ProfilePhotoPath,
                        fk_primary_country_id = @FkPrimaryCountryId,
                        PrimaryMobileNumber = @PrimaryMobileNumber,
                        EmailId = @EmailId,
                        BirthDate = @BirthDate,
                        AnniversaryDate = @AnniversaryDate,
                        BloodGroup = @BloodGroup,
                        fk_tshirt_size_id = CASE WHEN @TshirtSizeId IS NULL THEN fk_tshirt_size_id WHEN @TshirtSizeId <= 0 THEN NULL WHEN EXISTS (SELECT 1 FROM event_tshirt_sizes ts WHERE ts.pk_id = @TshirtSizeId AND ts.SizeName IN ('XS','S','M','L','XL','XXL','XXXL')) THEN @TshirtSizeId ELSE fk_tshirt_size_id END,
                        fk_secondary_country_id = @FkSecondaryCountryId,
                        SecondaryMobileNumber = @SecondaryMobileNumber,
                        IsPersonalDetailsVisible = @IsPersonalDetailsVisible,
                        Gender = @Gender,
                        PrimaryLanguage = @PrimaryLanguage,
                        IsYouth = @IsYouth,
                        MemberIntroduction = @MemberIntroduction,
                        Facebook = @Facebook,
                        Instagram = @Instagram,
                        LinkedIn = @LinkedIn,
                        Twitter = @Twitter,
                        Youtube = @Youtube,
                        Website = @Website,
                        RotaryId = @RotaryId,
                        DonorRecognition = @DonorRecognition,
                        FamilyPhotoPath = @FamilyPhotoPath,
                        IsFamilyDetailsVisible = @IsFamilyDetailsVisible,
                        isdeleted = 0,
                        deleted_by = NULL,
                        deleted_date = NULL,
                        modified_date = NOW()
                    WHERE pk_member_master_profile_id = @Id",
                    new
                    {
                        Id = softDeletedId.Value,
                        dto.MemberName,
                        dto.ProfilePhotoPath,
                        FkPrimaryCountryId = CountryOrNull(dto.FkPrimaryCountryId),
                        dto.PrimaryMobileNumber,
                        dto.EmailId,
                        BirthDate = NormalizeBirthAnnivYear(dto.BirthDate, stored.Birth),
                        AnniversaryDate = NormalizeBirthAnnivYear(dto.AnniversaryDate, stored.Anniversary),
                        dto.BloodGroup, dto.TshirtSizeId,
                        FkSecondaryCountryId = CountryOrNull(dto.FkSecondaryCountryId),
                        dto.SecondaryMobileNumber,
                        dto.IsPersonalDetailsVisible,
                        dto.Gender,
                        dto.PrimaryLanguage,
                        dto.IsYouth,
                        dto.MemberIntroduction,
                        dto.Facebook,
                        dto.Instagram,
                        dto.LinkedIn,
                        dto.Twitter,
                        dto.Youtube,
                        dto.Website,
                        dto.RotaryId,
                        dto.DonorRecognition,
                        dto.FamilyPhotoPath,
                        dto.IsFamilyDetailsVisible,
                    }, reactivateTx);

                // Ensure default Member role is active.
                // Order matters: check active first → re-activate soft-deleted second → insert fresh last.
                // Without this, calling AssignDefaultMemberRoleAsync after re-activating produces duplicate
                // active Member rows (shows up as "Member, Member" in search results).
                var hasActiveMemberRole = await connection.ExecuteScalarAsync<int>(@"
                    SELECT COUNT(*) FROM member_roles
                    WHERE fk_member_master_profile_id = @MemberId AND fk_role_id = 1 AND isdeleted = 0",
                    new { MemberId = softDeletedId.Value }, reactivateTx);

                if (hasActiveMemberRole == 0)
                {
                    var reactivatedCount = await connection.ExecuteAsync(@"
                        UPDATE member_roles
                        SET isdeleted = 0, IsActive = 1, RevokedDate = NULL, RevokedBy = NULL, modified_date = NOW()
                        WHERE fk_member_master_profile_id = @MemberId AND fk_role_id = 1 AND isdeleted = 1",
                        new { MemberId = softDeletedId.Value }, reactivateTx);

                    if (reactivatedCount == 0)
                    {
                        // No Member role exists at all — assign fresh
                        await _roleService.AssignDefaultMemberRoleAsync(softDeletedId.Value, connection, reactivateTx);
                    }
                }

                if (dto.ClubId.HasValue && dto.ClubId.Value > 0)
                {
                    // Re-add to the chosen club using the soft-delete-aware logic (re-activates if row exists)
                    var existingCm = await connection.QueryFirstOrDefaultAsync<(int pk_id, int isdeleted)>(@"
                        SELECT pk_club_member_id AS pk_id, isdeleted
                        FROM club_members
                        WHERE fk_club_id = @ClubId AND fk_member_master_profile_id = @MemberId
                        ORDER BY pk_club_member_id DESC LIMIT 1",
                        new { ClubId = dto.ClubId.Value, MemberId = softDeletedId.Value }, reactivateTx);

                    var joinedDate = dto.JoinedDate ?? DateTime.UtcNow.Date;
                    if (existingCm.pk_id == 0)
                    {
                        await connection.ExecuteAsync(@"
                            INSERT INTO club_members (fk_club_id, fk_member_master_profile_id, JoinedDate, IsActive, created_by, created_date, isdeleted)
                            VALUES (@ClubId, @MemberId, @JoinedDate, 1, 0, NOW(), 0)",
                            new { ClubId = dto.ClubId.Value, MemberId = softDeletedId.Value, JoinedDate = joinedDate }, reactivateTx);
                    }
                    else if (existingCm.isdeleted == 1)
                    {
                        await connection.ExecuteAsync(@"
                            UPDATE club_members
                            SET isdeleted = 0, IsActive = 1, JoinedDate = @JoinedDate,
                                TerminationDate = NULL, TerminationReason = NULL,
                                deleted_by = NULL, deleted_date = NULL, modified_date = NOW()
                            WHERE pk_club_member_id = @Id",
                            new { Id = existingCm.pk_id, JoinedDate = joinedDate }, reactivateTx);
                    }
                    // else: already active in this club — no-op

                    // As for a new member below: these three were lost when a removed member was added again.
                    await connection.ExecuteAsync(@"
                        UPDATE club_members SET IsHonoraryMember = @IsHon, modified_date = NOW()
                        WHERE fk_club_id = @ClubId AND fk_member_master_profile_id = @MemberId AND COALESCE(isdeleted, 0) = 0",
                        new { ClubId = dto.ClubId.Value, MemberId = softDeletedId.Value, IsHon = dto.IsHonoraryMember ? 1 : 0 }, reactivateTx);
                }
                await UpdateMemberDesignationAcrossClubsAsync(connection, softDeletedId.Value, dto.Designation, dto.ClassificationProfession, reactivateTx);

                await reactivateTx.CommitAsync();
                _logger.LogInformation("Re-activated soft-deleted member profile {MemberId} on create", softDeletedId.Value);

                // Refresh District Awards "Member Addition" counts for the club.
                if (dto.ClubId.HasValue && dto.ClubId.Value > 0)
                    _citationRecalc.TriggerForClub(dto.ClubId.Value);

                // Send welcome email (fire-and-forget) for re-activated members too — they're rejoining a club
                if (welcomeEmail && !string.IsNullOrWhiteSpace(dto.EmailId) && dto.ClubId.HasValue && dto.ClubId.Value > 0)
                {
                    var clubId = dto.ClubId.Value;
                    var memberId = softDeletedId.Value;
                    var emailToSend = dto.EmailId!;
                    var memberNameToSend = dto.MemberName ?? "Member";
                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            using var conn2 = CreateConnection();
                            var clubName = await conn2.ExecuteScalarAsync<string>(
                                "SELECT ClubName FROM club_master WHERE pk_club_id=@Id AND isdeleted=0", new { Id = clubId }) ?? "Rotary Club";

                            var ctx = await conn2.QueryFirstOrDefaultAsync<dynamic>(@"
                                SELECT d.DistrictNumber AS districtNumber, z.ZoneName AS zoneName
                                FROM club_master c
                                LEFT JOIN district_master d ON d.pk_district_id = c.fk_district_id
                                LEFT JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                                WHERE c.pk_club_id = @Id", new { Id = clubId });

                            var ccRows = await conn2.QueryAsync<string>(@"
                                SELECT DISTINCT m.EmailId
                                FROM board_of_directors bod
                                JOIN rotary_year_master y ON y.pk_year_id = bod.fk_year_id AND y.IsCurrent = 1
                                JOIN member_master_profile m ON m.pk_member_master_profile_id = bod.fk_member_master_profile_id
                                WHERE bod.fk_club_id = @ClubId AND bod.fk_designation_id IN (1, 4) AND bod.isdeleted = 0
                                  AND m.EmailId IS NOT NULL AND m.EmailId <> ''",
                                new { ClubId = clubId });

                            await _emailService.SendNewMemberWelcomeEmailAsync(
                                emailToSend,
                                memberNameToSend,
                                clubName,
                                (string?)ctx?.districtNumber,
                                (string?)ctx?.zoneName,
                                ccRows.Distinct(StringComparer.OrdinalIgnoreCase).ToList());
                        }
                        catch (Exception ex) { _logger.LogError(ex, "Failed to send welcome email for re-activated member {Id}", memberId); }
                    });
                }

                return softDeletedId.Value;
            }
            catch
            {
                try { await reactivateTx.RollbackAsync(); } catch { }
                throw;
            }
        }

        // 3. No matches → INSERT new (existing flow)
        using var transaction = await connection.BeginTransactionAsync();

        try
        {
            // Free the number from any soft-deleted row so the INSERT doesn't hit UNIQUE(PrimaryMobileNumber).
            await ReleaseSoftDeletedMobileAsync(connection, dto.PrimaryMobileNumber, excludeId: 0, transaction);
            await ReleaseSoftDeletedEmailAsync(connection, dto.EmailId, excludeId: 0, transaction);

            // Inline SQL — sp_member_create cannot be recreated (SYSTEM_USER privilege)
            // and member_master_profile.IsHonoraryMember was dropped 2026-06-26 (moved
            // to club_members.IsHonoraryMember for per-club scope). New members default
            // to non-honorary in every club; SuperAdmin toggles per-club later.
            var memberId = await connection.ExecuteScalarAsync<int>(@"
                INSERT INTO member_master_profile (
                    MemberName, ProfilePhotoPath, fk_primary_country_id, PrimaryMobileNumber,
                    EmailId, BirthDate, AnniversaryDate, BloodGroup, fk_tshirt_size_id,
                    fk_secondary_country_id, SecondaryMobileNumber,
                    IsPersonalDetailsVisible, Gender, PrimaryLanguage,
                    IsYouth, MemberIntroduction,
                    Facebook, Instagram, LinkedIn, Twitter, Youtube, Website,
                    RotaryId, DonorRecognition, FamilyPhotoPath, IsFamilyDetailsVisible,
                    created_by, created_date, isdeleted, ShowPhoneInAllClubs, ShowEmailInAllClubs
                ) VALUES (
                    @MemberName, @ProfilePhotoPath, @FkPrimaryCountryId, @PrimaryMobileNumber,
                    @EmailId, @BirthDate, @AnniversaryDate, @BloodGroup,
                    (SELECT ts.pk_id FROM event_tshirt_sizes ts WHERE ts.pk_id = @TshirtSizeId AND ts.SizeName IN ('XS','S','M','L','XL','XXL','XXXL')),
                    @FkSecondaryCountryId, @SecondaryMobileNumber,
                    @IsPersonalDetailsVisible, @Gender, @PrimaryLanguage,
                    @IsYouth, @MemberIntroduction,
                    @Facebook, @Instagram, @LinkedIn, @Twitter, @Youtube, @Website,
                    @RotaryId, @DonorRecognition, @FamilyPhotoPath, @IsFamilyDetailsVisible,
                    0, NOW(), 0, 0, 0
                );
                SELECT LAST_INSERT_ID();",
                new {
                    dto.MemberName, dto.ProfilePhotoPath, FkPrimaryCountryId = CountryOrNull(dto.FkPrimaryCountryId), dto.PrimaryMobileNumber,
                    dto.EmailId,
                    BirthDate       = NormalizeBirthAnnivYear(dto.BirthDate),
                    AnniversaryDate = NormalizeBirthAnnivYear(dto.AnniversaryDate),
                    dto.BloodGroup, dto.TshirtSizeId,
                    FkSecondaryCountryId = CountryOrNull(dto.FkSecondaryCountryId), dto.SecondaryMobileNumber,
                    IsPersonalDetailsVisible = dto.IsPersonalDetailsVisible ? 1 : 0,
                    dto.Gender, dto.PrimaryLanguage,
                    IsYouth = dto.IsYouth ? 1 : 0,
                    dto.MemberIntroduction,
                    dto.Facebook, dto.Instagram, dto.LinkedIn, dto.Twitter, dto.Youtube, dto.Website,
                    dto.RotaryId, dto.DonorRecognition, dto.FamilyPhotoPath,
                    IsFamilyDetailsVisible = dto.IsFamilyDetailsVisible ? 1 : 0,
                }, transaction);

            if (dto.Addresses != null)
            {
                foreach (var addr in OneAddressPerType(dto.Addresses))
                {
                    addr.FkMemberMasterProfileId = memberId;
                    await InsertAddress(connection, addr, transaction);
                }
            }

            if (dto.FamilyMembers != null)
            {
                foreach (var fm in MergeDuplicateFamily(dto.FamilyMembers))
                {
                    fm.FkMemberMasterProfileId = memberId;
                    await InsertFamilyMember(connection, fm, transaction);
                }
            }

            await _roleService.AssignDefaultMemberRoleAsync(memberId, connection, transaction);

            if (dto.ClubId.HasValue && dto.ClubId.Value > 0)
            {
                await connection.ExecuteAsync(
                    "sp_club_add_member",
                    new { p_ClubId = dto.ClubId.Value, p_MemberId = memberId, p_JoinedDate = dto.JoinedDate ?? DateTime.UtcNow.Date, p_CreatedBy = 0 },
                    transaction, commandType: CommandType.StoredProcedure);

                // Stamp the per-club honorary flag on the just-created club_members row.
                // sp_club_add_member can't be updated (SYSTEM_USER), so do it as a
                // follow-up UPDATE on the same (clubId, memberId) pair. Default is 0
                // so omitting this UPDATE leaves the row at "regular" — but we run
                // it unconditionally so re-activations of soft-deleted memberships
                // also pick up the value (sp may have flipped isdeleted back).
                await connection.ExecuteAsync(@"
                    UPDATE club_members
                    SET IsHonoraryMember = @IsHon, modified_date = NOW()
                    WHERE fk_club_id = @ClubId
                      AND fk_member_master_profile_id = @MemberId
                      AND COALESCE(isdeleted, 0) = 0",
                    new { ClubId = dto.ClubId.Value, MemberId = memberId, IsHon = dto.IsHonoraryMember ? 1 : 0 },
                    transaction);
            }

            await UpdateMemberDesignationAcrossClubsAsync(connection, memberId, dto.Designation, dto.ClassificationProfession, transaction);

            await transaction.CommitAsync();

            // Send welcome email (fire-and-forget) if member has email and was added to a club
            if (welcomeEmail && !string.IsNullOrWhiteSpace(dto.EmailId) && dto.ClubId.HasValue && dto.ClubId.Value > 0)
            {
                var clubId = dto.ClubId.Value;
                _ = Task.Run(async () =>
                {
                    try
                    {
                        using var conn2 = CreateConnection();
                        var clubName = await conn2.ExecuteScalarAsync<string>(
                            "SELECT ClubName FROM club_master WHERE pk_club_id=@Id AND isdeleted=0", new { Id = clubId }) ?? "Rotary Club";

                        // District + Zone for the welcome email context line
                        var ctx = await conn2.QueryFirstOrDefaultAsync<dynamic>(@"
                            SELECT d.DistrictNumber AS districtNumber, z.ZoneName AS zoneName
                            FROM club_master c
                            LEFT JOIN district_master d ON d.pk_district_id = c.fk_district_id
                            LEFT JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                            WHERE c.pk_club_id = @Id", new { Id = clubId });

                        // CC list: current-year Club President (designation=1) + Secretary (designation=4) only
                        var ccRows = await conn2.QueryAsync<string>(@"
                            SELECT DISTINCT m.EmailId
                            FROM board_of_directors bod
                            JOIN rotary_year_master y ON y.pk_year_id = bod.fk_year_id AND y.IsCurrent = 1
                            JOIN member_master_profile m ON m.pk_member_master_profile_id = bod.fk_member_master_profile_id
                            WHERE bod.fk_club_id = @ClubId AND bod.fk_designation_id IN (1, 4) AND bod.isdeleted = 0
                              AND m.EmailId IS NOT NULL AND m.EmailId <> ''",
                            new { ClubId = clubId });

                        await _emailService.SendNewMemberWelcomeEmailAsync(
                            dto.EmailId!,
                            dto.MemberName ?? "Member",
                            clubName,
                            (string?)ctx?.districtNumber,
                            (string?)ctx?.zoneName,
                            ccRows.Distinct(StringComparer.OrdinalIgnoreCase).ToList());
                    }
                    catch (Exception ex) { _logger.LogError(ex, "Failed to send welcome email for member {Id}", memberId); }
                });
            }

            // Refresh District Awards "Member Addition" counts for the club.
            if (dto.ClubId.HasValue && dto.ClubId.Value > 0)
                _citationRecalc.TriggerForClub(dto.ClubId.Value);

            return memberId;
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    public async Task UpdateAsync(int id, UpdateMemberDto dto)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Check duplicates before starting transaction (avoids transaction-command mismatch)
        await CheckDuplicatesAsync(connection, dto.PrimaryMobileNumber, dto.EmailId, dto.RotaryId, excludeId: id);
        CheckSingleSpouse(dto.FamilyMembers);

        using var transaction = await connection.BeginTransactionAsync();

        try
        {
            // Free the number from any soft-deleted row so reusing it doesn't hit UNIQUE(PrimaryMobileNumber).
            await ReleaseSoftDeletedMobileAsync(connection, dto.PrimaryMobileNumber, excludeId: id, transaction);
            await ReleaseSoftDeletedEmailAsync(connection, dto.EmailId, excludeId: id, transaction);
            var stored = await StoredDatesAsync(connection, transaction, id);

            // Inline SQL — sp_member_update can't be recreated (SYSTEM_USER privilege)
            // and IsHonoraryMember was dropped from this table 2026-06-26 (moved to
            // club_members for per-club scope). UI manages honorary per-club elsewhere.
            await connection.ExecuteAsync(@"
                UPDATE member_master_profile SET
                    MemberName = @MemberName,
                    ProfilePhotoPath = @ProfilePhotoPath,
                    fk_primary_country_id = @FkPrimaryCountryId,
                    PrimaryMobileNumber = @PrimaryMobileNumber,
                    EmailId = @EmailId,
                    BirthDate = @BirthDate,
                    AnniversaryDate = @AnniversaryDate,
                    BloodGroup = IF(@BloodGroupOn, @BloodGroup, BloodGroup),
                    fk_tshirt_size_id = CASE WHEN @TshirtSizeId IS NULL THEN fk_tshirt_size_id WHEN @TshirtSizeId <= 0 THEN NULL WHEN EXISTS (SELECT 1 FROM event_tshirt_sizes ts WHERE ts.pk_id = @TshirtSizeId AND ts.SizeName IN ('XS','S','M','L','XL','XXL','XXXL')) THEN @TshirtSizeId ELSE fk_tshirt_size_id END,
                    fk_secondary_country_id = @FkSecondaryCountryId,
                    SecondaryMobileNumber = @SecondaryMobileNumber,
                    IsPersonalDetailsVisible = @IsPersonalDetailsVisible,
                    Gender = @Gender,
                    PrimaryLanguage = @PrimaryLanguage,
                    IsYouth = @IsYouth,
                    MemberIntroduction = @MemberIntroduction,
                    Facebook = @Facebook,
                    Instagram = @Instagram,
                    LinkedIn = @LinkedIn,
                    Twitter = @Twitter,
                    Youtube = @Youtube,
                    Website = @Website,
                    RotaryId = @RotaryId,
                    DonorRecognition = @DonorRecognition,
                    FamilyPhotoPath = IF(@FamilyOn, @FamilyPhotoPath, FamilyPhotoPath),
                    IsFamilyDetailsVisible = @IsFamilyDetailsVisible,
                    modified_by = 0,
                    modified_date = NOW()
                WHERE pk_member_master_profile_id = @Id AND isdeleted = 0",
                new {
                    Id = id,
                    dto.MemberName, dto.ProfilePhotoPath, FkPrimaryCountryId = CountryOrNull(dto.FkPrimaryCountryId), dto.PrimaryMobileNumber,
                    dto.EmailId,
                    BirthDate       = NormalizeBirthAnnivYear(dto.BirthDate, stored.Birth),
                    AnniversaryDate = NormalizeBirthAnnivYear(dto.AnniversaryDate, stored.Anniversary),
                    // Switched-off fields reach the form empty (MemberDataGuard): keep what is stored.
                    BloodGroupOn = Brand.Feature("member.bloodGroup"), FamilyOn = Brand.Feature("member.familyDetails"),
                    dto.BloodGroup, dto.TshirtSizeId,
                    FkSecondaryCountryId = CountryOrNull(dto.FkSecondaryCountryId), dto.SecondaryMobileNumber,
                    IsPersonalDetailsVisible = dto.IsPersonalDetailsVisible ? 1 : 0,
                    dto.Gender, dto.PrimaryLanguage,
                    IsYouth = dto.IsYouth ? 1 : 0,
                    dto.MemberIntroduction,
                    dto.Facebook, dto.Instagram, dto.LinkedIn, dto.Twitter, dto.Youtube, dto.Website,
                    dto.RotaryId, dto.DonorRecognition, dto.FamilyPhotoPath,
                    IsFamilyDetailsVisible = dto.IsFamilyDetailsVisible ? 1 : 0,
                }, transaction);

            if (dto.Addresses != null)
            {
                await connection.ExecuteAsync(
                    "sp_member_address_soft_delete_by_member",
                    new { p_MemberId = id }, transaction, commandType: CommandType.StoredProcedure);

                foreach (var addr in OneAddressPerType(dto.Addresses))
                {
                    addr.FkMemberMasterProfileId = id;
                    await InsertAddress(connection, addr, transaction);
                }
            }

            // With the switch off the form got an empty family list (MemberDataGuard): saving it back must not clear the real one.
            if (dto.FamilyMembers != null && Brand.Feature("member.familyDetails"))
                await UpsertFamilyMembersAsync(connection, id, dto.FamilyMembers, transaction);

            if (dto.ClubId.HasValue && dto.ClubId.Value > 0 && dto.JoinedDate.HasValue)
            {
                await connection.ExecuteAsync(@"
                    UPDATE club_members
                    SET JoinedDate = @JoinedDate, modified_date = NOW()
                    WHERE fk_club_id = @ClubId AND fk_member_master_profile_id = @MemberId
                      AND isdeleted = 0",
                    new { ClubId = dto.ClubId.Value, MemberId = id, JoinedDate = dto.JoinedDate.Value },
                    transaction);
            }

            await UpdateMemberDesignationAcrossClubsAsync(connection, id, dto.Designation, dto.ClassificationProfession, transaction);

            await transaction.CommitAsync();
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    public async Task DeleteAsync(int id)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        await connection.ExecuteAsync(
            "sp_member_soft_delete",
            new { p_Id = id },
            commandType: CommandType.StoredProcedure);
        // Its mobile + email move to Secondary (user 2026-12-02).
        await connection.ExecuteAsync("UPDATE member_master_profile SET " + FreeContactsOfDeletedSql
            + ", modified_date = NOW() WHERE pk_member_master_profile_id = @Id AND isdeleted = 1", new { Id = id });

        // A deleted profile can't be a Club President / Secretary in the DC auto-groups (every year).
        // Manual DC groups are untouched.
        await connection.ExecuteAsync(@"
            UPDATE district_committee_group_member m
            JOIN district_committee_group g ON g.id = m.fk_group_id
            SET m.isdeleted = 1, m.modified_date = NOW()
            WHERE m.fk_member_id = @Id AND m.isdeleted = 0 AND g.isdeleted = 0
              AND (g.group_name = 'Club Presidents' OR g.group_name LIKE 'Club Presidents ____-__'
                OR g.group_name = 'Club Secretaries' OR g.group_name LIKE 'Club Secretaries ____-__')",
            new { Id = id });
    }

    public async Task<string> UploadPhotoAsync(IFormFile file, string type)
    {
        // Folder layout matches legacy example.org so new uploads land next
        // to the migrated photos (single source of truth):
        //   profile      → /Documents/directory/{file}
        //   family       → /Documents/directory/{file}
        //   familymember → /Documents/FaimilyMembersPhoto/{file}
        // Filename stays GUID — that part of the convention is unchanged.
        var subFolder = type.ToLower() switch
        {
            "familymember" => Path.Combine("Documents", "FaimilyMembersPhoto"),
            _              => Path.Combine("Documents", "directory"), // profile + family
        };

        var uploadsDir = Path.Combine(_env.WebRootPath, subFolder);
        Directory.CreateDirectory(uploadsDir);

        var fileName = $"{Guid.NewGuid()}{Path.GetExtension(file.FileName)}";
        var filePath = Path.Combine(uploadsDir, fileName);

        using var stream = new FileStream(filePath, FileMode.Create);
        await file.CopyToAsync(stream);

        // Always return the full relative URL with a leading slash. The
        // MemberService read SQL's `WHEN ProfilePhotoPath LIKE '/%' THEN
        // ProfilePhotoPath` branch returns it as-is, so the new path resolves
        // correctly. Existing DB rows that stored a bare filename still hit
        // the ELSE branch and get the legacy `/uploads/profile/` CONCAT — no
        // break for migrated data.
        return "/" + subFolder.Replace(Path.DirectorySeparatorChar, '/') + "/" + fileName;
    }

    private static async Task InsertAddress(MySqlConnection connection, MemberAddressDto addr, MySqlTransaction transaction)
    {
        // Inline SQL instead of sp_member_address_create — SP can't be dropped/recreated by current DB user
        // (SYSTEM_USER privilege issue), so the old param signature lingers in the DB after Step 11B
        // dropped Designation/ClassificationProfession from the schema.
        await connection.ExecuteAsync(@"
            INSERT INTO member_address_details
                (fk_member_master_profile_id, AddressType, fk_country_id, PhoneNumber,
                 Address, State, City, PinCode,
                 BusinessName, BusinessEmailId, Keywords,
                 created_date)
            VALUES
                (@FkMemberMasterProfileId, @AddressType, @FkCountryId, @PhoneNumber,
                 @Address, @State, @City, @PinCode,
                 @BusinessName, @BusinessEmailId, @Keywords,
                 NOW())",
            new {
                addr.FkMemberMasterProfileId,
                addr.AddressType,
                FkCountryId = CountryOrNull(addr.FkCountryId),
                addr.PhoneNumber,
                addr.Address,
                addr.State,
                addr.City,
                addr.PinCode,
                addr.BusinessName,
                addr.BusinessEmailId,
                addr.Keywords
            }, transaction);
    }

    // Designation + ClassificationProfession live on club_members (Step 11B 2026-06-18).
    // Treated as member-level: same value written to every active club_members row for the member.
    // Values come from the TOP-LEVEL dto fields (frontend sends member.designation, not nested under addresses).
    private static async Task UpdateMemberDesignationAcrossClubsAsync(
        MySqlConnection connection,
        int memberId,
        string? designation,
        string? classification,
        MySqlTransaction transaction)
    {
        var d = string.IsNullOrWhiteSpace(designation) ? null : designation.Trim();
        var c = string.IsNullOrWhiteSpace(classification) ? null : classification.Trim();

        await connection.ExecuteAsync(@"
            UPDATE club_members
            SET Designation = @Designation,
                ClassificationProfession = @Classification,
                modified_date = NOW()
            WHERE fk_member_master_profile_id = @MemberId
              AND COALESCE(isdeleted, 0) = 0",
            new { Designation = d, Classification = c, MemberId = memberId },
            transaction);
    }

    private static async Task InsertFamilyMember(MySqlConnection connection, FamilyMemberDto fm, MySqlTransaction transaction)
    {
        await connection.ExecuteAsync(
            "sp_member_family_create",
            new {
                p_FkMemberMasterProfileId = fm.FkMemberMasterProfileId,
                p_Name = fm.Name,
                p_Relation = fm.Relation,
                p_BloodGroup = fm.BloodGroup,
                p_FkCountryId = CountryOrNull(fm.FkCountryId),
                p_PhoneNumber = fm.PhoneNumber,
                p_EmailId = fm.EmailId,
                p_BirthDate = NormalizeBirthAnnivYear(fm.BirthDate),
                p_AnniversaryDate = NormalizeBirthAnnivYear(fm.AnniversaryDate),
                p_PhotoPath = fm.PhotoPath
            }, transaction, commandType: CommandType.StoredProcedure);
    }

    // A member keeps ONE Business and ONE home address (upstream 2026-11-02). "Residence" and "Residential"
    // are the same home address under two names, so a save that sends both keeps only the last one of
    // each. Every client (web, mobile, old app) goes through here. Home rows are stored as "Residence".
    internal static bool IsHomeAddressType(string? t) =>
        string.Equals(t, "Residence", StringComparison.OrdinalIgnoreCase) || string.Equals(t, "Residential", StringComparison.OrdinalIgnoreCase);

    internal static List<MemberAddressDto> OneAddressPerType(IEnumerable<MemberAddressDto> addresses)
    {
        var keep = new Dictionary<string, MemberAddressDto>(StringComparer.OrdinalIgnoreCase);
        foreach (var a in addresses)
        {
            if (IsHomeAddressType(a.AddressType)) a.AddressType = "Residence";
            keep[a.AddressType ?? ""] = a;
        }
        return keep.Values.ToList();
    }
}

/// <summary>A mobile, email or Rotary ID another active member already holds; the message names that member.</summary>
public sealed class DuplicateMemberException(string message) : InvalidOperationException(message);
