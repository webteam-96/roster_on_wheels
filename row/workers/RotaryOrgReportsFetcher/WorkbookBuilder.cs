using System.Data;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using ExcelDataReader;

namespace RotaryOrgReportsFetcher;

// One Excel per login (user 2026-11-24): first a "Summary" sheet (every report, where it is on Rotary.org, its
// status, rows, and a link to its sheet), then ONE SHEET PER REPORT named after the report. Each report's figures
// are copied exactly as Rotary.org exported them (all its sheets; a second sheet becomes "Name (2)").
public static class WorkbookBuilder
{
    private static readonly XLColor Navy = XLColor.FromHtml("#0B2A5E");
    private static readonly XLColor Gold = XLColor.FromHtml("#F7A81B");

    static WorkbookBuilder() => System.Text.Encoding.RegisterProvider(System.Text.CodePagesEncodingProvider.Instance);   // .xls files

    public static void Build(string path, string title, string subtitle, List<ReportResult> results, string? timing = null)
    {
        using var wb = new XLWorkbook();
        var summary = wb.Worksheets.Add("Summary");
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Summary" };
        var sheetOf = new Dictionary<ReportResult, string>();
        var rowsOf = new Dictionary<ReportResult, int>();

        foreach (var r in results.Where(x => x.File != null))
        {
            try
            {
                var tables = Read(r.File!);
                var first = true;
                var total = 0;
                for (var t = 0; t < tables.Count; t++)
                {
                    var dt = tables[t];
                    if (dt.Rows.Count == 0 && tables.Count > 1) continue;
                    var name = UniqueName(tables.Count > 1 && !first ? $"{r.Report.Name} ({t + 1})" : r.Report.Name, used);
                    var ws = wb.Worksheets.Add(name);
                    if (first) sheetOf[r] = name;
                    first = false;
                    total += Copy(dt, ws);
                }
                rowsOf[r] = total;
            }
            catch (Exception ex)
            {
                r.Status = "Failed";
                r.Note = "Downloaded, but the file could not be read: " + RotarySession.Trunc(ex.Message.Split('\n')[0], 150);
            }
        }

        // Summary
        string[] head = { "#", "Report (sheet)", "Where on Rotary.org", "Section", "Status", "Rows", "Time (sec)", "Tries", "Note" };
        var tr = summary.Range(1, 1, 1, head.Length); tr.Merge(); tr.Value = title;
        tr.Style.Font.Bold = true; tr.Style.Font.FontSize = 15; tr.Style.Font.FontColor = XLColor.White; tr.Style.Fill.BackgroundColor = Navy;
        var sr = summary.Range(2, 1, 2, head.Length); sr.Merge(); sr.Value = subtitle; sr.Style.Font.Italic = true;
        int ok = results.Count(x => x.Status == "Downloaded"), na = results.Count(x => x.Status == "Not available"), bad = results.Count(x => x.Status == "Failed"), same = results.Count(x => x.Status == "Same report");
        var cr = summary.Range(3, 1, 3, head.Length); cr.Merge();
        cr.Value = $"{results.Count} reports  ·  {ok} downloaded  ·  {na} not available on Rotary.org  ·  {bad} failed" + (same > 0 ? $"  ·  {same} same as a report above (not downloaded again)" : "") +
                   (results.Count > same ? $"  ·  {Math.Round(ok * 100.0 / (results.Count - same))}% downloaded" : "");
        cr.Style.Font.Bold = true;
        if (timing != null)
        {
            var tm = summary.Range(4, 1, 4, head.Length); tm.Merge(); tm.Value = timing;
            tm.Style.Font.Bold = true; tm.Style.Font.FontColor = XLColor.FromHtml("#1D4ED8");
        }
        for (var i = 0; i < head.Length; i++) summary.Cell(5, i + 1).Value = head[i];
        var hr = summary.Range(5, 1, 5, head.Length);
        hr.Style.Font.Bold = true; hr.Style.Fill.BackgroundColor = Gold; hr.Style.Font.FontColor = Navy;
        var row = 6;
        foreach (var r in results)
        {
            summary.Cell(row, 1).Value = row - 5;
            var c = summary.Cell(row, 2);
            c.Value = r.Report.Name;
            if (sheetOf.TryGetValue(r, out var sh)) { c.SetHyperlink(new XLHyperlink($"'{sh}'!A1")); c.Style.Font.FontColor = XLColor.FromHtml("#1D4ED8"); c.Style.Font.Underline = XLFontUnderlineValues.Single; }
            summary.Cell(row, 3).Value = r.Report.Source;
            summary.Cell(row, 4).Value = r.Report.Section;
            var st = summary.Cell(row, 5);
            st.Value = r.Status; st.Style.Font.Bold = true;
            st.Style.Font.FontColor = XLColor.FromHtml(r.Status == "Downloaded" ? "#15803D" : r.Status == "Not available" ? "#B45309" : r.Status == "Same report" ? "#475569" : "#C00000");
            if (rowsOf.TryGetValue(r, out var n)) summary.Cell(row, 6).Value = n;
            if (r.Seconds > 0) summary.Cell(row, 7).Value = Math.Round(r.Seconds);
            if (r.Attempts > 0) summary.Cell(row, 8).Value = r.Attempts;
            summary.Cell(row, 9).Value = r.Note;
            row++;
        }
        var all = summary.Range(5, 1, Math.Max(5, row - 1), head.Length);
        all.Style.Border.OutsideBorder = XLBorderStyleValues.Thin; all.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        all.Style.Border.InsideBorderColor = XLColor.FromHtml("#CBD5E1"); all.Style.Border.OutsideBorderColor = XLColor.FromHtml("#CBD5E1");
        summary.Column(1).Width = 5; summary.Column(2).Width = 52; summary.Column(3).Width = 24; summary.Column(4).Width = 28;
        summary.Column(5).Width = 14; summary.Column(6).Width = 9; summary.Column(7).Width = 11; summary.Column(8).Width = 7; summary.Column(9).Width = 70;
        summary.SheetView.FreezeRows(5);
        if (row > 6) all.SetAutoFilter();
        summary.SetTabActive();

        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        wb.SaveAs(path);
    }

    private static List<DataTable> Read(byte[] bytes)
    {
        using var ms = new MemoryStream(bytes);
        using var reader = ExcelReaderFactory.CreateReader(ms);
        var ds = reader.AsDataSet(new ExcelDataSetConfiguration { ConfigureDataTable = _ => new ExcelDataTableConfiguration { UseHeaderRow = false } });
        return ds.Tables.Cast<DataTable>().ToList();
    }

    // Cells exactly as exported (numbers stay numbers, dates stay dates). Returns the data rows (non-empty).
    private static int Copy(DataTable dt, IXLWorksheet ws)
    {
        var rows = 0;
        for (var r = 0; r < dt.Rows.Count; r++)
        {
            var any = false;
            for (var c = 0; c < dt.Columns.Count; c++)
            {
                var v = dt.Rows[r][c];
                if (v == null || v == DBNull.Value) continue;
                var cell = ws.Cell(r + 1, c + 1);
                switch (v)
                {
                    case double d: cell.Value = d; break;
                    case int i: cell.Value = i; break;
                    case long l: cell.Value = l; break;
                    case decimal m: cell.Value = m; break;
                    case DateTime dtv: cell.Value = dtv; cell.Style.DateFormat.Format = "dd-mmm-yyyy"; break;
                    case bool b: cell.Value = b; break;
                    default: var s = v.ToString(); if (string.IsNullOrEmpty(s)) continue; cell.Value = s; break;
                }
                any = true;
            }
            if (any) rows++;
        }
        if (dt.Rows.Count > 0)
        {
            try { ws.Columns(1, Math.Max(1, dt.Columns.Count)).AdjustToContents(1, Math.Min(dt.Rows.Count, 200), 8, 60); } catch { }
            ws.SheetView.FreezeRows(0);
        }
        return rows;
    }

    // Excel sheet names: max 31 characters, none of : \ / ? * [ ], unique (case-insensitive).
    private static string UniqueName(string name, HashSet<string> used)
    {
        var n = Regex.Replace(name, @"[:\\/?*\[\]]", "-").Trim().Trim('\'');
        if (n == "") n = "Report";
        if (n.Length > 31) n = n[..31].Trim();
        var cand = n;
        for (var i = 2; used.Contains(cand); i++)
        {
            var suffix = $" ({i})";
            cand = (n.Length + suffix.Length > 31 ? n[..(31 - suffix.Length)].Trim() : n) + suffix;
        }
        used.Add(cand);
        return cand;
    }
}
