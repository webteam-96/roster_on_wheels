using System.Globalization;
using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

/// <summary>
/// Members of one club added from a spreadsheet. The browser reads the file; every row is classed here as new,
/// duplicate or not valid, once for the preview and again on import. Only new rows are added, each through
/// MemberService.CreateAsync, so a run that stopped half way or is repeated adds the missing members and no one twice.
/// </summary>
public class MemberImportService
{
    public const int MaxRows = 500;
    private static readonly string[] DateFormats = { "yyyy-MM-dd", "yyyy/MM/dd" };
    private static readonly System.ComponentModel.DataAnnotations.EmailAddressAttribute Email = new();

    private readonly string _cs;
    private readonly IMemberService _members;
    private readonly ILogger<MemberImportService> _logger;

    public MemberImportService(IConfiguration config, IMemberService members, ILogger<MemberImportService> logger)
    {
        _cs = config.GetConnectionString("DefaultConnection")!;
        _members = members;
        _logger = logger;
    }

    public record Country(int Id, string Name, string Code, string? PhoneCode);
    public record Holder(string? Name, string? Club, string? Email, string? Mobile, string? RotaryId);

    /// <summary>The preview, or null when the club does not exist.</summary>
    public async Task<List<MemberImportPreviewRowDto>?> PreviewAsync(int clubId, List<MemberImportRowDto> rows) =>
        (await ClassifyAsync(clubId, rows))?.Select(r => r.Row).ToList();

    /// <summary>Adds the new rows. <paramref name="onCreated"/> is told each new member (id, name) for the audit log.</summary>
    public async Task<MemberImportResultDto?> ImportAsync(int clubId, MemberImportRequest req, Func<int, CreateMemberDto, Task> onCreated)
    {
        if (await ClassifyAsync(clubId, req.Rows) is not { } rows) return null;
        var result = new MemberImportResultDto();
        foreach (var (p, dto) in rows)
        {
            if (dto != null)
                try
                {
                    var id = await _members.CreateAsync(dto, req.SendWelcomeEmail);
                    result.Created++;
                    await onCreated(id, dto);
                    continue;
                }
                // Someone added the same person between the check and now.
                catch (InvalidOperationException ex) { (p.Status, p.Reason) = ("duplicate", ex.Message); }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Member import: row {Row} of club {ClubId} failed", p.Row, clubId);
                    (p.Status, p.Reason) = ("invalid", "Could not be saved. Add this member by hand.");
                }
            result.NotAdded.Add(p);
        }
        return result;
    }

    private async Task<List<(MemberImportPreviewRowDto Row, CreateMemberDto? Value)>?> ClassifyAsync(int clubId, List<MemberImportRowDto> rows)
    {
        if (rows.Count == 0) throw new ArgumentException("The file has no rows.");
        if (rows.Count > MaxRows) throw new ArgumentException($"Import at most {MaxRows} rows at a time.");
        await using var conn = RowDb.Connect(_cs);
        var club = await conn.QueryFirstOrDefaultAsync<(int Id, string? Country)>(
            "SELECT pk_club_id, Country FROM club_master WHERE pk_club_id = @clubId AND isdeleted = 0", new { clubId });
        if (club.Id == 0) return null;
        var countries = (await conn.QueryAsync<Country>(
            "SELECT pk_country_id AS Id, CountryName AS Name, CountryCode AS Code, PhoneCode FROM country_master WHERE isdeleted = 0")).ToList();
        var parsed = rows.Select(r => Parse(r, clubId, countries, club.Country, DateTime.UtcNow.Date)).ToList();
        var ok = parsed.Where(p => p.Value != null).Select(p => p.Value!).ToList();
        var holders = (await conn.QueryAsync<Holder>(@"
            SELECT m.MemberName AS Name, (SELECT c.ClubName FROM club_members cm JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                        WHERE cm.fk_member_master_profile_id = m.pk_member_master_profile_id AND cm.IsActive = 1 AND cm.isdeleted = 0 LIMIT 1) AS Club,
                   m.EmailId AS Email, m.PrimaryMobileNumber AS Mobile, m.RotaryId
            FROM member_master_profile m
            WHERE m.isdeleted = 0 AND (m.EmailId IN @Emails OR m.PrimaryMobileNumber IN @Mobiles OR m.RotaryId IN @Ids)",
            new
            {
                Emails = ok.Select(d => d.EmailId).Where(v => v != null).Append("-").ToList(),
                Mobiles = ok.Select(d => d.PrimaryMobileNumber).Where(v => v != null).Append("-").ToList(),
                Ids = ok.Select(d => d.RotaryId).Where(v => v != null).Append("-").ToList(),
            })).ToList();
        return MarkDuplicates(parsed, holders);
    }

    /// <summary>One row checked on its own. Value is null when the row is not valid.</summary>
    internal static (MemberImportPreviewRowDto Row, CreateMemberDto? Value) Parse(
        MemberImportRowDto r, int clubId, IReadOnlyList<Country> countries, string? clubCountry, DateTime today)
    {
        static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();
        var (name, email, mobile) = (Clean(r.Name), Clean(r.Email)?.ToLowerInvariant(), Clean(r.Mobile));
        var p = new MemberImportPreviewRowDto { Row = r.Row, Name = name ?? "", Email = email, Mobile = mobile };
        (MemberImportPreviewRowDto, CreateMemberDto?) Bad(string why) { (p.Status, p.Reason) = ("invalid", why); return (p, null); }

        if (name == null) return Bad("The name is missing.");
        if (name.Length > 200) return Bad("The name is too long.");
        if (email == null && mobile == null) return Bad("Give an email or a mobile number, or the member cannot sign in.");
        if (email != null && (email.Length > 200 || !Email.IsValid(email) || !email[(email.IndexOf('@') + 1)..].Contains('.'))) return Bad("The email address is not valid.");

        var countryText = Clean(r.Country) ?? Clean(clubCountry);
        var country = countries.FirstOrDefault(c => c.Name.Equals(countryText, StringComparison.OrdinalIgnoreCase)
                                                 || c.Code.Equals(countryText, StringComparison.OrdinalIgnoreCase));
        if (country == null && Clean(r.Country) != null) return Bad($"The country \"{r.Country!.Trim()}\" is not in ROW's list.");
        if (mobile != null)
        {
            if (mobile.StartsWith("00")) mobile = "+" + mobile[2..];
            var local = PhoneNumberNormalizer.StripCountryCode(mobile, country?.PhoneCode) ?? "";
            var digits = new string(local.Where(char.IsAsciiDigit).ToArray());
            if (local.StartsWith('+')) return Bad("The mobile number has another country's code. Fill in the Country column.");
            if (local.Any(c => !char.IsAsciiDigit(c) && !" -.()/".Contains(c)) || digits.Length is < 5 or > 15) return Bad("The mobile number is not valid.");
            p.Mobile = mobile = digits;
        }

        DateTime? Date(string? v) => DateTime.TryParseExact(v, DateFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
        var (joinedText, birthText) = (Clean(r.JoinedDate), Clean(r.BirthDate));
        var (joined, birth) = (Date(joinedText), Date(birthText));
        if (joinedText != null && joined == null) return Bad("Write the joining date as year-month-day, for example 2024-07-31.");
        if (birthText != null && birth == null) return Bad("Write the birth date as year-month-day, for example 1975-07-31.");
        if (joined < new DateTime(1905, 1, 1) || joined > today) return Bad("The joining date is in the future or before 1905.");
        if (birth < new DateTime(1900, 1, 1) || birth > today) return Bad("The birth date is not possible.");

        var rotaryId = Clean(r.RotaryId);
        if (rotaryId is { Length: > 50 } || rotaryId?.Any(c => !char.IsAsciiLetterOrDigit(c)) == true) return Bad("The Rotary ID is not valid.");
        var classification = Clean(r.Classification);
        if (classification?.Length > 200) return Bad("The classification is too long.");
        var gender = Clean(r.Gender)?.ToLowerInvariant() switch { null => "", "m" or "male" => "Male", "f" or "female" => "Female", "other" or "o" => "Other", _ => null };
        if (gender == null) return Bad("Write the gender as Male, Female or Other.");
        bool? honorary = Clean(r.Honorary)?.ToLowerInvariant() switch { null or "no" or "n" or "false" or "0" => false, "yes" or "y" or "true" or "1" => true, _ => null };
        if (honorary == null) return Bad("Write Honorary as Yes or No.");

        return (p, new CreateMemberDto
        {
            MemberName = name, EmailId = email, PrimaryMobileNumber = mobile, FkPrimaryCountryId = country?.Id ?? 0,
            RotaryId = rotaryId, ClubId = clubId, JoinedDate = joined, BirthDate = birth, Gender = gender == "" ? null : gender,
            ClassificationProfession = classification, IsHonoraryMember = honorary.Value,
        });
    }

    /// <summary>Marks rows whose email, mobile number or Rotary ID a member already has, or an earlier row uses.</summary>
    internal static List<(MemberImportPreviewRowDto Row, CreateMemberDto? Value)> MarkDuplicates(
        List<(MemberImportPreviewRowDto Row, CreateMemberDto? Value)> rows, IReadOnlyCollection<Holder> holders)
    {
        var seen = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var taken = new Dictionary<string, Holder>(StringComparer.OrdinalIgnoreCase);
        foreach (var h in holders)
            foreach (var (key, _) in Keys(h.Email, h.Mobile, h.RotaryId)) taken.TryAdd(key, h);
        return rows.Select(x =>
        {
            var (p, d) = x;
            if (d == null) return x;
            var keys = Keys(d.EmailId, d.PrimaryMobileNumber, d.RotaryId).ToList();
            var reason = keys.Select(k =>
                taken.TryGetValue(k.Key, out var h) ? $"Same {k.What} as {h.Name}{(string.IsNullOrEmpty(h.Club) ? "" : $", {h.Club}")}"
                : seen.TryGetValue(k.Key, out var row) ? $"Same {k.What} as row {row}" : null).FirstOrDefault(r => r != null);
            if (reason != null) { (p.Status, p.Reason) = ("duplicate", reason); return (p, (CreateMemberDto?)null); }
            foreach (var (key, _) in keys) seen.TryAdd(key, p.Row);
            return x;
        }).ToList();
    }

    private static IEnumerable<(string Key, string What)> Keys(string? email, string? mobile, string? rotaryId)
    {
        if (!string.IsNullOrWhiteSpace(email)) yield return ("e:" + email.Trim(), "email");
        if (!string.IsNullOrWhiteSpace(mobile)) yield return ("m:" + mobile.Trim(), "mobile number");
        if (!string.IsNullOrWhiteSpace(rotaryId)) yield return ("r:" + rotaryId.Trim(), "Rotary ID");
    }
}
