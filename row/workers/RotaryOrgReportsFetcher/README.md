# RotaryOrgReportsFetcher

Console program, ported from upstream on 2026-12-01. It downloads every Rotary.org report that a saved login can open,
for the **current Rotary year**, and saves **one Excel per login**:

- **Summary sheet** (first): every report, where it sits on Rotary.org, its status, its row count and a link to its sheet.
- **One sheet per report**: named after the report, with the figures exactly as Rotary.org exports them.

It is **read-only**. It only opens report pages and downloads the Excel that Rotary.org offers. It never writes to
Rotary.org or to the ROW database. Nothing in the API, admin or the other workers depends on it.

## What it downloads

1. For each enabled entry in `appsettings.json` → `Logins`, it reads the Rotary.org login **saved by "Sync from
   Rotary.org"** (table `rotary_org_sync_logins`, current year, picked by `DistrictNumber` + `ClubId`; `ClubId` 0 =
   the district's DG login). The password is stored encrypted there and decrypted with `RotaryOrgSync:CredentialKey`.
   No password is ever in a file. If the saved login is EXPIRED, MFA or DISABLED, sync once with "Sync from Rotary.org".
2. It signs in to My Rotary like a person (installed Microsoft Edge, headless, via Playwright), same as RccGoalsFetcher.
3. It reads the report lists **live** on every run, so reports Rotary.org adds or removes are picked up:
   - Rotary Club Central → Reports (every tab);
   - my.rotary.org → Membership & Foundation reports (every section; `Reports:IncludeMembershipFoundation`).
4. It opens reports **one at a time** (Rotary's report server fails when several open at once). Each opens in SAP
   BusinessObjects; the program asks for the Excel directly and falls back to the viewer's Export → Excel. Each report
   gets `Reports:Retries` tries; an expired session signs in again. `Reports:SkipReports` and
   `Reports:SkipClubReportsForDg` list reports that cannot be downloaded unattended; they are left out of the Excel.
   Report prompts are answered automatically: the current month or Rotary year, the club's Rotary ID or the district
   number for "Organization ID", and the login's `Country` for a "Country" prompt (blank = left unanswered).

## Where it writes

All under `Output:Folder` (default `C:\RowRotaryOrgReports`). Dates and times are UTC.

- `<Folder>\yyyy-MM-dd\Rotary_org_Reports_<Name>_yyyy-MM-dd.xlsx`: the Excel (also saved every 10 reports, so a
  stopped run keeps what it has).
- `<Folder>\yyyy-MM-dd\raw\<Name>\`: each report's own file (`Output:KeepRawFiles`). A stopped run resumes from here
  within 24 hours; `--fresh` downloads everything again.
- `<Folder>\yyyy-MM-dd\debug\<Name>\`: screenshots and page HTML, only when a report list comes back empty.
- `<Folder>\logs\RotaryOrgReports_yyyy-MM-dd_HHmm.log`.
- Day folders and logs older than `Output:KeepDays` (7) are removed.

Keep the folder **outside** any website folder: the files hold member data and must not be downloadable.

Status values in the Summary: "Downloaded"; "Failed" = did not download after all tries. "Not available" (Rotary.org
itself shows no data, e.g. "under construction") is only logged, not put in the Excel.

## Settings

| Key | Where | Meaning |
|---|---|---|
| `ConnectionStrings:DefaultConnection` | secrets | ROW database (read-only use) |
| `RotaryOrgSync:CredentialKey` | secrets | must equal the API's key (decrypts the saved logins) |
| `Logins` | appsettings.json | `[{ "Name": "DG_D5656", "DistrictNumber": "5656", "ClubId": 0, "Country": "", "Enabled": true }]`; empty = nothing runs |
| `Output:Folder` / `KeepDays` / `KeepRawFiles` | appsettings.json | see above |
| `RotaryOrg:BrowserChannel` / `Headless` | appsettings.json | `msedge` (default) or `chrome` |
| `Reports:*` | appsettings.json | retries, timeout, pause, skip lists |

Secrets live only in `appsettings.secrets.json` next to the exe (never committed, never uploaded) or in environment
variables (`RotaryOrgSync__CredentialKey`). `deploy\workers\setup-workers.ps1 -ReportsFetcher` writes that file from
the API's web.config.

## Server setup

1. Build and upload with the other workers (`deploy\workers\README.md`). Microsoft Edge must be installed (it already
   is if RccGoalsFetcher runs).
2. Fill `Logins` (and `Output:Folder` if needed) in the uploaded `appsettings.json`.
3. Secrets and the nightly task: `.\setup-workers.ps1 -ApiWebConfig '...\api\web.config' -ReportsFetcher`.
   This registers **\ROW\Rotary.org Reports Nightly**, daily at 04:00 server time as SYSTEM, 4 h limit. It is meant
   to start after the RCC worker's nightly window (`RotaryOrgSync:NightlyHour` + 3 h in UTC, default 01:00-04:00 UTC)
   so two Rotary.org browser sign-ins do not overlap; if the server clock is not UTC, move the task's start time.
4. First run by hand, from an elevated prompt in the exe folder:
   ```
   RotaryOrgReportsFetcher.exe --list-only     (finds the reports only: check the _LIST.xlsx)
   RotaryOrgReportsFetcher.exe --limit 3       (3 reports per login: check the Excel)
   RotaryOrgReportsFetcher.exe                 (everything)
   ```

## Options

| Option | Meaning |
|---|---|
| `--login DG_D5656` | only one login (its `Name`) |
| `--list-only` | find the reports, no downloads |
| `--limit N` | the first N reports only |
| `--only "Club Growth"` | reports whose name contains this text (`A|B` for several) |
| `--show-browser` | watch the browser (troubleshooting) |
| `--fresh` | do not resume a stopped run |

Exit code: 0 = every login ran, 1 = a login failed (see the log), 2 = configuration missing.
