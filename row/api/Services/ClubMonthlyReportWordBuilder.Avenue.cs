using System.Globalization;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;

namespace RotaryApi.Services;

// Avenue of Service (Word) - E-Governance Reports (user 2026-11-23), in the NEW CMR Word design (Design B: navy
// masthead, key-figure tiles, clean tables, gold-ruled headings, item cards, clickable links):
//   1. Overview: the filters, key figures, counts by avenue; district: the CLUB LIST - click a club to jump to it.
//   2. Every entry in full (all fields, zeros included) with all its photos - by avenue (club) or by club, then avenue
//      (district). Each list's titles link to the entry's card; every card has "Back to overview".
public static partial class ClubMonthlyReportWordBuilder
{
    // ROW club names usually already read "Rotary Club of ..." (the original platform stored the bare name).
    public static string ClubTitle(string? name) => (name ?? "").Trim() is var n && n.StartsWith("Rotar", StringComparison.OrdinalIgnoreCase) ? n : $"Rotary Club of {n}"; // "Rotar": Rotary and Rotaract

    public static byte[] BuildAvenueRangeReport(string heading, string scopeLine, DateTime from, DateTime to,
        IReadOnlyList<(int Id, string Name)> clubs, IReadOnlyList<(string Key, string Label)> avenues,
        IReadOnlyList<AvenueWordProject> items, string mediaBase, bool multiClub)
    {
        heading = XmlClean(heading); scopeLine = XmlClean(scopeLine);
        foreach (var it in items) { SanitizeStrings(it); foreach (var ph in it.Photos) SanitizeStrings(ph); }
        string period = $"{from:dd MMM yyyy}  to  {to:dd MMM yyyy}";
        string N(decimal v) => v.ToString("N0", CultureInfo.InvariantCulture);
        var projects = items.Where(i => i.ModuleKey != "club_service").ToList();
        var meetings = items.Where(i => i.ModuleKey == "club_service").ToList();
        // Only what was ticked (user 2026-11-25): Club Service alone = meetings only (no project cost / beneficiaries);
        // project avenues alone = no meetings column.
        bool hasMeet = avenues.Any(a => a.Key == "club_service"), hasProj = avenues.Any(a => a.Key != "club_service");

        // Unique bookmark per entry (two Rotary years' tables can share a project id).
        var anchorOf = new Dictionary<AvenueWordProject, string>(ReferenceEqualityComparer.Instance);
        for (int i = 0; i < items.Count; i++) anchorOf[items[i]] = $"av_item_{i + 1}";

        using var ms = new MemoryStream();
        using (var doc = WordprocessingDocument.Create(ms, DocumentFormat.OpenXml.WordprocessingDocumentType.Document))
        {
            var main = doc.AddMainDocumentPart();
            ApplyModernDefaults(main);
            var body = new Body();
            uint imgId = 1;
            int markId = 10;

            // ── Masthead ──
            var top = new Paragraph(new ParagraphProperties(new SpacingBetweenLines { Before = "0", After = "0", Line = "20", LineRule = LineSpacingRuleValues.Exact }));
            Mark(top, "av_top", 1);
            body.Append(top);
            var title = new Table(TableProps(withBorders: false), Grid(6600, 3146));
            title.Append(new TableRow(
                Cell(6600, Navy, new[]
                {
                    Para(After: 40, runs: R("AVENUE OF SERVICE REPORT", 16, bold: true, color: Gold, spacing: 40)),
                    Para(After: 40, runs: R(period, 34, bold: true, color: "FFFFFF")),
                    Para(After: 20, runs: R(heading, 24, bold: true, color: "FFFFFF")),
                    Para(After: 0, runs: R(multiClub ? $"{clubs.Count} club{(clubs.Count == 1 ? "" : "s")}  ·  {scopeLine}" : "By project date", 18, color: "C9D6EE")),
                }, pad: 220),
                Cell(3146, Navy, new[]
                {
                    Para(After: 20, align: JustificationValues.Right, runs: R($"{items.Count} ENTR{(items.Count == 1 ? "Y" : "IES")}", 16, bold: true, color: "6EE7B7", spacing: 30)),
                    Para(After: 0, align: JustificationValues.Right, runs: R("Generated " + DateTime.UtcNow.ToString("dd MMM yyyy, HH:mm", CultureInfo.InvariantCulture) + " UTC", 16, color: "FFFFFF")),
                }, pad: 220, vCenter: true)));
            body.Append(title);
            Gap(body, 120);

            // ── Key figures ──
            var figs = new List<(string Value, string Label, string Sub)>
            {
                (items.Count.ToString(), "ENTRIES", hasProj && hasMeet ? $"{projects.Count} projects · {meetings.Count} meetings"
                                                    : hasMeet ? $"{meetings.Count} meetings" : $"{projects.Count} projects"),
            };
            if (hasProj)
            {
                figs.Add((N(projects.Sum(p => p.DirectBeneficiaries ?? 0)), "BENEFICIARIES", "direct, all projects"));
                figs.Add((N(projects.Sum(p => p.ProjectCost ?? 0)), "PROJECT COST", "all projects"));
                figs.Add((N(projects.Sum(p => p.ManHours ?? 0)), "MAN HOURS", $"{items.Sum(i => i.Photos.Count)} photos"));
            }
            else
            {
                figs.Add((N(meetings.Sum(m => m.Attendance ?? 0)), "ATTENDANCE", "all meetings"));
                figs.Add((items.Sum(i => i.Photos.Count).ToString(), "PHOTOS", "all meetings"));
            }
            var fw = figs.Select((_, i) => 9746 / figs.Count + (i == 0 ? 9746 % figs.Count : 0)).ToArray();
            var kf = new Table(TableProps(), Grid(fw));
            kf.Append(new TableRow(figs.Select((f, i) => Figure(fw[i], f.Value, f.Label, f.Sub)).ToArray()));
            body.Append(kf);

            // ── Overview: the filters ──
            Heading(body, "Overview", null, anchor: "av_overview", markId: 2);
            var info = new Table(TableProps(), Grid(2200, 2673, 2200, 2673));
            info.Append(new TableRow(LabelCellV2(2200, multiClub ? "District" : "Club"), ValueCellV2(2673, heading),
                LabelCellV2(2200, "Period"), ValueCellV2(2673, period)));
            info.Append(new TableRow(LabelCellV2(2200, "Avenues"), new TableCell(CellProps(2673 + 2200 + 2673, null, vCenter: true, span: 3),
                Para(0, R(string.Join(",  ", avenues.Select(a => a.Label)), 19, bold: true)))));
            if (hasProj)
                info.Append(new TableRow(LabelCellV2(2200, "Rotarians"), ValueCellV2(2673, N(projects.Sum(p => p.RotariansInvolved ?? 0))),
                    LabelCellV2(2200, "Rotaractors / RCC"), ValueCellV2(2673, $"{N(projects.Sum(p => p.RotaractorsInvolved ?? 0))} / {N(projects.Sum(p => p.RccInvolved ?? 0))}")));
            body.Append(info);

            // By avenue
            SubHeadingV2(body, "By Avenue of Service");
            {
                // Only the columns of the ticked avenues (user 2026-11-25): Club Service alone = Entries + Attendance;
                // project avenues = Cost / Beneficiaries / Man hours (a meeting row shows "-" there).
                var cols = new List<(string Head, Func<List<AvenueWordProject>, string, string> Val, Func<string> Total)>();
                if (hasProj)
                {
                    cols.Add(("Cost", (l, k) => k == "club_service" ? "—" : N(l.Sum(x => x.ProjectCost ?? 0)), () => N(projects.Sum(x => x.ProjectCost ?? 0))));
                    cols.Add(("Beneficiaries", (l, k) => k == "club_service" ? "—" : N(l.Sum(x => x.DirectBeneficiaries ?? 0)), () => N(projects.Sum(x => x.DirectBeneficiaries ?? 0))));
                    cols.Add(("Man hours", (l, k) => k == "club_service" ? "—" : N(l.Sum(x => x.ManHours ?? 0)), () => N(projects.Sum(x => x.ManHours ?? 0))));
                }
                else if (hasMeet)
                    cols.Add(("Attendance", (l, k) => N(l.Sum(x => x.Attendance ?? 0)), () => N(meetings.Sum(x => x.Attendance ?? 0))));
                const int cw = 1500;
                var w = new[] { 9746 - cw * (cols.Count + 1), cw }.Concat(cols.Select(_ => cw)).ToArray();
                var t = new Table(TableProps(), Grid(w));
                t.Append(HeaderRow(new[] { (w[0], "Avenue", false), (w[1], "Entries", true) }.Concat(cols.Select((c, k) => (w[k + 2], c.Head, true))).ToArray()));
                foreach (var (key, label) in avenues)
                {
                    var l = items.Where(i => i.ModuleKey == key).ToList();
                    var cells = new List<TableCell> { multiClub || l.Count == 0 ? TextCell(w[0], label, bold: true) : LinkCell(w[0], label, $"av_sec_{key}"),
                        TextCell(w[1], l.Count.ToString(), right: true, bold: true) };
                    for (var k = 0; k < cols.Count; k++) cells.Add(TextCell(w[k + 2], cols[k].Val(l, key), right: true));
                    t.Append(new TableRow(cells.ToArray()));
                }
                var tot = new List<TableCell> { TextCell(w[0], "Total", bold: true, fill: NavyTint), TextCell(w[1], items.Count.ToString(), right: true, bold: true, fill: NavyTint) };
                for (var k = 0; k < cols.Count; k++) tot.Add(TextCell(w[k + 2], cols[k].Total(), right: true, bold: true, fill: NavyTint));
                t.Append(new TableRow(tot.ToArray()));
                body.Append(t);
            }

            // District: the club list - click a club to jump to its entries.
            if (multiClub)
            {
                // Only clubs with entries (user 2026-11-25), and only the columns of the ticked avenues.
                var withEntries = clubs.Where(c => items.Any(x => x.ClubId == c.Id)).ToList();
                SubHeadingV2(body, $"Clubs - click a club to see its {(hasProj ? "projects" : "meetings")} ({withEntries.Count} of {clubs.Count} clubs have entries)");
                var cols = new List<(string Head, bool Right, Func<List<AvenueWordProject>, string> Val)>();
                if (hasProj)
                {
                    cols.Add(("Projects", true, l => l.Count(x => x.ModuleKey != "club_service").ToString()));
                    cols.Add(("Cost", true, l => N(l.Where(x => x.ModuleKey != "club_service").Sum(x => x.ProjectCost ?? 0))));
                    cols.Add(("Beneficiaries", true, l => N(l.Where(x => x.ModuleKey != "club_service").Sum(x => x.DirectBeneficiaries ?? 0))));
                }
                if (hasMeet) cols.Add(("Meetings", true, l => l.Count(x => x.ModuleKey == "club_service").ToString()));
                const int numW = 1300;
                var w = new[] { 500, 9746 - 500 - numW * cols.Count }.Concat(cols.Select(_ => numW)).ToArray();
                var t = new Table(TableProps(), Grid(w));
                t.Append(HeaderRow(new[] { (w[0], "#", false), (w[1], "Club", false) }.Concat(cols.Select((c, k) => (w[k + 2], c.Head, c.Right))).ToArray()));
                int i = 1;
                foreach (var c in withEntries)
                {
                    var l = items.Where(x => x.ClubId == c.Id).ToList();
                    var cells = new List<TableCell> { TextCell(w[0], (i++).ToString(), color: Muted), LinkCell(w[1], c.Name, $"av_club_{c.Id}") };
                    for (var k = 0; k < cols.Count; k++) cells.Add(TextCell(w[k + 2], cols[k].Val(l), right: true, bold: k == 0));
                    t.Append(new TableRow(cells.ToArray()));
                }
                if (withEntries.Count > 0) body.Append(t);
            }

            if (items.Count == 0) body.Append(MutedPara("No projects or meetings in this period for the selected avenues."));

            // ── Details ──
            if (multiClub)
            {
                foreach (var c in clubs)
                {
                    var l = items.Where(x => x.ClubId == c.Id).ToList();
                    if (l.Count == 0) continue;
                    Heading(body, ClubTitle(c.Name), $"{l.Count} entr{(l.Count == 1 ? "y" : "ies")}", upper: false, anchor: $"av_club_{c.Id}", markId: markId++);
                    AvenueBlocks(main, body, mediaBase, l, avenues, anchorOf, ref imgId);
                }
            }
            else
            {
                foreach (var (key, label) in avenues)
                {
                    var l = items.Where(x => x.ModuleKey == key).ToList();
                    if (l.Count == 0) continue;   // an avenue with no entries shows only in the overview (user 2026-11-23)
                    Heading(body, label, $"{l.Count} entr{(l.Count == 1 ? "y" : "ies")}", anchor: $"av_sec_{key}", markId: markId++);
                    EntryList(body, l, anchorOf);
                    int n = 1;
                    foreach (var p in l) AvenueCard(main, body, mediaBase, p, n++, anchorOf[p], ref imgId);
                }
            }

            body.Append(SectionProps());
            main.Document = new Document(body);
            main.Document.Save();
        }
        return ms.ToArray();
    }

    // District: one club's entries, avenue by avenue - a list (links), then the cards.
    private static void AvenueBlocks(MainDocumentPart main, Body body, string mediaBase, List<AvenueWordProject> l,
        IReadOnlyList<(string Key, string Label)> avenues, Dictionary<AvenueWordProject, string> anchorOf, ref uint imgId)
    {
        foreach (var (key, label) in avenues)
        {
            var a = l.Where(x => x.ModuleKey == key).ToList();
            if (a.Count == 0) continue;
            SubHeadingV2(body, $"{label} ({a.Count})");
            EntryList(body, a, anchorOf);
            int n = 1;
            foreach (var p in a) AvenueCard(main, body, mediaBase, p, n++, anchorOf[p], ref imgId);
        }
    }

    // A compact list of the entries: # · date · title (link to its card) · key figure.
    private static void EntryList(Body body, List<AvenueWordProject> l, Dictionary<AvenueWordProject, string> anchorOf)
    {
        bool meeting = l.FirstOrDefault()?.ModuleKey == "club_service";
        var w = new[] { 500, 1400, 5046, 1400, 1400 };
        var t = new Table(TableProps(), Grid(w));
        t.Append(HeaderRow(meeting
            ? new[] { (w[0], "#", false), (w[1], "Date", false), (w[2], "Meeting", false), (w[3], "Type", false), (w[4], "Attendance", true) }
            : new[] { (w[0], "#", false), (w[1], "Date", false), (w[2], "Project", false), (w[3], "Beneficiaries", true), (w[4], "Cost", true) }));
        int i = 1;
        foreach (var p in l)
            t.Append(new TableRow(TextCell(w[0], (i++).ToString(), color: Muted), TextCell(w[1], Day(p.ProjectDate)),
                LinkCell(w[2], p.Title, anchorOf[p]),
                meeting ? TextCell(w[3], MeetingTypeLabels.TryGetValue((p.MeetingType ?? "").ToLowerInvariant(), out var mt) ? mt : Dash(p.MeetingType))
                        : TextCell(w[3], (p.DirectBeneficiaries ?? 0).ToString("N0", CultureInfo.InvariantCulture), right: true),
                meeting ? TextCell(w[4], p.Attendance?.ToString() ?? "—", right: true)
                        : TextCell(w[4], (p.ProjectCost ?? 0).ToString("N0", CultureInfo.InvariantCulture), right: true)));
        body.Append(t);
    }

    // One entry in the CMR card design with EVERY field (zeros shown) and all its photos.
    private static void AvenueCard(MainDocumentPart main, Body body, string mediaBase, AvenueWordProject p, int index, string anchor, ref uint imgId)
    {
        bool meeting = p.ModuleKey == "club_service";
        var head = new Paragraph(new ParagraphProperties(new KeepNext(),
                new ParagraphBorders(new LeftBorder { Val = BorderValues.Single, Size = 24, Color = Gold, Space = 6 }),
                new SpacingBetweenLines { Before = "240", After = "20" }),
            R($"{index}.  {(string.IsNullOrWhiteSpace(p.Title) ? "(untitled)" : p.Title)}", 23, bold: true, color: Navy));
        Mark(head, anchor, 100000 + int.Parse(anchor["av_item_".Length..]));   // unique id per entry
        body.Append(head);

        var meta = new List<string> { Day(p.ProjectDate) };
        if (meeting && !string.IsNullOrWhiteSpace(p.MeetingType))
            meta.Add((MeetingTypeLabels.TryGetValue(p.MeetingType!.ToLowerInvariant(), out var lbl) ? lbl : p.MeetingType!) + " meeting");
        if (!string.IsNullOrWhiteSpace(p.ClubName)) meta.Add(ClubTitle(p.ClubName));
        body.Append(new Paragraph(new ParagraphProperties(new KeepNext(), new SpacingBetweenLines { Before = "0", After = "80" }),
            R(string.Join("   ·   ", meta), 18, italic: true, color: Muted)));

        // ROW: the ISO code of the project's currency (district default when blank), never a symbol.
        string cur = (string.IsNullOrWhiteSpace(p.Currency) ? Brand.DefaultCurrency : p.Currency!.Trim().ToUpperInvariant()) + " ";
        string N(decimal v) => v.ToString("N0", CultureInfo.InvariantCulture);
        var f = new List<(string, string)>();
        void Add(string label, string? v) { if (!string.IsNullOrWhiteSpace(v)) f.Add((label, v!.Trim())); }
        if (meeting)
        {
            Add("Location", p.Location);
            f.Add(("Attendance", (p.Attendance ?? 0) + (p.AttendancePercentage is > 0 ? $" ({p.AttendancePercentage:0.##}%)" : "")));
        }
        else
        {
            Add("Project type", ProjectTypeLabel(p.ProjectType));
            Add("Area of Focus", FirstNonEmpty(p.AreaOfFocusName, p.OtherAreaOfFocus));
            Add("Location", p.Location);
            Add("Funding", p.FundingName);
            f.Add(("Project cost", cur + N(p.ProjectCost ?? 0)));
            f.Add(("Direct beneficiaries", N(p.DirectBeneficiaries ?? 0)));
            f.Add(("Man hours", N(p.ManHours ?? 0)));
            f.Add(("Rotarians involved", N(p.RotariansInvolved ?? 0)));
            f.Add(("Rotaractors involved", N(p.RotaractorsInvolved ?? 0)));
            f.Add(("RCC involved", N(p.RccInvolved ?? 0)));
            f.Add(("Joint project", p.IsJointProject ? (string.IsNullOrWhiteSpace(p.CoHostName) ? "Yes" : $"Yes - with {p.CoHostName}") : "No"));
            Add("Global grant", p.GlobalGrant);
            if (p.AmountSanctioned is > 0) f.Add(("Grant sanctioned", cur + N(p.AmountSanctioned.Value)));
            if (p.AmountSpent is > 0) f.Add(("Amount spent", cur + N(p.AmountSpent.Value)));
            Add("CSR partner", p.CsrCompany);
            Add("Host clubs / districts", p.HostClubs);
            Add("Partner clubs / districts", p.PartnerClubs);
        }
        var t = new Table(TableProps(), Grid(1800, 3073, 1800, 3073));
        for (int i = 0; i < f.Count; i += 2)
        {
            var (l1, v1) = f[i];
            var row = new TableRow(new TableRowProperties(new CantSplit()), LabelCellV2(1800, l1), ValueCellV2(3073, v1));
            if (i + 1 < f.Count) { var (l2, v2) = f[i + 1]; row.Append(LabelCellV2(1800, l2), ValueCellV2(3073, v2)); }
            else row.Append(TextCell(1800, "", fill: HeadFill), TextCell(3073, ""));
            t.Append(row);
        }
        body.Append(t);

        if (!string.IsNullOrWhiteSpace(p.Description))
            body.Append(new Paragraph(new ParagraphProperties(new SpacingBetweenLines { Before = "100", After = "80" }, new Justification { Val = JustificationValues.Both }),
                R(p.Description!, 20)));
        DocsLine(main, body, mediaBase, ("Agenda", p.AgendaDocument), ("Minutes of Meeting", p.MinutesDocument));
        foreach (var ph in p.Photos)
        {
            if (ph.ImageBytes == null || ph.ImageBytes.Length == 0) continue;
            AppendImage(main, body, ph, ref imgId);
        }
        body.Append(new Paragraph(new ParagraphProperties(new SpacingBetweenLines { Before = "60", After = "120" }, new Justification { Val = JustificationValues.Right }),
            Link("↑ Back to overview", "av_overview", 16)));
    }

    private static string? ProjectTypeLabel(string? t) => (t ?? "").Trim().ToLowerInvariant() switch
    {
        "" => null,
        "one_time" or "onetime" or "one time" => "One Time",
        "ongoing" => "Ongoing",
        "repeat" or "repeated" => "Repeat",
        _ => t,
    };
}
