using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Playwright;

namespace RotaryOrgReportsFetcher;

/// One report a login can open on Rotary.org.
public sealed class ReportRef
{
    public string Source { get; set; } = "";     // "Rotary Club Central" / "Membership & Foundation"
    public string Section { get; set; } = "";    // RCC tab / M&F accordion heading
    public string Name { get; set; } = "";
    public string Url { get; set; } = "";
}

// Finds every report the signed-in login can open - read live from Rotary.org on every run (user 2026-11-24), so a
// report Rotary adds / removes is picked up without a code change:
//   1. Rotary Club Central -> Reports (rcc.rotary.org/#/reports): every link "rcc.rotary.org/report/<id>" on each tab
//      (checked in Chrome 2026-11-25: <a target="_blank" href="/report/<id>?selectedLanguageCode=en">).
//   2. my.rotary.org Membership & Foundation reports: every "club-and-district-reports" link in every section.
// The same report found twice (same address) is kept once.
public static class ReportCatalog
{
    /// Folder for the troubleshooting dump (screenshot + page HTML + RCC background data) when a list comes back empty.
    public static string DebugFolder = "";

    public static async Task DumpAsync(IPage page, string name, List<(string Url, string Body)>? api = null)
    {
        if (DebugFolder == "") return;
        try
        {
            Directory.CreateDirectory(DebugFolder);
            await page.ScreenshotAsync(new PageScreenshotOptions { Path = Path.Combine(DebugFolder, name + ".png"), FullPage = true });
            await File.WriteAllTextAsync(Path.Combine(DebugFolder, name + ".html"), await page.ContentAsync());
            foreach (var f in page.Frames.Where(f => f != page.MainFrame).Select((f, i) => (f, i)))
                try { await File.WriteAllTextAsync(Path.Combine(DebugFolder, $"{name}_frame{f.i}.html"), f.f.Url + Environment.NewLine + await f.f.ContentAsync()); } catch { }
            if (api != null)
                await File.WriteAllTextAsync(Path.Combine(DebugFolder, name + "_api.txt"),
                    string.Join(Environment.NewLine + Environment.NewLine, api.Select(a => "### " + a.Url + Environment.NewLine + a.Body)));
            Log.Warn($"Saved troubleshooting files for '{name}' in {DebugFolder} - send them to the developer.");
        }
        catch (Exception ex) { Log.Warn($"Could not save troubleshooting files: {ex.Message.Split('\n')[0]}"); }
    }

    public static async Task<List<ReportRef>> DiscoverAsync(RotarySession rs, Settings s, string? districtNumber, string? rotaryClubId)
    {
        var all = new List<ReportRef>();
        all.AddRange(await RccAsync(rs, s));
        if (s.IncludeMembershipFoundation) all.AddRange(await MembershipFoundationAsync(rs, s, districtNumber, rotaryClubId));
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        return all.Where(r => seen.Add(Key(r.Url))).ToList();
    }

    private static string Key(string url) => Regex.Replace(url, @"[?&](districtId|clubId)=\d+", "").TrimEnd('/');

    // JS: every link on the page (and its text) whose address matches the pattern.
    private const string LinksJs = @"(pat) => Array.from(document.querySelectorAll('a[href]'))
        .map(a => ({ href: a.href, text: (a.innerText || a.getAttribute('title') || a.getAttribute('aria-label') || '').replace(/\s+/g,' ').trim() }))
        .filter(x => new RegExp(pat, 'i').test(x.href) && x.text.length > 0)";

    private static async Task<List<(string Href, string Text)>> LinksAsync(IPage page, string pattern)
    {
        var res = await page.EvaluateAsync<JsonElement>(LinksJs, pattern);
        return res.EnumerateArray().Select(x => (x.GetProperty("href").GetString() ?? "", x.GetProperty("text").GetString() ?? "")).ToList();
    }

    private static async Task<List<ReportRef>> RccAsync(RotarySession rs, Settings s)
    {
        var list = new List<ReportRef>();
        var page = await rs.Context.NewPageAsync();
        // Everything the RCC app loads in the background (its report list may come from its own API).
        var api = new List<(string Url, string Body)>();
        page.Response += async (_, r) =>
        {
            try
            {
                if (!r.Url.Contains("rcc.rotary.org", StringComparison.OrdinalIgnoreCase)) return;
                var ct = r.Headers.TryGetValue("content-type", out var c) ? c : "";
                if (!ct.Contains("json", StringComparison.OrdinalIgnoreCase)) return;
                var body = await r.TextAsync();
                lock (api) api.Add((r.Url, body.Length > 60_000 ? body[..60_000] : body));
            }
            catch { }
        };
        try
        {
            Log.Info("Reading the Rotary Club Central report list...");
            // RCC ignores the #/reports address on its first load (it lands on Club Goals - seen 2026-11-24), so open
            // RCC, then move to Reports inside the app; if that does not show the list, click the menu "Reports".
            await OpenRccRouteAsync(page, "#/reports");
            await WaitForLinksAsync(page, "/report/", TimeSpan.FromSeconds(30));
            if (await CountLinksAsync(page, "/report/") == 0)
            {
                try { await page.GetByText("Reports", new PageGetByTextOptions { Exact = true }).First.ClickAsync(new LocatorClickOptions { Timeout = 10_000 }); } catch { }
                await WaitForLinksAsync(page, "/report/", TimeSpan.FromSeconds(45));
            }

            void Add(string section, IEnumerable<(string Href, string Text)> links)
            {
                foreach (var (href, text) in links)
                    if (!list.Any(x => x.Url.Equals(href, StringComparison.OrdinalIgnoreCase)))
                        list.Add(new ReportRef { Source = "Rotary Club Central", Section = section, Name = text, Url = href });
            }
            Add("", await LinksAsync(page, "rotary[.]org/report/[0-9a-f-]{36}"));

            // Each tab (Members & Engagement / Foundation Giving / Service ...): click it and read its links too.
            // The three tabs seen on 2026-11-25 (Members & Engagement / Rotary Foundation Giving / Service), clicked by
            // their text; any other tab-like element too, in case Rotary adds one.
            var tabLocs = new List<(ILocator Loc, string Name)>();
            foreach (var tn in new[] { "Members & Engagement", "Rotary Foundation Giving", "Foundation Giving", "Service" })
                tabLocs.Add((page.GetByText(tn, new PageGetByTextOptions { Exact = true }).First, tn));
            var generic = page.Locator("[role='tab'], .nav-tabs a, .nav-tabs button, ul.tabs li a, .nav-link");
            var gn = await generic.CountAsync();
            for (var i = 0; i < gn; i++) tabLocs.Add((generic.Nth(i), ""));
            foreach (var (tab, tabName) in tabLocs)
            {
                string name = tabName;
                try { if (await tab.CountAsync() == 0 || !await tab.IsVisibleAsync()) continue; } catch { continue; }
                if (name == "") try { name = RotarySession.Clean(await tab.InnerTextAsync(new LocatorInnerTextOptions { Timeout = 5000 })); } catch { continue; }
                if (name == "" || name.Length > 40) continue;
                try { await tab.ClickAsync(new LocatorClickOptions { Timeout = 10_000 }); } catch { continue; }
                await page.WaitForTimeoutAsync(2500);
                var links = await LinksAsync(page, "rotary[.]org/report/[0-9a-f-]{36}");
                // A report first seen before any tab was clicked belongs to this tab when it shows here.
                foreach (var l in links)
                {
                    var ex = list.FirstOrDefault(x => x.Url.Equals(l.Href, StringComparison.OrdinalIgnoreCase));
                    if (ex != null && ex.Section == "") ex.Section = name;
                }
                Add(name, links);
            }
            // No links on the page: the list may be buttons - take it from the RCC app's own data (any item with a
            // report id + name).
            // Also every report in the RCC app's own data (it holds all tabs) - catches a tab that could not be clicked.
                lock (api)
                    foreach (var (u, body) in api.Where(a => a.Url.Contains("report", StringComparison.OrdinalIgnoreCase)))
                        foreach (var (id, name) in GuidNames(body))
                            if (!list.Any(x => x.Url.Contains(id, StringComparison.OrdinalIgnoreCase)))
                                list.Add(new ReportRef { Source = "Rotary Club Central", Name = name, Url = "https://rcc.rotary.org/report/" + id + "?selectedLanguageCode=en" });
            Log.Info($"Rotary Club Central: {list.Count} reports.");
            if (list.Count == 0) await DumpAsync(page, "rcc_reports", api);
        }
        catch (Exception ex) { Log.Error($"Could not read the Rotary Club Central report list: {ex.Message.Split('\n')[0]}"); }
        finally { await page.CloseAsync(); }
        return list;
    }

    private static async Task<List<ReportRef>> MembershipFoundationAsync(RotarySession rs, Settings s, string? districtNumber, string? rotaryClubId)
    {
        var list = new List<ReportRef>();
        var page = await rs.Context.NewPageAsync();
        try
        {
            Log.Info("Reading the Membership & Foundation report list...");
            await page.GotoAsync(s.MfReportsUrl, new PageGotoOptions { Timeout = 120_000, WaitUntil = WaitUntilState.DOMContentLoaded });
            await page.WaitForTimeoutAsync(5000);
            // 2026-11-25 on the server: my.rotary.org showed "Your computer clock may be incorrect" (CONTINUE ANYWAY) and
            // was not signed in (header "Sign In"). Continue, and if still signed out sign in again, then reload the page.
            for (var fix = 0; fix < 2; fix++)
            {
                try { var cont = page.GetByRole(AriaRole.Button, new PageGetByRoleOptions { NameRegex = new Regex("continue anyway", RegexOptions.IgnoreCase) }); if (await cont.CountAsync() > 0 && await cont.First.IsVisibleAsync()) { Log.Warn("  my.rotary.org: 'computer clock may be incorrect' - Continue anyway (check the server clock)."); await cont.First.ClickAsync(new LocatorClickOptions { Timeout = 5000 }); await page.WaitForTimeoutAsync(4000); } } catch { }
                bool signedOut;
                try { signedOut = await page.GetByText("Sign In", new PageGetByTextOptions { Exact = true }).First.IsVisibleAsync() || RotarySession.IsLoginPage(page.Url); } catch { signedOut = false; }
                if (!signedOut) break;
                Log.Warn("  my.rotary.org is not signed in - signing in again.");
                await page.CloseAsync();
                await rs.LoginAsync();
                page = await rs.Context.NewPageAsync();
                await page.GotoAsync(s.MfReportsUrl, new PageGotoOptions { Timeout = 120_000, WaitUntil = WaitUntilState.DOMContentLoaded });
                await page.WaitForTimeoutAsync(6000);
            }
            // Cookie banner: strictly necessary cookies only.
            try { var c = page.GetByRole(AriaRole.Button, new PageGetByRoleOptions { NameRegex = new Regex("strictly necessary", RegexOptions.IgnoreCase) }); if (await c.CountAsync() > 0) await c.First.ClickAsync(new LocatorClickOptions { Timeout = 5000 }); } catch { }
            // Every report is a closed box (button.accordion-toggle, seen 2026-11-24); its links exist only once it is
            // opened. Open one box at a time and read the links inside it.
            var toggles = page.Locator("button.accordion-toggle");
            // The page draws its report boxes a few seconds after it loads (0 seen at 5 s on the server, 2026-11-24).
            try { await toggles.First.WaitForAsync(new LocatorWaitForOptions { State = WaitForSelectorState.Attached, Timeout = 120_000 }); } catch { }
            await page.WaitForTimeoutAsync(3000);
            var count = await toggles.CountAsync();
            Log.Info($"  {count} report boxes on the page.");
            for (var i = 0; i < count; i++)
            {
                var t = toggles.Nth(i);
                try
                {
                    await t.ScrollIntoViewIfNeededAsync(new LocatorScrollIntoViewIfNeededOptions { Timeout = 5000 });
                    await t.ClickAsync(new LocatorClickOptions { Timeout = 8000 });
                    await page.WaitForTimeoutAsync(1200);
                    var res = await t.EvaluateAsync<JsonElement>(BoxJs);
                    var title = res.GetProperty("title").GetString() ?? "";
                    var section = string.Join(" > ", new[] { res.GetProperty("level").GetString(), res.GetProperty("group").GetString() }.Where(x => !string.IsNullOrWhiteSpace(x)));
                    var links = res.GetProperty("links").EnumerateArray()
                        .Select(x => (Href: x.GetProperty("href").GetString() ?? "", Text: x.GetProperty("text").GetString() ?? ""))
                        .Where(x => x.Href.Contains("club-and-district-reports", StringComparison.OrdinalIgnoreCase)).ToList();
                    foreach (var l in links)
                    {
                        // One link = the box's name; several = "Box - link text".
                        var name = links.Count == 1 || l.Text == "" || l.Text.Equals(title, StringComparison.OrdinalIgnoreCase) ? title : $"{title} - {l.Text}";
                        list.Add(new ReportRef { Source = "Membership & Foundation", Section = section, Name = name, Url = WithRole(l.Href, districtNumber, rotaryClubId) });
                    }
                    if (links.Count == 0) Log.Info($"  '{title}': no report link inside (not a downloadable report).");
                }
                catch (Exception ex) { Log.Warn($"  report box {i + 1}: {ex.Message.Split('\n')[0]}"); }
            }
            Log.Info($"Membership & Foundation: {list.Count} reports.");
            if (list.Count == 0) await DumpAsync(page, "membership_foundation_reports");
        }
        catch (Exception ex) { Log.Error($"Could not read the Membership & Foundation report list: {ex.Message.Split('\n')[0]}"); }
        finally { await page.CloseAsync(); }
        return list;
    }

    // JS run on one opened report box: its title, group (Membership / Contributions ...), level (Club / District
    // Reports ...) and the links inside it.
    private const string BoxJs = @"(btn) => {
        const box = btn.closest('.rotaryui-accordion') || btn.parentElement.parentElement;
        const title = (btn.innerText || '').replace(/\s+/g,' ').trim();
        let group = '', level = '', el = box;
        for (let k = 0; k < 10 && el; k++) {
          el = el.parentElement; if (!el) break;
          if (!group) { const g = Array.from(el.children).find(c => c.tagName === 'DIV' && /font-semibold/.test(c.className) && !c.contains(box)); if (g) group = (g.innerText||'').trim(); }
          if (!level) { const h = el.querySelector(':scope > h2'); if (h) level = (h.innerText||'').trim(); }
        }
        const links = Array.from(box.querySelectorAll('a[href]')).map(a => ({ href: a.href, text: (a.innerText || a.getAttribute('title') || '').replace(/\s+/g,' ').trim() }));
        return { title, group, level, links };
      }";

    /// Opens Rotary Club Central and then moves to a route inside the app (RCC ignores a #/ route on its first load).
    public static async Task OpenRccRouteAsync(IPage page, string hash)
    {
        await page.GotoAsync("https://rcc.rotary.org/", new PageGotoOptions { Timeout = 120_000, WaitUntil = WaitUntilState.DOMContentLoaded });
        // Wait for the app (its side menu) before changing the route.
        try { await page.GetByText("Reports", new PageGetByTextOptions { Exact = true }).First.WaitForAsync(new LocatorWaitForOptions { Timeout = 90_000 }); } catch { }
        await page.WaitForTimeoutAsync(2000);
        await page.EvaluateAsync("h => { location.hash = h; }", hash);
        await page.WaitForTimeoutAsync(4000);
    }

    private static async Task<int> CountLinksAsync(IPage page, string contains)
    {
        try { return await page.EvaluateAsync<int>("(c) => Array.from(document.querySelectorAll('a[href]')).filter(a => a.href.includes(c)).length", contains); }
        catch { return 0; }
    }

    // (id, name) of every object in a JSON text that has a GUID id and a name / title.
    private static IEnumerable<(string Id, string Name)> GuidNames(string json)
    {
        JsonElement root;
        try { root = JsonDocument.Parse(json).RootElement; } catch { yield break; }
        var stack = new Stack<JsonElement>(); stack.Push(root);
        while (stack.Count > 0)
        {
            var e = stack.Pop();
            if (e.ValueKind == JsonValueKind.Array) { foreach (var x in e.EnumerateArray()) stack.Push(x); continue; }
            if (e.ValueKind != JsonValueKind.Object) continue;
            string? id = null, name = null;
            foreach (var p in e.EnumerateObject())
            {
                if (p.Value.ValueKind == JsonValueKind.String && Regex.IsMatch(p.Name, "^(id|reportid|reportguid|guid)$", RegexOptions.IgnoreCase)
                    && Guid.TryParse(p.Value.GetString(), out _)) id = p.Value.GetString();
                else if (p.Value.ValueKind == JsonValueKind.String && Regex.IsMatch(p.Name, "^(name|title|reportname|displayname)$", RegexOptions.IgnoreCase)) name = p.Value.GetString();
                else if (p.Value.ValueKind is JsonValueKind.Object or JsonValueKind.Array) stack.Push(p.Value);
            }
            if (id != null && !string.IsNullOrWhiteSpace(name)) yield return (id, name!.Trim());
        }
    }

    // A login with several roles gets a "Verify & Continue" role picker; the address chooses the role instead
    // (seen 2026-11-24: .../district?districtId=<district number>, .../club?clubId=<club Rotary ID>).
    private static string WithRole(string href, string? districtNumber, string? rotaryClubId)
    {
        if (href.Contains("districtId=", StringComparison.OrdinalIgnoreCase) || href.Contains("clubId=", StringComparison.OrdinalIgnoreCase)) return href;
        var path = RotarySession.UrlOnly(href).TrimEnd('/');
        var sep = href.Contains('?') ? "&" : "?";
        if (path.EndsWith("/district", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(districtNumber)) return href + sep + "districtId=" + districtNumber;
        if (path.EndsWith("/club", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(rotaryClubId)) return href + sep + "clubId=" + rotaryClubId;
        return href;
    }

    private static async Task WaitForLinksAsync(IPage page, string contains, TimeSpan timeout)
    {
        var until = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < until)
        {
            try
            {
                var n = await page.EvaluateAsync<int>("(c) => Array.from(document.querySelectorAll('a[href]')).filter(a => a.href.includes(c)).length", contains);
                if (n > 0) { await page.WaitForTimeoutAsync(2000); return; }
            }
            catch { }
            await page.WaitForTimeoutAsync(1500);
        }
    }
}
