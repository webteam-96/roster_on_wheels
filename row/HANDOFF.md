# ROW: session handoff (read this first)

Last session: **2026-11-17** (audit fixes, UTC storage, legal pages, translation review; see the 2026-11-17 note
below and `ROW-CHANGES.md`). A new session starts here, then continues with **"Next task"** below without
re-reading whole codebases (use `kb/README.md` and the graphify commands in the root `CLAUDE.md`).

**2026-12-16 (night, NOT COMMITTED, NOT DEPLOYED): plain-language Guide in Super Admin > Guide and documentation** (`ROW-CHANGES.md`,
last entry). Admin only. Text to correct: `admin/src/app/document/guideTopics.ts`. A new menu page needs a topic there or
`guide.test.ts` fails. The technical reference below the Guide is still the data of 11 Dec.

**2026-12-16 (evening): an event link opens an event website; the form is on its own page** (`ROW-CHANGES.md`, last entry).
Admin only, no API or database change. Next, agreed with the owner: "Write it for me" in the landing page builder (a paragraph
becomes draft sections, Claude, needs `Assistant:Anthropic:ApiKey` on the server; hidden without a key).

**2026-12-16 (NOT BUILT, NOT DEPLOYED): Service Hours module removed** from web, API and app (`ROW-CHANGES.md`). API + admin + app
need a rebuild. API 1645 and admin 336 tests passed; not opened in a browser or on a phone.

**2026-12-16 (NOT DEPLOYED): Events and QR on everywhere with one switch, inside the own dashboard** (`ROW-CHANGES.md`, last
entry). Not built, not committed. The test site's Events answers "unavailable": reproduced locally by taking away the columns
of the two newest Events migrations, so the server needs `cli\Kaizen.Cli.exe migrate` (`deploy/events/README.txt`).

**2026-12-15 (UNCOMMITTED, NOT DEPLOYED): Block in chat, and Super Admin > Menus controls the app too** (`ROW-CHANGES.md`, last
entry). API + admin + app all need a rebuild. Checks: API 1633, admin 330, Flutter 268, `kb/tools/chat_e2e.py` 104/104 and a
browser pass on a local copy. Not tried on a phone.
The module map and 15-item build list (`_local/plans/2026-12-15-module-map.md`, private) are APPROVED and all 15 items are built
(`ROW-CHANGES.md`, last sections). Local copy and checks: skill `verify-row`; after every change run the feature guard
`python -I kb/tools/smoke_all.py` with `ROW_VERIFY_E2E=1 ROW_VERIFY_EVENTS=1` set for `up`.
Next task: the page review of web (admins) and app (members): data, buttons, search and dropdowns on each page. Not done yet:
the Stripe checks (need a sandbox key), a phone test, the district themes rebuilt. Before going live: run the
`2026-12-15-*.sql` scripts (not `remove-cross-district-access`, optional), register the refund and dispute events in Stripe, and
start the Rotary sync programs (`deploy/workers/setup-workers.ps1`), all with the owner's OK.

**2026-12-15: iOS app sent back by App Review (Guideline 2.1, information needed).** Recording script, reply text and open points:
`docs/app-store/apple-review-reply.md` (for the iOS developer). App change: after a deletion request the member is signed out
to the sign-in screen (the request is real; admins approve it). Flutter tests 264 passed; not tried on a phone. (Block in
chat was added later that day, see above.)

**2026-12-15 (committed, LIVE on the test site, checked): the page routes skipped on 14 Dec are tested.** All 158 opened: 125 on the test
site, 33 (events, grants, offline payment) on a local copy. Fixes are in `deploy/`: see the top of
`deploy/README.txt`. Local only finding: the Events database must be created with `utf8mb4_0900_ai_ci`, otherwise
Engagement, Analytics and the CCT dashboard answer 500 (check in `deploy/events/README.txt`). Not checked: AG login on the 33 local
pages, real email sending, form saves by tapping in the app.

**2026-12-14 (UNCOMMITTED, NOT DEPLOYED): Events catch-up to kaizen_events_merge 9bcc0d37** (`docs/plans/2026-12-14-events-catchup.md`).
Event setup checklist (Overview) + My setup card (Events start page), registration / operations leads on the Team page,
sponsor tier order, delete any CCT session. Bug found and fixed: the bridge never forwarded `X-Cct-Passkey`, so CCT
start / delete always failed; CCT > Sessions now has a passkey field. Members "Installed" left out (ROW app never signs
in to Events). Checks: admin tsc 0, vitest 329, bridge tests 250, 16/16 live bridge checks on a local 9bcc0d37 instance,
browser pass. Package `deploy/events/` (api + cli) built, NOT uploaded: needs owner OK, `Kaizen.Cli migrate`, and
`Cct__SessionPasskey` in the RowEvents web.config. ROW api + admin need a rebuild to ship this.

**2026-12-14 (IN PROGRESS, UNCOMMITTED): "every RIZones-origin module works with no error" (owner, 14 Dec:
"every single thing"; removed modules skipped).** Plan, ground truth, local-stack recipe and log:
`docs/plans/2026-12-14-rizones-zero-errors.md` (read its Log first). RIZones function list:
`docs/rizones-feature-inventory.md`. Note: everything of 10 and 11 Dec IS committed (`7a949b4d3`, `4e9b6a3ba`); the
"UNCOMMITTED" words in the entries below are stale. Still not deployed.
- Done 14 Dec: RIZones repos pulled (nothing new since 1 / 2 Dec; pull needs the `webteam-96` gh token). Baseline green
  (api 1615 pass, admin tsc 0 / vitest 326 / eslint 0 errors). Local stack up on one origin `http://127.0.0.1:5080`.
  Two fixes in the admin (awards "Points For" offered Category / Sub Category with no API behind them; Disha Goals
  page linked to `/goal-overviews-rotary`, a page ROW does not have). tsc 0; neither seen in a browser yet.
- 14 Dec, later (all in the plan Log): third fix, `LoginAnnouncementController` refuses an announcement with no
  text (compiles; the running local API still has the old build). Local test scripts now live in `qa/local/`
  (`api.py` client, `t_documents.py`, `t_masters.py`, `reports_all.py`, `ui_delete.py`, `lean_crawl.py`,
  `lean_crawl2.py`, `proxy.js`). Results: 42 platform reports 168/168; documents 23/23; master data 60/63 (the 3
  are not bugs or the fix above); browser Delete on 8 screens; Super Admin page pass 446 pages clean.
- Open, needs the owner: district admin without "all clubs access" gets 403 on a club's event payment links.
- To build: app goal locks, goal message inbox / sheets, goal report downloads (RIZones app has them, ROW app not).
- 14 Dec, evening: owner asked for multi-agent. Agents brief `qa/local/AGENT-BRIEF.md`, outputs `qa/local/agents/*`.
  Done and merged: app goal locks + district goal messages; app fixes (CMR project paths, Rotary Years screen,
  social links call); payment links viewable by the club's district managers (owner decision, tests added).
  Running when written: blockedA/B/C (740 controls) and "fails" (417 rows + detail pages). After they report:
  verify each FAIL against RIZones, fix, restart the local API + rebuild admin, re-run the failed items,
  run `flutter test` and `dotnet test`, record in the plan log.
- NEXT: read `lean_da2.json` / `lean_ca2.json` / `lean2_sa.json` (scratchpad; re-run from `qa/local/` if gone);
  restart the local API and re-run `t_masters.py`; rebuild the admin and look at the two admin fixes in a browser;
  then the 740 blocked page + control pairs (scratchpad `blocked_controls.json`, rebuild from `qa/results.csv`).
- Exact next step: read the local page pass results in the session scratchpad `crawl/` (if the scratchpad is gone, re-run
  `qa/tools/crawl_live.py` with `QA_BASE=http://127.0.0.1:5080`, but point its output away from `qa/evidence/crawl`,
  which holds the 11 Dec evidence); then plan items 2 to 4 (re-run the 417 FAIL rows and the 2,148 BLOCKED rows of the
  RIZones features on the local copy, where delete / send / approve / sync are safe).
- Gotchas: `qa/tools/sql.sh` reads the LIVE database unless `QA_DB_LOCAL=1`. The admin build served by the local
  stack must be rebuilt after admin edits. AG login is refused on the local copy.

**2026-12-11 evening (UNCOMMITTED, NOT DEPLOYED): ROW vs RIZones parity round.** Owner standard (11 Dec): what came
from RIZones must behave in ROW as in RIZones. Two read-only comparisons (`qa/fix/rizones-compare-api.md`,
`qa/fix/rizones-compare-clients.md`); unintended differences ported. Notes per fixer in `qa/fix/`: `port-a.md` (board
officer becomes Club Admin, dues receipt fallback, hidden filters, year guards), `port-b.md` (citation manual criteria
upsert, inactive club / district rule in 57 places), `port-c.md` (goal month-wise from 0, monthly status, SpreadTarget,
membership target auto-raise, MCR import rules), `port-d.md` (sync worker: member sync date, one home address row; no
+330 min on goal source dates), `web-rizones.md` (Project Count report all zones, governor filters, Members | Addresses
33 columns, report numbers as numbers), `mobile.md` (RCC Involved on app project forms, menu active route, server
messages, 2-decimal amounts), `perf.md` (daily stats counts-only, district dashboard single load), `missing-files.md`
(old media never copied from RIZones; server steps for certificate and headers).
- Checks on the combined code: api tests 1614 passed / 0 failed / 4 skipped; worker build 0 errors; admin tsc 0, vitest
  326 passed, eslint 0 errors; flutter analyze 0 errors, flutter test 256 passed. Screen check on the local stack: goal
  month-wise dialog, governor settings, reports, members (`qa/evidence/rizones-port/`).
- Not done: nothing run on a phone; no real Rotary.org sync or import; bug list / document data not rebuilt;
  `bash kb/rebuild.sh` not run; `row/mobile/pubspec.lock` rewritten by flutter (leave out of a commit).
- Owner ruling (11 Dec evening) on the open decisions: "all these things are in RIZones already so follow that only, no
  new thing". Done (`qa/fix/match-rizones.md`): Board office holder becomes Club Admin past the club admin limit
  (`adminNote` removed; Leadership, planning, executive sign-in and Rotary.org board sync still keep the limit); Rotaract
  clubs out of scope totalClubs; wallet top-up has no maximum; non-synced club dues already same as RIZones. In progress:
  app Rotaractors field optional, app goal sheets (month-wise, split, club matrix). Old media: copy from the RIZones
  site folder on the server (needs server disk access).

**2026-12-11 (UNCOMMITTED, NOT DEPLOYED): full QA round and bug-fix round.** Detailed tests on the test site
(5 groups, 1,943 DEEP- cases in `qa/results.csv`: 1,719 pass, 166 fail, 58 blocked), then parallel fixers on this PC.
Bug list `qa/bugs.md` / `qa/bugs.json`: 382 distinct bugs, each with a state from `qa/fix/status.json` (293 fixed,
5 not a bug, 25 owner decision, 44 server or data, 15 not fixed, 12 of those slow pages). What each fixer did:
`qa/fix/*.md` (round1-api, money-api, firstpass-api, modules-api, final-api, round1-admin, round2-admin, clubsite,
replay). Checks on the combined tree: `dotnet test row/api.Tests` 1515 passed / 0 failed / 4 skipped; admin
`tsc` 0, vitest 321 passed, eslint 0 errors; club-website 7 node tests + vite build. The test site still has every
bug until api + admin + club-websites are deployed together. No load or stress testing: owner stopped it on 11 Dec.
Deploy notes for this round:
- Server `api\web.config`: add `Cors__AllowHttpOwnHosts=true` while the club / district test sites are on plain
  http (the API now takes own hosts over https only; without the setting those sites lose stories, campaigns,
  subscribe and members-only sign-in). Remove it when certificates are attached.
- Server admin `web.config`: Permissions-Policy must say `geolocation=(self)` or the map picker's "use my
  location" stops (template `row/admin/web.config` is corrected; uploads leave web.config out).
- SQL written, NOT run on live: `database/maintenance/2026-12-11-scale-indexes.sql` (13 indexes) and
  `2026-12-11-email-log-utc.sql` (old email log rows are 5.5 h ahead; needs the last row id before the deploy).
- After deploy check by hand: district + club test sites load data with no CORS errors; an app session from before
  the deploy; temporary password then sign-in on the app; one photo, one PDF and one .xlsx upload; app Business
  directory and Member map as a plain member (now own club only, not an error).
- Side effects: changing your own password signs you out; app users with an older force-relogin stamp are signed
  out once; a club admin cannot record a second paid offline entry for the same member and registration type.
- `/document` (Super Admin): new section "ClubRunner and DACdb features", bug list shows the state of each bug.
  Data: `python -I qa/tools/build_doc_data.py` writes `api/App_Data/qa-docs/`.
- Owner decisions open: list at the end of `qa/fix/modules-api.md` and in the 11 Dec entry of `ROW-CHANGES.md`.

**2026-12-10 (uncommitted, not deployed): Super Admin > Menus: a switch for every club / district menu entry; the 46 entries removed on 9 Dec are back but hidden by default; 5 deleted district pages restored. See ROW-CHANGES 2026-12-10. Deploy api + admin together.**

**2026-12-10: full fresh package in the ONE deploy folder `deploy/` (repo root, gitignored; owner: update it in place, no dated folders) (api, admin, root, club-websites, workers; README inside). District sites were blank on the server because `club-websites\district\` held an old build (inline script blocked by CSP, no row-api meta); the 9 Dec package shipped the district build as a separate folder. RULE: the district build always goes INSIDE `club-websites\district\` (the club web.config routes `d<number>.` hosts there). Not uploaded yet.**

**2026-12-09 evening (committed): club admin side menu and dashboard trimmed to the RIZones / district shape (owner compared with the live RIZones club dashboard).** Menu is now Dashboard (tabs Overview, Directory, Board of Directors, Past Presidents; no Members or Leadership item), Meetings & Events (Events only, when the module is on), Projects, Foundation & Giving, Goals (RCC Goals only), Club Reporting (E-Governance; Report Builder is a button on its Reports tab), Communication, Club Dues (that page only), Club Website, Settings. Off the menu, pages still open by URL: Member Lists, Contacts, Profile Updates, RI Data, Committees, Member Insights, Attendance, Speakers & Duties, Speaker Bureau, Volunteers, Service Hours, Youth Programs, Surveys, the whole Engagement item, Accounts, Payments, District Dues, Wallet, the other goal pages. Overview: 8 figures as on RIZones, "Membership growth" target card removed; Directory page no longer repeats the growth chart and gender donut. tsc 0, admin 293 tests pass. Open: no menu link to Profile Updates approvals, District Dues or Wallet for club admins (owner asked for them hidden).

**2026-12-09 (committed): Events catch-up done in ROW (see `docs/plans/2026-12-09-events-catchup.md`); the Events instance package `_local/deploy-2026-12-09c/events` is built but NOT on the server yet (owner OK needed, 7 migrations). AG My Clubs is one page (membership, e-governance, projects merged); AG phone header has a menu button. Report builder: Contacts removed, Super Admin all-districts run (scope 0).**

**2026-12-08 (UNCOMMITTED):** RIZones pull of 1-2 Dec ported (see `ROW-CHANGES.md` 2026-12-08): calendar spouse contact, deleted-member contacts, DSG no locks + By Club, CMR live preview, Word /doc links, Android build pin. api 1172 pass, admin 291 pass, tsc 0. Not yet clicked through in a browser.

**2026-12-07 later (UNCOMMITTED):** app parity DONE: 74 of 78 built, 3 web-only, C43 waits for Stripe (rounds 5-7 +
device QA in `docs/plans/2026-12-07-app-device-qa.md`; flutter test 256 passed, analyze 0 errors). Translation SQL now
holds ui-labels-36..41 (11 corrections + 5,467 new rows; not run). Admin navy + gold restyle STAGE 1 (owner asked
"use the RIZones yellow and navy"): `docs/plans/2026-12-07-admin-navy-gold.md`, waits for owner OK before stage 2
rollout; admin tests 291 passed. Local run for the owner: API :5071 on the LIVE DB with jobs/email/push/payments off
(launcher `scratchpad/localrun/api.sh`; new switch `WebsiteProvisioning:Enabled`, default true) + admin copy :3451.

**2026-12-07, parallel agent run (owner asked; ALL UNCOMMITTED, NOT DEPLOYED):** repo moved E:\websites\row ->
C:\row this morning; `_local` (local DB) did not come along and the owner said test on LIVE, no local DB. Live
test logins: gitignored `C:\row\_local\live-logins.env` (ROW_SA/DA/CA/AG_EMAIL/PASSWORD). Results, one doc each in
`docs/plans/2026-12-07-*`: `web-to-app-parity` (78 real gaps, not 215; 59 built after round 4, round 5 running),
`server-validation` (94 DTOs with rules + MySQL strict-mode 400 backstop `api/Services/DbInputErrors.cs`; live is
STRICT_TRANS_TABLES), `translation-review` (SQL `database/maintenance/2026-12-07-translation-fixes{,-down}.sql`
built by `database/translations/build_fixes_2026_12_07.py`; plus `ui-labels-38.json` / `-39.json` not yet in any
SQL; nothing run on prod), `web-manual-test` (SA/DA/CA/AG on live), `app-member-test`, `events-live-test` (Events is
OFF on live; agent refused the module switch, owner to switch on 5656 + ROW Test Club or OK it in-session; Turnstile
on test keys), `bugfixes` (rounds 1-3 + bug 14), `app-bugfixes`. Fixed by the orchestrator: district site blank
(CSP blocks inline scripts: `district-website/pick-theme.js`, `shared/mode.js`, row-api meta in all 91 pages), 4
email subjects em dash -> colon (+ translations). Checks at last run: api 1168 pass, admin 290 tests / tsc / lint 0
errors, flutter test 241 / analyze 0 errors. Deploy together: api + admin (AG reports call new endpoints),
district-website, then translation SQL + recycle API pool and workers. Owner decisions open: translation SQL to
prod, welcome email India content (EmailService.cs ~351), translations option (glossary batches vs DeepL),
project photo orphans (/tempdocument cleanup vs upload-after-save), Helpline contact, project 420 negatives +
mass-email drafts 417/483 reply address, chat delete endpoint, home tile new-members rule. Next: parity round 5,
then an app re-test as Club Admin in French + Japanese (app bug fixes 2/4/5/8/10 unseen on device).

**2026-12-05, live QA pass + load + pen test (branch `fix/auth-email-length`, 4 commits, NOT pushed or deployed):**
24 OMS QA bugs (ROW-48..69, 93..97) retested local + live: pass (ROW-56 category list needs a live check with more than
one category). Super Admin crawl of 414 live admin pages: 1 bug, club pages named the admin's own club in the header
(`ClubScope`; the 23 Nov fix sat in `DashboardShell`, which club pages do not use). Pen test (full, incl. lockout
floods): 42 pass; fixed: 201+ char sign-in email gave 500 (now 400), email_log stored temporary passwords / OTPs /
reset + magic links (now masked by `EmailSecret`; old rows: `database/maintenance/2026-12-05-email-log-hide-secrets.sql`,
run at deploy after a backup), no per-member reset cooldown (now 1 per 2 min). Owner/server: CSP nonces, drop
x-powered-by / Server headers, HSTS includeSubDomains only after the wildcard cert. Load test (live, public GETs,
`kb/tools/live_load_test.py`): fine to 50 users, 100 users 2% errors, 250 users 3.8% errors p95 14 s (stopped);
server tops out near 97 req/s, /api/health slow too, so server-level. Not done: 500/1000-user steps (role passes done below). District Admin pass (live, DA 5656): 125 pages clean; 16 Super Admin / AG / other-district pages refused (redirect to own overview, no API calls); API reads on another district (2) and its clubs: all 403 (members, accounts, invoices, documents, profile updates, credits, tenants, email log, global search, dues, payments); only `/api/tenants/{id}/state` answers (signed-in, says "live", harmless). No cross-scope writes tried on live (would touch real data). Club Admin pass (live, ROW Test Club): 177 own pages clean; other-club / district / SA / AG pages refused; API: writes to other clubs and the district 403 (empty bodies, nonexistent ids only), reads of clubs where the account is not a member limited to the club page + member list (it is also a plain member of Thane City View, so member-level reads there are by design). Announcement add / edit / delete in the UI pass (QA record removed). Found and fixed: (1) API saved announcements, documents, newsletters and upcoming events with no title and no dates (only the forms checked; DTO validation added; 1 blank announcement made on live by the probe was deleted); (2) opening another club's page switched a club admin's selected club and broke their dashboard (useSyncClubIdFromUrl). Server-side validation is missing on most DTOs (1 of 95 DTO files uses [Required]); other modules not yet probed. AG pass (live, ROW Test AG, group of 4 clubs in 5656): 15 AG pages clean (My Clubs, each of the 4 clubs, District View, Targets, Membership, Projects, Excellence, TRF, Youth, Reports, ag-reports); SA / DA / club-admin / other-district pages refused (redirect to My Clubs or Page Not Found); AG club detail for a club outside the group 404, membership 403, districtId=2 on district/projects returns nothing; ag/reports with clubId=2 returns no rows; SA endpoints (email log, audit log, member roles, access grants, admin limit) 403; writes to another club and to the district 403; a group club passes the guard (AG manages its clubs via district_ag, by design; tested with a nonexistent id only). My Clubs total (28) counts people once, Reports "Members" (42) counts club memberships: intended. Minor: /admin/clubs/2/members shows an empty members page instead of a no-access message (data stays 403). Events pages 404 on live because the Events
module flag is off (by design). Local: `row_local` member 2-5 remapped to the 4 test logins (see this session).

**2026-12-04, test campaign fixes + grouped side menus (committed):** live role tests (SA, DA 5656, CA ROW Test Club,
AG) and live pen test done; bugs fixed: negative email credits (atomic reserve), private payment proofs
(`/api/private-files` signed URLs), login enumeration + per-IP lockout, reset tokens hashed, safe errors, public
directory privacy, v2/projects paging, club search by district, audit export, time-zone wall clock, length limits,
photo loss on failed save, AG 12-month chart, robots/sitemap, security headers. Side menus regrouped per the owner's
"ROW Side Menu Changes" doc (`components/ag/navSections.ts`; old URLs redirect in `next.config.mjs`). Live DB got the
ClubGaps tables on 4 Dec. Server steps at deploy: `database/maintenance/2026-12-04-reset-token-hash.sql`, move old
proofs to `api/App_Data/private-uploads/legacy/`, App_Data write access, header lines in server web.configs. Not
done: CSP nonces, web-to-app parity (215 gaps), translations, removed-module build cleanup, full web manual test,
load test, member app test. District 5656 donations show ₹ because its DefaultCurrency is INR (data, not code).

**2026-12-03 (evening), Stripe sandbox claimed + Connect proven (uncommitted):** sandbox `acct_1UiQX0…` (owner's, claimed; Marketplace, platform liable, Express). Club accounts now created with Accounts v2 (Stripe refuses v1 for new platforms; `ROW-CHANGES.md` 2026-12-03 evening). ROW Test Club 31753 on the local copy is connected to sandbox account `acct_1UiUIxAPjQ5DuS90` (onboarded with test data, verified) for re-runs of `kb/tools/payments_stripe_connect_sandbox.py <api> 31753` (needs `ROW_E2E_STRIPE_KEY`; the sk_test key is only in the session scratchpad, never the repo). Onboarding cannot be scripted: Stripe shows a CAPTCHA to automated browsers.

**2026-12-03, Stripe payments BUILT (uncommitted; full note `ROW-CHANGES.md` 2026-12-03):** Stripe Checkout behind
the existing gateway seam, Connect (Express) for district/club accounts, signed webhook, Stripe error handling. Tested:
real sandbox Checkout with test cards (`kb/tools/payments_stripe_e2e.py`, 19/19), Connect on stripe-mock
(`payments_stripe_connect_e2e.py`, 14/14), simulated suite 55/55, dotnet test 1025. Left: Stripe account + keys,
Dashboard webhooks, enable Connect, prices. Local run: API with `Payments__Provider=stripe`, `Payments__Stripe__SecretKey`,
`Payments__Stripe__WebhookSecret` from `stripe listen --forward-to <api>/api/public/payments/stripe/webhook --print-secret`
(Stripe CLI installed with winget). stripe-mock: `docker run -d --rm -p 12111:12111 stripe/stripe-mock` +
`Payments__Stripe__ApiBase=http://localhost:12111`.

**2026-12-03, ClubRunner gaps BUILT (committed 3 Dec; plan `docs/plans/2026-12-03-clubrunner-gaps.md`, all Done-when lines checked):**
Of the 7 "missing" items from the ClubRunner comparison, 3 already existed (duty roster = Speakers & Duties; GDPR =
Privacy page; image library = website builder MediaLibrary). Built the other 4, web admin + app:
participation points (flag `participation_points`, off by default; club admin Participation Points page, app
"My participation points"), Member Insights (ages + login activity, club admin), and on club upcoming events: event
types, templates, weekly/fortnightly/monthly repeats (one row per date linked by `series_id`; "delete this and later").
New: `api/Services/{ParticipationPointsService,MemberInsightsService}.cs`, `api/Controllers/{ParticipationPoints,
MemberInsights,ClubEventSetup}Controller.cs`, `DatabaseInitializer.ClubGaps.cs`, `api.Tests/ClubGapsTests.cs`, admin
`club-admin-dashboard/{participation-points,member-insights}`, `components/club-events/EventSetupPanel.tsx`,
`types/clubGaps.ts`, app `screens/participation_points/`. Local checks: scratchpad scripts `clubgaps_live.py` (39
API checks on the copy), `clubgaps_shots.py`, `flag_check.py`. Test JWTs for the admin need `roles` as a comma string
and must be set on `/privacy-policy` (visiting `/login` signs out). Note: a RotaryApi I did not start was running on
127.0.0.1:5002 (from `row/api/bin/Debug`), so tests were built with `--artifacts-path` to a scratch folder.

**2026-12-02, Events instance LIVE on the test server (owner chose option A: Events stays its own program):**
`D:\Inetpub\vhosts\rosteronwheels.com\row-events\{api,cli,media}`, IIS site `RowEvents` on 127.0.0.1:5180 only (not
reachable from outside, checked), DB `row_events`, operator account web@kaizeninfotech.com. ROW `api\web.config` got
6 `Events__` settings (server backup `web.config.bak-20261202-122844`). `/api/health/events` = ok. Config with all
keys: `_local/deploy/events/server-config/api.web.config` (the ONLY copy outside the server; `Badges__TokenKey` must
never change). Open: Turnstile uses Cloudflare test keys. (Checked 2 Dec: Events builds no `/e/` or `/register/` links; ROW builds
those with `/admin`. Badge QR = `<Public:BaseUrl>/scan/<token>`; scanners strip the prefix, a phone camera gets 404.) Lesson: uploading the `api` folder removed the server's `api\web.config` (API down
until the owner restored it).

**2026-12-02 (evening), AG redesign IN PROGRESS (owner: "every component should be from BoardUI"):** BoardUI components
installed as source in the worktree admin (`npx boardui add ...` with DO_NOT_TRACK=1): button, icon-button, select, search-field,
table, tabs, tooltip, skeleton, chip, meter, progress, pagination, avatar, breadcrumb, segmented-control, data-table, stat-cards,
chart cards, sidebar (+ deps; `@internationalized/date` pinned 3.12.4 to match react-aria). Needed component CSS copied into
`src/styles/boardui-components.css` (table, progress, skeleton, number-fade). DONE: `components/ag/AgUi.tsx` (kit on BoardUI
Chip/Meter/ProgressTrack/tokens; `AG` hex = BoardUI semantic tokens on ROW palette), `components/ag/AgShell.tsx` (BoardUI
sidebar NavItem exported + Next Link, Avatar, IconButton, Breadcrumb, Select district, Button back),
`components/dashboard/AgYearSelector.tsx` (AG-only, BoardUI Select). Also DONE: `app/ag-dashboard/clubs/page.tsx` fully BoardUI (StatCards footer, Chip, SearchField, Select, Pagination, ButtonLink, Spinner, StatusDot, Meter); `AgClubMark` on Avatar; `AgPageSkeleton` + `AgError` in AgUi; BoardUI `ButtonLink` and sidebar `NavItem` switched to next/link (source edits). Verified: tsc 0, vitest 266, build ok, screenshots 1440 + 375 no console errors. Later: AgShell = BoardUI app shell (collapsible icon rail saved in localStorage `ag_sidebar_collapsed`, menu search Ctrl/Cmd+L, user Dropdown with Sign out, sticky header breadcrumb over title); projects 'All projects' = BoardUI Table (Project+club, Date, Avenue, Cost, People; funding + man hours in the detail panel); BoardUI Input/SearchField/Select unified (white, 1px border, rounded-2lg, 36px; search no longer a pill). Projects page filters (FilterInput/FilterSelect) still old. Owner 2 Dec: no page title and no breadcrumb in the AG header (only year/district controls); AgShell no longer reads pageTitle/pageTitleHref/crumb (props still passed by callers). Flicker fix: every Recharts series in app/ag-dashboard has isAnimationActive={false} (replayed bar animation hid the value labels on each re-render); checked with a hover script on District View, label count stable. Then (owner: 'use components from board ui', no flicker): new `components/ag/AgClubBars.tsx` (BoardUI Avatar + Meter rows, figure printed) replaces per-club Recharts on District View (4 metric cards; radar 'Shape of each club' removed), Projects ('Projects by club') and Membership ('Members by club' donut removed, shows total + share). Projects monthly trend = BoardUI `OrdersChartCard`, extended (source edit): `followHover={false}` keeps headline steady and shows a month tooltip; last-year bar/legend/delta hidden when every `previous` is 0; whole-number y ticks. Hover script: district + membership text never changes, projects only gains the month tooltip. Still Recharts: club detail monthly line chart, hidden pages (TRF, Excellence, Youth). Ctrl L hint at opacity-40. LEFT AS-IS (shared with other dashboards):
DashboardSwitcher, HelplineBar, ComingSoonStub, ClubTargets, DistrictReportContent. NEXT: convert each AG page body
(clubs, membership, projects, district, targets, reports, clubs/[clubId], trf, excellence, youth): raw button/select/input/
table/Skeleton/Pagination/KpiCard -> BoardUI Button/Select/SearchField/Table/Skeleton/Pagination/StatCards; icons -> Remix.
Preview: :3420 = worktree build against LIVE (relay :5000, script scratchpad `live-proxy.js`); rebuild needs
`NEXT_PUBLIC_API_URL=http://localhost:5000 npx next build` (clear `.next/build .next/cache` if CSS errors look stale).
Local check without live login: scratchpad `tools/agshot.py` (run with MSYS_NO_PATHCONV=1; AG test login on the copy; credentials only in that script, never in git).

**2026-12-02 (later), Tailwind v4 + BoardUI in the AG worktree (uncommitted, `E:/row-lanes/ag-dashboard-ui`):** owner chose to
upgrade the WHOLE admin to Tailwind v4 so BoardUI (MIT, https://github.com/BoardUI/boardui, MCP added: `claude mcp add boardui
-- npx -y boardui@latest mcp`, tools load in a new session) can be installed as source; font stays Figtree/Bricolage (no Inter).
Done and verified: `@tailwindcss/upgrade` (461 files) + fixes: layer order now `reset, theme, base, astryx-base, astryx-theme,
components, utilities` (layers.css); `tw-animate-css` replaces `tailwindcss-animate`; 42 `"outline-solid"` prop values the
tool broke restored to `"outline"`; radius/shadow keys moved to v4 names (`--radius-xs` = old sm, `--radius-sm` = 0.25rem,
`--shadow-2xs/xs: none`); v3 hex pinned for red/amber/lime/green/emerald/rose; `designTokens.test.ts` now reads `@theme`.
`boardui init` (telemetry off): `src/styles/{theme,typography,globals}.css`, `src/utils/cx.ts`, AGENTS.md rules, `.cursor/`;
BoardUI `:root`/`.dark` wrapped in `@layer theme` (else unlayered tokens beat Astryx), theme imported BEFORE the admin
`@theme` so ROW palette/shadows/charts/fonts win. Proof: tsc 0, vitest 266/266, `next build` ok; screenshot diff v3 (main dev
:3000) vs v4 (:3420 build) on 17 SA/club/district pages: all identical bar sub-pixel text and 1px row shifts (tool in session
scratchpad `tools/twdiff.py`). Local copy only: AG 2210, club admin 2192 (dhini.s@), DG 2058 got the shared local test
password hash. Backup of pre-upgrade tracked diff: scratchpad `ag-pre-tw4.patch`. **Next:** redesign AG dashboard components
with BoardUI components + motion (owner rule: one-time entrances + feedback only, no hover movement on cards/charts).
Not done yet: dark mode check, mobile widths, the other 400+ admin pages beyond the 17 sampled.

**2026-12-02, AG dashboard UI work moved to a worktree; new deploy package:** the uncommitted Assistant Governor
dashboard rework (10 pages + `components/ag/`, screenshots in `_local/screens/`) now lives in worktree
`E:/row-lanes/ag-dashboard-ui`, branch `feat/ag-dashboard-ui` (from `8be655b1`, uncommitted, not yet built or tested;
run `npm ci` in its `row/admin` first). The main checkout is on `main`, clean. `_local/deploy/` rebuilt from `main`
`8be655b1` (api + admin + new `events/` instance build); see its README.txt. Events repo: `.gitignore` for `deploy/`
pushed as `cb43a433`. **Next:** AG dashboard UI improvements in the worktree.

**2026-12-01, Events + QR module (uncommitted; details `ROW-CHANGES.md` 2026-12-01 "Events + QR module", plan
`docs/plans/2026-12-01-events-qr-integration.md`):** ROW bridge + admin + app built and live-tested against ROW's own
local Events instance. Run locally: MySQL 3317; Events API from worktree `E:/row-lanes/events-row` (combined Events
branches) with `_local/events-instance/local.env` on :5180; ROW API on :5050 with `Events__Enabled=true`,
`Events__BaseUrl=http://127.0.0.1:5180`, `Events__ClientId=row`, `Events__ClientSecret` = the `ServiceClients__Clients__0__Secret`
from that file, `Events__GrantSuperAdmin=true`, `JwtSettings__Secret` from `_local/events-instance/row-jwt.secret`;
live script in the session scratchpad (`events_live.py`, signs a SuperAdmin test JWT). `row_prod_copy` has `events_qr`
on and the module on district 5656 (id 1). Server: `row_events` exists and is migrated (password only in
`_local/events-instance/server.env`); the IIS site for the Events API is not set up yet
(`row/deploy/events-instance/README.md`). Committed 1 Dec: ROW `6f644a449` on `main`; Events side pushed to
`kaizen_events_merge` `main` as `2cb07708` (owner asked; all new behaviour off by default). **Next:** the Events
developer runs their Docker MySQL tests on `2cb07708`; browser click-through of the admin and a phone run; payments
after Stripe; owner OK for the server install.

**2026-11-30, Super Admin live test (not deployed):** fixes and the server settings the owner must add are in
`ROW-CHANGES.md` 2026-11-30 "Super Admin live test fixes". Not tested: online payment (off on live until Stripe), push
(announcements go to the whole club), SuperAdmin OTP (approver email not set on the server).

**2026-11-28/29 (branch `fix/admin-design-revert`; 29 Nov: 17 pages compared signed in as Super Admin against a `dcfbb8fa` build on `row_local`, same look, no console errors):** admin design revert done by
agents per `docs/plans/2026-11-27-admin-design-revert.md` (about 780 admin files; `tsc` 0, vitest 222 passed, login page
pixel-identical to `dcfbb8fa`), admin web items 1-2 and mobile items 1-7 of that plan's "Other open items" fixed
(`flutter test` 106 passed). Still to do before merge: signed-in screenshot comparison against `dcfbb8fa`, the page crawl and
form checks (the `_local/qa` tools are not on this machine), `website/design.md` 8.7-8.9 "withdrawn" note, ROW-CHANGES entry.
Unused frame parts (`ShellFrame`, `TopBar`, `TopBarAccount`, `AppFrame`, `ClubTopbarStatus`, `ClubStatusChips`, `navMatch`, `superAdminNav`) deleted 29 Nov.
Open questions: rebuild the few
settings pages left on the AppKit header? Kept goal-flow / RCC / Disha pages still use the new parts.

**NEXT (owner, 27 Nov evening): revert the ADMIN design to 24 Nov (`dcfbb8fa`) and keep every feature, following
`docs/plans/2026-11-27-admin-design-revert.md`. The mobile app design stays. Everything up to here is committed and on `main` (`d8220f89`).**

**2026-11-27 (committed, d8220f89): RIZones 21-27 Nov port, new goal flow (Disha off), admin components plan DONE (all "Done when" lines, see ROW-CHANGES), OMS ROW-94 to
ROW-97 and ROW2-1 / ROW2-2 fixed.** Details: `ROW-CHANGES.md` 2026-11-27. Proof (test output folders cleaned up 27 Nov; reusable scripts in `_local/qa/tools/`):
39 pages pixel-identical, requests identical before/after the splits. api.Tests 664 passed, admin vitest
225 passed, tsc 0, all 5 workers build (GreetingsWorker / RotaryOrgSyncWorker / AwardsAutoCalcWorker now link `CountryCurrency.cs`).
- **Open, owner:** deploy API + admin together from `main` (rebuild the package: the 27 Nov one was stale and removed; SQL scripts are in `row/database/maintenance/`); production scripts
  `2026-11-27-attendance-qr.sql`, `2026-11-27-goal-flow.sql` and the pending 23 / 25 Nov ones; production probably runs
  `Database:SkipInit=true`, so new schema now also comes from always-run startup steps (dues columns, RI officer tables). Decide:
  Engagement catch-up of older milestones (ROW-96); upcoming events list defaults to "Published", so a new future event is not
  listed after save; web Edit Years dialog always pre-ticks the current year (app only ticks grantable years).
- **Local test logins:** 2193 / 2194 / 2195 lost their roles on the copy on 25 Nov. Use club admin 2192 (club 1), district admin /
  DG 2058 (district 1), AG 2210, Super Admin 1. Local admin is a production build: `bash _local/qa/admin-tools/rebuild3300.sh`.
- **Agent briefs** for the waves: `_local/qa/briefs/` (the session scratchpad gets cleaned).

Earlier: **26 Nov "continue"** = `docs/plans/2026-11-26-admin-components-finish.md` (now done through wave 3; wave 4 = review, package,
docs). App: wheel removed from all tiles and cards (owner likes the bento grid and the motion: keep them); debug build on
`kaizen_phone` points at `https://test.rosteronwheels.com`.

**2026-11-25, admin fixed layout and shared components, app icon on a light field (not committed):** `ROW-CHANGES.md` (search "fixed layout"),
`website/design.md` 8.9, guard `admin/src/lib/designParts.test.ts`. `_local/deploy-2026-11-25/` is OLDER than this: rebuild the admin before uploading.
Screenshots `_local/qa/admin-layout-2026-11-25/`. Still hand-written: 189 tables, most small text buttons, pages over 1,000 lines.

**2026-11-25, admin look, currencies, simulator lock (not committed):** `ROW-CHANGES.md` 2026-11-25 (two notes) and
`website/design.md` 8.7. Upload package with all sessions' work up to 14:17: `_local/deploy-2026-11-25/` (README.txt inside; api 653 and
admin 209 tests, packaged files started and 14 pages opened). Open, owner decides: website USD prices, Zoom account or a
manual meeting link for training, "Use country currency" on live. Remove the simulator settings before 30 Nov.

**2026-11-25, app member test fixes (not committed, not deployed):** 24 findings fixed in app and API, `ROW-CHANGES.md`
2026-11-25. Deploy the API with the app. Production scripts not run: `2026-11-25-member-modules.sql` (owner OKs the list),
`2026-11-25-app-labels.sql`. The PC restarted at 12:57 and zeroed the git index and 5 files; all restored.

**2026-11-25, app motion and bento grid (not committed):** `ROW-CHANGES.md` 2026-11-25, rules in `website/design.md` 8.8.
Use the kit in `mobile/lib/presentation/widgets/row/`. Open: check on a real Android phone and on iOS.

**2026-11-27, district website hosting (same way as club sites):** every district is `d<district number>.test.rosteronwheels.com`
(e.g. `d5656`), served by the club-site `*.test` wildcard: the club `web.config` sends hosts matching `^d\d+\.` to its
`district/` folder (the 7-theme build). No DNS or Plesk step per district. Production: `district_websites.Subdomain` for
5656 changed `rid5656` -> `d5656` (live by-host answers). Admin Settings > District Websites now uses the club parent
domain and fills `d<number>` when a district is picked; the district website-status link uses the same parent.
Upload (owner): `_local/deploy/club-website/web.config` + `district/` into the `*.test` site. Not yet tested on IIS
(no IIS on this PC): after upload check `http://d5656.test.rosteronwheels.com/`, `/prism/about`, and a club site.

**2026-11-24, OMS ROW-56 to ROW-69, ROW-93 re-check (not deployed):** every ticket re-run in a browser on `row_prod_copy`; follow-up
fixes in `ROW-CHANGES.md` (search "2026-11-24"). Deploy API and admin together (growth cards need both); app needs a build. Open,
owner decides: Credit Management without the Wallet
parts while `modules.wallet` is off, other Save buttons that show only a logo while saving. Subscription prices still unset.

**2026-11-23, district website:** the 7 designed themes now run on ROW data in `row/district-website` (gitignored).
Run: API on :5000 (local DB data dir `_local/rowdb/data`, port 3317), then `cd row/district-website/source && npx vite`,
open `http://localhost:5173/<theme>/?district=1` (5656). Build: `npx vite build --mode <theme> && node scripts/pages.mjs <theme>`.
Checked: 91 pages (7 themes x 13) with no errors and no RIZones text, all 7 builds, admin theme save -> site follows,
api.Tests 625 passed. Open: theme SQL on production (prod DB login from this PC now lacks rights on row_production), IIS hosting. Fonts self-hosted. See ROW-CHANGES 2026-11-23.

**2026-11-23, live QA pass (owner asked; all modules on):** findings, recordings and the run order for fixes are in
`_local/qa/live-2026-11-23/FINDINGS.md`. Tools: `kb/tools/live_qa.py` (recorded page crawl per login, 1440/768/375),
`kb/tools/live_flows.py` (recorded add -> list -> delete on club forms), `kb/tools/schema_catchup.py` (guarded
schema catch-up from the local copy). Production needs `_local/deploy/sql/2026-11-23-full-schema-catchup.sql`
(dues 500s, WordPress documents 500) and the rebuilt api + admin. Super Admin was crawled inside the owner's Chrome
(the extension blocks reading the session token, so it cannot be moved into Playwright).

**2026-11-23, club website hosting fixed (http):** ConnectReseller DNS A `*.test.rosteronwheels.com` -> 163.128.34.90;
Plesk wildcard subdomain `*.test.rosteronwheels.com` serving the club-site build. `http://rctcv.test.rosteronwheels.com`
loads (200, deep links too). Open: wildcard SSL for `*.test` (Let's Encrypt via DNS TXT at ConnectReseller, manual renew
every 90 days, or a bought cert). District site: rebuilt with `VITE_ROW_API=https://test.rosteronwheels.com` (live.ts falls back to it when the
page has no `row-api` meta) + `web.config` (clean URLs -> .html); in `_local/deploy/district-website/`. Host: one named
Plesk subdomain per district (5656 = `rid5656.test.rosteronwheels.com`, its live `district_websites.Subdomain`); named
beats the `*.test` wildcard, same cert + CORS. Not yet uploaded.

**2026-11-23, deploy folder:** `_local/deploy/` rebuilt for `api/` (no appsettings / web.config / wwwroot), `admin/`
(/admin) and new `district-website/` (7 themes + `index.html` + `shared/`); `sql/` holds the 3 pending production scripts
(run in order: competitor-gap catch-up, utf8mb4, district theme). root, club-website, workers unchanged since 20 Nov.
The production scripts are NOT run: this PC's DB login has no rights on `row_production`.

**2026-10-29, club website themes:** the club site's themes are now a port of the RIZones club site's 11 themes
(`E:\websites\Club-Website-reactjs\Club-Website-reactjs`, copy-source only). Plan, how it works and progress:
`docs/plans/2026-10-29-club-themes-rizones-port.md`; proof and open items: `docs/claude/STATUS.md`. Earlier club
and district themes were deleted (archive: `C:\row\_local\archive\theme-archive-2026-10-29\`).

**2026-10-30, test go-live:** IIS, one host `test.rosteronwheels.com` (admin + API under `/api`), production DB.
Guide and IIS config: `row/deploy/iis/README.md`; ready-to-copy builds in `C:\row\_local\deploy\` (not in git);
production backup before the schema update: `C:\row\_local\backups\`.

**2026-11-04, simulated payments:** all five money flows run through one gateway seam with a simulator, so Stripe plugs in
without touching the modules. Read `ROW-CHANGES.md` (2026-11-04). Local test: API with `Payments__Provider=simulated`, then
`python -I kb/tools/payments_simulated_e2e.py <api> 3317 <db>`. Team: district themes are with the owner and a designer;
Events and QR with another developer. Work on the production DB is allowed; do not disturb anything else.

**2026-11-04, localization service:** see `ROW-CHANGES.md`. The hold on translation work is lifted. Provider key still to come. Test:
`python -I kb/tools/localization_e2e.py <api> 3317 <db>` with the settings in its header.

**2026-11-16, subscriptions:** District and Club subscriptions are built behind `Subscriptions:Enforce` (off). Read
`ROW-CHANGES.md` (2026-11-16). Tests: `kb/tools/subscriptions_e2e.py` and `kb/tools/subscriptions_officers_e2e.py`.
Still open: subscription prices and the club website price in USD (owner), the Brevo key on the server, the wildcard
DNS for club sites, turning `Subscriptions:Enforce` on (owner decides
when: it locks every club and district that has no subscription).

**2026-11-17, audit, UTC, translations:** security, backend and frontend audit fixes; all times stored in UTC
(`api/Services/RowDb.cs` sets the session to +00:00, viewer zone from `X-Time-Zone`; migration tool
`database/maintenance/utc_migration.py`, rehearsed, not yet run on production); district time zones written to
production; legal pages in `row/website`; all 7 translations reviewed; split sentences and the project I Agree notices
now translate (app `tool/gen_ui_strings.py`, glossary `database/translations/join_split.py`, web
`components/AgreeText.tsx`). Checks: API 92, admin 147, Flutter 62 tests pass.

## 14 Dec 2026 evening: RIZones modules "zero errors" round DONE (uncommitted)
- All runs finished (admin 4 gap groups, 3-role page crawl, app tour CA + DA, AI assistant). Every real failure fixed;
  log: docs/plans/2026-12-14-rizones-zero-errors.md; decisions: ROW-CHANGES.md (14 Dec).
- Checks: API 1628/0, admin tsc 0 + vitest 326, flutter test 264; qa/local/t_fixes_1214.py 18/18.
- Deploy: E:/websites/row/deploy/api + admin rebuilt 14 Dec (incl. the events catch-up); owner made it live 14 Dec.
  Live check (no sign-in): /api/health 200, /api/health/events ok, /admin/login 200 serving the new build.
- Open owner questions: Rotary.org password returned to the club admin's browser (RIZones same); AI flag
  platform_features.ai_assistant on row_production (only Assistant:Enabled=false keeps it off).
- Not committed (commit only when asked).

## Ground rules (from the user)

- `row/` is the project. `reference/` (RIZones) is copy-source only: never run it or connect to its servers.
- ROW has **no WhatsApp and no SMS**. Communication is in-app (push, feed) and email only.
- Commit and push only when the user asks. Scan every added file for secrets before committing.
- Work solo (no multi-agent), the user's token budget is limited.
- Hosting: IIS for the 2026-10-30 test go-live (row/deploy/iis); keep app config in environment variables.
- Payments: Stripe (Wave 2). Database: MySQL. Separate backend per project.
- Copy RIZones design and code only, never its data, branding or India-only integrations.

## Done on 2026-10-19

| Area | What was done | Where it is recorded |
|---|---|---|
| Admin design | Fellowship design port finished; sidebars made identical on every dashboard (light, ROW logo); "Foundation" renamed "Projects / Events" | `.superpowers/sdd/2026-10-19-fellowship-design-port/progress.md` |
| Mobile conversion | RIZones app converted to ROW (email + password sign-in for all members, ROW branding, money/locale from brand, privacy screens, design tokens) | `docs/superpowers/plans/2026-10-19-mobile-row-conversion.md` + ledger |
| District website | `row/district-website` created as a copy of `club-website` (port 3002); scope still to be defined by the user | memory `district-website.md` |
| Build spec | `document/ROW Build Specification.docx` read; 16 modules planned in waves 0 to 6 | `docs/superpowers/plans/2026-10-19-row-build-spec-plan.md` |
| Wave 1 Task 1 | Immutable audit log (DB triggers) | wave 1 ledger |
| Wave 1 Task 2 | Meeting mode (in person / online / hybrid) on attendance; attendance writes scoped to the club in the URL | wave 1 ledger |
| Wave 1 Task 3 | Cookie consent banner + map consent on club and district websites | wave 1 ledger |
| Wave 1 Task 4 | WhatsApp and SMS removed from API, workers, admin and app; WhatsApp credit grants / purchases refused; mobile OTP endpoints removed | `row/ROW-CHANGES.md` |
| Security fixes | Scope write guard middleware (club/district writes need the right role), auth rate limit, Swagger off outside Development, generic 500s, `111111` OTP bypass removed, mobile JWT 90 days | `row/ROW-CHANGES.md`, wave 1 ledger |

Wave 1 ledger: `.superpowers/sdd/2026-10-19-wave1-foundations/progress.md` (git-ignored, local only).
Plan: `docs/superpowers/plans/2026-10-19-wave1-foundations.md`.

## Done on 2026-10-21

- Wave 1 Task 5, tenant lifecycle and editions (Settings > Tenants, Settings > Editions), e2e
  `kb/tools/tenant_lifecycle_e2e.py`, browser-checked.
- Wave 1 Task 6, string catalogue (Settings > Translations, overrides merged into the admin's messages), e2e
  `kb/tools/i18n_catalogue_e2e.py`, browser-checked.

Details: `row/ROW-CHANGES.md` (2026-10-21) and the wave 1 ledger. Wave 1 Tasks 1 to 6 are all done.

Later on 2026-10-21 (not committed yet when written): go-live security fixes (members API needs sign-in, web
sign-in rate-limited, forwarded headers, no default SuperAdmin password) and module switches from the user's module
sheet (PENDING-WORK §11a; Settings > Features; e2e `kb/tools/feature_gate_e2e.py`).

## Done on 2026-10-23

- Skipped modules (TRACKER section 2) removed completely from API, workers, admin, app, public sites and schema, plus
  project Category / Sub-category (user: Area of Focus only) and the all-zones Performance Report (user: remove).
  Existing databases: `database/maintenance/2026-10-23-drop-removed-modules.sql`, run only with the user's go-ahead
  after deploy + backup.
- 10 new spec modules built (N1-N6, N8-N11; TRACKER section 5), web + API, each behind a FeatureGate flag that is
  OFF. Plans: `docs/superpowers/plans/2026-10-23-*.md`. Details: `ROW-CHANGES.md` (2026-10-23).
- Checks passed: dotnet build (API + 3 workers) 0 errors; admin tsc 0, vitest 103/103, check-design clean; both
  sites tsc 0; e2e on `row_prod_copy`: the 10 new suites, `scope_read_guard`, `feature_gate` (now takes the DB name
  as 3rd argument) all PASS.

## Resume here (stopped 2026-11-18 evening, owner: "we work tomorrow")

**State:** everything below from 18 Nov is LIVE on the test server except the link-preview work and the Madras
removal, and NOTHING from the 18 Nov second round onward is committed (about 100 tracked files + new files).
First job tomorrow: commit + push to `feat/rizones-pull-2026-11-06` once the owner says so (scan for secrets first).

**Done 18 Nov evening (not committed):**
- Live checks after the owner's upload: API healthy, old years 200, translations live, admin/website/legal pages
  200, Brevo sends, `FrontendUrl` now `/admin` (reset link checked), `BackgroundJobs__Enabled=true` on the server:
  first run sent 30 queued test notifications (Thane City View test project to 25 members, ROW Test Club to 5);
  57 event + 16 announcement reminders are queued but ineligible (parent email never sent). Push jobs running.
- Production SQL run: `database/maintenance/2026-11-18-app-new-labels.sql` (14 rows exact, translation version 3).
- Notifications parity vs RIZones: every email/push in RIZones exists in ROW except removed modules.
- Cleanup: `_local` now holds only `server-backup/` (server api web.config of 13 Nov; older than the server, see its
  README), `test-logins/`, `test-accounts.txt`, the district time-zone note, `missing-media-2026-11-18.csv`.
  Build caches deleted. Madras Legacy theme removed from the repo (no-photo image moved to `public/images/noimg.png`;
  an old "Madras" pick shows classic-blue; 12 themes x 3 pages checked).
- Link previews (club sites): `GET api/public/club-website/preview?host=&path=` (Open Graph page, cache varies by
  host+path, only live club hosts, path must be site-relative) + a bot-only redirect rule in
  `club-website/public/web.config` whose `__API_BASE__` is filled at build by `vite.config.js`. Tested locally.
  Needs API + club-site upload and working club hosting.
- Missing media: 4,043 club-site images checked live; 4,021 missing, but 4,006 belong to club 1 (test club), club 0,
  district 0 (do not exist) and district 1 (5656). Only 15 belong to real clubs (Lake Shore 31764, club 31765).
  List: `_local/missing-media-2026-11-18.csv`.

**20 Nov, deploy folder rebuilt:** `_local/deploy/` = `api/` (no appsettings / web.config / local test media), `admin/` (/admin, with `admin-app.web.config`), `root/` (website, with `root-site.web.config`), `club-website/` (static), `workers/`. Built from the working tree (includes uncommitted 19-20 Nov work). Admin + website smoke-tested locally (200); API not run (needs the DB).

**19 Nov, OMS bugs (not committed, not deployed):** ROW-56/57/58/59 fixed (see `ROW-CHANGES.md` 2026-11-19);
ROW-48/49/50/51/54/55 were already done (QA); ROW-3 is a task with no defect. Checks: admin tsc + 147 tests,
API build + 116 tests, flutter analyze 0 errors. Not clicked through in a browser yet. Deploy needs admin + API +
app rebuild; AI suggestions need `Gemini:ApiKey` and emails need the Brevo key in the server's `api\web.config`.

**Club website hosting (still broken):** wildcard DNS `*.rosteronwheels.com` -> 163.128.34.90 works, but no IIS
site answers it; requests fall to the RIZones `rotaryindia.org` default site (500 URL Rewrite error, `*.rotaryindia.org`
certificate). ROW still has RIZones' per-club Plesk provisioning (`PleskService`, `ClubWebsiteActivationService`),
inactive because `PleskSettings` is not set on the server. Recommended instead: one catch-all `*.rosteronwheels.com`
site in Plesk/IIS on the shared club-site folder + one wildcard certificate (no Plesk credentials in the API).

**Background workers:** not running on the server (greeting_send_log missing, Rotary.org sync last 30 Oct, RCC goals
empty). Offer: package the 4 workers + settings templates (secrets blank) + a Task Scheduler script.

**RIZones pull 9-17 Nov (`9658c18b`..`be034332`, 169 files, 33 new): not ported.** New CMR designs A-D + Word V2,
OCV Excel/Word V2, Club/District Goals + Goal Overview + scorecard, RCC & District Goals report, dues drafts and
currency flags, wallet deduct/tally, download progress, Excel real numbers. Zonal Awards part does not apply.
RIZones Flutter app: nothing new since 24 Sep.

**Orphan/test media rows (club 0/1, district 0/1): KEEP** (owner, 2026-11-19: the tester is testing the system with
them). Do not delete; ask again only after testing ends.

**Next (in order, owner decides):** commit; admin sign-in token to httpOnly cookie (asked to start, not begun);
club hosting catch-all + certificate; workers package; port the 9-17 Nov
RIZones items; app device testing (Android here over adb; iOS only via the developer's Mac). App store release is
after the demo.

## Earlier: resume point (stopped 2026-11-17 19:25, owner: "resume tomorrow")

**Done on 17 Nov evening (NOT committed; owner commits only when asked):**
- UTC migration ran on `row_production` (restored from `_local/backups/row_production-2026-11-17-pre-utc-final.sql`
  after a half Workbench import, then migrated once; marker `row_utc_migration` 13:07 UTC). Glossary SQL re-run
  (32,466). API started by owner; health 200. Owner should restart the API once more so the glossary cache reloads.
- QA bugs (OMS, Aditya): #2 dashboard back 404 fixed (`withBase` in HeaderAdminDashboardLink + DashboardSwitcher);
  #4 app BOD non-member current year in 5656 (`board_of_directors_screen.dart`, ROW-51 rule); #1 no email = Brevo
  key not set (not code); #3 ROW Test Club missing = 5656 district admins have AllClubsAccess=0 (owner to decide).
- **Club website replaced** by the owner's Vite app (see ROW-CHANGES "Club website replaced"): RIZones pages /
  URLs / phone removed, Madras club ids emptied, DOMPurify sanitising in `src/lib/http.js`, ROW `.env.production`,
  `public/web.config`, README. Checked: build OK; 13 themes x 13 pages (1440) + 4 pages (375) against prod public API
  read-only: 212/221 ok, the rest = old-year 500 (fixed below), local-origin CORS artefact, HJ /gallery redirect
  (by design). Gate pages /expired and /not-configured OK. Sanitiser tested with attack strings.
- API fix: `IYearTableResolver.ResolveExistingByYearIdAsync` (old Rotary years without year tables returned 500 on
  public meetings / v2/projects / v2/impact); used in the 5 public read controllers. `dotnet test` 92 pass.
- Deploy folder rebuilt: `_local/deploy-2026-11-17/` = `api/` (with the year fix), `admin/`, `root/`,
  `club-website/` (static, upload contents to the club-websites IIS site). No web.config / appsettings / .env in api.

**Next:**
1. Server config (owner): `FrontendUrl` in the server's `api\web.config` must be `https://test.rosteronwheels.com/admin`
   (pay, reset-password, invite links now 404 at the root). Leave `ClubSite__PurgeSecret` unset.
2. Owner uploads `_local/deploy-2026-11-17/api` (year fix) and, when wildcard DNS exists, `club-website/`.
3. Club website open items: link previews (crawler meta endpoint + IIS rule) not built. 18 Nov: support contact
   set, Handloom released and its SQL applied on production 18 Nov (theme_master pk 17); many old event/banner images 404 on the server (files never uploaded, data only).
4. Done 18 Nov: kb rebuilt, committed c66dd0d0, merged origin/main, pushed feat/rizones-pull-2026-11-06. Prod Firebase APNs key uploaded (dev + prod).
5. OMS: update the 4 QA bugs once the owner decides on #3; ROW Sprint 1 move needs a PM account.

**18 Nov afternoon (NOT committed): audit fixes, plan `docs/plans/2026-11-18-audit-fixes.md`.**
- Security: club-website DOMPurify 3.4.18 + axios/follow-redirects patched (attack strings re-tested); admin build-tool
  packages patched (prod deps: 1 build-only high left; vitest critical is dev-only). API uploads now check the image
  signature, not only the extension (`ImageQualityValidator`, 6 tests; `dotnet test` 98 pass).
- OMS: ROW-54 crop dialog Cancel/Save moved top right (shared `ImageCropDialog`, all upload screens); ROW-55 extra
  delete cell removed from the Service Projects list.
- Frontend rules: gate pages + contact email use Figtree / Bricolage (no Inter), glow orb removed; Terms + Privacy in
  all 13 club footers (`shared/FooterLegal.jsx`, `VITE_TermsUrl` / `VITE_PrivacyUrl`, checked in a browser); five new
  themes' loaders are skeletons (`shared/Skeleton.jsx`). Admin "Sparkles" is already a lightbulb (icons.ts:192).
- App: Language screen text; hint + validator messages translated (sign-in screen English); release builds https only
  (debug overlay keeps http to dev hosts); version 1.0.0+132202 (owner to confirm). Back-to-sign-in was fixed 16 Nov
  (router created once), needs a device check. `flutter test` 62 pass, analyze 0 errors.
- Backend: `row/deploy/backup/backup-row-db.ps1` nightly mysqldump (owner installs on the server); the 34 interpolated
  SQL strings reviewed, none take user input. Deploy folder rebuilt (club-website + api, no config, no Firebase key).
- Open: skeletons on the 7 older themes' pages (src/pages, ~12 list pages); demo passwords on production; admin
  shadows / bg-white restyle; token in localStorage; react-router v7 (moderate advisory).

**18 Nov, second round (NOT committed):**
- Packages: admin vitest 5.1.0 (+@types/node 22), quill pinned 2.0.2 (XSS advisory is 2.0.3 only) and now a direct
  dependency; club-website react-router-dom 7.18.5, vite 8.3.8, plugin-react 6. Production deps: admin 1 high, club 0;
  the only remaining advisory is picomatch (every version flagged, build tools only).
- API: global `UploadContentFilter` (all upload endpoints): script/executable types refused, image/PDF/Office content
  must match the extension. 108 tests pass. A HEIC renamed .jpg is now refused (by design).
- Club website: skeletons on the 6 shared older pages and 10 Gold pages; 13 themes x 9 pages = 117/117 in a browser
  (no page errors, skeletons clear, legal links). Admin: `AgreeText` used <p> inside a dialog <p> (hydration error),
  now block spans; 51 stray ", " empty-cell placeholders (old dash sweep) back to "–" in 29 files.
- Checked locally (API + admin on row_prod_copy, member 1's hash reset in the COPY only, login in
  `_local/test-logins/local-superadmin-2026-11-18.txt`): ROW-54 crop dialog buttons top right; ROW-55 one delete
  per row, 9 cells = 9 headers.
- App on the emulator: Back to sign-in fixed (16 Nov); Settings / Helpline now push so Back returns home (they replaced
  the home screen); sign-in screen fully translated (subtitle `Sign in to {app}`). Version 1.0.0 (132202) shows.
  New glossary `ui-labels-32.json` + `database/maintenance/2026-11-18-app-new-labels.sql`: applied to the local copy
  only; the owner runs it on production (Claude's prod write was refused), then recycles the API.
- Audit false alarms: admin `bg-white` is #FCFDFE and every shadow token is `none` (tailwind.config); demo
  `Admin@123` is refused by production since 6 Nov. Not done: admin token to httpOnly cookie (auth change, after launch).
- Upload folder `_local/deploy-2026-11-17/`: admin (standalone, /admin), api, club-website rebuilt; no config/keys.

## Next task (2026-11-17)

1. **UTC window on production**, when the owner says the site is stopped: check no other DB sessions, run
   `python -I database/maintenance/utc_migration.py --apply` on `row_production` (refuses a second run; backup
   `_local/backups/row_production-2026-11-17-pre-utc.sql`), owner uploads `_local/deploy-2026-11-17/` (rebuild it
   first: it predates the translation and I Agree fixes), re-run `database/maintenance/2026-11-12-ui-label-glossary.sql`
   with a UTC session, recycle the API pool, smoke test.
2. Waiting on others: Stripe meeting, subscription prices and the club website USD price, Brevo key, wildcard DNS,
   district website approval; Events + QR is another developer's from Thu 19 Nov.
3. Owner decisions: port the ~20 new RIZones admin pages from the 11-17 pull or not; drop removed-module tables on
   production; when to turn `Subscriptions:Enforce` on; change the demo passwords (repo is public).
4. Releases: app store builds (iOS needs a Mac), admin deploy. Testing: manual module tests (OMS page 9), real sends
   once Brevo is in, load test.

Current status for the owner: `TRACKER.md` (top) and the OMS pages (1 Overview and Status, 4 Work Done, 5 Remaining
Work and Plan, 6 Blocked Items).

### Earlier next task (2026-10-23, done)

Read `row/STATUS-REPORT.md` first (done, to do in order, on hold, blocked, decisions). Order agreed with the owner:
Phase 1b security (HIGH: records fetched by id inside a club's URL are not tied to that club, sub group members,
event payment link writes, credit wallet lookup, raw exception text), then Phase 3 mobile app screens for members,
clubs and districts, then 3b app language switch, then 4 final assurance. Events + QR merge and all club/district
website work (themes per subscription) are ON HOLD until the owner says go. Brand source: `row/website`.
Plan with sizes and timeline: `C:/Users/USER/.claude/plans/encapsulated-finding-lemur.md` (local) and
`docs/superpowers/plans/2026-10-23-round2-and-app.md`.

Parallel lanes (when the owner allows parallel agents): `C:/Users/USER/row-lanes/_base/lanes.sh setup <ids>` makes a
git worktree + DB copy per lane; `integrate.sh <id>` then `resolve.py <id>` merges a lane (per-lane merge base);
`postmerge-check.sh` finds duplicated names; `lanes.sh teardown <ids>` removes junctions first, then worktrees and DBs.

## Still pending after Wave 1

- Wave 2 money (needs a Stripe test account), Wave 3 data in/out (needs RI access and real export files),
  Waves 4 to 6: see the build spec plan.
- Open decision C8 (Kaizen Events) blocks the Wave 4 event items.
- District website: rebuilt 2026-10-21 from the user's example (a live RIZones district site); see ROW-CHANGES.

## Known gaps and flags

- Security (found 2026-10-23, fixed per `STATUS-REPORT.md`): calendars, mass email, translate route, email logs.
  Still to do: rotate the Data Protection key (untracked, but `row/api/App_Data/dp-keys/key-*.xml` is in git
  history); chat hub tokens travel in the query string: strip it from proxy logs.
- Phase 1b finished 2026-10-26 (uncommitted): generic errors in the remaining 112 catch blocks, see
  `ROW-CHANGES.md`.
- Phase 3 app screens done 2026-10-26 (uncommitted), see `ROW-CHANGES.md` and TRACKER section 5; check
  `kb/tools/app_contract_e2e.py`. Next: Phase 3b (app language switch), then Phase 4.

- **`row/mobile` is in git since 2026-10-21** (user decision). Its RIZones-era notes (`WORK_LOG.txt`, `ANALYSIS.md`,
  `.specs/` and others, see `row/mobile/.gitignore`) stay local: they hold RIZones servers and old dev logins.
- Write endpoints with the club or district id outside the URL were reviewed 2026-10-21; READ (GET) access is not
  reviewed yet (see `ROW-CHANGES.md`).
- Behind a proxy, set `ForwardedHeaders__KnownNetworks__0=<proxy CIDR>` or every client shares one rate-limit bucket.
- A fresh database gets a SuperAdmin login only when `Bootstrap__SuperAdminPassword` (12+ characters) is set.
- The repo is public and its history holds old demo logins: rotate any password that was ever committed.
- WhatsApp-named columns left the code and schema 2026-10-23; existing databases keep them until the cleanup
  script runs (user go-ahead).
- Store ids: `com.kaizen.roww` for both iOS and Android (decided 2026-10-28; Firebase project `roww-54213`).
- Push (2026-10-28): Android works end to end. On the emulator (Google APIs image) the app got an FCM token, the API
  stored it, and an announcement push arrived. The config files sit outside git: `mobile/android/app/google-services.json`,
  `mobile/ios/Runner/GoogleService-Info.plist`, and the server key at `api/App_Data/firebase-admin.json` (or
  `Firebase__ServiceAccountAbsolutePath`; the GreetingsWorker uses the same setting). Push jobs run only with
  `BackgroundJobs:Enabled`. Still to do:
  - iOS: the APNs .p8 key uploaded in Firebase Cloud Messaging; on a Mac, the plist added to the Runner target plus
    the Push Notifications and Background Modes (Remote notifications) capabilities.
  Fixed and checked on the emulator on 2026-10-28:
  - Status-bar icon: `res/drawable-*/ic_notification.png`, a white ROW handshake. Set in the manifest and in
    `push_service.dart`, accent `notification_accent` (#17458F).
  - Push time: FirebaseAdmin's `event_time` defaulted to year 1, so Android showed "2032y". The API and the worker
    now set `EventTimestamp = DateTime.UtcNow`.
- 19 analyzer warnings in the app (unused locals such as `grad`) and some admin lint warnings are pre-existing.

## Run locally (dev only)

- MySQL 8.4 on port 3317, root with no password. Use database `row_prod_copy`: a copy of prod `row_production`
  taken 2026-10-22 (connection details in `row/.env`, gitignored). The old demo database `row_local` was
  dropped 2026-10-22; e2e scripts that used its demo logins need accounts from the copy.
  Re-copying prod: `mysqldump --single-transaction --routines --triggers --set-gtid-purged=OFF --no-tablespaces`,
  rewrite ``DEFINER=`Mysql_admin_User`@...`` to ``DEFINER=`root`@`localhost` ``, restore into a database created
  with `utf8mb4_unicode_ci`, then start the API once with `Database__SkipInit=false` to add tables the code has
  but prod lacks. Prod password hashes come with the copy; to log in locally, reset a hash in the copy only.
  Data dir (2026-10-21):
  `C:/row/_local/rowdb/data` (the 2026-10-21 Temp copy is gone; checked 2026-11-23);
  start: `mysqld --datadir=<that dir> --port=3317 --bind-address=127.0.0.1 --mysqlx=OFF --console`.
- API: from `row/api`, set `ASPNETCORE_ENVIRONMENT=Development`, `ConnectionStrings__DefaultConnection` to the
  local database, a random `JwtSettings__Secret`, `Database__SkipInit=true`, then
  `dotnet run --urls http://0.0.0.0:5000`.
- Admin: `row/admin`, `NODE_OPTIONS=--max-old-space-size=6144 npx next dev -p 3300`. Never run `next build` while
  the dev server runs.
- Club website: `row/club-website`, `npx next dev -p 3001`, open `monrovia.localhost:3001`.
- District website: `row/district-website`, `npx next dev -p 3002`, open `d9101.localhost:3002` (demo row in
  `district_websites`).
- App: Flutter at `C:\src\flutter`, Android SDK at `C:\Users\USER\android`, emulator `afc_tablet`:
  `flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:5000`.
- Local test logins (demo data only) are in the `kb/tools/*_e2e.py` scripts; the newer ones read `ROW_E2E_SA_EMAIL`, `ROW_E2E_SA_PASSWORD`, `ROW_E2E_ADMIN_PASSWORD` from the environment. The demo club admin is now
  `samuel.tubman@monrovia.demo` (joseph.weah was erased by an earlier test run).

## Checks to run after changes

- API: `dotnet build`; e2e: `python kb/tools/<name>_e2e.py` for `no_whatsapp`, `scope_write_guard`,
  `meeting_mode`, `mobile_password_login`, `audit_immutable`, `tenant_lifecycle`, `i18n_catalogue`, `feature_gate`, `district_site`, `member_scope` (run them a minute apart: the auth rate limit is
  10 logins per minute per IP). New (args `<api> 3317 <db>`, `ROW_E2E_JWT_SECRET`): `membership_fields`,
  `engagement`, `grants`, `volunteers_speakers` (API with `VolunteerReminders__Enabled=true`),
  `contacts_prospects_growth` (`ROW_E2E_EMAIL_SAFE=1`), `target_dashboard`, `meetings_links_compliance`,
  `communication_upgrades` (see its header: fake Brevo + DNS ports), `websites_multilingual`, `chat`,
  `calendar_scope`, `mass_email_scope`, `read_review_a_l`, `read_review_m_z`, `time_zones`, `planning_mode`,
  `escalation_celebration`, `rebranding`, `security_guards`, `payments_simulated`, `subscriptions`,
  `subscriptions_officers` (the last two: see the script headers for the API settings). All scripts take the same three arguments.
- Admin: `npx tsc --noEmit -p tsconfig.json`, `npx vitest run`, `node scripts/check-design.mjs`.
- App: `flutter analyze` (errors print as `  error -`), `flutter test`.
- Then `bash kb/rebuild.sh`.

### AG dashboard: every visible page on BoardUI (2 Dec, worktree E:/row-lanes/ag-dashboard-ui, uncommitted)
- Sidebar: user block no longer sits in a white box; one rail colour.
- Membership: club-wise detail table, sort, filter and "Club highlights" removed; club-wise detail is grouped columns (`components/ag/AgCharts.tsx` `AgClubColumns`).
- District View: head-to-head table is grouped columns; the 4 cards below are share bars (`AgShareBar`); leader cards on BoardUI tokens.
- Projects: "Projects by club" is a share bar; avenue filter is a BoardUI SegmentedControl; project popup uses IconButton, Skeleton, AgError and tokens.
- Club detail: navy lead card with HeroChip/HeroTile, monthly activity on the BoardUI chart card (`OrdersChartCard` gained a `labels` prop to name both series), TRF by fund as a share bar.
- Reports frame and Targets (Select, SearchField, Button, AgClubMark) on BoardUI. Targets is feature-gated; off for 5656 locally, so not screenshotted.
- NOT converted: the hidden pages trf / excellence / youth (not in the sidebar on owner request; reachable by URL only).
- Checks: tsc 0, vitest 266/266, next build ok, hover script stable on district + membership, screenshots without console errors.
- Later 2 Dec: Membership "Club-by-club" is one row per club (Members / Club service / Projects columns, each bar scaled to its column's leader, scrolls inside the card past ~8 clubs). Targets "No target set" card gained a by-club grouped-column chart (overview only, 2+ clubs).
- Later 2 Dec: dark sidebar tried and reverted (owner: keep it light). Logo centred in the sidebar; collapse button moved to the left of the sticky header (desktop only; phone menu button stays in the sidebar).
- Later 2 Dec (owner: heavy data shown with varied charts, not plain tables/cards): new `AgDonut`, `AgHeatmap`, `AgBubbleChart` in components/ag/AgCharts.tsx. District head-to-head = heatmap, its 4 share cards = donuts; club detail TRF by fund = donut; My Clubs got a "Club map" bubble chart (members x, projects y, TRF size) and "Your clubs" is a compact table with in-cell data bars (cards removed; scales to many clubs, 20 per page). Club colours re-stepped to a palette that passes the dataviz validator (agPageParts CLUB_COLORS).
- Later 2 Dec: AG motion wired (agMotion.module.css): route fade-rise keyed by pathname in AgShell; meters/share/data bars wipe in, columns grow, donut drawn via mask, bubbles pop, heatmap cells fade by row, hero figures rise, nav press. One-time on mount; hover starts nothing (checked with getAnimations); all off under prefers-reduced-motion.
- Later 2 Dec: Club map (bubble chart) removed (owner: poor). Replaced by "Club ranking" on My Clubs from free BoardUI parts: Tabs (Members / Projects / TRF / Club service, totals as counts), ranked rows with a tinted bar behind each club, top 8 + Show all. BoardUI Pro (scatter, bar-list, heatmap, radial cards) needs a license; owner chose free only. Live proxy (scratchpad live-proxy.js) crashed on a mid-response reset; now guards headersSent.
- Later 2 Dec: owner reversed: Club ranking card removed, "Your clubs" table restored on My Clubs; District View leader cards (Top TRF / Most projects / Largest club / Most active) removed. Next: club admin dashboard on BoardUI (plan: generalise AgShell for club admin; club nav has ~45 items with feature/module/officer filters that AgShell already handles).
- 2 Dec (owner: "AI slop and rounder corners"): AG club detail back pill replaced by a plain breadcrumb (My Clubs / club name). AG corner radius cut to one 10px (rounded-2lg) on cards, tables, tiles, stat cards and the chart card; 3xl/2xl removed from components/ag, app/ag-dashboard and the two shared dashboard cards (stat-cards, orders-chart-card, only used by AG pages).
- 2 Dec: an /unslop redesign of the AG dashboard (plain header, flat sidebar, light tiles) was reverted at the owner's request; design is as before it. Corner radius 10px, breadcrumb and Recent projects table stay.
- 2 Dec: AG shell: full-width top header now holds the collapse/menu button, the logo, the menu search (Ctrl L) and the account menu; the sidebar below is navy (bg-accent-950) with light nav text (NavItem in dashboard-sidebar.tsx, used only by AG).
- 2 Dec: AG header collapse button removed (sidebar always full width on desktop; collapsed state + ag_sidebar_collapsed storage dropped); header logo h-14, sidebar sticky offset 73px.
- 2 Dec: AG sidebar text 16px (labels text-headline-medium, groups text-body-2-medium); active item light blue (bg-accent-300, same as the group labels) with navy text.
- 2 Dec: AG page change no longer "loads the whole screen": removed the per-block page/bento staggers, the figure fade and the table-row fade that stacked on the route fade; route fade is now one 0.2s opacity + 4px rise (agMotion.module.css). Chart wipes and column growth stay.
- 2 Dec: AG pages no longer show the full-page skeleton on first visit: components/ag/AgPrefetch.tsx (mounted in AgDashboardLayoutClient) warms clubs/district/membership/projects data once the dashboard opens; useAgData shares in-flight requests per key (new test). Verified with an 800ms-delayed API: first click on Membership/Projects shows content at once.
- 2 Dec: club admin now uses the AG shell (AgShell gained kind/roleLabel/icons/scope/sidebarFooter props; AG defaults unchanged). New: components/dashboard/ClubScope.tsx (club name/picker, same rules as DashboardShell club-admin branch), app/club-admin-dashboard/navIcons.ts. Nav filtering, PlanningBanner, SubscriptionLock, ClubAdminTopbarStatus, year selector unchanged. District admin still on DashboardShell. Local copy: member 2192 password hash copied from 2210 (shared test password) for screenshots. Next: club admin overview page.
- 2 Dec (owner asked for multi-agents): club admin page contents converted to BoardUI by 5 parallel agents (dashboard/*, communication, projects+goals, website+money, people+programs); brief: session scratchpad club-boardui-brief.md. Page files only; shared components (ContactsManager, GrowthCard, AlertModal, GrantParts, BureauParts, SubscriptionPanel, WalletTopup, goal panels, etc.) still old look since district/SA use them. New local helpers: communication/commsUi.tsx, volunteers/boardFields.tsx. tsc 0, eslint 0 errors, vitest 267, build ok, screenshots of 6 pages 0 console errors. Not yet clicked: forms (compose email, dues, grants, speakers), required FieldSelect check in service-hours duties.
- 3 Dec: dev run against live: worktree admin `next dev -p 3420` with NEXT_PUBLIC_API_URL=http://localhost:5000 + scratchpad live-proxy.js on :5000 (live API, live DB). Fixed two dev-only breaks: boardui-components.css now layered by `@import ... layer(components)` (the in-file @layer wrapper failed Tailwind in dev); contacts/ and dashboard/ loading.tsx marked "use client" (AgUi pulls react-aria context).
- 3 Dec motion: root cause of "whole screen loads" = global components/NavigationLoader full-screen overlay on every link click (now skipped on /ag-dashboard + /club-admin-dashboard); removed the 10 club-admin loading.tsx placeholders; AgShell page area wrapped in React <ViewTransition> (styles/page-transitions.css, GPU crossfade, reduced-motion off); Lenis 1.3.30 smooth scroll on the shell scroller (allowNestedScroll, scroll-to-top per page). Verified: no reloads, view transition each click, wheel glides, tests 267, build ok. Left: each page still shows its own data skeleton on each visit (no data cache outside AG).
