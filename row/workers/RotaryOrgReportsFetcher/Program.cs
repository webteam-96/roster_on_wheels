using System.Text.Json;
using Dapper;
using Microsoft.Extensions.Configuration;
using MySqlConnector;
using RotaryApi.Services;
using RotaryOrgReportsFetcher;

// RotaryOrgReportsFetcher (ported from upstream 2026-12-01) - downloads EVERY Rotary.org report a login can open, current Rotary
// year, into ONE Excel per login (Summary sheet + one sheet per report), saved on the server.
//   Logins (appsettings.json "Logins"): district (DG) and/or club logins, chosen by district number + club id.
//   Passwords: the logins SAVED (encrypted) by "Sync from Rotary.org" - never in a file. READ-ONLY: nothing is
//   written to Rotary.org or to our database. Runs nightly from Task Scheduler (see README.md).
//
//   RotaryOrgReportsFetcher.exe                     all enabled logins
//   RotaryOrgReportsFetcher.exe --login DG_D5656    one login (Name in appsettings.json)
//   RotaryOrgReportsFetcher.exe --list-only         find the reports only (no downloads) -> a list Excel
//   RotaryOrgReportsFetcher.exe --limit 3           first N reports only (testing)
//   RotaryOrgReportsFetcher.exe --only "Club Growth" reports whose name contains this text (testing)
//   RotaryOrgReportsFetcher.exe --show-browser      watch the browser (troubleshooting)
//   RotaryOrgReportsFetcher.exe --fresh             download all again from report 1 (default: a stopped run resumes)

var config = new ConfigurationBuilder()
    .SetBasePath(AppContext.BaseDirectory)
    .AddJsonFile("appsettings.json", optional: false)
    .AddJsonFile("appsettings.secrets.json", optional: true)
    .AddEnvironmentVariables()
    .Build();
var s = Settings.Load(config);

string? Arg(string name) { var i = Array.IndexOf(args, name); return i >= 0 && i + 1 < args.Length ? args[i + 1] : null; }
if (args.Contains("--show-browser")) s.Headless = false;
var listOnly = args.Contains("--list-only");
var limit = int.TryParse(Arg("--limit"), out var lim) && lim > 0 ? lim : int.MaxValue;
var only = Arg("--only");
var onlyLogin = Arg("--login");
var fresh = args.Contains("--fresh");

var runAt = DateTime.UtcNow;
var dayFolder = Path.Combine(s.OutputFolder, runAt.ToString("yyyy-MM-dd"));
Directory.CreateDirectory(Path.Combine(s.OutputFolder, "logs"));
Log.FilePath = Path.Combine(s.OutputFolder, "logs", $"RotaryOrgReports_{runAt:yyyy-MM-dd_HHmm}.log");
Log.Info($"RotaryOrgReportsFetcher start. Output: {dayFolder}");

if (string.IsNullOrWhiteSpace(s.ConnectionString)) { Log.Error("ConnectionStrings:DefaultConnection is empty (appsettings.secrets.json)."); return 2; }
if (string.IsNullOrWhiteSpace(s.CredentialKey)) { Log.Error("RotaryOrgSync:CredentialKey is empty (appsettings.secrets.json) - must equal the API's key."); return 2; }

var logins = s.Logins.Where(l => l.Enabled && (onlyLogin == null || l.Name.Equals(onlyLogin, StringComparison.OrdinalIgnoreCase))).ToList();
if (logins.Count == 0) { Log.Error("No logins to run (appsettings.json Logins / --login)."); return 2; }

var exit = 0;
var Timings = new List<(string Name, int Count, int Ok, DateTime Start, DateTime End)>();
await using (var db = RowDb.Connect(s.ConnectionString))
{
    await db.OpenAsync();
    var year = await db.QueryFirstOrDefaultAsync<(int Id, string Label)>(
        "SELECT pk_year_id, YearLabel FROM rotary_year_master WHERE IsCurrent = 1 AND COALESCE(isdeleted,0) = 0 ORDER BY pk_year_id DESC LIMIT 1");
    Log.Info($"Current Rotary year: {year.Label}");

    foreach (var t in logins)
    {
        Log.Info($"===== {t.Name} (District {t.DistrictNumber}{(t.ClubId > 0 ? $", club id {t.ClubId}" : "")}) =====");
        try { await RunLoginAsync(db, t, year); }
        catch (RotaryLoginException ex) { Log.Error($"{t.Name}: sign-in failed ({ex.Kind}): {ex.Message}"); exit = 1; }
        catch (Exception ex) { Log.Error($"{t.Name}: {ex.Message.Split('\n')[0]}"); Log.Error("  detail: " + ex.ToString().Replace(Environment.NewLine, " | ")); exit = 1; }
    }
}
Cleanup();
foreach (var x in Timings)
    Log.Info($"TIMING {x.Name}: {x.Ok}/{x.Count} reports, {x.Start:HH:mm} - {x.End:HH:mm} = {(x.End - x.Start).TotalMinutes:0} min");
Log.Info($"Done in {(DateTime.UtcNow - runAt).TotalMinutes:0} min.");
return exit;

async Task RunLoginAsync(MySqlConnection db, LoginTarget t, (int Id, string Label) year)
{
    // The saved login of this district (club 0) / club for the current year - the same row "Sync from Rotary.org" uses.
    var login = await db.QueryFirstOrDefaultAsync<(string Email, string? Enc, string Status)>(@"
        SELECT l.RotaryEmail, l.PasswordEnc, l.Status FROM rotary_org_sync_logins l
        JOIN district_master d ON d.pk_district_id = l.fk_district_id
        WHERE TRIM(d.DistrictNumber) = @Num AND l.fk_club_id = @Club AND l.fk_year_id = @Y AND l.isdeleted = 0 AND l.PasswordEnc IS NOT NULL
        ORDER BY l.pk_id DESC LIMIT 1", new { Num = t.DistrictNumber.Trim(), Club = t.ClubId, Y = year.Id });
    if (login.Email == null) throw new InvalidOperationException("No saved Rotary.org login for this district / club this year - sign in once with \"Sync from Rotary.org\" and keep the login saved.");
    if (login.Status is "EXPIRED" or "MFA" or "DISABLED") throw new InvalidOperationException($"The saved Rotary.org login is {login.Status} - update it with \"Sync from Rotary.org\".");
    var password = CredentialCrypto.Decrypt(login.Enc!, s.CredentialKey);
    var rotaryClubId = t.ClubId > 0
        ? await db.ExecuteScalarAsync<string?>("SELECT TRIM(ClubRotaryId) FROM club_master WHERE pk_club_id = @C", new { C = t.ClubId }) : null;
    var clubName = t.ClubId > 0 ? await db.ExecuteScalarAsync<string?>("SELECT ClubName FROM club_master WHERE pk_club_id = @C", new { C = t.ClubId }) : null;

    ReportCatalog.DebugFolder = Path.Combine(dayFolder, "debug", t.Name);
    await using var rs = new RotarySession(s, login.Email, password);
    await rs.LoginAsync();

    var reports = await ReportCatalog.DiscoverAsync(rs, s, t.DistrictNumber.Trim(), rotaryClubId);
    // Not downloadable (user 2026-11-27: "remove that from listing"): the SkipReports names, and with the DG login the
    // club-level reports (they open only with a club login). Left out of the run AND the Excel.
    var skipped = reports.Where(r => s.SkipReports.Any(x => r.Name.Contains(x, StringComparison.OrdinalIgnoreCase))
        // DG login: ONLY the club-level reports that really fail for it (tested 2026-11-27) - other club-level reports
        // (Club Excellence Award, Club Giving - ...) do open with the DG login.
        || (t.ClubId == 0 && r.Source != "Rotary Club Central" && IsClubOnlyReport(r.Url)
            && s.SkipClubReportsForDg.Any(x => r.Name.Trim().Equals(x.Trim(), StringComparison.OrdinalIgnoreCase)))).ToList();
    if (skipped.Count > 0)
    {
        reports = reports.Except(skipped).ToList();
        Log.Info($"{skipped.Count} reports left out (not downloadable for this login): {string.Join("; ", skipped.Select(x => x.Name))}");
    }
    // --only "A|B|C": reports whose name contains any of the texts (2026-11-27).
    if (only != null) { var parts = only.Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        reports = reports.Where(r => parts.Any(x => r.Name.Contains(x, StringComparison.OrdinalIgnoreCase))).ToList(); }
    reports = reports.Take(limit).ToList();
    if (reports.Count == 0) throw new InvalidOperationException("No reports found on Rotary.org for this login (the report pages may have changed - run with --show-browser).");
    Log.Info($"{reports.Count} reports to download.");

    var who = t.ClubId > 0 ? $"Club {clubName} (District {t.DistrictNumber})" : $"District {t.DistrictNumber} - District Governor login";
    var title = $"Rotary.org Reports - {who}";
    var subtitle = $"Rotary Year {year.Label}  ·  Downloaded {runAt:dd MMM yyyy, HH:mm} UTC  ·  Each report is on its own sheet exactly as Rotary.org exports it";
    var file = Path.Combine(dayFolder, $"Rotary_org_Reports_{t.Name}_{runAt:yyyy-MM-dd}.xlsx");

    if (listOnly)
    {
        WorkbookBuilder.Build(file.Replace(".xlsx", "_LIST.xlsx"), title + " (list only)", subtitle,
            reports.Select(r => new ReportResult { Report = r, Status = "Listed", Note = r.Url }).ToList());
        File.WriteAllText(file.Replace(".xlsx", "_LIST.json"), JsonSerializer.Serialize(reports, new JsonSerializerOptions { WriteIndented = true }));
        Log.Info($"List saved: {file.Replace(".xlsx", "_LIST.xlsx")}");
        return;
    }

    var started = DateTime.UtcNow;
    // "Organization ID" prompts take a typed number (Grants by Sponsor, 2026-11-27): the club's Rotary ID, else the district number.
    var dl = new ReportDownloader(rs, s) { OrgId = !string.IsNullOrWhiteSpace(rotaryClubId) ? rotaryClubId!.Trim() : t.DistrictNumber.Trim(),
        Country = t.Country.Trim() };
    var results = new List<ReportResult>();
    // A test run (--only / --limit) keeps its files apart, so it never blocks the resume of a full run.
    var testRun = only != null || limit != int.MaxValue;
    var rawDir = Path.Combine(dayFolder, "raw", t.Name + (testRun ? "_test" : ""));
    var marker = Path.Combine(rawDir, "_run.txt");
    var mfFreshLogin = false;
    // RESUME (user 2026-11-26): a run that was stopped continues where it stopped - reports already downloaded in the
    // last 24 hours (same login, same Rotary year, run NOT finished) are reused, not downloaded again. --fresh = from 1.
    var resumeDir = fresh || testRun ? null : FindResumeFolder(t.Name, year.Label);
    if (resumeDir != null) Log.Info($"Resuming: reports already downloaded in {resumeDir} are reused (run with --fresh to download all again).");
    Directory.CreateDirectory(rawDir);
    if (resumeDir == null || !Path.GetFullPath(resumeDir).Equals(Path.GetFullPath(rawDir), StringComparison.OrdinalIgnoreCase))
        File.WriteAllText(marker, $"year={year.Label}{Environment.NewLine}started={started:yyyy-MM-dd HH:mm}{Environment.NewLine}");
    for (var i = 0; i < reports.Count; i++)
    {
        var r = reports[i];
        Log.Info($"[{i + 1}/{reports.Count}] {r.Source} · {r.Name}");
        var t0 = DateTime.UtcNow;
        // A report with the same name as a Rotary Club Central one IS downloaded too (user 2026-11-27, option A - was skipped
        // as "Same report" since 11-26).
        // A CLUB-level Membership & Foundation report (address ends "/club", no club given) with the DISTRICT (DG) login
        // (2026-11-26): Rotary.org shows a sign-in box instead of the report - every try failed after ~15 min of signing
        // in again. These come with a club login (any club login); for the DG they are marked, not tried.
        var prev = resumeDir == null ? null : FindRawFile(resumeDir, i + 1, r.Name);
        if (prev != null)
        {
            var bytes = await File.ReadAllBytesAsync(prev);
            var reused = new ReportResult { Report = r, Status = "Downloaded", File = bytes, Extension = Path.GetExtension(prev), Attempts = 0,
                Note = $"already downloaded {File.GetLastWriteTimeUtc(prev):dd MMM HH:mm} UTC (resumed)" };
            results.Add(reused);
            var copy = Path.Combine(rawDir, Path.GetFileName(prev));
            if (!File.Exists(copy)) File.Copy(prev, copy);
            Log.Info($"  -> already downloaded, reused ({Path.GetFileName(prev)})");
            continue;
        }
        // my.rotary.org signs out after about an hour (2026-11-26): sign in fresh when the Membership & Foundation
        // reports start, unless we signed in less than 20 minutes ago.
        if (r.Source != "Rotary Club Central" && !mfFreshLogin && DateTime.UtcNow - started > TimeSpan.FromMinutes(20))
        { Log.Info("Signing in again before the Membership & Foundation reports..."); await rs.LoginAsync(); }
        if (r.Source != "Rotary Club Central") mfFreshLogin = true;
        var res = await dl.DownloadAsync(r);
        res.Seconds = (DateTime.UtcNow - t0).TotalSeconds;
        // "Not available" (Rotary.org says so) is not put in the Excel - user 2026-11-27; it stays in the log.
        if (res.Status != "Not available") results.Add(res);
        Log.Info($"  -> {res.Status} in {res.Seconds:0} s{(res.Note != "" ? " - " + res.Note : "")}");
        if (res.File != null && s.KeepRawFiles)
        {
            await File.WriteAllBytesAsync(Path.Combine(rawDir, $"{i + 1:00}_{SafeName(r.Name)}{res.Extension}"), res.File);
        }
        // Excel saved every 10 reports too, so stopping the app (Ctrl+C) never loses the results so far.
        if ((i + 1) % 10 == 0 && i + 1 < reports.Count)
            try { WorkbookBuilder.Build(file, title, subtitle + $"  ·  PART RUN - {i + 1} of {reports.Count} reports so far", results); }
            catch (Exception ex) { Log.Warn($"Part save of the Excel failed: {ex.Message}"); }
        if (s.PauseBetweenReportsSeconds > 0) await Task.Delay(TimeSpan.FromSeconds(s.PauseBetweenReportsSeconds));
    }
    File.AppendAllText(marker, $"finished={DateTime.UtcNow:yyyy-MM-dd HH:mm}{Environment.NewLine}");

    var finished = DateTime.UtcNow;
    var mins = (finished - started).TotalMinutes;
    var timing = $"Time taken: {Math.Floor(mins / 60):0} h {mins % 60:0} min  ·  started {started:dd MMM yyyy HH:mm}, finished {finished:HH:mm} UTC  ·  "
               + $"average {(results.Count > 0 ? results.Average(x => x.Seconds) : 0):0} sec per report (sign-in and report list not included)";
    WorkbookBuilder.Build(file, title, subtitle, results, timing);
    Log.Info($"Saved: {file}  ({results.Count(x => x.Status == "Downloaded")} of {results.Count} reports downloaded) - {timing}");
    Timings.Add((t.Name, results.Count, results.Count(x => x.Status == "Downloaded"), started, finished));
}

static bool IsClubOnlyReport(string url) =>
    RotarySession.UrlOnly(url).TrimEnd('/').EndsWith("/club", StringComparison.OrdinalIgnoreCase)
    && !url.Contains("clubId=", StringComparison.OrdinalIgnoreCase);

string SafeName(string name) => string.Concat(name.Select(ch => Path.GetInvalidFileNameChars().Contains(ch) ? '_' : ch));

// The newest raw folder of this login (today or yesterday) whose run did NOT finish, is for the same Rotary year and
// was written in the last 24 hours; null = start from report 1.
string? FindResumeFolder(string loginName, string yearLabel)
{
    foreach (var day in new[] { runAt.Date, runAt.Date.AddDays(-1) })
    {
        var dir = Path.Combine(s.OutputFolder, day.ToString("yyyy-MM-dd"), "raw", loginName);
        if (!Directory.Exists(dir)) continue;
        var files = Directory.GetFiles(dir).Where(f => !Path.GetFileName(f).StartsWith("_")).ToList();
        if (files.Count == 0) continue;
        var mark = Path.Combine(dir, "_run.txt");
        var text = File.Exists(mark) ? File.ReadAllText(mark) : "";
        if (text.Contains("finished=")) return null;                                   // last run completed -> fresh
        if (text.Contains("year=") && !text.Contains($"year={yearLabel}")) return null;  // other Rotary year
        if (files.Max(File.GetLastWriteTimeUtc) < DateTime.UtcNow.AddHours(-24)) return null;
        return dir;
    }
    return null;
}

// "61_Club Growth.xlsx" for report number 61 with that name (same number AND same name - never a different report).
string? FindRawFile(string dir, int number, string name)
{
    var stem = $"{number:00}_{SafeName(name)}";
    return Directory.GetFiles(dir).FirstOrDefault(f => Path.GetFileNameWithoutExtension(f).Equals(stem, StringComparison.OrdinalIgnoreCase));
}

// Keeps the last KeepDays day-folders (yyyy-MM-dd) and logs; nothing else in the folder is touched.
void Cleanup()
{
    try
    {
        var cutoff = DateTime.UtcNow.Date.AddDays(-s.KeepDays);
        foreach (var d in Directory.GetDirectories(s.OutputFolder))
            if (DateTime.TryParseExact(Path.GetFileName(d), "yyyy-MM-dd", null, System.Globalization.DateTimeStyles.None, out var day) && day < cutoff)
            { Directory.Delete(d, true); Log.Info($"Removed old folder {Path.GetFileName(d)}"); }
        foreach (var f in Directory.GetFiles(Path.Combine(s.OutputFolder, "logs"), "RotaryOrgReports_*.log"))
            if (File.GetLastWriteTimeUtc(f) < cutoff) File.Delete(f);
    }
    catch (Exception ex) { Log.Warn($"Cleanup: {ex.Message}"); }
}
