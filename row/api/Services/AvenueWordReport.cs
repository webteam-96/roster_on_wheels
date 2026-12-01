using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

// Avenue of Service (Word) - E-Governance Reports, Club Admin + District Admin (user 2026-11-23).
// From / To by PROJECT date, at most 31 days; any of the avenues incl. Meetings (Club Service); the district also
// picks its clubs. Every field of every project + all its photos. A range can cross 30 June -> both years' tables.
public sealed class AvenueWordProject : CmrWordProjectDto
{
    public int ClubId { get; set; }
    public string ClubName { get; set; } = "";
    public string? ProjectType { get; set; }
    public string? GlobalGrant { get; set; }
    public decimal? AmountSanctioned { get; set; }
    public decimal? AmountSpent { get; set; }
    public string? CsrCompany { get; set; }
    public string? HostClubs { get; set; }
    public string? PartnerClubs { get; set; }
}

public static class AvenueWordReport
{
    public const int MaxDays = 31;

    // The avenues the report offers (module_master.ModuleKey -> label), Meetings first.
    public static readonly (string Key, string Label)[] Avenues =
    {
        ("club_service", "Club Service (Meetings)"),
        ("community_service", "Community Service"),
        ("vocational_service", "Vocational Service"),
        ("international_service", "International Service"),
        ("new_generation_service", "New Generation Service"),
        ("public_image_initiative", "Public Image Initiative"),
    };

    /// Null = OK; otherwise the message to show (also enforced here, not only on the screen).
    public static string? Validate(DateTime? from, DateTime? to, IReadOnlyCollection<string> keys)
    {
        if (from == null || to == null) return "Please select the From date and the To date.";
        if (to.Value.Date < from.Value.Date) return "The To date must be on or after the From date.";
        if (to.Value.Date > DateTime.Today) return "Future dates are not allowed.";
        if ((to.Value.Date - from.Value.Date).TotalDays + 1 > MaxDays) return $"Please select {MaxDays} days or less.";
        if (keys.Count == 0) return "Please select at least one Avenue of Service.";
        return null;
    }

    /// Loads + shrinks every photo of the report, 12 at a time (user 2026-11-25: D3142 October = 579 entries / 1,784 photos
    /// took longer than 10 minutes one by one). Same photos, same report - only faster.
    public static Task LoadPhotosAsync(IEnumerable<AvenueWordProject> items, Func<CmrWordPhotoDto, Task> load) =>
        Parallel.ForEachAsync(items.SelectMany(i => i.Photos).ToList(), new ParallelOptions { MaxDegreeOfParallelism = 12 },
            async (ph, _) => { await load(ph); Shrink(ph); });

    // Keeps the Word file a sensible size (a district month can hold hundreds of photos): a photo over 300 KB or
    // 1280 px is re-encoded to max 1280 px, JPEG quality 82 - for the document only; the files on the server are untouched.
    public static void Shrink(CmrWordPhotoDto ph)
    {
        if (ph.ImageBytes == null || ph.ImageBytes.Length == 0) return;
        try
        {
            using var bmp = SkiaSharp.SKBitmap.Decode(ph.ImageBytes);
            if (bmp == null) return;
            var big = Math.Max(bmp.Width, bmp.Height);
            if (big <= 1280 && ph.ImageBytes.Length <= 300_000) return;
            var scale = big > 1280 ? 1280f / big : 1f;
            var info = new SkiaSharp.SKImageInfo(Math.Max(1, (int)(bmp.Width * scale)), Math.Max(1, (int)(bmp.Height * scale)));
            using var resized = bmp.Resize(info, new SkiaSharp.SKSamplingOptions(SkiaSharp.SKFilterMode.Linear, SkiaSharp.SKMipmapMode.Linear)) ?? bmp;
            using var img = SkiaSharp.SKImage.FromBitmap(resized);
            using var data = img.Encode(SkiaSharp.SKEncodedImageFormat.Jpeg, 82);
            if (data == null) return;
            var bytes = data.ToArray();
            if (bytes.Length < ph.ImageBytes.Length) { ph.ImageBytes = bytes; ph.ImageExtension = "jpg"; }
        }
        catch { /* keep the original */ }
    }

    public static List<string> ParseKeys(string? avenues) =>
        (avenues ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(k => Avenues.Any(a => a.Key == k)).Distinct().ToList();

    public static async Task<List<AvenueWordProject>> LoadAsync(MySqlConnection conn, IYearTableResolver years,
        IReadOnlyCollection<int> clubIds, DateTime from, DateTime to, IReadOnlyCollection<string> keys)
    {
        var all = new List<AvenueWordProject>();
        if (clubIds.Count == 0) return all;
        // Every Rotary year the range touches (a range across 30 June reads both years' tables).
        var yearIds = (await conn.QueryAsync<int>(
            "SELECT pk_year_id FROM rotary_year_master WHERE COALESCE(isdeleted,0) = 0 AND StartDate <= @T AND EndDate >= @F",
            new { F = from.Date, T = to.Date })).ToList();
        foreach (var y in yearIds)
        {
            var info = await years.ResolveByYearIdAsync(conn, y);
            if (info is null) continue;
            var suffix = info.YearLabel.Replace("-", "_");
            var prm = new { Clubs = clubIds, Keys = keys, F = from.Date, T = to.Date };
            var projects = (await conn.QueryAsync<AvenueWordProject>($@"
                SELECT p.pk_project_id AS ProjectId, m.ModuleKey AS ModuleKey, p.fk_club_id AS ClubId, cl.ClubName AS ClubName,
                       p.title AS Title, p.description AS Description, p.location AS Location,
                       DATE_FORMAT(p.project_date, '%Y-%m-%d') AS ProjectDate, p.meeting_type AS MeetingType,
                       aof.name AS AreaOfFocusName, p.other_area_of_focus AS OtherAreaOfFocus,
                       p.project_cost AS ProjectCost, p.Currency AS Currency, f.name AS FundingName,
                       p.direct_beneficiaries AS DirectBeneficiaries, p.man_hours AS ManHours,
                       p.rotarians_involved AS RotariansInvolved, p.rotaractors_involved AS RotaractorsInvolved,
                       COALESCE(p.rcc_involved,0) AS RccInvolved,
                       p.attendance AS Attendance, p.attendance_percentage AS AttendancePercentage,
                       p.is_joint_project AS IsJointProject, p.co_host_name AS CoHostName,
                       p.agenda_document AS AgendaDocument, p.minutes_document AS MinutesDocument,
                       p.project_type AS ProjectType, p.global_grant_number AS GlobalGrant,
                       p.amount_sanctioned AS AmountSanctioned, p.amount_spent AS AmountSpent,
                       p.csr_company_name AS CsrCompany, p.host_clubs_districts AS HostClubs,
                       p.global_partner_clubs_districts AS PartnerClubs
                FROM `{info.ProjectsTable}` p
                INNER JOIN module_master m ON m.pk_module_id = p.fk_module_id
                INNER JOIN club_master cl ON cl.pk_club_id = p.fk_club_id
                LEFT JOIN area_of_focus_master aof ON aof.pk_area_of_focus_id = p.fk_area_of_focus_id
                LEFT JOIN funding_master f ON f.pk_funding_id = p.fk_funding_id
                WHERE p.fk_club_id IN @Clubs AND m.ModuleKey IN @Keys AND p.isdeleted = 0
                  AND p.project_date >= @F AND p.project_date < DATE_ADD(@T, INTERVAL 1 DAY)", prm)).ToList();
            if (projects.Count == 0) continue;

            var photos = (await conn.QueryAsync<CmrWordPhotoDto>($@"
                SELECT pp.fk_project_id AS ProjectId,
                       CONCAT('/Documents/gallery/Group', p.fk_club_id, '/',
                              CASE WHEN p.old_pk IS NOT NULL THEN CONCAT('Album', p.old_pk)
                                   ELSE CONCAT('{suffix}/Album', p.pk_project_id) END,
                              '/', pp.image_path) AS ImagePath,
                       pp.description AS Description, pp.is_primary AS IsPrimary, pp.sort_order AS SortOrder
                FROM `{info.PhotosTable}` pp
                INNER JOIN `{info.ProjectsTable}` p ON p.pk_project_id = pp.fk_project_id
                INNER JOIN module_master m ON m.pk_module_id = p.fk_module_id
                WHERE p.fk_club_id IN @Clubs AND m.ModuleKey IN @Keys AND p.isdeleted = 0
                  AND p.project_date >= @F AND p.project_date < DATE_ADD(@T, INTERVAL 1 DAY)
                ORDER BY pp.fk_project_id, pp.is_primary DESC, pp.sort_order", prm)).ToList();
            var byProject = photos.GroupBy(x => x.ProjectId).ToDictionary(g => g.Key, g => g.ToList());
            foreach (var pr in projects)
                if (byProject.TryGetValue(pr.ProjectId, out var list)) pr.Photos = list;
            all.AddRange(projects);
        }
        var order = Avenues.Select((a, i) => (a.Key, i)).ToDictionary(x => x.Key, x => x.i);
        return all.OrderBy(p => order.GetValueOrDefault(p.ModuleKey, 99)).ThenBy(p => p.ClubName)
            .ThenBy(p => p.ProjectDate).ThenBy(p => p.ProjectId).ToList();
    }
}
