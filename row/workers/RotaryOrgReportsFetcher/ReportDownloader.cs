using System.Text.RegularExpressions;
using Microsoft.Playwright;

namespace RotaryOrgReportsFetcher;

public sealed class ReportResult
{
    public ReportRef Report { get; set; } = new();
    public string Status { get; set; } = "";        // Downloaded / Not available / Failed
    public string Note { get; set; } = "";
    public byte[]? File { get; set; }
    public string Extension { get; set; } = "";     // .xlsx / .xls
    public int Attempts { get; set; }
    public double Seconds { get; set; }             // time taken for this report (user 2026-11-24: note the timings)
}

// Opens ONE report at a time (Rotary's report server errors when several open at once - seen 2026-11-24) and gets
// its Excel. Every Rotary report opens in SAP BusinessObjects (reports.rotary.org ... openDocument.jsp). Two ways,
// tried in order:
//   A. the same openDocument address the page opened, asked for as Excel (sOutputFormat=E) in the same signed-in
//      browser session - no clicking;
//   B. the report viewer's own Export -> Excel, as a person would click it (the file arrives as a download).
// Retries a few times with a pause (the report server often fails the first open); signs in again when the
// session has expired. Nothing is changed on Rotary.org.
public sealed class ReportDownloader(RotarySession rs, Settings s)
{
    private static readonly Regex OpenDoc = new(@"openDocument\.jsp", RegexOptions.IgnoreCase);
    private static readonly Regex NotAvailable = new(@"under construction|report is not available|unable to download your report|not authori[sz]ed|access denied|you do not have (access|permission)",
        RegexOptions.IgnoreCase);

    /// <summary>Typed into an "Enter a numeric value manually" prompt (Organization ID): district number / club Rotary ID.</summary>
    public string OrgId { get; init; } = "";
    /// <summary>Typed into a "Country" prompt. ROW: per login (Logins:Country); blank = prompt left unanswered.</summary>
    public string Country { get; init; } = "";
    private string _unfillable = "";

    // What to type into a manual-value prompt, by its name (user 2026-11-27: the district number went into EVERY box -
    // Donor Summary got the district number as an amount and as a country). null = we cannot know it (Grant ID).
    private string? ManualValueFor(string name)
    {
        var n = name.ToLowerInvariant();
        if (n.Contains("organization id") || n.Contains("organisation id") || n.Contains("club id") || n.Contains("district id")
            || n.Contains("district number")) return OrgId;
        if (n.Contains("from") && (n.Contains("amt") || n.Contains("amount"))) return "0";
        if (n.Contains("to") && (n.Contains("amt") || n.Contains("amount"))) return "999999999";
        if (n.Contains("country")) return Country == "" ? null : Country;
        return null;
    }

    private int _try;
    private string _step = "";
    private void Step(string what) { _step = what; Log.Info("    " + what); }

    // True = really signed out: signed in again from scratch (the caller ends this try). A page that only LOOKED signed
    // out while loading, or that the page's own "Sign In" fixed, goes on (the report is opened again when needed).
    private async Task<bool> SignedOutAsync(IPage page, ReportRef? reopen)
    {
        var c = await RotarySession.CheckSignedInAsync(page);
        if (c == RotarySession.SignInCheck.SignedIn) return false;
        if (c == RotarySession.SignInCheck.SignedInNow)
        {
            if (reopen != null)
            {
                Step("signed in on my.rotary.org - opening the report again");
                try { await page.GotoAsync(reopen.Url, new PageGotoOptions { Timeout = 120_000, WaitUntil = WaitUntilState.DOMContentLoaded }); } catch { }
            }
            return false;
        }
        Log.Warn("  signed out of Rotary.org - signing in again.");
        await rs.LoginAsync();
        return true;
    }
    private const string SignedInAgain = "Signed out of Rotary.org; signed in again";
    private const string NoViewerNote = "The report did not open the Rotary report viewer (no Excel export on this page)";
    private static string Safe(string n) => string.Concat(n.Select(ch => char.IsLetterOrDigit(ch) ? ch : '_')) is var x && x.Length > 40 ? x[..40] : string.Concat(n.Select(ch => char.IsLetterOrDigit(ch) ? ch : '_'));

    public async Task<ReportResult> DownloadAsync(ReportRef r)
    {
        var res = new ReportResult { Report = r };
        var freeRetries = 1;   // a sign-in again does not use up one of the report's tries
        var signOuts = 0;
        for (var attempt = 1; attempt <= s.Retries; attempt++)
        {
            res.Attempts = attempt; _try = attempt;
            try
            {
                // Safety timer (2026-11-26: a Membership & Foundation report hung with no log for 15+ min): one try
                // may take at most the report wait + 4 min; after that the browser is restarted (signed in again)
                // and the next try starts - one stuck report can never stop the whole run.
                var work = TryOnceAsync(r);
                var limit = TimeSpan.FromSeconds(s.ReportTimeoutSeconds + 240);
                if (await Task.WhenAny(work, Task.Delay(limit)) != work)
                {
                    _ = work.ContinueWith(t => _ = t.Exception, TaskScheduler.Default);   // its later error is not needed
                    Log.Warn($"  no answer for {limit.TotalMinutes:0} min (last step: {_step}) - restarting the browser.");
                    try { await rs.LoginAsync(); } catch (RotaryLoginException) { throw; } catch (Exception ex) { Log.Warn($"  restart failed: {ex.Message.Split('\n')[0]}"); }
                    throw new TimeoutException($"Stuck at: {_step} - browser restarted");
                }
                var (file, ext, note, unavailable) = await work;
                if (file != null) { res.Status = "Downloaded"; res.File = file; res.Extension = ext; res.Note = note; return res; }
                res.Note = note;
                if (unavailable) { res.Status = "Not available"; return res; }
                // A report that signs us out EVERY time it opens (2026-11-27: 5 "Club Reports" with the DG login,
                // 3 tries x ~13 min each) is not opening for this login - stop after the 2nd time.
                if (note == SignedInAgain && ++signOuts >= 2)
                {
                    Log.Warn($"  attempt {attempt} failed: {note} (twice for this report)");
                    res.Status = "Failed"; res.Note = "Rotary.org asked to sign in again every time this report opened - it does not open for this login"; return res;
                }
                if (note == SignedInAgain && freeRetries-- > 0) { attempt--; continue; }
                // The page opened fine but is not a report-viewer report (2026-11-26: "My Rotary Account Status",
                // "Membership Inquiries" - 3 tries x ~5 min each for nothing): one try only, marked for the developer.
                // The prompts' Run button stayed disabled: another try gives the same answer - one try only.
                if (note != null && note.Contains("could not click Run on the prompts")) { Log.Warn($"  attempt {attempt} failed: {note}"); res.Status = "Failed"; return res; }
                // Asks for one Grant ID (Grant Detail, 2026-11-27): a per-item report - one try, "Not available".
                if (note != null && note.Contains("one value at a time")) { Log.Info($"  -> {note}"); res.Status = "Not available"; return res; }
                if (note == NoViewerNote) { Log.Warn($"  attempt {attempt} failed: {note}"); res.Status = "Failed"; res.Note = note + " - not a report-viewer report (see the troubleshooting files)"; return res; }
            }
            catch (RotaryLoginException) { throw; }
            catch (Exception ex) { res.Note = RotarySession.Trunc(ex.Message.Split('\n')[0], 300); }
            Log.Warn($"  attempt {attempt} failed: {res.Note}");
            if (attempt < s.Retries) await Task.Delay(TimeSpan.FromSeconds(15 * attempt));
        }
        res.Status = "Failed";
        return res;
    }

    private async Task<(byte[]? File, string Ext, string Note, bool Unavailable)> TryOnceAsync(ReportRef r)
    {
        // 0. Fastest (checked in Chrome 2026-11-25): the report link sends the browser to the report server
        //    (.../opendoc/custom.jsp or openDocument.jsp ?...&token=...&iDocID=...). Ask THAT first request for Excel
        //    (sOutputFormat=E) - the server then sends the Excel file itself, no viewer and no clicking.
        _step = "asking the report server for Excel";
        // At most 2.5 min (2026-11-26: this step hung for the whole 8-min safety limit several times), then the viewer.
        var firstTask = AskExcelFirstAsync(r);
        if (await Task.WhenAny(firstTask, Task.Delay(TimeSpan.FromSeconds(150))) != firstTask)
        {
            _ = firstTask.ContinueWith(t => _ = t.Exception, TaskScheduler.Default);
            try { await rs.Context.UnrouteAllAsync(new BrowserContextUnrouteAllOptions { Behavior = UnrouteBehavior.IgnoreErrors }); } catch { }
            Log.Info("    the report server did not answer in 2.5 min - trying the report viewer.");
        }
        var first = firstTask.IsCompletedSuccessfully ? firstTask.Result : (File: (byte[]?)null, Ext: "", Note: "no answer in 2.5 min", Unavailable: false);
        if (first.File != null) return (first.File, first.Ext, "Excel straight from the report server", false);
        if (first.Unavailable) return (null, "", first.Note, true);
        Log.Info($"  Excel-first did not give a file ({first.Note}) - trying the report viewer.");
        string? openDocUrl = null;
        var seen = new List<(string Url, string Body)>();   // every address the report opened - for the troubleshooting dump
        void OnRequest(object? _, IRequest q) { lock (seen) if (seen.Count < 400) seen.Add((q.Method + " " + q.Url, q.PostData ?? "")); if (openDocUrl == null && OpenDoc.IsMatch(q.Url) && q.Url.Contains("iDocID", StringComparison.OrdinalIgnoreCase)) openDocUrl = q.Url; }
        var ctx = rs.Context;   // a re-login replaces rs.Context; this attempt keeps using (and cleans up) its own
        ctx.Request += OnRequest;
        var pagesBefore = ctx.Pages.ToHashSet();
        Step("opening a new browser tab");
        var page = await ctx.NewPageAsync();
        try
        {
            Step("opening the report page");
            // RCC report (#/report/<id>): RCC ignores a #/ address on its first load, so open RCC and move there.
            var hashAt = r.Url.IndexOf("rcc.rotary.org/#/", StringComparison.OrdinalIgnoreCase);
            if (hashAt >= 0) await ReportCatalog.OpenRccRouteAsync(page, r.Url[(hashAt + "rcc.rotary.org/".Length)..]);
            else await page.GotoAsync(r.Url, new PageGotoOptions { Timeout = 120_000, WaitUntil = WaitUntilState.DOMContentLoaded });
            Step($"report page opened ({RotarySession.UrlOnly(page.Url)}) - checking sign-in");
            if (await SignedOutAsync(page, r)) return (null, "", SignedInAgain, false);
            Step("waiting for the report viewer");
            var nextNote = DateTime.UtcNow.AddSeconds(60);

            var until = DateTime.UtcNow + TimeSpan.FromSeconds(s.ReportTimeoutSeconds);
            var clickedRun = false;
            while (openDocUrl == null && DateTime.UtcNow < until)
            {
                await page.WaitForTimeoutAsync(2000);
                if (DateTime.UtcNow > nextNote) { nextNote = DateTime.UtcNow.AddSeconds(60); Step($"still waiting for the report viewer (page: {RotarySession.UrlOnly(page.Url)})"); }
                // Membership & Foundation reports (seen 2026-11-26, Donor History): the viewer opens in a NEW TAB at
                // reports.rotary.org/BOE/OpenDocument/.../openDocument.jsp?logonSuccessful=true - no iDocID in the address.
                var viewerTab = ctx.Pages.FirstOrDefault(p => !pagesBefore.Contains(p) && OpenDoc.IsMatch(p.Url)
                    && p.Url.Contains("reports.rotary.org", StringComparison.OrdinalIgnoreCase));
                if (viewerTab != null) { openDocUrl = viewerTab.Url; break; }
                if (await SignedOutAsync(page, r)) return (null, "", SignedInAgain, false);
                var text = await BodyTextAsync(page);
                if (NotAvailable.IsMatch(text) || page.Url.Contains("UnderConstruction", StringComparison.OrdinalIgnoreCase))
                    return (null, "", "Rotary.org: " + RotarySession.Trunc(NotAvailable.Match(text).Value is { Length: > 0 } m ? m : "report under construction", 120), true);
                // Multi-role login: the role picker ("Verify & Continue") - the role is already in the address.
                await ClickIfVisibleAsync(page, "^(verify (&|and) continue|continue)$");
                // Some report pages ask to run / view the report first.
                if (!clickedRun) clickedRun = await ClickIfVisibleAsync(page, "^(run report|view report|run|generate( report)?|submit|show report)$");
            }
            if (openDocUrl == null)
            {
                // Troubleshooting (2026-11-25): what the report page looked like and every address it opened.
                Step("no report viewer - saving troubleshooting files");
                List<(string Url, string Body)> copy; lock (seen) copy = seen.ToList();
                foreach (var p in ctx.Pages.Where(p => !pagesBefore.Contains(p)).Select((p, i) => (p, i)))
                    await ReportCatalog.DumpAsync(p.p, $"report_{Safe(r.Name)}_try{_try}_page{p.i}", p.i == 0 ? copy : null);
                return (null, "", NoViewerNote, false);
            }

            // The report viewer (SAP BI 4.3, checked in Chrome 2026-11-25): answer its Prompts (if any) -> Run ->
            // Export -> Excel -> Export. The viewer may be in this page or a new tab.
            var viewer = ctx.Pages.FirstOrDefault(p => !pagesBefore.Contains(p) && p != page && OpenDocOrReports(p.Url)) ?? page;
            Step("report viewer opened - exporting to Excel");
            var ui = await ExportViaViewerAsync(viewer);
            if (ui.File != null) return (ui.File, ui.Ext, "Excel via the report viewer" + (ui.Note != "" ? " (" + ui.Note + ")" : ""), false);
            await ReportCatalog.DumpAsync(viewer, $"report_{Safe(r.Name)}_try{_try}_viewer");
            return (null, "", $"Excel export failed: {ui.Note}", false);
        }
        finally
        {
            ctx.Request -= OnRequest;
            foreach (var p in ctx.Pages.Where(p => !pagesBefore.Contains(p)).ToList()) try { await p.CloseAsync(); } catch { }
        }
    }

    private static bool OpenDocOrReports(string url) => url.Contains("reports.rotary.org", StringComparison.OrdinalIgnoreCase) || OpenDoc.IsMatch(url);

    private async Task<(byte[]? File, string Ext, string Note, bool Unavailable)> AskExcelFirstAsync(ReportRef r)
    {
        var ctx = rs.Context;
        var pagesBefore = ctx.Pages.ToHashSet();
        var page = await ctx.NewPageAsync();
        byte[]? got = null; string ext = "";
        var done = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        // Membership & Foundation reports open the report in a NEW TAB (2026-11-26) - watch every tab of this try.
        void Watch(IPage p)
        {
            p.Download += async (_, d) =>
            {
                try { var b = await File.ReadAllBytesAsync(await d.PathAsync()); if (ExcelKind(b) is { } k) { got = b; ext = k; done.TrySetResult(true); } }
                catch { }
            };
            p.Response += async (_, resp) =>
            {
                try
                {
                    if (!resp.Url.Contains("reports.rotary.org", StringComparison.OrdinalIgnoreCase)) return;
                    var ct = resp.Headers.TryGetValue("content-type", out var c) ? c : "";
                    if (!ct.Contains("excel", StringComparison.OrdinalIgnoreCase) && !ct.Contains("spreadsheet", StringComparison.OrdinalIgnoreCase) && !ct.Contains("octet", StringComparison.OrdinalIgnoreCase)) return;
                    var b = await resp.BodyAsync();
                    if (ExcelKind(b) is { } k) { got = b; ext = k; done.TrySetResult(true); }
                }
                catch { }
            };
        }
        void OnNewTab(object? _, IPage p) => Watch(p);
        try
        {
            ctx.Page += OnNewTab;
            await ctx.RouteAsync(u => OpenDoc.IsMatch(u) || u.Contains("/opendoc/custom.jsp", StringComparison.OrdinalIgnoreCase), async route =>
            {
                var u = route.Request.Url;
                if (route.Request.Method == "GET" && u.Contains("iDocID", StringComparison.OrdinalIgnoreCase) && !u.Contains("sOutputFormat=E", StringComparison.OrdinalIgnoreCase))
                {
                    var nu = Regex.Replace(u, @"([?&])(sOutputFormat|sViewer)=[^&]*", "$1").Replace("&&", "&").TrimEnd('&');
                    nu += (nu.Contains('?') ? "&" : "?") + "sOutputFormat=E";
                    await route.ContinueAsync(new RouteContinueOptions { Url = nu });
                }
                else await route.ContinueAsync();
            });
            Watch(page);
            try { await page.GotoAsync(r.Url, new PageGotoOptions { Timeout = 120_000, WaitUntil = WaitUntilState.Commit }); }
            catch (PlaywrightException ex) when (ex.Message.Contains("Download is starting", StringComparison.OrdinalIgnoreCase)) { }
            catch (PlaywrightException) { /* a download page "fails" navigation - the file still arrives */ }
            await Task.WhenAny(done.Task, Task.Delay(TimeSpan.FromSeconds(Math.Min(s.ReportTimeoutSeconds, 75))));
            if (got != null) return (got, ext, "", false);
            if (await SignedOutAsync(page, null)) return (null, "", SignedInAgain, false);
            string text = "";
            try { text = RotarySession.Clean(await page.Locator("body").InnerTextAsync(new LocatorInnerTextOptions { Timeout = 3000 })); } catch { }
            if (NotAvailable.IsMatch(text) || page.Url.Contains("UnderConstruction", StringComparison.OrdinalIgnoreCase))
                return (null, "", "Rotary.org: report under construction / not available", true);
            return (null, "", "no Excel file arrived", false);
        }
        finally
        {
            ctx.Page -= OnNewTab;
            try { await ctx.UnrouteAllAsync(new BrowserContextUnrouteAllOptions { Behavior = UnrouteBehavior.IgnoreErrors }); } catch { }
            foreach (var p in ctx.Pages.Where(p => !pagesBefore.Contains(p)).ToList()) try { await p.CloseAsync(); } catch { }
        }
    }

    // SAP BI 4.3 Web Intelligence viewer (checked in Chrome 2026-11-25, Club Membership Profile):
    //   - the viewer is in a frame with the toolbar button "Export (Ctrl+E)";
    //   - a report that needs input first shows a "Prompts" dialog (e.g. "Enter Month:" JANUARY..DECEMBER as radios) with
    //     Run / Cancel - we pick the CURRENT month / the CURRENT Rotary year when offered, else the first value;
    //   - Export opens "Export to: Excel | PDF | TXT" (Excel already selected) with an Export button -> the file downloads.
    private async Task<(byte[]? File, string Ext, string Note)> ExportViaViewerAsync(IPage page)
    {
        var until = DateTime.UtcNow + TimeSpan.FromSeconds(s.ReportTimeoutSeconds);
        _unfillable = "";
        IFrame? f = null;
        var answered = new List<string>();
        var rounds = 0;
        var busyNote = DateTime.UtcNow.AddSeconds(45);
        while (DateTime.UtcNow < until)
        {
            await page.WaitForTimeoutAsync(2000);
            f = null;
            foreach (var fr in page.Frames)
                try { if (await fr.Locator("[title^='Export']").CountAsync() > 0) { f = fr; break; } } catch { }
            if (f == null) continue;
            var dlg = f.Locator("[role='dialog']");
            var open = 0;
            try { open = await dlg.CountAsync(); } catch { }
            if (open == 0) break;                                   // report shown, no dialog
            string dtext = "";
            try { dtext = RotarySession.Clean(await dlg.Last.InnerTextAsync(new LocatorInnerTextOptions { Timeout = 3000 })); } catch { }
            if (dtext.StartsWith("Prompts", StringComparison.OrdinalIgnoreCase) || dtext.Contains(" Run Cancel", StringComparison.OrdinalIgnoreCase))
            {
                if (rounds++ > 4) return (null, "", "the report kept asking for input (prompts) - " + RotarySession.Trunc(dtext, 120));
                var picked = await AnswerPromptsAsync(f, dlg.Last);
                if (picked != "") answered.Add(picked);
                var runBtn = dlg.Last.GetByRole(AriaRole.Button, new LocatorGetByRoleOptions { Name = "Run", Exact = true });
                // A prompt with no list, only "Enter a numeric value manually" + Add (Organization ID - Grants by Sponsor /
                // Grant Detail / Donor Summary, 2026-11-27): open it, type the district number / club ID, press Add.
                if (!await RunEnabledAsync(runBtn))
                {
                    var typed = await TypeManualValuesAsync(f, dlg.Last);
                    if (typed != "") answered.Add(typed);
                    // A value we cannot know (e.g. Grant Detail's "Grant ID" - one grant per report): say so clearly.
                    if (_unfillable != "" && !await RunEnabledAsync(runBtn))
                        return (null, "", $"the report asks for '{_unfillable}' (one value at a time) - it cannot be downloaded for the whole district");
                }
                // Run still disabled (2026-11-27, Grants by Sponsor "Organization Type: Club / District" - the tick did
                // not register): click each value's ROW, then its label text, until Run is enabled.
                if (!await RunEnabledAsync(runBtn))
                {
                    var extra = await TickRowsAsync(f, dlg.Last, runBtn);
                    if (extra != "") answered.Add(extra);
                }
                Step($"prompts answered ({(picked == "" ? "nothing found to tick" : picked)}) - Run enabled: {await RunEnabledAsync(runBtn)}");
                try { await runBtn.ClickAsync(new LocatorClickOptions { Timeout = 10_000 }); }
                catch (Exception ex) { return (null, "", "could not click Run on the prompts: " + ex.Message.Split('\n')[0]); }
                await page.WaitForTimeoutAsync(5000);
            }
            else if (DateTime.UtcNow > busyNote)
            {
                busyNote = DateTime.UtcNow.AddSeconds(45);
                Step($"viewer still busy: {RotarySession.Trunc(dtext == "" ? "(window without text)" : dtext, 80)}");
            }
        }
        if (f == null) return (null, "", "the report viewer did not load");
        Step("report shown - opening the Export window");

        var step = "opening the Export window";
        var got = new TaskCompletionSource<IDownload>(TaskCreationOptions.RunContinuationsAsynchronously);
        void OnDl(object? _, IDownload d) => got.TrySetResult(d);
        void Hook(IPage p) => p.Download += OnDl;
        void OnPage(object? _, IPage p) => Hook(p);
        var ctx = page.Context;
        foreach (var p in ctx.Pages) Hook(p);
        ctx.Page += OnPage;   // the file may come in a new tab
        try
        {
            await f.Locator("[title^='Export']").First.ClickAsync(new LocatorClickOptions { Timeout = 15_000 });
            var dlg = f.Locator("[role='dialog']").Filter(new LocatorFilterOptions { HasText = "Export to" }).Last;
            await dlg.WaitForAsync(new LocatorWaitForOptions { Timeout = 30_000 });
            await page.WaitForTimeoutAsync(1500);
            step = "choosing Excel";
            try { await dlg.Locator("[role='option']").Filter(new LocatorFilterOptions { HasTextRegex = new Regex("^\\s*Excel\\s*$") }).First.ClickAsync(new LocatorClickOptions { Timeout = 5000 }); } catch { }
            await page.WaitForTimeoutAsync(800);
            step = "clicking Export";
            // The dialog's Export button holds "Export" twice (visible text + a hidden screen-reader label), so it is found by
            // SAP's own marker class (seen in the server's debug HTML 2026-11-25), else by its accessible name.
            var btn = f.Locator("button.wingTestConfirmExportButton").Last;
            if (await btn.CountAsync() == 0) btn = dlg.GetByRole(AriaRole.Button, new LocatorGetByRoleOptions { Name = "Export", Exact = true }).Last;
            try { await btn.ClickAsync(new LocatorClickOptions { Timeout = 10_000 }); }
            catch { await btn.EvaluateAsync("b => b.click()", null, new LocatorEvaluateOptions { Timeout = 10_000 }); }
            step = "waiting for the Excel file";
            Step("Export clicked - waiting for the Excel file");
            var first = await Task.WhenAny(got.Task, Task.Delay(TimeSpan.FromSeconds(s.ReportTimeoutSeconds)));
            if (first != got.Task)
            {
                // Still open? one more real click on Export, then wait again.
                if (await dlg.IsVisibleAsync()) { try { await btn.ClickAsync(new LocatorClickOptions { Timeout = 10_000, Force = true }); } catch { } }
                first = await Task.WhenAny(got.Task, Task.Delay(TimeSpan.FromSeconds(90)));
                if (first != got.Task) return (null, "", "no file came from the viewer's Export (after " + step + ")");
            }
            var d = await got.Task;
            // The file has started - but a download that never finishes must not hold the run (2026-11-26).
            Step("Excel file arriving");
            var pathTask = d.PathAsync();
            if (await Task.WhenAny(pathTask, Task.Delay(TimeSpan.FromSeconds(120))) != pathTask)
                return (null, "", "the Excel file started but did not finish in 2 min");
            var bytes = await File.ReadAllBytesAsync(await pathTask);
            var ext = ExcelKind(bytes);
            var note = answered.Count > 0 ? "prompt: " + string.Join(", ", answered) : "";
            return ext != null ? (bytes, ext, note) : (null, "", $"the viewer's download was not an Excel file ({d.SuggestedFilename})");
        }
        catch (Exception ex) { return (null, "", $"viewer export ({step}): " + RotarySession.Trunc(ex.Message.Split('\n')[0], 150)); }
        finally
        {
            ctx.Page -= OnPage;
            foreach (var p in ctx.Pages) p.Download -= OnDl;
        }
    }

    private static async Task<bool> RunEnabledAsync(ILocator runBtn)
    {
        try
        {
            if (await runBtn.CountAsync() == 0) return false;
            var aria = await runBtn.First.GetAttributeAsync("aria-disabled");
            if (aria == "true") return false;
            return await runBtn.First.IsEnabledAsync(new LocatorIsEnabledOptions { Timeout = 2000 });
        }
        catch { return false; }
    }

    // Every prompt still marked "Please select" in the left list: open it; when it shows the manual-value box
    // ("Enter a numeric value manually"), type OrgId and click Add (+). Returns e.g. "Organization ID = 5656".
    private async Task<string> TypeManualValuesAsync(IFrame f, ILocator dlg)
    {
        if (OrgId == "") return "";
        var done = new List<string>();
        for (var round = 0; round < 4; round++)
        {
            var pending = dlg.GetByText(new Regex("please select", RegexOptions.IgnoreCase));
            if (await pending.CountAsync() == 0) break;
            string name = "";
            try
            {
                name = await pending.First.EvaluateAsync<string>(
                    "e => { const r = e.closest('li,[role=option],[role=listitem],[role=row]') || e.parentElement; return (r.innerText||'').split('\\n')[0].replace(/[:\\s]+$/,'').trim(); }");
            } catch { }
            var value = ManualValueFor(name);
            if (value == null) { _unfillable = name; Step($"prompt '{name}' needs a value we cannot fill in automatically"); break; }
            try { await pending.First.ClickAsync(new LocatorClickOptions { Timeout = 5000 }); } catch { break; }
            await f.Page.WaitForTimeoutAsync(1500);
            var box = dlg.Locator("input[placeholder*='manually' i]");
            if (await box.CountAsync() == 0) { Step($"prompt '{name}' has no manual-value box"); break; }
            try
            {
                await box.First.FillAsync(value, new LocatorFillOptions { Timeout = 5000 });
                await f.Page.WaitForTimeoutAsync(500);
                var add = dlg.Locator("button.wingTestAddActionButton, button[title='Add']").First;
                try { await add.ClickAsync(new LocatorClickOptions { Timeout = 5000 }); }
                catch { await box.First.PressAsync("Enter"); }
                await f.Page.WaitForTimeoutAsync(1500);
                done.Add($"{(name == "" ? "value" : name)} = {value}");
            }
            catch (Exception ex) { Step($"could not type '{value}' into prompt '{name}': {ex.Message.Split('\n')[0]}"); break; }
        }
        if (done.Count > 0) Step("typed into prompts: " + string.Join(", ", done));
        return string.Join(" / ", done);
    }

    // Fallback for a short value list whose tick boxes do not answer to role=checkbox clicks: click each row (on its
    // left edge, where the box is), then the value text, then Space - stopping as soon as Run is enabled.
    private async Task<string> TickRowsAsync(IFrame f, ILocator dlg, ILocator runBtn)
    {
        var rows = dlg.Locator("[role='row'], [role='option'], li.sapMLIB, tr.sapMListTblRow");
        var n = 0;
        try { n = Math.Min(await rows.CountAsync(), 12); } catch { }
        var done = new List<string>();
        for (var i = 0; i < n; i++)
        {
            var row = rows.Nth(i);
            string t = "";
            try { t = RotarySession.Clean(await row.InnerTextAsync(new LocatorInnerTextOptions { Timeout = 2000 })); } catch { }
            // skip the column header ("Organization Type") and empty rows
            if (t == "" || t.Contains("Type", StringComparison.OrdinalIgnoreCase) && i == 0) continue;
            try { if (await row.GetAttributeAsync("aria-selected") == "true") { done.Add(t); continue; } } catch { }
            try { await row.ClickAsync(new LocatorClickOptions { Position = new Position { X = 16, Y = 12 }, Timeout = 4000 }); } catch { }
            await f.Page.WaitForTimeoutAsync(500);
            if (await row.GetAttributeAsync("aria-selected") != "true")
            {
                try { await row.GetByText(t, new LocatorGetByTextOptions { Exact = true }).First.ClickAsync(new LocatorClickOptions { Timeout = 4000 }); } catch { }
                await f.Page.WaitForTimeoutAsync(500);
            }
            if (await row.GetAttributeAsync("aria-selected") != "true")
            {
                try { await row.FocusAsync(); await row.PressAsync(" "); } catch { }
                await f.Page.WaitForTimeoutAsync(500);
            }
            done.Add(t);
        }
        Step($"prompt rows clicked: {string.Join(", ", done)} - Run enabled: {await RunEnabledAsync(runBtn)}");
        return string.Join(" / ", done);
    }

    // Picks a value in the prompt shown: the current month (by name), else the current Rotary year, else the first value.
    // Then any other prompt still marked "Please select" in the left list gets the same treatment. Returns what was picked.
    private static async Task<string> AnswerPromptsAsync(IFrame f, ILocator dlg)
    {
        var picks = new List<string>();
        var now = DateTime.UtcNow;
        var ryStart = now.Month >= 7 ? now.Year : now.Year - 1;
        var prefs = new[]
        {
            now.ToString("MMMM", System.Globalization.CultureInfo.InvariantCulture).ToUpperInvariant(),
            // The current Rotary year written as a whole (2026-27 / 2026-2027 / 2026 - 2027). NOT a bare "2027": it also
            // matched "2027 - 2028" (next year) - seen on the server 2026-11-25.
            $"{ryStart}-{(ryStart + 1) % 100:00}", $"{ryStart}-{ryStart + 1}", $"{ryStart} - {ryStart + 1}", $"{ryStart} - {(ryStart + 1) % 100:00}",
        };
        for (var round = 0; round < 8; round++)
        {
            var choices = dlg.Locator("[role='radio'], [role='checkbox']");
            try { await choices.First.WaitForAsync(new LocatorWaitForOptions { Timeout = 20_000 }); } catch { }
            var n = Math.Min(await choices.CountAsync(), 400);
            if (n == 0) break;
            var texts = new List<string>();
            for (var i = 0; i < n; i++)
            {
                string t = "";
                try { t = await choices.Nth(i).EvaluateAsync<string>("e => ((e.closest('tr') || e.closest('li') || e.parentElement).innerText || '').replace(/\\s+/g,' ').trim()"); } catch { }
                texts.Add(t);
            }
            var idx = -1;
            foreach (var pref in prefs)
            {
                var pu = pref.ToUpperInvariant();
                // the whole option text, or a word / a starting phrase of it (e.g. "NOVEMBER 11", "2026 - 2027 RY")
                idx = texts.FindIndex(t => { var tu = t.ToUpperInvariant().Trim(); return tu == pu || tu.StartsWith(pu + " ") || tu.Split(' ').Contains(pu); });
                if (idx >= 0) break;
            }
            // Dates (e.g. "7/1/2026 12:00:00 AM" - Member Viability and Growth, 2026-11-25): the current Rotary year's.
            if (idx < 0) idx = texts.FindIndex(t => t.Contains($"/{ryStart} ") || t.Contains($"/{ryStart + 1} "));
            // A year list written another way ("2026-2027 RY", "RY 2026 - 2027"): the option that starts with / holds the
            // current Rotary year's first year, never next year's.
            if (idx < 0) idx = texts.FindIndex(t => t.Trim().StartsWith($"{ryStart}") || System.Text.RegularExpressions.Regex.IsMatch(t, $@"{ryStart}\s*-\s*(?:{ryStart + 1}|{(ryStart + 1) % 100:00})"));
            if (idx < 0) idx = texts.FindIndex(t => t != "");
            if (idx < 0) idx = 0;

            // A short TICK list (2026-11-27, Grants by Sponsor "Organization Type: Club / District"): tick every option,
            // so the report covers all of them. Radios / long lists: the one preferred value as before.
            var isCheckbox = false;
            try { isCheckbox = (await choices.Nth(idx).GetAttributeAsync("role")) == "checkbox"; } catch { }
            var targets = isCheckbox && n <= 10
                ? Enumerable.Range(0, n).Where(i => texts[i] != "").ToList()
                : new List<int> { idx };
            if (targets.Count == 0) targets.Add(idx);

            var changed = false;
            foreach (var ti in targets)
            {
                var choice = choices.Nth(ti);
                // NEVER click a value that is already ticked: a 2nd click UN-ticks a checkbox - that is what left Run
                // disabled on Grants by Sponsor / Grant Detail / Donor Summary (each round clicked the same box again).
                string? on = null;
                try { on = await choice.GetAttributeAsync("aria-checked"); } catch { }
                if (on == "true") continue;
                try { await choice.ScrollIntoViewIfNeededAsync(new LocatorScrollIntoViewIfNeededOptions { Timeout = 5000 }); await choice.ClickAsync(new LocatorClickOptions { Timeout = 5000 }); } catch { }
                await f.Page.WaitForTimeoutAsync(600);
                try { on = await choice.GetAttributeAsync("aria-checked"); } catch { }
                if (on != "true") { try { await choice.EvaluateAsync("e => e.click()"); await f.Page.WaitForTimeoutAsync(600); } catch { } }
                picks.Add(texts[ti]);
                changed = true;
            }
            // Nothing new to tick: this prompt is answered - stop, rather than loop on the hint text
            // "Please select at least one value" that its pop-up keeps showing.
            if (!changed) break;
            // Another prompt still waiting ("Please select at least one value") in the left list? open it and repeat.
            var pending = dlg.GetByText(new Regex("please select", RegexOptions.IgnoreCase));
            if (await pending.CountAsync() == 0) break;
            try { await pending.First.ClickAsync(new LocatorClickOptions { Timeout = 5000 }); } catch { break; }
            await f.Page.WaitForTimeoutAsync(2000);
        }
        return string.Join(" / ", picks);
    }

    /// ".xlsx" / ".xls" when the bytes are an Excel file, else null (an HTML error page).
    public static string? ExcelKind(byte[] b)
    {
        if (b.Length > 4 && b[0] == 0x50 && b[1] == 0x4B) return ".xlsx";                                   // PK zip
        if (b.Length > 8 && b[0] == 0xD0 && b[1] == 0xCF && b[2] == 0x11 && b[3] == 0xE0) return ".xls";    // OLE
        return null;
    }

    private static async Task<string> BodyTextAsync(IPage page)
    {
        try { return RotarySession.Clean(await page.Locator("body").InnerTextAsync(new LocatorInnerTextOptions { Timeout = 3000 })); }
        catch { return ""; }
    }

    private static async Task<bool> ClickIfVisibleAsync(IPage page, string namePattern) => await ClickInFramesAsync(page, namePattern, null);

    private static async Task<bool> ClickInFramesAsync(IPage page, string namePattern, string? extraCss)
    {
        var rx = new Regex(namePattern, RegexOptions.IgnoreCase);
        foreach (var f in page.Frames)
        {
            try
            {
                var candidates = new List<ILocator>
                {
                    f.GetByRole(AriaRole.Button, new FrameGetByRoleOptions { NameRegex = rx }),
                    f.GetByRole(AriaRole.Menuitem, new FrameGetByRoleOptions { NameRegex = rx }),
                    f.GetByRole(AriaRole.Link, new FrameGetByRoleOptions { NameRegex = rx }),
                    f.GetByRole(AriaRole.Radio, new FrameGetByRoleOptions { NameRegex = rx }),
                };
                if (extraCss != null) candidates.Add(f.Locator(extraCss));
                foreach (var c in candidates)
                {
                    var n = Math.Min(await c.CountAsync(), 5);
                    for (var i = 0; i < n; i++)
                    {
                        var el = c.Nth(i);
                        if (!await el.IsVisibleAsync()) continue;
                        await el.ClickAsync(new LocatorClickOptions { Timeout = 5000 });
                        return true;
                    }
                }
            }
            catch { }
        }
        return false;
    }
}
