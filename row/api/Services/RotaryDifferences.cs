using Dapper;
using MySqlConnector;
using RotaryApi.Services.RotaryOrg;

namespace RotaryApi.Services;

/// <summary>
/// Where a club's members differ between ROW and Rotary.org, and taking one Rotary.org value into ROW. Compares
/// with the member list ROW last fetched (rotary_org_club_members_cache); nothing is ever changed on Rotary.org.
/// </summary>
public class RotaryDifferences
{
    private readonly string _cs;
    private readonly IRotaryOrgApiClient _api;
    private readonly ILogger<RotaryDifferences> _logger;

    public RotaryDifferences(IConfiguration config, IRotaryOrgApiClient api, ILogger<RotaryDifferences> logger) =>
        (_cs, _api, _logger) = (config.GetConnectionString("DefaultConnection")!, api, logger);

    public class RotaryUnavailableException : Exception;
    public record Refreshed(int Members, int WithProfile, int ProfileFailed, DateTime FetchedAt);

    /// <param name="CanAccept">false: shown only. The joining date is Rotary.org's own record and a Super Admin field.</param>
    public record Difference(string Field, string Label, string? InRow, string InRotary, bool CanAccept);
    public record MemberDifferences(int MemberId, string Name, List<Difference> Differences);
    public record Report(bool HasRotaryId, DateTime? FetchedAt, List<MemberDifferences> Members, List<string> OnlyInRow, List<string> OnlyInRotary);
    public record Accepted(int MemberId, string Name, string Field, string? Before, string After);

    /// <summary>One field: where it sits in member_master_profile, and how both sides are brought to one form.</summary>
    internal record Field(string Key, string Label, string Column, Func<Person, string?> Row, Func<RotaryPerson, string?> Rotary, bool ClubMayAccept = true);

    internal class Person
    {
        public int Id { get; set; }
        public string? RotaryId { get; set; }
        public string Name { get; set; } = "";
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public string? PhoneCode { get; set; }
        public DateTime? BirthDate { get; set; }
        public string? Gender { get; set; }
        public DateTime? JoinedDate { get; set; }
    }

    internal class RotaryPerson
    {
        public long Id { get; set; }
        public string? Name { get; set; }
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public string? BirthDate { get; set; }
        public string? Gender { get; set; }
        public DateTime? AdmissionDate { get; set; }
    }

    internal static readonly Field[] Fields =
    [
        new("name", "Name", "MemberName", p => Text(p.Name), r => Text(r.Name)),
        new("email", "Email", "EmailId", p => Text(p.Email), r => Text(r.Email)),
        new("mobile", "Mobile number", "PrimaryMobileNumber", p => Text(p.Mobile), r => Text(r.Mobile)),
        new("birthDate", "Birthday", "BirthDate", p => Day(p.BirthDate), r => Day(RotaryDate(r.BirthDate))),
        new("gender", "Gender", "Gender", p => GenderOf(p.Gender), r => GenderOf(r.Gender)),
        new("joinedDate", "Joining date", "", p => Day(p.JoinedDate), r => Day(r.AdmissionDate), ClubMayAccept: false),
    ];

    private static string? Text(string? s) => string.IsNullOrWhiteSpace(s) ? null : string.Join(' ', s.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
    private static string? Day(DateTime? d) => d?.ToString("yyyy-MM-dd");
    private static string? GenderOf(string? s) => Text(s)?.ToUpperInvariant() switch { "M" or "MALE" => "Male", "F" or "FEMALE" => "Female", "NOT GIVEN" => null, _ => Text(s) };
    // Rotary.org may hold a birthday without its year (1900 or earlier); that is not a birth date to copy.
    private static DateTime? RotaryDate(string? s) =>
        DateTime.TryParse(s, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.RoundtripKind, out var d) && d.Year > 1900 ? d.Date : null;

    /// <summary>The fields where Rotary.org has a value and ROW has none or another one. Case and spacing do not count,
    /// and neither does a country code on only one of two mobile numbers.</summary>
    internal static List<Difference> Compare(Person p, RotaryPerson r) => Fields
        .Where(f => f.Rotary(r) is { } theirs && !Same(f.Key, f.Row(p), theirs))
        .Select(f => new Difference(f.Key, f.Label, f.Row(p), f.Rotary(r)!, f.ClubMayAccept)).ToList();

    private static bool Same(string field, string? ours, string theirs)
    {
        if (ours == null) return false;
        if (field != "mobile") return string.Equals(ours, theirs, StringComparison.OrdinalIgnoreCase);
        var (a, b) = (Digits(ours), Digits(theirs));
        return a == b || (Math.Min(a.Length, b.Length) >= 7 && (a.EndsWith(b, StringComparison.Ordinal) || b.EndsWith(a, StringComparison.Ordinal)));
    }
    private static string Digits(string s) => new string(s.Where(char.IsAsciiDigit).ToArray()).TrimStart('0');

    /// <summary>Null when the club does not exist.</summary>
    public async Task<Report?> ForClubAsync(int clubId)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.OpenAsync();
        if (await conn.QueryFirstOrDefaultAsync<string?>("SELECT COALESCE(ClubRotaryId, '') FROM club_master WHERE pk_club_id = @clubId AND isdeleted = 0",
                new { clubId }) is not { } rotaryClub) return null;
        if (!int.TryParse(rotaryClub, out var rotaryClubId)) return new(false, null, new(), new(), new());
        var fetched = await conn.ExecuteScalarAsync<DateTime?>(
            "SELECT MAX(LastFetchedUtc) FROM rotary_org_club_members_cache WHERE fk_rotary_club_id = @rotaryClubId", new { rotaryClubId });
        if (fetched == null) return new(true, null, new(), new(), new()); // never fetched: nothing to compare with
        var ours = await PeopleAsync(conn, clubId);
        var theirs = await RotaryPeopleAsync(conn, rotaryClubId);
        return new(true, DateTime.SpecifyKind(fetched.Value, DateTimeKind.Utc),
            ours.Where(p => Match(theirs, p) != null).Select(p => new MemberDifferences(p.Id, p.Name, Compare(p, Match(theirs, p)!)))
                .Where(m => m.Differences.Count > 0).ToList(),
            ours.Where(p => Match(theirs, p) == null).Select(p => p.Name).ToList(),
            theirs.Where(r => !ours.Any(p => p.RotaryId?.Trim() == r.Id.ToString())).Select(r => r.Name ?? r.Id.ToString()).ToList());
    }

    /// <summary>
    /// Copies one Rotary.org value into ROW and nothing else. Null when that member of this club no longer differs in
    /// that field. Throws InvalidOperationException when another member already uses the email or mobile number.
    /// </summary>
    public async Task<Accepted?> AcceptAsync(int clubId, int memberId, string field)
    {
        if (Fields.FirstOrDefault(f => f.Key == field && f.ClubMayAccept) is not { } f) return null;
        await using var conn = RowDb.Connect(_cs);
        await conn.OpenAsync();
        var rotaryClub = await conn.ExecuteScalarAsync<string?>("SELECT ClubRotaryId FROM club_master WHERE pk_club_id = @clubId AND isdeleted = 0", new { clubId });
        if (!int.TryParse(rotaryClub, out var rotaryClubId)) return null;
        if ((await PeopleAsync(conn, clubId, memberId)).FirstOrDefault() is not { } p) return null;
        if (Match(await RotaryPeopleAsync(conn, rotaryClubId), p) is not { } r || Compare(p, r).FirstOrDefault(d => d.Field == field) is not { } d) return null;

        var value = d.InRotary;
        if (field == "mobile") value = PhoneNumberNormalizer.StripCountryCode(value, p.PhoneCode) ?? value;
        if (field is "mobile" or "email")
        {
            // Only a live member blocks; a removed profile gives the address or number up, as on the edit form.
            if (await conn.ExecuteScalarAsync<bool>($@"SELECT EXISTS (SELECT 1 FROM member_master_profile m JOIN club_members cm
                    ON cm.fk_member_master_profile_id = m.pk_member_master_profile_id AND cm.IsActive = 1 AND cm.isdeleted = 0
                    WHERE m.{f.Column} = @value AND m.isdeleted = 0 AND m.pk_member_master_profile_id <> @memberId)", new { value, memberId }))
                throw new InvalidOperationException(field == "email" ? "Another member already uses this email." : "Another member already uses this mobile number.");
            if (field == "email") await MemberService.ReleaseSoftDeletedEmailAsync(conn, value, memberId);
            else await MemberService.ReleaseSoftDeletedMobileAsync(conn, value, memberId);
        }
        // A changed number ends the member's app sign-ins, as on the edit form (MobileJwtRefreshMiddleware).
        var signOut = field == "mobile" ? ", mobile_force_relogin_at = UTC_TIMESTAMP()" : "";
        await conn.ExecuteAsync($"UPDATE member_master_profile SET {f.Column} = @value{signOut}, modified_date = NOW() WHERE pk_member_master_profile_id = @memberId",
            new { value, memberId });
        return new(memberId, p.Name, field, d.InRow, value);
    }

    /// <summary>Fetches the club's members from Rotary.org again and replaces the stored list. Null when the club has no
    /// Rotary.org number. Throws RotaryUnavailableException, with the old list untouched, when Rotary.org does not answer.</summary>
    public async Task<Refreshed?> RefreshAsync(int clubId)
    {
        await using var conn = RowDb.Connect(_cs);
        await conn.OpenAsync();
        var rotaryClub = await conn.ExecuteScalarAsync<string?>("SELECT ClubRotaryId FROM club_master WHERE pk_club_id = @clubId AND isdeleted = 0", new { clubId });
        if (!int.TryParse(rotaryClub, out var rotaryClubId)) return null;

        // Cache = ACTIVE + HONORARY members (the /Active endpoint excludes honorary, which used to
        // make this page under-count vs the real club membership). Deduped by MemberId.
        List<RotaryOrgClubMemberDto> list;
        try
        {
            var active = await _api.GetClubMembersAsync("Rotary Club", rotaryClubId);
            var honorary = await _api.GetClubHonoraryMembersAsync("Rotary Club", rotaryClubId);
            var seen = new HashSet<long>(active.Select(a => a.MemberId));
            list = active.Concat(honorary.Where(h => seen.Add(h.MemberId))).ToList();
        }
        catch (Exception ex) { _logger.LogWarning(ex, "Rotary.org call failed"); throw new RotaryUnavailableException(); }

        // Fetch /individuals/{id}/profile for richer data (email, mobile, address, dob, gender, language).
        // One call per member — done 6 at a time (same as the sync worker's --concurrency default) so a
        // 500-member club takes about a minute instead of 6-8. A failed call gets one retry.
        var profiles = new RotaryOrgIndividualProfileResponse?[list.Count];
        int profileFetched = 0, profileFailed = 0;
        using (var gate = new SemaphoreSlim(6))
        {
            await Task.WhenAll(list.Select(async (m, i) =>
            {
                await gate.WaitAsync();
                try
                {
                    for (var attempt = 1; attempt <= 2; attempt++)
                    {
                        try { profiles[i] = await _api.GetIndividualProfileAsync(m.MemberId); break; }
                        catch when (attempt == 1) { await Task.Delay(1500); }
                        catch { }
                    }
                    if (profiles[i] != null) Interlocked.Increment(ref profileFetched);
                    else Interlocked.Increment(ref profileFailed);
                }
                finally { gate.Release(); }
            }));
        }

        // Replace cache for this club in ONE transaction — every Rotary.org call is already done, so the
        // club's cache is never left half-empty if something fails part-way.
        using var tx = await conn.BeginTransactionAsync();
        await conn.ExecuteAsync(
            "DELETE FROM rotary_org_club_members_cache WHERE fk_rotary_club_id = @C",
            new { C = rotaryClubId }, tx);

        var nowUtc = DateTime.UtcNow;
        for (var i = 0; i < list.Count; i++)
        {
            var m = list[i];
            var profile = profiles[i];

            var ind = profile?.Individual;
            var email = profile?.Email?.FirstOrDefault(e => e.IsPrimary == true)?.EmailAddress
                     ?? profile?.Email?.FirstOrDefault()?.EmailAddress;
            var phone = profile?.Phone?.FirstOrDefault(p => p.IsPrimary == true)?.PhoneNumber
                     ?? profile?.Phone?.FirstOrDefault(p => string.Equals(p.PhoneType, "Mobile", StringComparison.OrdinalIgnoreCase))?.PhoneNumber
                     ?? profile?.Phone?.FirstOrDefault()?.PhoneNumber;
            var addr = profile?.Address?.FirstOrDefault(a => a.IsPrimary == true) ?? profile?.Address?.FirstOrDefault();
            var addrLine = addr == null ? null : string.Join(", ", new[] { addr.AddressLine1, addr.AddressLine2, addr.AddressLine3 }
                .Where(s => !string.IsNullOrWhiteSpace(s)));

            await conn.ExecuteAsync(@"
                INSERT INTO rotary_org_club_members_cache
                    (fk_rotary_club_id, RotaryMemberId, LocalizedName, Prefix, FirstName, MiddleName, LastName, Suffix,
                     AdmissionDate, TerminationDate, BirthYear, MemberType,
                     Email, Mobile, DateOfBirth, Gender, PrimaryLanguage,
                     AddressLine, City, State, Country, PostalCode, LastFetchedUtc)
                VALUES (@C, @M, @LName, @Pre, @F, @Mid, @L, @Suf, @Adm, @Term, @By, @Type,
                    @Email, @Mobile, @Dob, @Gender, @Lang,
                    @Addr, @City, @State, @Country, @Postal, @Now)",
                new
                {
                    C = rotaryClubId,
                    M = m.MemberId,
                    LName = m.LocalizedName,
                    Pre = m.Prefix,
                    F = m.FirstName,
                    Mid = m.MiddleName,
                    L = m.LastName,
                    Suf = m.Suffix,
                    Adm = m.AdmissionDate,
                    Term = m.TerminationDate,
                    By = m.BirthYear,
                    Type = m.MemberType,
                    Email = email,
                    Mobile = phone,
                    Dob = ind?.DateOfBirth,
                    Gender = !string.IsNullOrWhiteSpace(ind?.Gender) ? ind!.Gender : ind?.GenderDescription,
                    Lang = ind?.PrimaryLanguage,
                    Addr = addrLine,
                    City = addr?.City,
                    State = addr?.State,
                    Country = addr?.Country,
                    Postal = addr?.PostalCode,
                    Now = nowUtc,
                }, tx);
        }
        await tx.CommitAsync();
        return new(list.Count, profileFetched, profileFailed, nowUtc);
    }

    private static RotaryPerson? Match(List<RotaryPerson> theirs, Person p) => theirs.FirstOrDefault(r => r.Id.ToString() == p.RotaryId?.Trim());

    private static async Task<List<Person>> PeopleAsync(MySqlConnection conn, int clubId, int? memberId = null) => (await conn.QueryAsync<Person>(@"
        SELECT m.pk_member_master_profile_id AS Id, m.RotaryId, m.MemberName AS Name, m.EmailId AS Email, m.PrimaryMobileNumber AS Mobile,
               cc.PhoneCode, m.BirthDate, m.Gender, cm.JoinedDate
        FROM club_members cm JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id
        LEFT JOIN country_master cc ON cc.pk_country_id = m.fk_primary_country_id
        WHERE cm.fk_club_id = @clubId AND cm.isdeleted = 0 AND cm.IsActive = 1 AND m.isdeleted = 0 AND (@memberId IS NULL OR m.pk_member_master_profile_id = @memberId)
        ORDER BY m.MemberName", new { clubId, memberId })).ToList();

    private static async Task<List<RotaryPerson>> RotaryPeopleAsync(MySqlConnection conn, int rotaryClubId) => (await conn.QueryAsync<RotaryPerson>(@"
        SELECT RotaryMemberId AS Id, COALESCE(NULLIF(LocalizedName, ''), TRIM(CONCAT_WS(' ', NULLIF(FirstName, ''), NULLIF(MiddleName, ''), NULLIF(LastName, '')))) AS Name,
               Email, Mobile, DateOfBirth AS BirthDate, Gender, AdmissionDate
        FROM rotary_org_club_members_cache WHERE fk_rotary_club_id = @rotaryClubId AND TerminationDate IS NULL
        ORDER BY Name", new { rotaryClubId })).ToList();
}
