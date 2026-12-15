# Plan: every RIZones-origin module in ROW works with no error (started 2026-12-14)

## Task card

**Goal:** every module, feature and function that RIZones has and ROW kept works in ROW as it works in RIZones,
with no error. Owner, 14 Dec: "every single thing"; modules removed from ROW on purpose are skipped.

**Done-condition (checkable):** for each of the 41 RIZones-origin features in `qa/feature-catalog.json`, every
test case in `qa/results.csv` is PASS when re-run on the fixed code, with no case left BLOCKED for a reason that can
be removed on the local copy, and every RIZones function in `docs/rizones-feature-inventory.md` that ROW kept has at
least one passing test of its full cycle (add, edit, delete, send, approve, export as the function has them).
`dotnet test row/api.Tests`, admin `tsc` / vitest / eslint and `flutter analyze` / `flutter test` stay green.

**In scope:** ROW api, admin, club and district sites, workers, app code. Local stack only: API on 127.0.0.1:5066,
MySQL copy `row_prod_copy` on 127.0.0.1:3317, jobs and email off.

**Out of scope:** modules removed by owner decision (TRACKER section 2 and the India-only items: club moderation and
project approval, RI Director, zonal dashboard and Zonal Awards, goal setting roles, directory data collection,
direct beneficiaries, PPH camps, project categories, marketplace, WhatsApp and SMS, Cashfree, Razorpay, PAN, India
Donate, partner feeds). ROW-native and ClubRunner / DACdb features (separate plan). Load and stress tests (stopped
by the owner 11 Dec). Deploy and live SQL (owner OK each time). Real phone runs and iOS.

**Risk:** MED per fix; HIGH for anything in money, auth or tenant scope (gates 4, 5).

**Run mode:** STANDARD, solo (no parallel agents unless the owner asks in the session).

## Ground truth (14 Dec)

- RIZones reference is current: web + API `e8990fa2` (2 Dec), app `39c38dc` (1 Dec); pull on 14 Dec found nothing new.
- Baseline on `main` `4e9b6a3ba`: api tests 1615 pass / 0 fail / 4 skipped; admin tsc 0, vitest 326 pass, eslint 0 errors.
- Function compare by script (RIZones 163 controllers / 1,703 functions; ROW 216 / 1,998): 22 RIZones controllers and
  175 functions are not in ROW. All but the ones in "Open questions" below belong to removed modules.
- 11 Dec QA record for the 41 RIZones-origin features: 16,064 PASS, 417 FAIL, 2,148 BLOCKED. The FAIL rows were
  found on the test site before the fix round; 297 of 382 bugs are marked fixed with a per-bug proof, but the full
  set was never re-run on the fixed code.
- BLOCKED rows, by reason: 1,256 "changes or removes live data (delete / send / approve / sync)", 394 not opened,
  about 340 runner could not click or find a button, 31 platform-wide settings. These are the real coverage hole:
  delete, send, approve and sync were not exercised because the test site runs on the live database.
- 11,143 result rows sit on 238 API-level module names (for example `DistrictModules`, `GoalSetting`) that the
  feature catalogue does not map; they are not counted above yet.

## Work items

| # | Item | Verify by | State |
|---|---|---|---|
| 1 | Local stack: MySQL copy, API :5066, admin build on the local API | health 200, sign-in as SA / DA / CA / AG | In progress |
| 2 | Map the 238 unmapped API module names to features, so every row is counted | script output: 0 unmapped rows in RIZones-origin controllers | To do |
| 3 | Re-run the 417 FAIL rows on the fixed code | per row PASS or a named open bug | To do |
| 4 | Run the 2,148 BLOCKED rows on the local copy (delete, send, approve, sync are safe there) | per row PASS / FAIL | To do |
| 5 | Function coverage: each kept RIZones function has a passing full-cycle test; write the missing ones | coverage table, 0 uncovered | To do |
| 6 | App: every mobile API function the ROW app calls, over HTTP; `flutter analyze` / `flutter test` | script output | To do |
| 7 | Fix every failure found in 3 to 6 (root cause, test first for logic) | the failing row passes; suites green | To do |
| 8 | Full re-run of all rows for the 41 features | 0 FAIL, 0 removable BLOCKED | To do |
| 9 | Record: ROW-CHANGES, HANDOFF, bug list states; deploy package for the owner | files updated | To do |

## Open questions (function compare)

To confirm in code before calling them gaps or decisions:
- Club Monthly Report: RIZones `DownloadPdf` has no ROW function of that name.
- Platform reports: RIZones `Reports/ExportExcel` has no ROW function of that name.
- App goal setting: RIZones `MobileGoalSetting` has direct messages, goal groups and club / district goal locks; the
  ROW mobile controller does not (the web controller has them). Check what the ROW app calls.
- Goal secretary (6 functions) and the secretary session: not in ROW; no decision found yet.
- Data collection reports (`DataCollectionAllMembers` / `Bod` / `Dc`) on club and district reports.
- Greeting image upload (club and district): dropped with WhatsApp greetings; confirm email greetings need no image.

## Log

- 14 Dec: plan written; inventory `docs/rizones-feature-inventory.md`; local MySQL and API started.
- 14 Dec, local stack (item 1). Same shape as the test host, one origin:
  - MySQL: `mysqld --datadir=E:/websites/row/_local/rowdb/data --port=3317 --bind-address=127.0.0.1 --mysqlx=OFF`
  - API :5066 from `row/api` with the settings in `qa/fix/BRIEF.md` (SkipInit, jobs off, Brevo key empty)
  - Admin: `MSYS_NO_PATHCONV=1 NEXT_PUBLIC_API_URL=http://127.0.0.1:5080 NEXT_PUBLIC_BASE_PATH=/admin npx next build`,
    then copy `.next/static` and `public` into `.next/standalone` and run `node server.js` with PORT=3066
    (`next start` answers 404 for every page under a standalone build; Git Bash turns `/admin` into a Windows path
    without MSYS_NO_PATHCONV)
  - Proxy :5080 (session scratchpad `proxy.js`): `/admin` to 3066, the rest to 5066
  - QA tools on the local stack: `QA_BASE=http://127.0.0.1:5080` (new override in `qa/tools/qaenv.py`) and
    `QA_DB_LOCAL=1` (new switch in `qa/tools/sql.sh`; without it the tool reads the LIVE database)
  - Sign-in on the copy works for SA, DA, CA. The AG login is refused (401): its password on the copy differs.
- 14 Dec, bug states for the 417 FAIL rows of the RIZones features: 251 rows on bugs marked fixed, 141 on
  "server or data" (mostly console errors and slow pages caused by missing media files and server speed), 18 on
  "owner decision", 7 not a bug. Plus 66 FAIL rows on API-level module names (58 fixed).
- 14 Dec, "owner decision" items checked against RIZones code under the owner's rule (same as RIZones):
  club admin cannot add or delete directory members (RIZones: Super Admin only, same messages) = same;
  Club Monthly Report preview hides Download on the live preview (RIZones v3 preview: same `hidden={live}`) = same;
  AG Reports page shows Access Denied to a non-AG (RIZones: same check) = same.
  Not yet checked: BUG-095 (attendance to report meetings), BUG-136 (mass email in Email log), BUG-157 (module
  switch), BUG-054 (sign out), BUG-040 / 056 (public document links), BUG-238 (contact details on the club site).
- 14 Dec, FOUND AND FIXED: District Awards (goal flow) add / edit automatic question. The "Points For" list offered
  Category and Sub Category, whose lookups `/api/district-modules/citation/categories` and `.../sub-categories` do
  not exist in ROW (404, list stays empty). Now one level only, as in `components/dashboard/DistrictAwardsModule.tsx`
  (`DishaAwardsDialogs.tsx`, `useDishaAwards.tsx`). tsc 0. Not yet seen in a browser.
- 14 Dec, `bash kb/rebuild.sh --no-graphs` run; other "client calls the API does not serve" rows probed on the
  local API answer 200 (the script cannot match routes built from class-level templates).
- 14 Dec, more "owner decision" items checked against RIZones code: BUG-095 (a recorded attendance session is not a
  meeting in the monthly report: both products read meetings from the club service projects table) = same;
  BUG-136 (mass email not in the Email log: neither product's mass email service writes `email_log`) = same.
- 14 Dec, FOUND AND FIXED: Disha Goals page top links "RCC Goals" (always) and "Goal Setting" (behind a flag that is
  off) pointed to `/goal-overviews-rotary`, a page of the removed goal setting roles that ROW does not have (Page Not
  Found). Links removed (`app/disha-goals/DishaGoalsScreen.tsx`). tsc 0. Was listed as "existing dead link" in
  ROW-CHANGES and never closed.
- Goal secretary (page, 6 API functions, secretary session; RIZones 2 Nov): absent in ROW, classed INTENDED on 11 Dec
  (`qa/fix/rizones-compare-clients.md` WEB-17) with the goal setting roles (owner 20 Nov: "module, not roles").
- 14 Dec, static link scan (session scratchpad `deadlinks.py`): every `href` / `router.push` target in the admin
  source matched against the 606 built routes and the redirects. After the Disha fix: no link to a missing page.
  The only unmatched targets are `/templates/*` in the BoardUI sample sidebar
  (`components/application/dashboard/dashboard-sidebar.tsx`); not checked whether any page renders that sidebar.
- 14 Dec, the 11 Dec crawler (`qa/tools/crawl_live.py`) takes about 1 minute a page on the local stack (it waits for
  the network to go quiet twice per page). Replaced for this pass by a lean one (scratchpad `lean_crawl.py`: every
  built route, desktop, records API answers >= 400, console errors, page errors, error text). Routes with a
  parameter other than a club or district id are listed as skipped and still need a pass with real ids.
- Open function questions, checked in code:
  - `monthly-reports/trf` has no caller in either admin (dead client code).
  - Club Monthly Report PDF: both list pages use the new file download (`NEW_CMR_FILES`, `downloadCmrFile`); the old
    server PDF route exists only in RIZones and is the unused fallback there. To be exercised in the browser.
  - DIFFERENCE, open: platform reports (Settings > Reports). RIZones builds every download on the server
    (`POST api/admin/reports/excel`, since 29 Oct, because large member reports timed out in the browser). ROW still
    builds the file in the browser (`exportToCSV`). Works on today's data sizes; port the server export if a large
    report fails in item 4.
  - GAP FOUND, app goal setting (to build, port from the RIZones app `core/services/goal_setting_api.dart` and
    `screens/goal_setting/widgets/`): the ROW app client has 11 functions, the RIZones app 36. Leaving out the
    zone / scoped / oversight ones (removed roles), the ROW app lacks:
    - goal locks: `setClubLock`, `setDistrictLock`, `bulkLock`;
    - goal messages: district inbox (`getDistrictMessageInbox`), message roster, messages report (Excel), the
      message sheets (`goal_messages_sheet`, `goal_messages_feed`, `goal_district_inbox`,
      `goal_district_messages_sheet`). ROW has one screen, `district_goal_messages_screen.dart`
      (`goal-setting/district-messages/{category}/{district}`), read + post for one district;
    - report downloads: `downloadDistrictReport`, `downloadClubReport`, `downloadDistrictSettingReport`
      (the ROW app does call `goals-excel/clubs`, `clubs-all`, `districts`: compare before building).
    The web has all of these. Owner instruction of 20 Nov: goal module ported with nothing skipped.
    Not built yet. The 7 Dec parity sheet line "D6 goal messages: done" covers only the one screen.
  - Still open: data collection reports, greeting image.
- 14 Dec, full-cycle checks on the local API (scratchpad `api.py` client + `t_*.py`), all on QA_TEST_ records:
  - Platform reports: all 42, four filter combinations each = 168 calls, 168 answered 200; largest 31,755 rows in 1.0 s.
  - Documents (club + district): upload, create, list, view, edit, three refusals, delete, other-club refusal: 23/23.
    This feature had no deep test before.
  - Master data (area of focus, funding, event t-shirt sizes, food preferences, zones, website data modules, themes,
    login announcements, app versions): create, list, edit, empty-name refusal, delete: 60/63.
    - Not bugs: "delete" of a t-shirt size / food preference sets it inactive in RIZones and ROW alike
      (`UPDATE ... SET IsActive=0`), and the ROW screen calls it Deactivate.
    - FIXED (same gap in RIZones): `POST/PUT api/login-announcements` saved an announcement with no text, which
      would show an empty box at sign-in. Now 400 "Announcement text is required."
      (`LoginAnnouncementController.cs`, 2 lines). Compiles; not yet re-run (API restart waits for the page pass).
    - Local copy only: removed 3 rows from `login_announcements` (content empty or QA_TEST_).
- 14 Dec, item 4 worklist: the 1,723 blocked browser rows of the RIZones features are the same controls seen by
  several roles: 740 distinct page + control pairs on 222 pages (scratchpad `blocked_controls.json`). Largest:
  service projects 105, district committee 78, club website 70, mass email 68, clubs and districts 67.
  Each needs a record the test owns, then the control used in the browser. Not started.
- 14 Dec, Delete used in the browser on records the test made (`qa/local/ui_delete.py`, local stack): club
  documents, district documents, area of focus, funding, event t-shirt sizes, themes, website data modules, login
  announcements: record gone, no failed API call, control has a name, 8 of 8 screens. Event food preferences: the
  script opened Edit instead of the row menu, not completed in the browser (same row code as t-shirt sizes; its
  API cycle passed). App versions have no row actions in RIZones or ROW (add only).
  Sign-in is limited to 10 a minute (`Program.cs` "auth" policy): test scripts must reuse one token per role.
- 14 Dec, lean page pass, whole run, fixed code, local stack:
  - Super Admin: 446 pages, 0 page errors, 0 error screens other than the two expected ones (AG Reports refuses a
    non-AG as in RIZones; internal preview page). 2 API answers >= 400: an AG club page opened for a club outside
    the group (404), and the website purchase quote opened without a club in context (400).
    41 pages logged missing files: all uploaded photos under `/Documents/...` that live on the server, not on
    this PC (checked by re-opening the 41 pages and listing each missing URL). Not code.
  - 157 routes with a parameter other than a club / district id were skipped; they need a pass with real ids.
  - District Admin (326 of 446 so far) on club pages of ROW Test Club: 16 API calls answered 403, one with an error
    box ("Failed to load payment links" on `/clubs/31753/event-payment-links`).
    OPEN, owner decision: the test District Admin has no "all clubs access" (`member_roles.AllClubsAccess = 0`).
    ROW's `EventPaymentLinksController.ManagesAsync` (security fix of 24 Oct) lets only people who manage the club
    read its payment links; RIZones lets any admin read any link (the hole that fix closed). The 10 Dec tenant
    rule says a district admin sees their clubs. `ScopeWriteGuardMiddleware.ReadAllowedAsync(..., members: false)`
    is the existing read rule that would allow it, but `CanReadLinkAsync` also guards about 20 write endpoints, so
    reads and writes must be split first. Not changed: it loosens access to payment data.
  - District Admin, finished: 446 pages, 0 page errors. Nothing beyond the 403s above plus correct refusals of
    Super Admin only pages (`/document`, `/settings/membership-dues`).
  - Club Admin: in progress.
- 14 Dec, app: `flutter analyze --no-pub` (Flutter at `C:\src\flutter\bin`, not on the Git Bash path): 0 errors,
  19 warnings (unused code, unneeded casts and `!`), 349 infos. `flutter test` not run yet.
- 14 Dec, lean page pass, Super Admin, first 76 of 446 pages on the fixed code: no failed API call, console error
  or error text except three expected ones (AG Reports refuses a non-AG as in RIZones; the internal design preview
  page; an AG club page opened for a club outside the group).

- 14 Dec, owner: "use multi agents and finish it quickly". Six agents started on the local stack (brief:
  `qa/local/AGENT-BRIEF.md`; shared sign-in `qa/local/session.py`; worklists `qa/local/work/`): blocked controls in
  three groups (A/B/C), re-test of the 417 FAIL rows + detail pages, app API calls + flutter test, app goal build.
- App goal build DONE (agent in a worktree, brought into main, uncommitted): goal locks (club/district lock cards
  shown only when the server says canLock), District Admin goal messages sheet (replaces
  `district_goal_messages_screen.dart` and its quick link), lock state chip. Left out on purpose: RIZones bulk lock,
  owner threads, roster, inbox and messages report (zone roles or Super Admin oversight only; ROW's inbox reader
  is the Super Admin on the web). Report downloads were already in the app (`goals-excel/*`).
  Checks: analyze 0 errors / 19 warnings (unchanged); flutter test 264 passed (+3 new); lead re-checked on the
  local API: app sign-in token locks and unlocks a club's goals (7/7), club admin refused as on the web.
- App agent report (flutter test 261/261 before the goal build; app API paths vs routes; RIZones-only app features),
  lead-checked and acted on:
  - FIXED app: CMR screen edit / delete of a meeting or project called `/api/clubs/{c}/projects/{id}` (no such
    route; API has `/projects/{yearId}/{id}`). Four call sites now pass `widget.yearId`
    (`club_monthly_report_screen.dart` 959, 1042, 2322, 2534). RIZones app has the same bug.
  - FIXED app: Settings > Rotary Years offered add / edit / delete with no API behind them (RIZones same). Now as the
    web: list + "Add next Rotary year" (`POST /api/rotary-years/add-next`, confirm first). Unused form removed.
  - FIXED app: district social links first called `.../social-links/available-years` (405, no route) on every
    visit before falling back; the dead call is removed.
  - Not missing: RIZones `core/validation/family_validation.dart` is not called anywhere in the RIZones app.
  - Not ported: RIZones club dashboard "Marketplace" sub-tab is a "Coming soon" placeholder with no function.
  - Checks: app analyze 0 errors, 365 issues (was 368).
  - Note: `kb/row-api-routes.log` misses routes built from constants, `[Authorize, HttpGet]` pairs and controllers
    outside `Controllers/`; the agent's full table is `qa/local/agents/app/routes_full.log`. Local swagger 500.
- OWNER DECISION 14 Dec: "does district admin see their club payments in rizones; if yes go ahead in row". RIZones:
  yes (any admin reads any club's links: `GetAdminClubId` reads a `clubId` claim RIZones never issues). ROW now:
  the 10 GET endpoints of `EventPaymentLinksController` use `ViewsAsync` / `CanViewLinkAsync` (club managers + whoever
  manages the club's district, `ReadAllowedAsync(..., members: false)`); every write keeps `ManagesAsync` /
  `CanManageLinkAsync` (renamed from CanReadLinkAsync). Test `EventPaymentLinksViewRuleTests` (3). API tests
  1618 passed / 0 failed. Live check on the local API waits for the next API restart (agents are using it).
- blockedA DONE (`qa/local/agents/blockedA/`): 257 listed controls = 109 distinct actions on 63 pages (projects,
  committee, board, attendance, directory, sub-groups / weblinks, rotary network): 107 pass, 1 fail, 1 not run.
  - FIXED: re-creating / renaming to a deleted zone's name answered 500 (`zone_master.ZoneName` unique over deleted
    rows; duplicate check sees live rows only). `ZoneService` Create/Update now turn MySQL 1062 into a 409 with
    "A deleted zone already uses this name. Choose another name." Same 500 in RIZones. Test
    `RizonesZeroErrorsFixTests` (also pins the login announcement fix). API tests 1620 passed / 0 failed.
  - Not run: Year-end Rollover apply (would rewrite the test club's real committees); preview page loads clean.
  - Same as RIZones, left: project API accepts a project without area of focus / funding (UI requires both;
    neither API checks); New Generation v2 form requires "Rotaractors Involved" although the label says optional
    (RIZones v2 identical).
- blockedB DONE (`qa/local/agents/blockedB/results_FINAL.json`): 162 distinct controls (club + district website,
  announcements, calendar, documents, newsletters, mass email / templates / log, legal, public site): 160 pass, 2 fail.
  - FIXED admin: my-club-website "Add Banner" / "Add Ad" opened the lists; now open `.../v2/add?returnTo=`.
  - FIXED admin: district mass email "Send to 1 members" (plural rule as the club page).
  - FIXED admin: contacts v2 said "Pick a Rotary year above" with a year already picked (`isFreshAdd` now checks
    `formYearId`). admin tsc clean.
  - Same as RIZones: sends without a Brevo key end Failed with "Brevo:ApiKey is not configured."; mass sends do
    not write the email log in either app.
  - Left (not reachable in normal use): district About list orders by modified_date so a never-edited new row sorts
    after an edited one; empty template key gives the format message instead of "required".
  - INCIDENT: blockedB's sign-in fallback took BASE from qa/.env (the live test site) and signed in as super_admin
    there about twice (no page or write). Fixed: `qa/local/session.py` now pins BASE to http://127.0.0.1:5080;
    cached browser states and tokens deleted. The "fails" agent also opened the public club site
    rcrowlivetest.test.rosteronwheels.com over https (read-only, certificate check).
- fails DONE (`qa/local/agents/fails/`): 417 FAIL rows = 304 bugs re-tested (about 160 directly, rest as page
  rows): all fixed ones confirmed except 2; page re-run 199 checks, 164 ran, no 4xx/5xx, no overflow at 390 px;
  RoleGate vitest 14/14. Detail-page pass (SA): 48 opened clean, 98 not linked, 11 crawl timeouts.
  - FIXED BUG-024: monthly report PDF ("The PDF could not be made"): html2canvas 1.4 throws on Tailwind 4 oklab /
    oklch colours. `cmrPdfFromPage.ts` now rewrites those colours to rgba in html2canvas's page copy (onclone;
    no new dependency). The preview page now logs the error. Browser check pending the admin rebuild.
  - FIXED BUG-376: club wallet top-up ignored the server quote's "This amount is too large." and kept Pay on;
    `ClubWalletTopup.tsx` now shows it and disables Pay (as the district WalletTopup).
  - Same as RIZones / owner choices / missing upload files: as listed in the agent report.
  - Noted, not fixed: offline payment duplicates for guests without a member profile (BUG-033 residue); committee
    rename pencil has no accessible name; some pages 8-15 s on the local stack (local only).
- blockedC DONE (`qa/local/agents/blockedC/`): 77 actions in the browser (68 pass, 2 fail, 6 not runnable, 1 code)
  + 13 platform-wide actions checked in code (Rotary.org syncs, Add Next Year, duplicate merges).
  - FIXED: district dues Export was a plain link without the sign-in token (401; RIZones same). Now a button that
    downloads with the token (`downloadClubDuesExport` + `saveBlob`).
  - FIXED: re-using a deleted club's Rotary ID gave 500 (unique key over deleted rows): `ClubService` create/edit
    refuse it first with "A deleted club already uses this Rotary ID."
  - FIXED: payment links list said "Activate" on active links (RIZones same); now the action: Deactivate / Activate.
  - FIXED: OCV live documents titled an empty download "Error"; now "Nothing to download".
  - FOR OWNER (not changed): super admin "Add Credit" tops up the existing pack; deleting the pack later removes the
    earlier credits too. AG account cannot sign in locally (AG pages not run).
- 14 Dec, after all agents: local API restarted + admin rebuilt with every fix.
  `qa/local/t_fixes_1214.py` 10/10 (DA views club links, cannot toggle; CA scoped; deleted zone name 409; deleted
  Rotary ID refused; empty announcement 400). Browser `qa/local/ui_fixes_1214.py` + CMR check: CMR PDF downloads
  for SA and DA (683 KB, page 1 rendered and looked right), dues Export xlsx, wallet blocks the huge amount with the
  server message, Add Banner / Add Ad open the add forms, payment link labels. API tests 1621/0; flutter test
  264/264; flutter analyze 0 errors; admin tsc clean.
- Coverage map `docs/rizones-coverage-2026-12-14.md` (14 Dec): web 91 tested / 9 fixed / 64 page-only / 49 not
  tested / 28 removed; app 1 / 1 / 73 / 28 / 28. Gap agents gapsW1-W4 + app tour + AG/details sent on the gaps.
- appapi DONE: 359 app GETs on the local API, all non-200 explained; 52/52 write cycles (announcements, events,
  documents with upload, club + district). "District members always Active" is not a bug (list returns active
  members only). PUSH SAFETY: all push senders are behind BackgroundJobs:Enabled (off in every local run; 0 push log
  rows today); rule added to AGENT-BRIEF: any API started needs jobs off + Firebase__ServiceAccountPath="".
- gapsW2 DONE (sections 3-5 web): 19 pass, 2 fail, 2 partial, 6 not run (Rotary.org / payments / budget).
  - Same as RIZones, left (owner rule "match RIZones"): DA without AllClubsAccess cannot open a club's goal message
    thread (GoalSettingService.cs:4852) though the goal screens let them lock / edit that club.
  - Same as RIZones, left: some monthly goal saves answer 200 and store nothing; youth / PI monthly 404 text.
  - Disha awards fix (old category rows): not reachable; Disha is off and /disha-goals redirects SA to Global Search
    even with the flag on. Verified by tsc only.
- gapsW1 DONE (sections 1-2 web): 35 pass, 2 fail, 15 not run (email-only OTP / reset tokens, Rotary.org,
  no ROW page, data safety).
  - FIXED: club leadership "Make admin" said 400 "Email send failed." after already giving the role (RIZones same);
    now 200 "X is now an admin, but the email could not be sent. Use Resend ..." (ClubLeadershipController).
  - FIXED: District Governor create with no district / year answered 500 (FK); now 400 "Choose a district and a
    Rotary year." (DistrictGovernorController).
  - FIXED: DA assign said "Email sent." when the member has no email address.
  - FIXED: useDragSort swallowed a failed reorder save and kept the new order on screen; now puts the old order back.
  - Same as RIZones, left: President / Secretary always listed first on the board (drag shows, reload snaps back).
  - Noted: deleting a member leaves their member_roles rows active (not compared with RIZones yet).
  API tests 1621/0, admin tsc clean.
- OWNER 14 Dec: "check the structures in RIZones, do the same way; AI assistant stays off but test it".
  - Credit pack: AddCredit tops up the existing pack and Delete removes the pack in RIZones too -> unchanged.
  - Goal message threads: ROW = RIZones (DA needs AllClubsAccess for a club thread) -> unchanged.
  - AI assistant: kept off; agent "ai" tests it on a separate local instance (qa/local/agents/ai/).
- gapsW4 DONE (sections 9-12 web): 110 checks, 95 pass, 0 fail, 13 not run (Plesk, payments, Rotary.org,
  platform-wide, OTP by email), 2 info. Same as RIZones, left: GET /api/clubs/{id}/rotary-org-credentials returns
  the decrypted Rotary.org password to the club admin's browser (the RI Flow-Bot setup dialog shows it; the
  extension may rely on it) - flagged to the owner as a security point; public (site) pages are off for ROW; the
  public prospect form sends nothing (RIZones identical); second "Add next year" adds the following year.
- gapsW3 DONE (sections 6-8 web): 31 checks, 23 pass, 4 fail, 4 not run (would email real officers / members).
  - FIXED: OCV document types and TRF fund masters add / edit / delete answered 403 to everyone, Super Admin too:
    the check read a `roleName` claim ROW's token does not carry. Now `UserPermissionHelper.IsSuperAdmin(User)`
    (OcvGovController, TrfContributionsController).
  - FIXED: CMR submission email settings saved "not-an-email" as a CC; now 400 naming the bad address.
  - FIXED: club dues rejection without a reason was accepted by the API (only the page checked); both the admin
    and the public approval endpoints now answer 400.
  - FIXED: membership dues approval page (/dues-approval/<token>) used the signed-in HTTP client, so an expired or
    wrong link sent the approver to the sign-in page; now the public client, as club-dues-approval.
  - Left (RIZones same, no gain to an attacker): dues and payment-link OTPs share event_payment_otp keyed by id +
    email; a code only proves ownership of that email.
  - Side effect fixed by the agent: a test credit top-up merged into district 1's real pack on the local copy;
    restored by SQL (local only).
- AI assistant tested (kept OFF; qa/local/agents/ai/findings.json): API-only in ROW (no admin/app screen calls it;
  RIZones had its own assistant-web front end + login). Off: me -> allowed:false, rest 403. On (separate 5068 instance,
  mock provider): SA / DA / CA scopes hold, other tenants refused, "ignore your rules..." blocked before the model,
  no SQL from model output, no secrets sent, clean error without keys. Live Anthropic / Gemini answers not tested (no keys).
  - Ported RIZones SQL/assistant_readonly_user.sql -> row/database/maintenance/assistant_readonly_user.sql
    (placeholder password; run on the server before switching the assistant on, set ConnectionStrings__AssistantReadOnly).
  - Needs owner OK (prod write): platform_features.ai_assistant is 1 on the copy, so only Assistant:Enabled=false keeps it
    off; set the flag to 0 on row_production too.
  - Left (RIZones same): refusal text names the club; DA without AllClubsAccess gets counts only; a failed question
    without provider keys still saves the conversation row.
- Regression crawl (local, after fixes): SA 446 routes, 4 known pages, nothing new; DA 16 pages (was 20), the 4 club
  payment-link 403s gone, nothing new; CA crawl was at 275/446 with no crash (still running read-only).
  DA 403s on club 31753 module pages = the RIZones design: a District Admin opens club modules only with
  member_roles.AllClubsAccess = 1, which only Super Admin grants (DistrictModulesController:1293-1367); QA DA 2058 has 0.
- App tour (Flutter web debug on the local API, club_admin 88/92 screens: 77 OK, 11 flagged; 17/17 API write cycles pass:
  announcements, goal form, goal lock / unlock, district goal messages).
  - FIXED: app Clubs list, Districts list and the club form's district picker called '/clubs' and '/districts' with no
    /api (RIZones' base URL ends in /API, ROW's does not) -> 404, lists never loaded. Now ApiConstants.clubs/districts.
  - Not bugs: /club-website-manage 403 = tour opened it without ?clubId (the dashboard always passes it); AG screens 403 for
    a non-AG; image 404s = the copy has no uploaded files.
  - Agent resumed to finish the district_admin tour and re-check the lists.
- App tour second pass: club_admin 92 screens (83 OK), district_admin 85 (77 OK); Clubs / Districts / club edit now load.
  - FIXED: Friends of the club picked from the clubs the user is a MEMBER of, so a club admin who is a member elsewhere
    (DA 2058: member of 31753, admin of club 1) hit 403; now the clubs they manage (clubAdminClubIds).
  - FIXED: app Clubs / Districts lists showed Add / Edit / Delete to club and district admins, but the API allows those
    to Super Admin only (and the app has no Super Admin): canManageClubs / canManageDistricts -> isSuperAdmin.
  - Not bugs: website quote 400 "price not set" (pending owner price), AG screens 403 for a non-AG, image 404s (no files).
  flutter test 264/264, analyze 0 errors.
- LIVE round (owner 14 Dec "test everything" on the live test site, QA_TEST_ records on 5656 only):
  - Settings writes: liveA 64/67, liveB 43/45. FIXED (admin, live 15 Dec): Help Centre article links (ButtonLink
    new-tab = plain <a>, no /admin base path), email log Reset (fetchLogs cleared flag), Settings club dues list
    Members button, "Export CSV" labels on Excel exports. Left on live: 2 inactive event-master rows (no delete in app).
  - Logins: SA / DA / CA sign in; AG works with the password the owner gave (qa/.env updated, gitignored).
  - Live page crawl DA 446: 21 flagged = SA-only / AG-only refusals and the AllClubsAccess club pages (as local).
  - lmCA (club admin, test club): 342 checks, 328 pass, 10 not run, 4 = one open owner question (kept outside the repo).
  - OWNER COMPLAINT 14 Dec: "Goals & Awards should show RCC goals only" + "things removed on Friday are back".
    Likely cause (not proven, no script found): the 11 Dec QA run switched ON 46 hidden menu entries in
    Super Admin > Menus (audit log 11 Dec 13:21-13:23 UTC, 18 district + 28 club, all defaultOff in code) to test
    hidden modules, and never switched them back. Fixed on live 14 Dec: all 46 PUT visible=false (46/46 204, none left
    on). Checked as DA: Goals & Awards = RCC Goals only; as CA: Goals = RCC only. Rule: QA restores every switch it flips.
  - lmDA (district admin): 25/27 pass; FIXED CMR Word download from the district view (POST word-v2 now a read in
    ScopeWriteGuardMiddleware; test added, 1630 pass). Note: district About shows a new row only after an edit
    (ORDER BY modified_date) - minor, open.
  - lmAG: AG 31/33, members 26/26 each. FIXED: AG Reports > RCC Goals Excel gave 403 (district managers only,
    as in the RIZones code) -> the card is hidden for the AG.
