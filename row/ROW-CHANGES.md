# ROW changes to consider later

The NestJS backend is a faithful port of the RIZones API. These are places
where ROW will probably want different behaviour. They are **not** made yet
unless marked "done"; decide them when the area is worked on.

## 2026-12-16: District dues fixes (not built, not deployed)

- District Dues page: "Pending (Offline)" counted clubs that had paid online as owing the full amount. Now unpaid members
  at the offline rate less part payments (`admin/src/lib/duesPending.ts`), the same rule as the app.
- App, district dues pay screen: with "Collect payments online" off, a note replaces the Pay button.

## 2026-12-16: Service Hours module removed (owner; not built, not deployed)

- Why: Man Hours is already entered when a project is added, so logging hours again is double work.
- Gone: club and district Service Hours pages and menu entries, the app's My service hours / review / report / project
  contributions screens, the API (`service-hours` routes), the `service_hours` feature switch, its tests and e2e script.
  Cash and in-kind project contributions were part of the module and went with it.
- Participation points no longer count service hours (meetings, duties, volunteer sign-ups, manual awards stay).
- Kept: Man Hours on projects, volunteer sheets. Tables `service_hours`, `service_contributions` and the column
  `participation_point_rules.service_hour_points` stay in existing databases, unused; nothing was deleted.

## 2026-12-14: Events catch-up to 9bcc0d37 (uncommitted, not deployed)

- Event setup checklist and My setup card come from Events (it ticks items from the event's data); ROW only labels
  each item and links it to its ROW page. Why: one source of truth for "done", nobody can tick by hand.
- Leads are presets of the event_admin role (Events setup lanes), not new roles; the custom lane mix stays read-only.
- Members "Installed" not ported: it counts Events app sign-ins, which ROW members never make (they use the ROW app).
- Bridge forwards `X-Cct-Passkey` (fix: CCT session controls were always refused). The passkey is typed on the page,
  never stored.
- Money, settlements, Forgot password and global email template changes skipped (Stripe-only, ROW owns identity).
Details: `docs/plans/2026-12-14-events-catchup.md`.

## 2026-12-11: QA bug-fix round (uncommitted, not deployed)

Decisions made while fixing (details per bug in `qa/fix/*.md`, states in `qa/bugs.md`):

- Plain typed money takes at most two decimals and no negatives on the server (`Services/ValueRules.cs`, `[Money]`).
  Goal figures and percentage splits keep any decimals; goals refuse negatives and values past 999,999,999.
- A token issued before the member's last password change answers 401 (`Services/TokenFreshness.cs`, 10 s slack).
  Logout does not end a token: that needs a token version column, not built.
- Uploads go through an allow list (`Services/UploadContentFilter.cs`); `.jfif`, `.tif`, `.avif` and files with no
  extension are refused.
- A plain member calling the district member map or business directory gets own-club rows, not 403, so the app
  build in store review keeps working. `districts/{id}/members` and `api/district-directory/{n}` are managers only.
- API takes own-host origins over https only; `Cors:AllowHttpOwnHosts=true` keeps plain http test sites working.
- Email log times are now written in UTC. Old rows stay 5.5 hours ahead until the correction script is run.
- Club website: saved search title and description apply at runtime. Contact details stay hidden (17 Nov decision);
  the "Find us" footer heading hides when there is no social link.
- Wallet top-up: no maximum (owner 11 Dec evening: follow RIZones; the 100,000 ceiling added earlier that day was removed). Website languages limited to the eight product languages. A youth participant can
  be deleted only before approval. Deleting a library image used on a published page asks first (409, then force).

Owner decisions open: club admin add / remove own members; legal company details (`Brand:Support:*` unset) and the
removed Terms "zones" phrase; OCV and committee group documents public by link or sign-in; PDF / Word on a draft
monthly report preview; whether a switched-off club module also closes its page and API (today menu only);
whether an Attendance meeting counts in the club monthly report; mass emails in the Email log; second paid offline
entry for the same member and registration type; a message when a member's own identity fields are not changed;
saved Website Data contact details on the public site; district business directory district-wide for members;
index and email-log SQL on live; reset link lifetime (8 h); a screen for the cross-district grantee.

## 2026-12-10: Super Admin > Menus, a switch for every club and district menu entry (owner; uncommitted, done)

- Owner: everything taken off the club / district admin menus must be switchable from Super Admin, and the current
  entries too, so menus change without a build. New tab Settings > Menus (`admin/src/app/settings/menus/page.tsx`,
  next to Modules / Features): one switch per entry, grouped by menu and section, built from the menu files.
- Menu files list every entry again: the 46 removed on 9 Dec (28 club, 18 district) are back with `defaultOff: true`,
  so with no saved change the menus look exactly as on 9 Dec. Logic: `admin/src/lib/menuSwitches.ts`, applied in both
  dashboard layouts and the v2 shells.
- API `GET/PUT /api/menu-switches` (`api/Controllers/MenuSwitchesController.cs`): read by any signed-in user, changed
  by SuperAdmin only (403), audit-logged. Table `menu_switches` holds only changes; the API creates it on first use;
  `database/maintenance/2026-12-10-menu-switches{,-down}.sql`.
- Menu only: a hidden entry's page still opens by URL, and the module switches (Features, Modules) still apply on top
  (e.g. Job Board also needs Features > Job postings on).
- The 5 district pages deleted on 9 Dec are restored from 07b6b802d^: Member Map, Business Directory, Job Board, Youth
  Programs, Service Hours (with their page titles).
- Not covered: parts removed inside pages (district overview awards card, Rotary Network KPI cards, Clubs list
  Meetings column, Member Insights age figures). Checked locally: tsc, vitest 295/295, api.Tests 1167, API calls,
  Settings > Menus switches change the club and district menus in the browser.

## 2026-12-09: Events catch-up to e2d29aa9; report builder all districts; AG phone menu
- Events (other developer's 387 commits): ROW admin and app follow D-56, D-57, D-59, D-61, D-69, D-70. See
  docs/plans/2026-12-09-events-catchup.md for what was done and what was left out. New instance build in
  _local/deploy-2026-12-09c/events, not yet on the server.
- Report builder: Contacts source removed (owner: "no need to bring that back"). Super Admin can run a district report
  over all districts (district scope 0); the server refuses scope 0 to anyone else.
- AG header on phones: logo, account and a menu button in one row; tabs, language and year open from the button.

## 2026-12-09: AG dashboard, one page for club data; Reports as a list

- My Clubs is one page (menu: My Clubs, Reports, Targets; the old Membership / E-Governance / Projects addresses redirect
  to it). Owner: clean, rich in data, no project list. One headline band (members, attendance, monthly reports sent of
  due, projects, officers in place), follow-ups (now also clubs behind on monthly reports and clubs that shrank), ONE
  scorecard row per club (officers, members with in/out and net, attendance meter, the 12 report months as squares with
  sent-of-due, projects and people served, sync, gaps), then projects by month and by avenue. It replaces the four
  per-club tables. Data: the four existing AG endpoints, same cache keys, no API change. `monthsDue` + test.
- Club page (AG): adds attendance, monthly reports (the 12 months, Due in red) and projects by avenue, and lists all of
  the club's projects (the "All projects" button pointed at the removed list). Member / project figures follow the
  directory / community_service modules.
- Reports (shared with the District Admin): each group is a divided list, two columns from xl, name and count on the left,
  filters and button on the right; RCC Goals uses the same club dropdown as the other rows; the Word report spans the row.
- District site: `index.html` must load `pick-theme.js` (an inline script is blocked by the site's CSP). Already in the
  repo and the 9 Dec package; the server still had the old inline file.

## 2026-12-09: Club and district site links open the real site; AG header

- Admin links to club / district sites were built as `https://<sub>.example.org` (placeholder from the 13 Oct domain sweep).
  One helper now (`lib/clubWebsite.ts`: `siteParent`, `siteUrl`, `clubWebsiteUrl`, `districtWebsiteUrl`): parent = Brand
  `Domains:ClubSiteParent`, else the admin's host (test.rosteronwheels.com, whose `*.test` wildcard serves the sites).
  http for now: `*.test` has no wildcard SSL certificate yet (https gives a certificate error); switch at the prod move.
- AG header: logo | tabs | the rest, equal space, one row from 1600px. Switch dashboard opens downward in a top header and is
  hidden for a Super Admin (Back to Search covers it); a Super Admin is labelled "Super Admin", not "Assistant Governor".

## 2026-12-09: District E-Governance banner counts the same reports as the ring

- The banner read the API's pending total (this month only: 4) and worked the rate from it (56%), while the
  "Where reports stand" ring counted every report due since July (24 due, 19 pending). Both now come from one month list
  (`cmrMonths` / `cmrTotals` in district-admin-dashboard/egovernance/page.tsx): 5 submitted, 21%, 19 pending, as the ring.
- Compared with RIZones live: PPH Camp (removed module) and Zonal Awards (Zones 4-8, off) stay out, as agreed.

## 2026-12-09: Report builder, round 1 of the expansion (7 more sources, 12 in all)

- New whitelisted sources: Clubs, Board of directors, District committee, Assistant governors, Rotary Foundation giving,
  Club monthly reports, Events. Same rules as before: only listed columns, values as parameters, every source limited
  to the asker's clubs (@Clubs) or, for district-only data, to the district (@District > 0).
- District committee is district-only: not in a club's catalog, and a club run is refused.
- Super Admin: any district through the district route (one district at a time).
- Left out on purpose: payments (checkout sessions carry no club or district), credentials, tokens, keys, audit data.
- Test: every source must carry a scope rule and build valid SQL; club catalog excludes district-only sources.
  Checked on live data: all 12 run for district 5656; a club admin sees only their club and gets 403 on another club.

## 2026-12-09: District Committee list also shows club officers and admins

- District admin > Members & Clubs > District Committee now also lists, read-only, the year's Club Presidents and Club Secretaries (from each club's Board of Directors) and, on the current year only, every Club Admin and District Admin of the district (admin roles carry no year). One row per person with the roles joined; anyone already on the committee is left out. Remark says "Automatic"; no edit, delete or sort. API: `GET committee/members` returns them as `officers` with page 1.
- Designations show as tags (automatic rows: one tag per role).
- Double "Club Presidents" / "Club Secretaries" groups: the year rollover copied the automatic groups into the new year, which already fills its own from club boards. Rollover now skips them (as the club side already did). Live: empty copies 177, 178 soft-deleted (undo: `UPDATE district_committee_group SET isdeleted=0 WHERE id IN (177,178)`).
- Monthly report page "Avg Awards Score" showed `1570/1000`: points + bonus have no 1000 cap, so the "/1000" is gone.
- Super Admin District Committee and Groups pages match the District Admin ones (automatic officer rows, designation tags, no Member / Non-Member tag, search and table in one card).
- Designation IDs corrected to row_production: Club Secretary 4 (was 2 = Immediate Past President), Club Executive Secretary/Director 9 (was 6 = Club Treasurer). Secretaries now get their year rights.
- Live: Club Tester (president) and Poonam (secretary) of ROW Test Club added to the 2026-27 Club Presidents / Club Secretaries groups (rows 2133, 2134).
- Same day: member search ignores late answers to older text (9 pages), search results show email, search + table + paging are one card (Directory, District Committee, Group District Committee, Clubs), Contacts hidden from the menu, Avatar falls back to initials when a photo fails.

## 2026-12-09: Online / Offline payment switch; district Engagement & Network, Youth Programs, Service Hours gone (owner; uncommitted, done)

- Payments page (district and club, shared `components/payments/CollectionModeCard.tsx`): one switch, "Collect payments
  online". Owner chose a master switch: Offline = `PaymentCheckoutService.CreateAsync` refuses every online payment owed
  to that district or club (dues, event links, donations; payee from `StripePaymentGateway.PayeeSql`), and a district
  set to Offline also covers its clubs. ROW's own sales (wallet, website, subscription) are never blocked. No row = Online,
  so nothing changes until someone switches. Table `payment_collection_settings` (created on API start;
  `database/maintenance/2026-12-09-payment-collection{,-down}.sql`); endpoints `GET/PUT /api/payments/collection`, same
  permission as payment accounts. Pay buttons: hidden on the web pay pages since 15 Dec, in the app since 16 Dec.
- District dashboard: Member Map, Business Directory (business details live on the member profile), Job Board,
  Youth Programs and Service Hours pages removed; the rest of Engagement & Network (Engagement, Speaker Bureau, Chat
  Moderation) hidden from the menu, pages kept. Club dashboard unchanged.

## 2026-12-09: District admin Members & Clubs and Goals & Awards trimmed to the RIZones shape (owner; uncommitted, done)

Checked against RIZones `district-admin-dashboard/membership`: tabs are Directory, District Committee, Assistant
Governors, Clubs (+ Contacts, ROW only; Club Moderators stays removed per 2026-10-22). Done:
- District Committee: no Member / Non-Member tag. API refuses a second entry for the same person in the same year
  (409): same member record, or for a non-member the same name with the same email or mobile (name too, families share
  an email). Live clean-up (owner, same day): Pooja Gerela 2026-27 rows 175 + 177 soft-deleted
  (isdeleted=1; 179 kept, the only one with a photo). Undo: UPDATE district_committee_member SET isdeleted=0 WHERE id IN
  (175,177). Older years left: Mukesh holds two designations in 2024-25 / 2026-27 test years; "Non Member1" 2025-26 is
  two different people.
- Clubs list: Meetings column (Met / Due / Missed) and the Meeting rule button removed, as on RIZones. The Meeting
  compliance page itself stays (URL only).
- Committees tab removed from the menu (District Committee already shows them). Page stays reachable by URL.
- Goals & Awards menu: RCC Goals only. Other goal pages stay reachable by URL.
- No age groups anywhere: district dashboard `AgeGroups` dropped from the API; Club Admin Member Insights loses the age
  distribution and Average age (login activity stays); `/member-insights/ages` endpoint removed. NOT changed: the
  attendance rule-of-85 Age column (the exemption is age + years of membership).
- E-Governance > Rotary Network: one search box ("Filter by club" also narrows the club summary); a member search shows
  only inside a club's member list.
Open: contacts individual invite + year-wise tag (design question to owner).

## 2026-12-08: Settings hub: Clubs and Districts each one item with tabs (owner; uncommitted)

Clubs = Clubs, Club Leadership, Club Websites, Club admin limit (`CLUBS_TABS`). Districts = Districts, District
Governor, District Websites, Cross-district access (`DISTRICTS_TABS`, `components/superadmin/superAdminNav.ts`). The
six folded items left the Settings list; their URLs are unchanged and every page draws the tabs in its hero (HeroTabs).
The old Districts/Clubs pair of tabs is replaced. Later the same day: Club themes (`/settings/themes`) is a Clubs tab; new District themes tab
(`/settings/district-themes`: the 7 built-in themes, districts per theme, a theme picker per district, same PUT as the
District Admin page; `GET api/admin/district-websites` now returns `themeKey`; theme list shared in
`lib/districtThemes.ts`). Subscriptions, Project Sync and Performance Report are one Settings item (`SUBSCRIPTIONS_TABS`).
Club Websites' Training appointments / Training availability moved from a tab strip above the hero to a view switch
beside the filter dropdowns. The page keeps one layout for all three views (owner: "the whole design changes on page
change"): same hero with figures and buttons, same card with the view switch first; filters and export show only on
Websites. Training appointments table restyled to the navy AgTable. Club admin limit and Club Leadership: one card each, figures in the navy hero (limit / clubs
over / admins above the limit; clubs / president set / secretary set), the limit input on the list's heading line,
filters on top of the clubs list. Then: one card per page on Clubs, Districts, District Governor, District Websites (no list header) and
Cross-district access (hero figures from the grant counts; New grant opens the form on top of the list); the admin-limit
hint text removed. Tab groups now: Clubs (+ Project Sync, Club subscription), Districts (+ Performance Report, District
subscription), Mobile app (+ Push notifications, App version), Modules and Features (+ Editions, Module Master).
Subscriptions split by kind: `settings/subscriptions/SubscriptionSettings.tsx` used by `/settings/club-subscription` and
`/settings/district-subscription`; `/settings/subscriptions` redirects to the club one. `SUBSCRIPTIONS_TABS` removed.
Then a System item (`SYSTEM_TABS`): Audit Log, Login Logs (`/admin/login-logs`, still also in the top bar), Help
centre, Currency, Super Admin roles, Translations; Login Logs and Translations filters merged into their list card.
Then Setup (`SETUP_TABS`): Zones (`/admin`, now one card with Zones / Districts / Clubs / Members in the hero),
Year-wise admin rights, Rotary years, RI codes, Project categories, Designations. Reports (`REPORTS_TABS`): Reports, Daily
statistics. Login announcement added to the Mobile app tabs. Then: Email credits is a tab under Clubs (`/settings/club-email-credits`) and Districts
(`/settings/district-email-credits`), the same CreditManagementPanel with `scope`; the API list and usage-history
endpoints take `level=club|district` (club packs `fk_club_id > 0`, district packs `fk_club_id = 0`);
`/settings/email-credits` redirects to the club tab. Funding and Tenants joined Setup; QR attendance joined the Mobile
app tabs (one card, hero figures). Highlight fix: `bg-accent`/`text-accent-foreground` are now `@theme inline` in
globals.css, because the Astryx theme sets `--color-accent` to navy at runtime and every highlighted dropdown option
and table row showed dark text on navy. Settings list: 10 items. Audit Log crash fix: its "All" filter choice is `__any__`, not `all`, because the QR all-clubs
switch (PUT /api/settings/attendance-qr/all) is logged with module "all" and the module list then had two "all" keys. Currency table: the empty save-status column is gone; the spinner and tick sit beside each currency picker. Settings list: columns filled 4, 4, 2 with every row the same height (descriptions shortened, clamped
only as a guard). Push notifications: tabs, type filter and Refresh on one row. Login announcement: the empty state's
extra Add button removed (the header one stays). QR attendance: the all-clubs switch is in the header; district, club
and the add button sit on one line without labels (`SearchableCombo` gained `ariaLabel`). The test-club table shows only the switch, green on and red off (compat `Switch` passes `status`). Email Log: heading, filters (no labels) and Search / Reset / Export on one line. Themes page text no longer says districts pick those themes:
`theme_master` is club websites only; district themes are the 7 built-in keys in `DistrictWebsiteThemes.cs`, picked in
District Admin > My District Website > Website Theme.

## 2026-12-08: AG tabs: one job each, no repeated figures (owner; uncommitted)

Owner: "you are displaying similar data everywhere, show unique and important data". Before, members / club service /
projects / TRF per club appeared on up to 7 places across My Clubs, Membership, Projects and Targets; DCK was 0 for
every club. Now: My Clubs = club health only (officer seats filled, Rotary.org sync, websites, follow-ups naming the
clubs, table sorted by open gaps; no activity figures). Membership = joined, left, net growth, attendance per club and
for the group (API: `AgMembershipClubRowDto.Joined/Left/NetGrowth/AttendancePercent` + totals, same rule as Targets:
`ClubYearFigures`, `GrowthService.YearAsync`). Targets = only figures that have a target (the "No target set" block and
the untargeted table columns are gone; the Assistant Governor column and AG-group filter dropped, it is the same AG on
every row). Projects, E-Governance, Reports unchanged (already unique). The District View columns added earlier today
(DCK, Vocational, International, NewGen) are removed again: the avenues are on Projects, DCK has no data.

## 2026-12-08: AG dashboard: top tabs, My Clubs + District View merged, E-Governance (owner; uncommitted)

Owner: no sidebar for the AG, a top bar of tabs; merge My Clubs and District View ("it is only the district, just
multiple clubs"); add E-Governance; Targets shows what was set and where each club is. `AgShell` got a `topNav` mode
(menu as one navy tab row under the header, role switcher in the header); only the AG layout uses it. Tabs: My Clubs,
Membership, E-Governance, Service Projects & Public Image, Reports, Targets. District View is gone as a page
(`/ag-dashboard/district` redirects to My Clubs): its extra figures (DCK, Vocational, International, NewGen) are
columns of the My Clubs table, and its export is the Export button there; the head-to-head and share charts were
dropped because they repeated the table. E-Governance = each club's monthly report status per month (Sent / Draft /
None), new `GET api/ag-dashboard/egovernance` (+ mobile twin), the District Admin CMR grid limited to the AG's clubs
(`DistrictAdminDashboardService.CmrGridRows` shared). Targets page unchanged (already target vs actual per club).
No navy title box on AG tabs (owner: "if you have the tab section why the header"): AgShell topNav provides
`HeroTitleHidden`, AgHero then keeps only its action and figure tiles (title stays as a screen-reader h1); Targets keeps
its year bar, Reports has no header. Other roles unchanged. Deploy api + admin together.

## 2026-12-08: Super Admin back to the RIZones layout (owner; uncommitted)

Owner: "the super admin design the same as RIZones, a global search and all the modules below it". Super Admin no
longer gets the AG side menu (3 Dec decision reversed): plain top bar (Login Logs, Settings) and the Settings page is
the hub and the landing page. Settings page = RIZones layout: quick tiles (Global Search, Global Member Search,
Rotary.org, Email Log, Payments & Dues), a search box, then every module numbered across three columns (icon, title,
description). Districts and Clubs cards added (were only in the side menu). Landing `/settings/global-search` ->
`/settings` in `DashboardResolverController`, login / sso fallbacks, header logo, dashboard "back" fallback.
`SUPER_ADMIN_NAV` / `SUPER_ADMIN_ICONS` deleted. Deploy api + admin together.

## 2026-12-08: RIZones pull ported (done, uncommitted)

Source: RotaryIndia_Admin_API_Claude a53f383b..e8990fa2 (1af002cf, e8990fa2) + rotary_zones_45678_flutter 39c38dc.
- Calendar: anniversary rows (club + district) return the spouse's own mobile / email / phone code (app spouse card).
- Deleted member: mobile AND email move to Secondary (always replace); a soft-deleted row holding an email is released
  before create / update / re-activate / RI import (`MemberService`, `RiMemberImport`, sync worker).
- District Set Goals: no Lock / Unlock (old dsg_goal_lock rows kept, ignored on save; `GoalsToSave` test updated);
  RCC goal copied into EMPTY DSG boxes on load (never overwrites); Club Admin page read only, tab "Manual Entry";
  DA page Set Goals gets By Club (default, new `district-set-goals/DsgByClub.tsx`) / By Question.
- CMR: club preview `?live=true` shows today's data with New / Updated tags (only for someone who may edit the club's
  CMR); download buttons hidden there; list column "Last Uploaded to District". Change check compares Area of Focus,
  cost, beneficiaries, man hours (ROW projects have no category / sub-category).
- Word reports: Office links under /Documents/ go through the admin page `/doc` (new `app/doc/route.ts`), built on
  `Brand:Domains:AdminOrigin` (must be the `/admin` origin on the server); test `WordKitLinkTests`.
- "Target" -> "Goal" wording, $ on money in RCC popups / Excel, Rotary.org goal split for quarter / month, Disha
  category grouping, RISAO note for Rotaract.
- Android: screen_protector Kotlin JVM target pinned to 17 (release build fix).
Skipped: RI Director report changes (ROW has no RI Director report or role); CMR summary PDF guard (ROW has no such
endpoint); RIZones' light "clear selection" style in the grid editor (ROW's own design). The unused shared
`components/goal-flow/DistrictSetGoalsPanel.tsx` was left as before (the DA page uses its fork).

## 2026-12-03: ClubRunner gaps (done)

Plan `docs/plans/2026-12-03-clubrunner-gaps.md`. Owner answers: event features go on ROW's own club upcoming events
(not Kaizen Events); web admin + app; GDPR stays club admin + confirm (already built).
- Participation points are computed, not entered: meetings (present + approved make-ups), meeting duties, volunteer
  sign-ups, approved service hours, each weighted per club (defaults 1/2/2/1, 0-100), plus manual awards (-100..100,
  with a reason). Only past dates count. Behind platform flag `participation_points`, off until a SuperAdmin turns it on.
- The points roster is every member during the year plus anyone with recorded activity, honorary members included
  (the attendance percentage keeps excluding them).
- Repeating events are stored as separate rows linked by `upcoming_events.series_id` (2-26 dates), so reminders, the
  app and the websites need no change; monthly repeats count from the first date (31 Jan, 28 Feb, 31 Mar).
- A removed event type stays on the events that have it and stays selectable when editing them.
- Member Insights (ages, last web/app sign-in) has no flag: it only reads existing data, club managers only.

## 2026-12-01: Events + QR module (Kaizen Events behind a ROW bridge; owner; uncommitted)

Plan: `docs/plans/2026-12-01-events-qr-integration.md` (decisions E1-E12, asks A1-A14). Owner decisions this day:
- Kaizen Events (`reference/kaizen_events_merge`) stays ONE independent product; ROW does not copy its backend or tables.
  ROW runs **its own instance** of the same code (E11): DB `row_events` on ROW's MySQL server (created 1 Dec, user
  `row_events_app`, schema migrated from Events main `f470fcb0`, 114 tables), never qrdemo or Kaizen's DB.
- Every UI page is ROW's (admin, app, public `/e/{slug}`, `/register/{slug}`); nobody is sent to a Kaizen site (E6).
- Events + QR is a **normal ROW module** (E12): platform feature `events_qr` (Settings > Features) + module
  "Events and QR" (`module_master.ModuleKey='events_qr'`) assigned per district / club. Access now: ROW SuperAdmin all;
  district admins their district; club admins their club; members the member side. Finer permissions later.
- Payments are **Stripe only** (E8); all money screens are built but off (`Events:PaymentsEnabled`,
  `NEXT_PUBLIC_EVENTS_PAYMENTS_ENABLED`, app `kEventsWalletEnabled`) until ROW's Stripe integration. No Razorpay,
  Cashfree, Instamojo, no WhatsApp for ROW events.

ROW side (done, tested): `row/api/Services/Events/*` (bridge `/api/events/{**}` + anonymous `/api/events/public/{**}`
with a default-deny allowlist, per-user token exchange signed HMAC + nonce, org auto-link, role sync + nightly job,
SuperAdmin -> Events super_admin, calendar items, payments switch), `EventsLinksController`, `EventsBridgeController`,
links tables (`row/database/maintenance/2026-12-01-events-links.sql`, `-down.sql`), admin `src/app/events/**`,
`src/app/e/**`, `src/app/register/**`, `src/components/events/**`, `src/lib/events/**` (package `qrcode` added), app
`lib/presentation/screens/events_hub/**`, `lib/core/services/events_*.dart`, calendar merge, Events tile gated on the module.
Fixed on the way: Events' 401 no longer signs users out of ROW (bridge maps it to 502 `EVENTS_AUTH_FAILED`); the app's
`ApiClient` crashed on the Events error envelope; link id columns `CHAR(36)` read back as Guid (now `VARCHAR(36)`);
identical signed requests within one second were refused as replays (nonce added both sides); local-format phones made
Events refuse a whole role sync (only E.164 is sent; one bad officer is skipped).

Events side (built by ROW in `kaizen_events_merge`, **local branches, uncommitted, not pushed**; for the Events
developer to review and merge; every behaviour off by default so Kaizen is unchanged): `row/identity` (A1/A2/A10
service clients, A11 org-admin event lifecycle, super_admin grant), `row/gate-extras` (A12 scan with a person's own
login, A13 org activity log, A14 public list by org), `row/notify` (A5 signed webhooks to ROW; A4 push needs only ROW's
Firebase key). Combined in worktree `E:/row-lanes/events-row` (branch `row/integration`): build 0 warnings, no-DB tests
112/112; Docker-backed MySQL tests written but not run (no Docker on this PC).

Live test 1 Dec (ROW API on `row_prod_copy` + ROW's local Events instance, as ROW SuperAdmin, district 5656): hub
auto-link, 6 officer roles synced, create + activate event, form, signed-in and anonymous registration through ROW's
public route, `me/registrations`, admin registration list, district calendar item, org activity log, blocked
platform/money routes: all pass. Later the same day, also passing: badge issued and shown in `me/badges` (QR in
`qrText`), gate booth set up through ROW, scan with the person's own login (`gate/user-scan`, "Check-in #1"), replay of
the same `clientScanId` answered "Already scanned", Events webhooks reaching ROW (`/api/events-webhooks`) and member
notifications "You're registered" / "Your badge is ready". Fixed: `badge.issued` now carries `userId` (it can arrive
before `registration.created`; Events branch `row/notify` + combined worktree). Not yet: browser click-through of every
admin page, phone run of the app, the Events MySQL (Docker) test suite.

## 2026-12-01: RIZones 1 Dec port (`61b02367`, `a53f383b`; owner; branch `feat/rizones-pull-2026-12-01`)

Ported: District Set Goals (All Questions tab, question/category drag order, RCC duplicate alerts, points help, club
ranking into Overview, RCC/Auto/Manual filter, section locks, 15-day Rotary.org sync limit with countdown, `rccAsOn`),
RCC section names, citation matrix `includeRcc`, Top Performers sheet, RCC figures in the district performance report
(`rccSyncNote`, time in UTC), avenue of service Word reports (club + district; ROW read check added, ISO currency,
UTC, club name prefix only when missing), Club Monthly Report PDF blocks no longer split, project child entries counted
(totals, public stats, club site, `.../children`), title-only public project search, Excel download progress (one at a
time), T-shirt size in family details, email log split, monthly report reminder to ticked clubs only (`clubIds`
required), RotaryOrgSyncWorker `--joindate-preview`, new worker `RotaryOrgReportsFetcher` (read-only; logins start
empty; country per login instead of RIZones' fixed "India"; scheduled by `setup-workers.ps1 -ReportsFetcher`).
Kept from ROW: login redirect + error messages (1 Dec), plus the forced password change now skips that redirect.
Dropped: WhatsApp (greeting image, reminder option, log page), Goal Setting Roles (RI Director zones, role emails,
zone performance report, oversight matrix; owner 20 Nov), RIZones restyling, footer text, project Category columns,
India-fixed values. Ported as RIZones has them, owner to confirm: District Awards tab hidden
(`DISTRICT_AWARDS_TAB_VISIBLE = false`), District Set Goals opens on All Questions (`DSG_ALL_QUESTIONS_ONLY = true`).
No schema change. Checks: api.Tests 735 passed; admin tsc 0, vitest 228 passed, production build passed; endpoint
probe on row_prod_copy 12/12 (`_local/qa/port-1201/probe.py`). Pre-existing, not changed: 20 `toLocaleString("en-IN")`
in admin goal panels.

## 2026-11-30: Super Admin live test fixes (owner; not deployed)

Live test of test.rosteronwheels.com as Super Admin: 425 pages crawled (no script errors, no 5xx), 282 at 375 px (no overflow),
44/46 report exports, settings pages exercised. Fixes (api 670 passed, admin vitest 220, tsc 0, `next build` ok):
- Attendance above the roll refused: `ProjectNumbers.ValidateAttendance` (> 100%) on project create/update/move; the four
  club-service forms refuse attendance above members on roll / BOD count; old rows show at most 100% (lists, KPI, CMR average).
- Times shown in the viewer's zone: `useFormat` used the brand zone (UTC) while input uses the browser zone (a grant for
  "30 Nov" showed "Nov 29, 6:30 PM"). Zone-less dates still print as written.
- XSS: every `dangerouslySetInnerHTML` in the admin now goes through DOMPurify (added, 3.4.18 as club-website). Worst case was
  the public dues pay page: a club admin's description ran on the admin origin.
- Accessible names: unlabelled icon buttons are named from their icon (Back, Edit, Delete, Download, More actions, ...);
  Link Type labels; report download buttons; `AlertModal` shows Cancel whenever `cancelLabel` is given (4 pages had none).
- Cross-district Access: searchable district picker (483-item list before). `SearchableCombo` takes an `id`.
- Rotary.org page: "Club Sync by Region" (India / Nepal / Sri Lanka, RIZones) is now by country, top 10 + "Other countries".
- Super Admin list shows each person once (member 1 holds two active SuperAdmin rows).
- Pay pages: a missing uploaded logo falls back to the ROW mark. Dues pay page: offline form fields labelled, modes read
  "Bank transfer" / "Mobile payment (UPI)" (stored values unchanged), the online-payment error no longer follows to the
  offline form.
- Settings > Club Dues > members: the list loaded in parallel with the automatic allocation (showed "No members found" right
  after allocating), and the page read old field names (`fees1Amount`, `id`) so every amount showed "-" and all rows counted
  as Paid; fee edits sent `fees1Amount` / `offlineFees1`, which `UpdateMemberFeeDto` ignores, and vendor splits in a shape the
  API never read (now `annualAmount` / `semi1Amount` / `semi2Amount` + `vendorsJson`; the dead "Offline" amount inputs removed).
  Dues detail now returns `DistrictNumber` / `ClubName` (header showed "District: - Club: -").
- Live test, payments: online payment answers "Online payments are not available yet" (simulator off on live, gateway waits
  for Stripe). Offline path tested on dues 8 as Club Tester: submitted, approved, reverted to unpaid.
- Member counts are three definitions, not a bug: district dashboard 38 = club memberships without honorary; app home 30 =
  distinct people; app directory 42 = all memberships with honorary. They differ in 5656 because test accounts sit in
  several clubs.
- Server settings missing on live (owner): `SuperAdminApproval:OtpEmail` (no SuperAdmin can be added/removed),
  `DailyStatsReport:Recipients`, translation provider ("No translation provider is set"), test email recipients for the
  Performance Report. Club/district sites on https serve the `*.rotaryindia.org` certificate: bind a
  `*.test.rosteronwheels.com` certificate to the club-site IIS site. 156 uploaded files 404 (mostly on the 18 Nov list).

## 2026-11-30: strict live testing of web + app, and the fixes (owner)

Plan: `docs/plans/2026-11-30-strict-live-testing.md`. Live site, production data; writes only in ROW Test Club (31753), test
records removed after. Results and screenshots: `_local/qa/live-2026-11-30/`.
- **Deploy + DB:** package from main uploaded by the owner; backups before scripts and before testing; scripts run (catch-up,
  app labels, member modules, QR attendance, goal flow). Website `web.config` gets `ROW_API_URL` (help centre was failing on live).
- **Web QA bugs ROW-48..69, 93..97:** all 24 re-tested on live as Super Admin: pass (comments in OMS).
- **Public sites (58 pages):** district Admin Login link, footer (no WhatsApp/Google+, own icon per network, Terms/Privacy links,
  no "0 visitors"), club home 404 -> 204, meta descriptions, admin sign-in h1 + translated labels (SQL
  `2026-11-30-admin-signin-labels.sql`), contact-form honeypot label; district themes: social icons in a row in the theme
  colour, "Rotary Club of Rotary Club of" fixed once in the data layer, ether club finder overflow on phones.
- **Admin:** Global Search no longer dims after browser Back (bfcache) and hides "Zone 0"; all 87 native `confirm()` -> app
  dialog (`lib/confirm.ts`, `ConfirmHost`); all 26 native `alert()` -> toasts.
- **App (member QA, 41 findings):** calendar badge overflow, past events not registrable/listed, venue chip, notifications,
  one date format, empty states, Edit Profile save (DTO Country nullable + readable 400s), QR mobile message, directory counts,
  member detail parity, phone code, Terms/Privacy/About in Settings, French gaps (SQL `2026-11-30-app-qa-labels.sql`), menu
  scroll hint, back-to-exit, Club Finder ids/zones, attendance wording, chat back, makeup form, service hours, settings pages,
  Rotary News skeleton, agenda viewer, committee list, **delete my account** (`POST/GET api/privacy/me/erase-request`, Play).
- **API:** district members may read sister clubs' public pages (N02); one privacy rule for contact details on every member
  list (`MemberPrivacyHelper.Contact`); project number limits on all 6 save paths; district project currency = district
  currency; distinct district member counts; attendance % from roster; committee club names from club_master.
- Not code (owner): wildcard certificate for `*.test` (club/district sites https); internal email on district About page;
  test junk in club 1 data; old rotaryindia.org links in newsletters/web links; inherited media files missing (pre-ROW).

## 2026-11-30: RIZones 17-20 Nov gap ported (owner; not committed)

The 9-17 Nov port ended at upstream `be034332` and the 27 Nov port started at 21 Nov; four upstream API/web commits in
between were missing. All four ported now (`git merge-file` per file, helper `_local/qa/briefs/port-rizones-commit.sh`).
- **`1bc145a7` Year-wise admin rights:** Make Admin no longer adds (and then refuses) the current year for a past-year admin:
  the server defaults to a year the caller can grant and refuses only years the client named (club + district); the year
  dialog ticks a grantable year and never submits a locked one. An all-clubs District Admin gets the district's years in
  the club they open (synthesised client-side for that one club, never persisted). Markers `YWAR-MAKE-ADMIN-GRANTABLE-DEFAULT`,
  `YWAR-ALL-CLUBS-ADMIN-YEARS`. Mobile unchanged (as upstream).
- **`0a20da3a` Public projects page:** `GET api/project-stats/facets` (filter counts follow the search), photos looked up
  after paging, stable sort + `sort` (newest/oldest/cost/beneficiaries), URL keeps q/area/year/state/district/club/page/sort/view,
  search rules (3 chars, highlights, suggestions), facet rail, list view. ROW: state codes fold to names ONLY for clubs with
  Country India/IN/IND (production: US 6,946 clubs, India 3; upstream would turn US "GA" into Goa); no client copy of the
  codes; `/site-data/project-facets` is a validated proxy (no RIZones default URL, no page-walk fallback); no category;
  one currency via `defaultCurrency()` / `appLocale()`.
- **`293358fe` Share cards, CMR, reports:** project share image designs A/B/C (`?design=b|c`), labels via `DbStringLocalizer`
  in the club's language, footer `Brand.ProductName`, project currency, no category facts, cache key v3. CMR download
  progress bar (4 places), "Prepared by" name only. District Reports tab: RCC Goals / District Set Goals / Disha reports
  (Disha behind `disha_goals`, RCC behind `goal_setting_rotary`), old Goal Setting reports hidden as upstream. Worker email
  renamed "Nightly District Set Goals / Disha auto points". Data source rules were already in ROW.
- **`f77e4fd8` Goal table design:** already in ROW via 2400a794 (ROW's own components kept). `RotaryOrgSync` now shows the
  alert/lead/actions the RCC pages pass. Skipped: RI Director / zone overview pages (ROW removed those roles); the sync
  dialog keeps "Save this login" / "Auto-sync every week" as opt-in (upstream forced them on).
- Also: `RotaryOrgSync` dates use `appLocale()` (were `en-IN`); website `web.config` sets `ROW_API_URL` (help centre on live).
- Checks: api.Tests 668 passed / 0 failed (3 new share card tests), API + AwardsAutoCalcWorker build 0 errors, admin tsc 0,
  vitest 219 passed, eslint 0 errors, projects `*.check.mjs` pass. Not tried in a browser; share cards not looked at.
- Owner decides: RCC report cards behind `goal_setting_rotary`? hide old Goal Setting reports (as upstream)? Existing dead
  link `/goal-overviews-rotary` on the Disha page (behind the flag).

## 2026-11-28: admin design reverted to 24 Nov, features kept (owner, 27 Nov; branch `fix/admin-design-revert`)

- Plan: `docs/plans/2026-11-27-admin-design-revert.md`. Reason: the owner does not want the admin redesign; the app redesign stays.
- `row/admin`: tokens, shared parts, shells, menus and pages back on the `dcfbb8fa` markup. Features and fixes since 24 Nov re-applied on the old markup. New goal-flow, RCC, Disha and QR Attendance pages keep the new parts.
- Pages split into pieces on 27 Nov are single files again; the merged `_project-form` is back to one form per avenue.
- Removed as unused: `components/dashboard/` `ShellFrame`, `TopBar`, `TopBarAccount`, `AppFrame`, `ClubTopbarStatus`, `ClubStatusChips`, `navMatch`, `superAdminNav`; `lib/designParts.test.ts`.
- Gone with the redesign: Super Admin sidebar on non-dashboard pages, club name and email credits in the top bar of non-dashboard club pages, pressed states that came with the new toggle parts.
- Admin web open items 1-2 (27 Nov plan): 375 px overflow on About us, Contact us, District Set Goals; dialogs name the required field (`RequiredNote.tsx`).
- App open items 1-7 (27 Nov plan): dues description HTML, sub-group counts, website data badge and date, shared date format, weblinks labels, district calendar title, file-open messages.
- `website/design.md` 8.7 and 8.9 marked withdrawn for the admin.

## 2026-11-27: district websites on the club-site wildcard (owner; not committed)

- Address rule: `d<district number>.test.rosteronwheels.com`. Reason: same as club sites, one wildcard, nothing to set up per district.
- `club-website/public/web.config`: four "District site" rules first (host `^d\d+\.` -> `district/...`, clean URLs -> `.html`).
- `DistrictWebsitesController` website-status: parent domain from `ClubWebsiteParentDomain`, as for clubs.
- Admin `settings/district-websites`: parent domain from settings (was the placeholder `portal.example.org`); picking a district fills `d<number>`.
- Production: district 5656 Subdomain `rid5656` -> `d5656` (undo: set it back). The named-subdomain plan (`rid5656.test`) is dropped.

## 2026-11-27: RIZones pull port, new goal flow, admin components, OMS ROW-94 to ROW-97 (owner; not committed)

- **RIZones 21-27 Nov pulled and ported** (API 8 commits, app 4 + the Make Admin year picker 5b37693):
  - OCV/GOV: Static and Additional Documents are free of year-wise admin rights (any admin of the club), API, web, app.
  - Edit Years for existing club and district admins: `POST api/admin/club-admin-years`,
    `POST api/districts/{d}/members/{m}/admin-years`, web dialogs, app picker (the app pre-ticks only years the caller can
    grant; the web dialog always ticks the current year, check in the tester round).
  - QR Attendance: mobile living QR + admin scanner, Super Admin switch per club (`settings/attendance-qr`, off everywhere).
    "Today" = within 14 h of the meeting time in UTC, not India time. Script `database/maintenance/2026-11-27-attendance-qr.sql`.
  - App: All Club Access (My Connections card), iOS 15 / UIScene (not built on a Mac yet).
  - Not ported: the Institute 2027 assistant bot (RIZones event content; ROW has no Institute bots).
- **New goal flow** (RIZones 17-23 Nov, owner: whole flow, Disha off): District Set Goals (26 RCC questions, RCC Set Points,
  batch save of changed goals only), RCC Goals pages, Rotary.org sync per year with cancel, per-unit District Awards points,
  nightly RISAO fill. Disha Goals built behind feature `disha_goals` (off: API 404, pages hidden). No Goal Setting roles.
  Script `database/maintenance/2026-11-27-goal-flow.sql`. Not tried on a database or in a browser before wave 2.
- **Admin components** (plan `docs/plans/2026-11-26-admin-components-finish.md`): new shared `ui/text-buttons`
  (LinkButton, ToggleButton, FilterChips, ClearButton, RemoveBadgeButton, MenuItemButton) and `ui/data-table` (DataTable,
  MatrixTable); `Table bare`; hand-written `<button>` 575 to about 130, `<table>` 189 to about 16 (left: print sheets, calendar
  cells, upload zones, tiles, on-dark banner buttons). Guard counts lowered in `designParts.test.ts`.
- **OMS:**
  - ROW-94 Foundation designations: the club page now assigns and removes (member picker + the profile's designation card).
    API checked as club admin (add, report, remove; non-admin 403).
  - ROW-95 RI data "Could not load the officer compare": `ri_club_officers` / `ri_club_officer_sync` existed only in a manual
    script; a database without them answers 500. The API now creates them at start (`DatabaseInitializer.SpecCompletion.cs`).
    The step also runs on every start, SkipInit or not (`EnsureRiOfficerTablesAsync`, Program.cs): proven locally by hiding the
    table and restarting with SkipInit=true. Production: deploy the API (needs ALTER/CREATE rights for the DB user).
  - ROW2-1 Youth Programs 403: by design only the appointed district youth chair (and club youth officers) see participants and
    clearances (`YouthController.cs`, competitor-gaps plan). The real fault was the page re-requesting on every render (scope
    object rebuilt each render): memoised in `components/youth/YouthPrograms.tsx`; the "visible only to the youth chair" card shows.
    Tester: a DG sees the records after appointing a youth chair (themselves or someone else).
  - ROW2-2 District Dues 500: `club_dues.Currency` / `NotifyEmail` came only from the RIZones-pull schema step, which SkipInit
    skips. `EnsureDuesColumnsAsync` now runs on every start. The page shows an inline error with "Try again" instead of the
    generic dialog. Production: deploy the API, or run `_local/deploy/sql/2026-11-23-full-schema-catchup.sql`.
  - Risk noted: with `Database:SkipInit=true` other later schema steps are probably missing on production too; the catch-up
    script covers those up to 23 Nov.
- **Independent review (wave 4) fixes:** District Set Goals answers scored a choose-one option by option id alone, so a club
  admin could post another question's higher-value option: options are now keyed by (question, option)
  (`GoalFlowController.SaveClubAnswers`). Rotary.org sync: a running sync of another year is no longer returned as the one asked
  for (409 instead), and Cancel checks rights for the sync's own year. `rcc-goals/rotary-goals` lost RIZones' "Super Admin until
  tested" line (scope check decides; no caller yet). Startup warns when `AttendanceQr:Secret` is unset. `sortRows` treats NaN as
  empty. Not tested automatically: the goal-answer fix (database code inside the controller).
- **Package:** built and smoke-tested on 27 Nov, then removed as stale after the live-test fixes; rebuild from `main` to deploy.
- **Afternoon, finishing the components plan** (owner: the work was called done while plan items were open):
  - New shared parts: `UploadZone`, `TileButton`, `CalendarCell`, `RadioChips`, `MenuItemButton tone="dark"`,
    `Button variant="onDark"`; `DialogContent` returns focus to the opener on close. Hand-written `<button>` now 3 (sidebar nav
    item, CMR v2 step indicator, dev preview) and `<table>` 6 (CMR print sheets); guard lowered to match.
  - Accessible names: every crawled page has 0 unnamed controls (checkboxes the crawler flags have real `<label>`s).
  - Every add / edit form run through save, list, edit, delete on the local copy (agents F1-F6; scripts kept in
    `_local/qa/tools/forms/`). Real faults found and fixed: sub-group edit sent no year (403); payment links for a
    district could never be created ("No club specified": `EventPaymentLinksController` used the club-only year check for
    district links, now the district check). Not faults: one dues set per club and year, one custom menu per club, past
    president one per year, deleting an active payment link needs deactivating first (the API answers that with 500; should
    be 400, left as is).
  - Full crawl of all 381 admin pages (4 roles, 1440): no page errors. It found District Set Goals answering 500 on a
    database without the goal-flow tables (they came only from the SkipInit-skipped step): `EnsureGoalFlowTablesAsync` now runs
    on every start; proven on a fresh restore of the copy.
  - Not verified locally: Super Admin role config (its OTP needs `SuperAdminApproval:OtpEmail` and email, server only) and
    the committee email form (sends real email). The app was not run on the phone emulator.
  - Owner decisions: club admins see the add-member form but only Super Admin may add (403); terminated members page lets an
    admin terminate themselves; the dashboard renders two nested `<main>` elements (shared layout).
  - ROW-96 Engagement empty: no data, not a fault. Cards come only from the hourly job, which does nothing while the feature is
    off, and it only picks up anniversaries of the last 7 days, PHF of the last 90 days and reached targets. Empty state now
    says so. Owner: a one-off catch-up of older milestones is a product decision.
  - ROW-97 Contacts dropdowns: the committed build used a 36px white page-only select; today's change put every Contacts select
    on the shared field. Tester to confirm against the attachment.

## 2026-11-25: app member test, 24 findings fixed (owner; not committed)

Findings: `_local/qa/app-member-2026-11-25/FINDINGS.md`. Re-tested on the Pixel 7 emulator after the redesign.

- **District and club report** (`district-report`, `club-report` and their `/api/mobile` twins) gave any member every
  member's phone, email, birth date and address: now the managers only, as on the member export; an AG for their own clubs.
  A club admin no longer reads the district report. `ocv-gov?clubId=` is held to the district in the URL.
- **Member modules:** `IsDefaultForMember` was 0 everywhere, so members saw "No modules". 20 modules on:
  `database/maintenance/2026-11-25-member-modules.sql` (+ down) and the seed. NOT run on production: the owner OKs the list.
- **Birth year:** a save no longer turns the stored year into 1900; the rule of 85 ignores 1900.
- **Switched-off fields:** blood group, family and family photo, which the API hides while their switch is off, were cleared by
  every profile save. Kept now; the app hides the fields.
- **Profile editor:** locked blank fields no longer block the save, no India default, postal codes with letters, asks before
  losing edits. Same in the admin's member form (except the question).
- **Event time:** "your time" was UTC for everybody. **Web links:** members get the list that opens. **Text size:** follows the
  phone, 120% to 160%. **Back** closes the drawer. **Errors** in sheets and dialogs show on top of them.
- **No SMS buttons, no OTP wording** in the app. The four home tiles that led to admin pages are gone.
- Counts (district clubs, Find a Rotarian, app users), blank support rows, offline wording, status bar icons, announcement
  title, past president photo, dates and amounts, icon names for screen readers, negative project numbers refused, 22 labels
  translated (`2026-11-25-app-labels.sql`).
- **Kept as is:** the bare district number (earlier decision in `welcome_screen.dart`); the district directory lists a person
  once per club.
- **Server setting to change (owner):** `Brand:Domains:AdminOrigin` = `https://test.rosteronwheels.com/admin`, or the Terms,
  refund and cookie links stay 404. Support email and hours are still empty.

## 2026-11-25: email-only sign-in, RIZones leftovers, district switcher (owner; not committed)

- **Sign-in is by email only.** `POST /api/auth/login` and password reset still took country code + mobile number (no
  screen used it): removed, with the DTO fields. The stored procedure `sp_auth_get_member_by_mobile` is left, unused.
  Settings > Mobile Login Check is now **App Sign-in Check**: by email, with the app's own guards (password set,
  lock-out, trial, club status). Wording "mobile / OTP" removed from Terms, SuperAdmin config, module forms, app
  maintenance, dues and event payment pages. Admin and API go out together: the page sends `email`.
- **District switcher (wrong district):** the sidebar matched an entry on club OR district OR zone, so it showed the first
  district of the selected zone, whatever district was open, and choosing that one did nothing. Entries now match on
  their own level and use the header's selected district (`components/dashboard/currentEntry.ts`, tested).
- **India zones hard-coded:** `ProjectCountRules` (daily report, public project stats, assistant) counted only "Zone 4" to
  "Zone 8", and the District Membership import wrote only "Zone %" districts, so no ROW district outside the test one
  would ever have counted. Both follow `Brand:Scope:Zones` (none = all). District 5656 stays exempt by config, so test
  projects still count 0. Excel banner "Rotary Zones 4, 5, 6, 7 & 8 Admin Portal" is now the product name.
- **Redesigned:** Performance Report (why a district was skipped, run filter, no test send without recipients), Project
  Sync, Year-wise Admin Rights (a new setting starts as the opposite of the default: "switch on" under a platform that is
  on did nothing), App Sign-in Check. Header "Back to District Admin" was white on white.
- **Editions:** applying is refused while the district's edition, or one of its clubs' editions, has no modules ticked; it
  switched every module off. `tenant_lifecycle_e2e.py` all pass (on a throwaway clone).
- **District Governor:** the filters list every district (searchable) and year, not only those with a record.
- Checked: API 652 tests, admin vitest, pages in a browser with every API call mocked (375 / 768 / 1440), email sign-in and
  the check against a private API on the local copy.

## 2026-11-25: Daily Statistics Report (owner: table only after a click, Send Email Now fails; not committed)

- **Page** (`settings/daily-stats-report`): figures load on open; headline tiles, grouped panels and avenue tables; figures
  stay while refreshing or when a refresh fails; SuperAdmin only, as the API already was. The avenue total left out Club
  Service in the email but not on the page: now the same. `groupStats.ts` never drops a line it does not know.
- **Send:** blank placeholders in `DailyStatsReport:Recipients` counted as recipients, so the mail went to "". Blanks are
  ignored and the brand's list is the fallback; with none, a manual send says so (it reported success). An empty
  `Brevo:ApiKey` counts as missing. A refusal by the mail service answers 502 with a plain message; the reason is in the logs.
  The old confirm text said no email leaves a dev machine: a manual send always does.
- **To work on the server:** deploy the API and set real `DailyStatsReport:Recipients` (or `Brand:ReportRecipients`) and the
  Brevo key in `api\web.config`. Not sent for real from here.

## 2026-11-25: app motion and bento grid (owner: the app is plain, no animation; not committed)

Rules: `website/design.md` 8.8. Presentation only: no API, data or permission change. Method from the 60fps skills
(`60fps-Design/plugin`, installed globally); their clip library is paid and iOS only, so the motion itself is ROW's own.

- **Shared kit, so about 170 files changed mechanically:** `ListView/GridView.builder|separated|count` ->
  `RowListView/RowGridView` (not chat), `showDialog` -> `showRowDialog`, `RefreshIndicator` -> `RowRefresh`, lone centred
  spinners -> `LoadingWidget`, KPI values -> `RowCountUp`, determinate bars -> `RowProgressBar`.
- **Home and dashboards are bento grids.** Club, district and unified dashboards open on the grid by default; the list
  stays in the layout picker and a saved choice is kept. One `moduleIcon` replaces three copies of the icon lookup.
- **Fixed on the way:** buttons that were loading went blank grey, and every `CustomButton` ran an endless ticker
  (battery); the Admin pill faded to 35% for ever; result messages had white on green / amber below 4.5:1; the year chip
  on the club and district overviews was white on white; the welcome club list was cut by its button.
- **Checked:** 119 routes on the emulator with no overflow and no exception (one missing local image), sign-in, dialogs,
  pull to refresh and card morph filmed on a profile build, reduced motion, 360dp and 800dp widths; 84 app tests pass.
  Not checked: iOS, a real phone. Tablets: some bento rows leave an uneven edge.

## 2026-11-25: admin fixed layout and shared components (owner: different header on every page, buttons too round, no card design; not committed)

- **Why it drifted:** the admin came from the RIZones frontend, built page by page. 60 copies of `SectionCard`, 58 of `FieldLabel`,
  937 hand-written buttons, about 8 page headers.
- **One frame:** `RootShell` puts every signed-in page in the sidebar frame (`AppFrame`); Super Admin has a menu (`superAdminNav.ts`).
  `AppHeader` is deleted, its parts are in `TopBarAccount`.
- **Components:** about 360 headers on `PageHeader`; `SectionCard`, `FieldLabel`, `RadioPill`, `DetailRow`, `PublishStatusBadge`, `IconButton`,
  `NativeSelect` replace the copies; `Button` and `Badge` no longer wrap Astryx. Rules: `website/design.md` 8.9.
- **Corners:** 4 / 6 / 10px from `--r-*`; the public site keeps its own. KPI tiles are all alike (no azure lead tile).
- **Guard:** `src/lib/designParts.test.ts`. Source before the change: `_local/backups/admin-src-2026-11-25-pre-layout/`.
- **App icon and splash:** the ROW mark sits on `#F7F9FC` (it was `#1E1C20`, the blue disappeared). Android and iOS icons regenerated.
- **App tiles:** no roster wheel behind any tile or connection card (owner); it stays as the loading and pull-to-refresh mark.
- CMR v3 back button still saves the last tab before leaving. Tab bars are gone from add and edit forms.

## 2026-11-25: currencies, and simulated payments for district 5656 only (owner; not committed)

- **Fault:** the instance offered 13 currencies without INR, so rupees were read as the default and added up 1:1 as
  dollars (club 1: US$14,053,038 shown; correct is INR 14,341,315). District 5656, stored INR, showed as US Dollar.
- **Currencies:** `CountryCurrency` gives every district country its currency (checked against the system's region data,
  `CurrencyTests`); `Brand.Currencies` defaults to all of them (a `Brand:Locale:Currencies` setting still narrows it).
  `CurrencyHelper.Convert` never relabels a known code. Yen, won and the like print without decimals.
- **Rates:** live feed (open.er-api.com, 12 h); last live rates if it fails; dated `CurrencySeedRates` (25 Nov 2026) until
  the first answer after a start. The 1:1 fallback is gone.
- **Settings > Currency:** rate column and date, "Use country currency" (only districts still on the default, audited),
  paging. Editing a district without sending a currency keeps it; a new district takes its country's.
- **Charged in its own currency:** district dues and club dues (were charged in USD with the same number). Invoices, the
  monthly report (Word, PDF, previews) and project lists print each amount's own currency; page totals are one figure per
  currency, never mixed. Event links, wallet, website and subscriptions stay in the platform currency.
- **Website price:** set in USD; the pay pages also show the amount in the district's currency at the day's rate.
- **Simulator lock:** `Payments:SimulatedDistricts` (district numbers, comma separated). Outside Development an empty list
  means none. Checked when the order is made and again when it settles. Production still refuses the simulator.
- **Tests:** `api.Tests/CurrencyTests.cs`; `kb/tools/payments_district_lock_e2e.py` (Staging, list 5656).
- **Not done:** older (V1) project add/edit pages still label the cost box with the platform sign (the saved currency is right); a
  member statement over dues in two currencies prints one sign; the mobile app takes the currency list from the API.

## 2026-11-25: admin look and motion (owner: too plain, some AI slop, white too bright; not committed)

Rules: `website/design.md` 8.7. Presentation only: no API, data or permission change.

- **Surfaces:** white steps are softened by token (`globals.css`, `tailwind.config.ts` `v()`, `fellowshipTheme.tsx`);
  about 110 files used the hexes directly and now use the tokens. Public site (`.site-shell`), print and the CMR PDF
  (`.row-paper`, `cmrPdfFromPage.ts` onclone) stay white.
- **Navigation:** the full-screen loader on every click is gone (`NavigationLoader`); `NavigationProgress` and the
  unused `RouteLoadingIndicator` are deleted.
- **Shell:** one `ShellFrame` + `Sidebar` for DashboardShell, ClubAdminShell, DistrictAdminShell and GoalOversightShell
  (they were four hand-kept copies). Menus are grouped with icons (`nav.ts` `group`); items moved, none removed. V2 pages now also hide
  items whose instance feature is off, as the dashboards already did. Drawer closes with Escape.
- **Parts:** `KpiTile` lead tile + `CountUp`, `Glide` pill, `PillTabs` (replaces five hand-made strips), skeleton band.
- **Club overview:** figures first (4 per row); the sync / email / website strip and the Rotary.org card sit below them.
- **Fixed on the way:** table headers on navy rows had dark grey text (79 places plus inline-styled ones).
- **Owner's live check, same day:** picking a date (or anything in a popover) inside a dialog closed the dialog:
  `@radix-ui/react-dialog` 1.3.1 and popover / select / menu had separate copies of `react-dismissable-layer`. Dialog is
  pinned to 1.1.15, one copy now; do not bump one Radix package alone.
- Club website pricing form pre-filled 14999 / 10999 (rupees) and tax 18: empty now, a price must be entered.
- Plesk Tools menus and "Re-apply SSL" show only when Plesk is configured (`pleskConfigured` in club-websites settings).
- Club website reminder / activation / pay-link emails count a failed send as failed (they counted it as sent).

## 2026-11-23: admin UI fixes from the owner's live review (not committed)

- **Buttons:** 10px corners (`rounded-go-md`) instead of a pill; a trailing icon (dropdown chevron on Tools / Export)
  goes to Astryx's `endContent` instead of wrapping onto a second line (`ui/button.tsx`).
- **Badges:** a leading icon goes to Astryx's `icon` slot; it stacked above the text ("Year rule ON") (`ui/badge.tsx`).
  Test: `ui/button.test.ts`.
- **Settings:** the pinned quick links share the full row width (was a 6-column grid with 5 links).
- **Live QA pass (owner's request; log and recordings in `_local/qa/live-2026-11-23/`, tools `kb/tools/live_qa.py`,
  `live_flows.py`):**
  - Production schema was behind the API in more places than the hand scripts covered (dues columns from the 9-17 Nov
    port, `club_documents.IsPublicOnWebsite`, ...): new `kb/tools/schema_catchup.py` writes one guarded script from
    the local copy, `database/maintenance/2026-11-23-full-schema-catchup.sql` (adds missing tables, columns, indexes;
    never drops or changes). Rehearsed: a damaged copy came back identical, second run and full-copy run are no-ops.
    The 2026-11-19 RIZones script must NOT be run by hand any more (its bare ALTERs collide with today's catch-up).
  - Text in coloured containers (navy KPI tiles) was dark: Astryx's reset sets `:where(p)` to the primary colour.
    `app/layers.css` now makes `<p>` inherit in `tw-base` (same ink on the body).
  - Terminate member: the date and notes inputs were never saved ("ignored by backend: pending API" on screen);
    removed, the server stamps today. The placeholder edit page and its Edit column are gone (backlog: an API to
    edit a termination).
  - Admin site home: the RIZones "Sri Lanka Rotary Institute 2026" card is removed (its images 404'd on every older
    page).
- **Closed 2026-12-15 (one email balance, see the last section).** Was: with the Communication module on, a mass email is limited by the monthly allowance
  (edition per-member allowance) and email credits are not used (`ClubMassEmailService`, N5); credits added in
  Settings show in the header but do not raise the allowance.

## 2026-11-23: test-site sign-in fails with 500 (found; fix waits for the server)

- **Cause:** the API on the server has the 20 Nov competitor-gap release (commit 1cd7341a) but production never got its
  schema (production runs `Database__SkipInit=true`). Sign-in reads `member_mfa` after the password check:
  `Table 'row_production.member_mfa' doesn't exist` (server stdout log 21 Nov). Background jobs fail the same way
  (`custom_reports`, `grant_interim_reports`). A right password gives 500, a wrong one 401: the screen shows both as
  "Invalid credentials".
- **Fix (ready, not run):** `row/database/maintenance/2026-11-23-competitor-gap-schema-catchup.sql` (94 tables IF NOT
  EXISTS, 13 guarded columns, 2 guarded indexes, help centre rows, website 'pages' module; undo `-down.sql`). Dry-run
  twice on a copy of the local schema without those tables: both runs clean. Not run on production: from this PC the
  DB login `Mysql_admin_User` now resolves to `@43.243.212.184`, which has rights only on another database.
- **Rule:** every release that adds tables needs its production script before the API is uploaded.

## 2026-11-23: district website = the 7 designed themes on ROW data (not committed)

- **Source:** the themes from the owner and designer (Desktop folder "ROW District website", React 18 + Vite) are now
  `row/district-website` (still gitignored, like the old Next.js district site it replaces). Plan and checks:
  `docs/plans/2026-11-23-district-website-themes-wiring.md`.
- **Data (done):** `source/src/shared/live.ts` was a RIZones client (admin and mobile routes through a token proxy;
  member rosters, presidents' phones, birthdays). It now reads only ROW's anonymous `api/public/district/{id}/...`
  routes. The district comes from the site's host (`by-host`), or `?district=<id>` on localhost. Times shown in the
  visitor's zone. The token proxy, the saved RIZones District 3141 data, its photos and the theme previews are deleted;
  decorative photo slots use the district's own project photos.
- **API (done):** district project list takes `clubId` and returns beneficiaries, cost and hours; the public club list
  returns each club's member count. No member names leave the API.
- **Theme choice (done):** `district_websites.theme_key` (script `row/database/maintenance/2026-11-23-district-website-theme.sql`,
  rollback `-down.sql`, also in DatabaseInitializer and schema.sql); `GET/PUT api/districts/{id}/website-data/theme`
  (district Admin or SuperAdmin, allow-list of 7 keys); `by-host` returns `themeKey`; admin page
  My District Website > Website Theme; `row/district-website/index.html` sends visitors to the chosen theme.
- **Neutral content (done):** `shared/content.js` has page copy only (no 3141, Mumbai, India, rizones, people); money
  in the brand's currency and number locale (`R.fmt.money`), no lakh/crore or rupee icons.
- **Production, not done:** run the theme SQL script on `row_production` (needs the owner's OK); host the built
  folders on IIS with `/api`, `/uploads`, `/Documents` reaching the API (or set `<meta name="row-api">`).
- **Fonts self-hosted (done):** the themes no longer call Google Fonts or Fontshare. `shared/fonts/<theme>.css` +
  `shared/fonts/files/*.woff2` (latin, latin-ext; 932 KB; Google fonts under the OFL, Clash Display and Satoshi under
  the ITF Free Font License). Ether now really gets Satoshi (the original Fontshare URL only returned Clash Display).
  The 91-page sweep shows no request to any outside host. Page titles no longer say 3141.

## 2026-11-20: full test pass, two real bugs fixed (not committed)

- **Chat with an emoji failed (done, SQL to run on production):** 26 ROW tables (chat, comm templates, translations,
  tenant subscriptions, ...) were created without a charset and took the production database default `utf8mb3`, which
  cannot store emoji ("Incorrect string value" 500). `database/maintenance/2026-11-20-utf8mb4-tables.sql` converts them
  to `utf8mb4_unicode_ci` (the collation of the other 1,361 text columns) and sets the database default; rollback
  `...-down.sql`. Both tested on the local copy (84 columns back and forth).
- **AGs and elect officers refused every guarded write (done):** the scope guard lets an Assistant Governor (their
  clubs, current year) and an elect officer (PE/SE, DGE/DS/DT, the planned year) through, but the year guard added
  later (YWAR) counted only admin roles, offices and grants, so they got "You are not an admin of this club".
  `AdminYearService` now adds the AG's started years and the elect officer's planning year (after the rule-off
  widening: never All Years, never grantable); `PlanningAccess.ElectMayWriteAsync` marks the request so the year-less
  guards (calendar events) accept the planned-year write it already proved.
- **Design gate:** the RIZones-port pages used 136 raw hex colours; mapped to theme tokens, the CMR report designs
  A-D, the chat sender palette, the theme token file and the print window's HTML are allow-listed with a reason.
- **App sign-in screen:** "Email me a sign-in code instead" wrapped to two ragged lines on 360 dp phones; now a
  full-width outline button under an "or" divider, shorter footer note, tighter padding. `CustomButton` labels end
  with "…" instead of overflowing (long translations). Widget test `test/login_screen_layout_test.dart`.
- **Tests:** first pass 65/90 e2e; the other failures were the scripts (UTC sessions vs `NOW()`, real production
  data in the copy, API settings), fixed in the scripts. Notes: memory `e2e-on-prod-copy-gotchas`.

## 2026-11-20: OMS ROW-60 to ROW-69 (not committed)

- **ROW-61 (done):** `ui/button.tsx` icon-only branch now passes the `asChild` link's `href` to Astryx. Every
  `<Button size="icon" asChild><Link>` (208 places, incl. all Settings back arrows) rendered a dead `<button>`;
  reproduced on the test host.
  **2026-11-24 follow-up:** Settings > Payments and Dues > District Dues had no back arrow; added. Every Settings page's back
  control was clicked in a browser under the `/admin` base path.
- **ROW-63 (done):** `ui/button.tsx` looks inside a single Fragment child for the leading icon, so
  `{busy ? <Loader/> : <><Icon/>Text</>}` (~46 buttons) no longer stacks the icon above the text. Greetings "Save
  Settings": default size, no shadow, no paper-plane icon.
  **2026-11-24 follow-up:** the district Greetings page gets the same Save button as the club page; while saving both read
  "Saving…" (the button shrank to a near-blank box).
- **ROW-60 (done):** `DateField` passes the caller's width classes to its outer box; in flex rows (reminders, wallet
  filters, 22 places) the calendar button sat far right of the input.
  **2026-11-24 follow-up (app):** the Upcoming Events reminder date opened no calendar when the stored reminder was
  already past (start date before the first allowed date); it now starts on today.
- **ROW-62 (done):** Settings lists Email Credits (offline grants) while `modules.wallet` is off; Wallet hid it.
- **ROW-65 (data, wording done):** club subscription has no price yet (Settings › Subscriptions). The panel now
  says why Subscribe is greyed out and drops "per year" after "Price not set yet".
  **2026-11-24 follow-up:** after a checkout the panel shows "Payment received" / "did not go through" (the message was
  lost when the club id loaded after it) and re-reads the status. Buy, renew and decline run through in a browser.
- **ROW-66 (done):** role-assignment email joins the district from `member_roles.fk_district_id` first (District
  Admin rows have no club), labels it "District Admin", and fills details for Member rows; club names HTML-encoded.
  **2026-11-24 follow-up (the 20 Nov fix did not work):** Member rows store no club, so their details stayed empty, and the
  district Make Admin used a second copy of the table that printed "District  - ". Both now use
  `Services/RoleAssignmentTable.cs` (member's club from `club_members`; deleted roles left out). Tests:
  `api.Tests/RoleAssignmentTableTests.cs`.
- **ROW-67 (done):** district project add/edit get the club crop step (`useImageCropQueue`, 16:9, 1600 px); district
  project list has a View icon for everyone, opening `ProjectDetailModal` (new optional `districtId`).
  **2026-11-24 follow-up:** the old district dashboard's District Projects tile opens the v2 screens for district and super
  admins (it opened the v1 ones, which have no crop step or View icon; admins of several districts land there).
- **ROW-68 (done):** every project form already had 1000 / 500 except Club Service image captions (200, now 500 with a
  counter; column is varchar(500)).
  **2026-11-24 follow-up (app):** the club project description had no limit (the save failed over 1000); now 1000, like the
  district form.
- **ROW-69 (done):** district communication add/edit/view-all return to their own `?tab=` (GML landed on events).
  **2026-11-24 follow-up:** the way back also keeps the Rotary year picked in the selector.
- **ROW-93 (2026-11-24):** the shared dashboard top bar (`DashboardShell`) wraps under the title instead of covering it (about
  1024 px and narrower, or a laptop at 125% to 150% scaling). 23 Nov only fixed the avatars.
- **District growth cards (owner, 2026-11-24):** on District Admin > Overview the "Membership growth by club" figures and stage
  chips follow the club search. API: `ProspectsByStage` per club. `lib/growthTotals.ts` + test.
- **Settings vs RIZones:** 8 RIZones-only cards are removed on purpose (WhatsApp x2, RI Director, Directory Data
  Collection, Zonal Awards, Direct Beneficiaries Limit, Goal Setting Oversight Roles, India Donate); wording
  differences are the no-dash rule and ROW naming.

## 2026-11-19: Member directory export, competitor-gap plan (not committed)

- **Plan:** every gap from the ClubRunner/DACdb comparison is being built, area by area, on API + admin + app
  (`docs/superpowers/plans/2026-11-19-competitor-gaps.md`). Communication: email only.
- **Member directory export (done):** `GET api/clubs/{id}/members/export?format=xlsx|pdf` (`MemberDirectoryExportBuilder`).
  Club managers only (SuperAdmin, the club's Admin/AG, its district Admin; ordinary members get 403), same filters as
  the members list, each member's phone/email privacy flags kept, every download audit-logged (`EXPORT`,
  `club_members`). Admin: "Export to Excel" and "Printable directory" on the club members page. App: download menu on
  Club Members for club admins. Tests: 3 unit tests, `kb/tools/member_export_e2e.py` 10/10 on `row_prod_copy`.
- **Printable outputs (done):** `GET api/clubs/{id}/members/print?kind=labels|badges|tents&paper=a4|letter`
  (`MemberPrintBuilder`). Avery L7160/5160 mailing labels (home address, business as fallback; members without one are
  left out and counted in `X-Members-Without-Address`, exposed through CORS), L7418/5395 name badges, folded table tents
  (top half upside down). Text scales to fit each cell, so long addresses never spill the sheet. Same managers-only rule
  and audit log as the export. Admin: Print menu on the club members page; app: badges/labels/tents in the download
  menu, Letter in the US and Canada, A4 elsewhere. Tests: 5 unit tests, e2e 18/18.
- **Local dev:** MySQL data dir now `E:\websites\row\_local\rowdb\data`; `row_prod_copy` re-copied from production.
- **OMS ROW-56 (done):** project classification search results no longer carry an "Area" chip (every result is an
  Area of Focus since categories were removed); admin `ClassificationAssist` + app `projects_screen`. A 501 from
  `/api/project-classification/suggest` (no `Gemini:ApiKey`) now shows "AI suggestions are not set up" instead of
  the red "AI unavailable". AI works only once a Gemini key is in the server's `api\web.config`.
  **2026-11-24 follow-up (app):** `ApiClient` reported every 501/505+ as 500, so the app never reached its 501 check and
  still showed "AI unavailable". It now keeps the real status. Test: `mobile/test/core/network/server_status_test.dart`.
- **OMS ROW-57 (done):** the shared `ImageCropDialog` locks Save from the first click until the save ends. A second
  click while the crop was being drawn uploaded the same photo twice and also skipped the next queued photo.
  **2026-11-24 follow-up:** X, Esc or a click outside no longer close the crop dialog while a photo is saving (Cancel was
  already locked). Closing it then skipped the queue twice, so the next selected photo was lost without a message.
- **OMS ROW-58 (done):** project emails hide Project Cost / Direct Beneficiaries / Man Hours when empty (Public Image
  has no beneficiaries field; it showed "-"). Email header logo now comes from the API,
  `GET api/public/brand/email-logo.png` (embedded badge); `{portal}/brand/...` was a 404 because the admin app lives
  under `/admin`.
  **2026-11-24 follow-up:** membership dues emails had the same fault for a club's own logo (`{portal}/uploads/...`, a 404
  under `/admin`); they now use the API address too. Tests for both emails: `api.Tests/EmailBrandingTests.cs`.
- **OMS ROW-59 (done):** Attendance embedded in the club E-Governance tab sends Add/Edit back to that tab
  (`/club-admin-dashboard/e-governance?tab=attendance`), not the standalone listing whose Back led to the old
  `/clubs/{id}/dashboard`.
  **2026-11-24 follow-up:** the standalone Attendance listing's Back also goes to the E-Governance tab (it still opened the
  old dashboard), and the way back keeps the Rotary year picked in the selector.
- **OMS ROW-48:** re-checked, still no code change: add-member (`MemberService`) and make-admin (`RoleService`) both
  send email; delivery needs a valid Brevo key on the server.

## 2026-11-19: RIZones pull of 9-17 Nov ported (worktree `E:/row-lanes/rizones-1117`, branch `feat/rizones-pull-2026-11-17`, not committed)

Upstream `9658c18b..be034332`, merged file by file (`git merge-file`, base 9658c18b), 279 conflicts resolved by hand
toward ROW's rules. Skipped as agreed: Zonal Awards, the assistant's "club has not selected ROW as vendor" replies,
WhatsApp. Files of modules ROW removed (RI Director, directory data collection, PPH, project Category) stay out.
- **Dues (Club Dues + District Dues):** Super Admin email switch per dues (`NotifyEmail`; off = no reminders, receipts
  or notices by email; the payment OTP still goes, it is the only channel) and a currency per dues (`Currency`, an ISO
  code from the instance list shown with `Brand.Money`; NULL = instance default; new dues default to the district's
  currency). RIZones' ₹/$ "sign only" flag and `NotifyWhatsApp` are not taken. Dues drafts (browser, per member),
  offline-only dues skip the vendor split step, clearer save errors. Schema: `DatabaseInitializer.RizonesPull1117.cs`
  (+ hand-run `database/maintenance/2026-11-19-rizones-pull-1117.sql` and its `-down.sql`).
- **Wallet:** Super Admin deducts credits from one pack with a reason; per-pack credit/debit history (tally dialog).
- **Reports:** new CMR (Design A-D components, Design B PDF from the page, Word V2, goal panels); the CMR submission
  mail attaches the browser's Design B PDF when it fits. OCV Excel is a real .xlsx and has a Word V2; OCV hub header is
  one line; "Club Goals at a glance" scorecard. Excel downloads write figures as numbers (`ExcelFigure`, ROW currency
  symbols added). Download progress inside the button on the club report and goal panel.
- **Goals / Rotary.org:** RCC + District Goals Excel report (`api/rcc-goals/report/{district|club}`; access = Super
  Admin, the club's managers, whoever manages the district). A club can sync itself from Rotary.org (`fk_club_id` on the
  sync tables); the worker adds month-end auto-sync and the club report mail. `ZoneDays` is empty by default in ROW
  (RIZones' Indian zone days do not apply; every district uses `WeeklyDay`). Goal figures and source dates
  (`api/goal-setting-rotary/rotary-org-values|source-dates`) are now readable by the club's and district's managers,
  not only Super Admin (the new CMR panels need them). Still behind the `goal_setting_rotary` switch.
- **RCC & District Goals pages + goal module (owner 2026-11-20: "yes for all", "do not skip anything"; scope answer
  "Module, not roles")**: both pages (club and district, Super Admin only in the nav, behind `goal_setting_rotary`
  with the RCC report) on RIZones' goal-entry module: `GoalSettingPanelRotary` (per-category lock state, source
  dates, RAG popup), `GoalTargetSplitPanelRotary`, `lib/rccGoals.ts`, `GroupMessages` + `ChatUi`. API: per-category
  goal locks are back (forms carry `isLocked / lockedByName / lockedDate / canLock`, locked = read only, every save
  path refuses; `POST api/goal-setting/{clubs|districts}/{cat}/{lock|unlock}`; District Admin locks a club, Super
  Admin anything). This reverses the 2026-10-22 Goal Lock removal for this module. One-to-one and group goal messages
  (`api/goal-setting/direct/*`, `groups/*`; reverses the 2026-11-09 "group messages not built"). Goal Setting Roles
  are NOT back (no RI Director / Zone Co-ordinator / District Assistant screen, logins or dashboards), so
  `goal_role_assignments` stays empty and the live chats are: District group per category (DG + District Admins),
  Super Admin with each district (one chat per district). As upstream, a District Admin and the DG do not chat
  one-to-one. No "view as". Message times print in the viewer's zone. `rag-clubs` now open to the district's
  managers (was Super Admin only). Schema: `goal_locks` / `goal_role_*` were never dropped (2026-10-23 script not
  run); `EnsureGoalModuleSchemaAsync` + the 2026-11-19 maintenance SQL create them if missing, plus the three message
  tables. `go-*` design tokens added (mapped to the Fellowship palette, no pure white, no shadows); RIZones' emoji
  source markers replaced by text symbols (↻ ⇩ ✎ ∑).
- **Before go-live**: run `SELECT * FROM goal_locks WHERE IsLocked = 1` on production. Any current-year row becomes a
  real lock again (read only for that club / district and category).
- **Checked (goal module)**: `kb/tools/goal_module_e2e.py` 31/31 twice on `row_prod_copy` (lock by District Admin,
  refused for a club admin, locked save refused, unlock; Super Admin and DG chat both ways with unread dots; District
  group post and read, closed to a club admin; RAG clubs access; RCC report); `dotnet test` 108 pass, 4 skipped;
  admin `tsc` clean; both pages in a headless browser at 1440 and 375 with no script errors, failed API calls or
  sideways scroll, Messages dialog opens. Known: at 375 the shared header's "Back to Search" covers the end of the
  long "RCC & District Goals" title (shell header, all long titles).
- **ROW rules applied:** UTC everywhere (`DateTime.UtcNow`), ROW icons (no Lucide), no em dashes, no gradients or
  arbitrary shadows, `appLocale()` not en-IN, "ROW" not "RIZones" in user-facing text, test district 5656 hidden from
  the public governors list. The CMR design palettes keep their fixed hex colours (report artwork).
- **Checked:** API and RccGoalsFetcher build; `dotnet test row/api.Tests` 108 pass, 4 skipped; admin `tsc` clean;
  `kb/tools/rizones_pull_1117_e2e.py` 12/12 on `row_prod_copy` (email switch refuses a send, credit history and
  refusals, RCC reports .xlsx and closed to members, OCV .xlsx, CMR Word V2 .docx); headless browser on the dues
  forms/lists, wallet, CMR list/editor/preview, OCV hub, club report at 1440 and 375: no script errors, no sideways
  scroll. Admin lint: the new files add unescaped-quote warnings (lint is report-only in CI).

## 2026-11-18: Audit fixes, OMS ROW-54/55, app fixes, link previews, Madras Legacy removed (not committed)

- **Security:** club-website DOMPurify 3.4.18, axios, react-router 7, Vite 8 (production deps: 0 advisories); admin
  vitest 5, quill pinned 2.0.2 as a direct dependency (the XSS advisory is 2.0.3 only). Global `UploadContentFilter`:
  script/executable uploads refused everywhere, image/PDF/Office content must match the extension (HEIC renamed .jpg
  is refused). picomatch stays flagged (every version, build tools only).
- **Admin:** ROW-54 crop dialog Cancel/Save top right (shared `ImageCropDialog`); ROW-55 leftover second delete cell
  removed; `AgreeText` paragraphs are block spans (a `<p>` inside the dialog description broke hydration); 51 empty-cell
  placeholders that an earlier em-dash sweep turned into ", " are "–" again.
- **App:** Settings and Helpline open with push (Back returns home, it closed the app); text-field hints and validator
  messages translated; sign-in subtitle is the template `Sign in to {app}`; release builds HTTPS only (debug overlay
  keeps http to dev hosts); version 1.0.0+132202. Glossary `ui-labels-32.json` (applied to production).
- **Club website:** Terms/Privacy in every footer (`FooterLegal`, `VITE_TermsUrl`/`VITE_PrivacyUrl`), skeleton loaders
  (`shared/Skeleton.jsx`) on the theme kits, the shared older pages and Gold; Madras Legacy removed (it was built for one
  RIZones club and no ROW club is offered it); link previews for bots via `api/public/club-website/preview`.
- **Gate pages and contact email:** brand fonts (Figtree, Bricolage Grotesque) instead of Inter; glow orb removed.
- **Ops:** nightly DB backup script `deploy/backup/backup-row-db.ps1`; Brevo + `FrontendUrl` + `BackgroundJobs` set
  on the server by the owner. Audit false alarms recorded: admin `bg-white` is off-white and every shadow token is none.
- **Deferred:** admin token to an httpOnly cookie (owner asked to start; touches every admin request), club hosting
  catch-all, workers on the server, RIZones 9-17 Nov items.

## Club website replaced (2026-11-17, done)

- `row/club-website` is now the React + Vite app (13 themes) the owner sent on 17 Nov; the Next.js version is in git
  history. It is a static site that calls the ROW API from the browser (`api/public/*`, CORS-open). Owner decisions:
  replace the app, remove the RIZones club pages, keep contact details hidden.
- Removed: 13 pages of one RIZones club or dev-only (Madras club pages, Guindy Trust, Selaiyur, Manav Seva, a DGN
  page, Inner Wheel, Sister Clubs, Youth Partners, ProofDesign), the RC Madras pop-ups in the Madras Legacy layout,
  13 club photos, the RIZones `deploy/` (PHP) folder. Every RIZones URL, email and phone is now a setting
  (`AdminLoginUrl`, `RenewUrl`, `SupportEmail`, `SupportPhone`); blank support contacts are not shown.
- Madras Legacy is not given to any club (`MADRAS_CLUBS` empty: id 2037 is an unrelated ROW club). Handloom was
  released 2026-11-18 (`UNRELEASED_THEMES` empty; owner request) and gets a 12th `theme_master` row
  (`database/maintenance/2026-11-18-club-theme-handloom.sql`). The `theme_master` rows map 1:1 to theme keys.
  Support contact set 2026-11-18: support@rosteronwheels.com, two phones (`VITE_SupportPhone` takes a comma list).
- Security: `src/lib/http.js` sanitises every markup string from the API (DOMPurify) and blanks script URLs, because
  the themes render admin-typed text as HTML and project / event descriptions are not cleaned by the API.
- India assumptions removed: page title "Rotary India", en-IN digit grouping for non-INR clubs and USD figures.
- Visitor counter uses the API's `api/public/club-website/visits` (no PHP).
- API fix: public club endpoints asked for an old Rotary year with no year tables (e.g. 2008-09) returned 500; they
  now return empty (`IYearTableResolver.ResolveExistingByYearIdAsync`, used by the 5 public read controllers).
- Open: link previews (WhatsApp / Facebook) need a server-side meta endpoint; server `FrontendUrl` must end in
  `/admin` (pay, reset-password and invite links built from it point at the public site root and 404).

## Security and privacy

- **Audit fixes, 2026-11-17** (done; `/security`, `/backend`, `/frontend` audits). Uploaded `.svg` files are served
  with a sandbox CSP (`Program.cs` static files), so a scripted SVG runs nothing; payment-proof uploads (3 dues
  controllers) no longer accept `.svg`. Public pay, offline-payment and create-order are rate-limited
  (`payment-status`); public link, token and status reads use `member-search`. `CountriesController` is marked
  `[AllowAnonymous]` explicitly. Admin `npm audit fix` (5 high cleared), website `next` 16.4.6. Fire-and-forget work
  goes through `Services/BackgroundWork.cs`, which logs failures that were silently swallowed before (28 sites).
  CI runs `row/api.Tests`. Checked and clean: no SQL built from user input; the test passwords in git history match
  no production account (151 checked).
- **Move to UTC (user decision 2026-11-17; code ready, production data step not run; DO NOT DEPLOY the code
  without running the data step in the same window).** ROW's users are outside India (the countries of its UI
  languages), but production stored India time: the IIS server and the shared MySQL server (75 databases, so its global
  zone cannot change) run on IST. Code: every connection goes through `Services/RowDb.cs` (441 sites, linked into the
  workers), which runs each MySQL session in UTC, so NOW(), CURDATE() and column defaults are UTC; `DateTime.Now/Today`
  became `UtcNow` (532 sites); `ZoneTime.StoredUtc` no longer depends on the server zone, so the API sends times with
  "Z". Input: the admin sends its browser zone (`X-Time-Zone`), the app its UTC offset (`X-Time-Zone-Offset`), and
  `UtcDateTimeConverter.Read` stores a zone-less time ("2026-11-20T18:00") as that viewer's wall-clock in UTC
  (`Services/ViewerZone.cs`); midnight values are dates and never move. Output: strings the API builds use
  `ZoneTime.Iso` ("Z"), and times printed in emails, receipts, Excel and PDF use `ZoneTime.Print` (the brand zone,
  labelled "UTC" while the brand zone is UTC). Data: `database/maintenance/utc_migration.py` (dry run by default,
  `--apply`, password from `ROW_MIGRATION_DB_PASSWORD`) shifts every DATETIME value with a time of day by -5:30, keeps
  ON UPDATE columns from being stamped, drops and recreates the UPDATE triggers, and refuses a second run. Rehearsed
  2026-11-17 on a copy of `row_prod_copy`: 560,665 values moved by exactly 5:30, 0 other changes, 16/16 triggers
  identical, audit_log guard intact. Tests: `RowDbTests`, `ViewerZoneTests`. Closed the same day: the 3 SQL-formatted report times (AG events, awards clear status, goal comments) are formatted in C# in the viewer's zone; dates in forms and query strings go through `ViewerZoneDateTimeBinder` (same rule as JSON); the app sends its IANA zone (`X-Time-Zone`, from the OS through the `row/time_zone` channel in MainActivity.kt / AppDelegate.swift) with the offset as fallback; `database/maintenance/district_time_zones.py` fills empty district zones from where their clubs are (country, and state for US, Canada, Brazil, Australia, Mexico, Indonesia): applied to `row_prod_copy` (481 districts), production dry run 483/483 resolved, production apply waiting for the user's OK.
- **Year and club guards were never wired** (found 2026-11-12 by `kb/tools/security_guards_e2e.py`). 30 controllers
  from the RIZones pull take `AdminYearGuard guard` but did not assign `_guard = guard;`, so every guarded write
  (attendance, sub groups, payment links, board, documents, dues and more) failed with a 500 for every caller.
  Nothing leaked: the crash came before any write. Fixed in all 30. `RotaryApi.csproj` now treats CS0649 (a field
  never assigned) as a build error, and the unused `DuesSheetRow` class it found was deleted.
- **Records reached by id belong to the URL's club or district** (Phase 1b, 2026-10-23). `[OwnedBy]`
  (`Services/OwnedByAttribute.cs`, queries in `Services/Owns.cs`) answers 404 unless the record in the route belongs
  to the club, district or parent record in the same route: 79 actions in 16 controllers (club advertisements,
  contact details, social links, monthly reports, documents, OCV documents, past presidents, sub groups, TRF
  contributions, weblinks, announcements, newsletters, upcoming events, board of directors; district events,
  announcements, newsletters, documents, weblinks, sub groups, website sub-menus, committee groups and sub-groups
  with their members, club member detail; payment link registrations and designations). Records in year-wise tables
  are checked inside the action: district project and event update and move, club project photo add, delete and
  set primary.
- **Sub group members** must be members of the club (club sub groups) or of the district's clubs (district sub
  groups); create and update answer 400 otherwise. Former members stay valid when a sub group is edited.
- **Event payment link writes** (18 actions) follow the read rule: SuperAdmin, or a manager of the link's club or
  district. Create and update also check the club and district sent in the body.
- **Club and district credit wallets no longer mix.** The wallet queries matched
  `fk_club_id = id OR (fk_club_id = 0 AND fk_district_id = id)`, so club 5 could spend district 5's credits. Each
  method now takes `isDistrict` and matches one wallet; the 7 district callers pass it.
- **Designation master** (board of directors designations) is SuperAdmin only (`[SuperAdminOnly]`). OCV document
  types and TRF funds already were (inline `roleName` check).
- **District governor read**: the District Admin header's DG chip read a SuperAdmin-only list and got 403 on every
  page. Those who manage a district may now read its own governor (`GET api/district-governors?districtId=`).
- **Generic errors**: club and district mass email actions return exception text only for validation errors;
  Rotary.org terminated-members and duplicate-check replies no longer include `detail`. The rest (2026-10-26):
  112 `catch (Exception ex)` blocks in 26 controllers that replied with `ex.Message` now catch only
  `InvalidOperationException` / `ArgumentException` (the services' validation messages); anything else reaches the
  global handler, which logs it and answers a generic 500. Catches with side effects (rollback, Plesk action log,
  email log) keep running and reply with fixed text or rethrow; Rotary.org failures log a warning and answer
  "Rotary.org API error." (502); Excel import errors say "Failed to read the Excel file." without the parser text;
  `detail = ex.InnerException?.Message` is gone. The global handler also maps the services'
  `KeyNotFoundException` to 404 and `UnauthorizedAccessException` to 403. Duplicate club / zone names and the
  monthly report "not found" now throw `InvalidOperationException` (were plain `Exception`). Payment gateway
  errors stay plain `Exception` so the gateway's reply body never reaches the caller.
- **Temporary passwords and OTPs**: AG and club leadership temporary passwords end in 10 random hex characters from
  `RandomNumberGenerator` (were 4 digits from `System.Random`); payment and KYC OTPs use `RandomNumberGenerator`.
- E2E: `kb/tools/security_guards_e2e.py` section 4 (cross-club and cross-district reads and writes, sub group
  members, wallets, payment links, designation master, year-wise tables).
- **Club / district writes are role-checked** (done 2026-10-19). `ScopeWriteGuardMiddleware` refuses (403) any
  write under `api/clubs/{id}` or `api/districts/{id}` unless the caller manages that club/district (SuperAdmin,
  RIDirector, the club's Admin / ClubModerator / AG, a district Admin with all-clubs access, the district's Admin,
  the zone's ZonalCoordinator), and limits RI Director, master-data and mass-email-media writes to their roles.
  Roles come from `member_roles` on every write. E2E: `kb/tools/scope_write_guard_e2e.py`. Endpoints that take the
  club/district id in the body or query were reviewed on 2026-10-21 (73 found): all but two check permission
  themselves or are payment routes (Wave 2). The two holes are closed: `api/district-modules/{id}/...` (district
  citation settings, no check at all) is now a district scope of this guard, and a club / district admin can
  edit only members of a club they manage (`PUT api/members/{id}` allowed any member anywhere).
  E2E: `kb/tools/member_scope_e2e.py`. Not reviewed: who may READ what (GET endpoints).
- **No default SuperAdmin password** (done 2026-10-21). The initializer used to give the bootstrap SuperAdmin
  (`Brand:SuperAdminEmail`) the password `Admin@123` whenever it had no active login. It now reads
  `Bootstrap__SuperAdminPassword` from the environment (12+ characters, marked temporary); unset, it logs a
  warning and creates no login.
- **Web sign-in is rate-limited and proxy-aware** (done 2026-10-21). `api/auth/login`, `forgot-password` and
  `reset-password` had no limit; they now use the `auth` policy (10 a minute per client IP). `UseForwardedHeaders`
  runs first, so the limiter and audit log see the real client: list the proxy networks in
  `ForwardedHeaders__KnownNetworks__0=<CIDR>` (loopback is trusted by default).
- **Module switches** (done 2026-10-21, from the user's module sheet, PENDING-WORK §11a). `Services/FeatureGate.cs`
  lists 11 skipped modules (code kept, API answers 404, admin hides them) and 6 flagged ones (off until a SuperAdmin
  turns them on in Settings > Features; table `platform_features`, no row = off). The admin hides every link to an
  off module and shows "Not available" on its pages (`components/FeatureGate.tsx`); tab-based pages (district and
  club e-governance) drop the tab. So skipped modules leave no stuck data: with moderation skipped no project waits
  for approval, district goal locks read as unlocked, and the direct-beneficiary limit reads as unset. Category
  masters stay readable (project forms use them); only editing is closed. E2E: `kb/tools/feature_gate_e2e.py`.
  Mobile app (2026-10-21): `core/features/feature_controller.dart` reads the same switches; the router sends an off
  module's screens to "Not available" (the app routes use the admin paths) and the home role tiles, club and
  district dashboard tiles, club e-governance tiles, settings tiles and AG reports drop them.
- **District website** (done 2026-10-21). `row/district-website` was a copy of the club site; it is now a district
  site modelled on the user's example (a live RIZones district site, viewed in the browser only): Home (banners,
  Four-Way Test, district snapshot, RI President and Governor, this month's events, newsletters, sponsors), About,
  District Committee, Club Finder with each club's board, Projects by avenue with project pages, Newsletters
  (governor / club), custom menu pages. Data comes from new anonymous, read-only routes under
  `api/public/district/{id}/...` that return public fields only. The example site instead forwards admin API calls
  through a proxy (member records, committee contacts) and makes one events call per club; neither was copied.
  No member list and no cookie banner (no third-party content). E2E: `kb/tools/district_site_e2e.py`.
- **Admin rich text is sanitized on public sites** (done 2026-10-21). About pages, custom menu pages and
  President / Governor descriptions were rendered as raw HTML on the club website, so any club admin could run
  script for visitors. The public API now cleans them (`Services/PublicHtml.cs`, HtmlSanitizer 9.2). MailKit and
  MimeKit were raised to 4.18.1 (known advisory); `dotnet list package --vulnerable` is clean.
- **Swagger only in Development** (or `Swagger:Enabled=true`), and unhandled errors return a generic message
  outside Development (done 2026-10-19).
- **Mobile sign-in is email + password for every member** (done 2026-10-19). RIZones members signed in to the
  app with a mobile-number OTP and only admins had passwords. New `POST api/mobile/auth/login` (same session,
  guards and device record as verify-otp, via the shared `IssueSessionAsync`; generic "Invalid email or password.";
  lockout 5 / 15 min as the web) and `POST api/mobile/auth/forgot-password` (any member; same reset link as the
  web, which now creates the member's first password). Both are rate-limited per IP (`auth` policy, 10 a minute).
  E2E: `kb/tools/mobile_password_login_e2e.py`. The OTP endpoints remain but the app no longer uses them.
- **Members API needs sign-in** (done 2026-10-21). In RIZones `api/members` had no `[Authorize]`: anyone could
  list members, read and overwrite push tokens and upload files. Anonymous calls now get 401.
- Blood group and family details: done behind flags `member.bloodGroup` /
  `member.familyDetails` in the members service (both on by default via
  configuration; ROW defaults them off). Revisit with counsel.
- Mobile "force re-login" never fires (tokens carry no `iat`), as in RIZones.
- **PPH camps store health data** (blood pressure, blood sugar, BMI) of
  non-members, keyed by mobile number, readable by any signed-in user of the
  club or district. Under HIPAA / GDPR / PIPEDA this needs consent records,
  access limits and retention rules, or the feature turned off for ROW.
- Blood group and spouse details are also hidden from the AG reports and the
  district committee group list when the member flags are off.

## Providers

- Email: Brevo (works for ROW; needs ROW sender domain and key).
- Mobile OTP: done - channels follow `Brand.providers.otpPolicy`
  (email + WhatsApp via Meta Cloud API, Twilio SMS fallback) instead of
  RIZones' India SMS / email-elsewhere rule.
- Push notifications (Firebase Cloud Messaging) are not wired: RIZones' Firebase
  project was excluded. Where RIZones sends a push (e.g. project approved), ROW
  skips it until a ROW Firebase project is configured.
- Payments (Cashfree, Razorpay) and WhatsApp (Interakt) still to be ported;
  ROW needs Stripe/PayPal and Meta instead (master plan WS6).

## Data and time

- Stored time is UTC with "Z" on output (RIZones: IST, no offset). Date-only
  values kept in DATETIME columns need DATE_FORMAT on read (done for member
  birthdays/anniversaries and joined date).
- **Meeting and volunteer slot times round-trip in the club's zone** (2026-10-28, module sheet pass). Forms send
  the club's wall-clock; `ZoneTime.ClubInputToStoredAsync` stores it (UTC on a UTC server). Edit forms now load
  `eventLocal` (attendance detail) and `startsLocal` / `endsLocal` (volunteer slots), written by
  `ZoneTime.StoredToInput`, so a load and save no longer moves the time (admin attendance edit, v1 and v2; app
  attendance edit; admin volunteer sheet). Volunteer slot times are now stored like meeting times, so the
  `starts_at > NOW()` checks are right on a UTC server; the reminder worker compares with UTC and prints the club's
  wall-clock in its emails, and the in-app volunteer reminder builds its time text in the club's zone. The UTC
  branch is reviewed, not run: this dev machine is on IST, so check it once on the UTC staging server.
- **OCV pages no longer need the club monthly report switch** (2026-10-28). The 6 OCV pages (v1 and v2: visit,
  report, live documents) took their year list from `/monthly-reports/years`, which answers 404 while
  `club_monthly_report` is off, so OCV on alone showed "not available". They now use `getTrfYears` like the TRF
  pages: monthly-report years when that module is on, every rotary year otherwise.
- Country defaults: RIZones assumed India (id 1); ROW leaves them empty.
- Zones 4-8 programmes (zonal awards, citation) ported but off by flag; seed
  content removed.

## Ported with gaps

- Schema drift: some columns the API uses exist only in the RIZones production
  database (never created in code). They are added by
  `database/schema-drift.sql` (run by `npm run db:schema`); add more there as
  they turn up. The area of focus / category / sub-category content is also
  production-only and has to be entered by ROW.
- Event T-shirt sizes / food preferences (`api/event-masters`) come with the
  event payment links port.
- Rotary.org live endpoints (club/district dashboards: award status, My Rotary
  refresh) return the RIZones failure shapes (502 / "Failed" job) until the
  Rotary.org client and sync module are ported.
- Currency conversion (`CurrencyRateService`) falls back to a rate of 1 when
  open.er-api.com is unreachable, so mixed-currency totals are summed unconverted.
- Zonal awards auto-scoring keys questions by their sort order and projects by
  RIZones taxonomy ids (area of focus 59, category 129...). ROW's own question
  set and taxonomy need that mapping redone before the zonal awards are used.
- The citation (district awards) and zonal awards modules are ported but are
  Zones 4-8 programmes; recalculation only runs with `modules.citation` on.
- PPH attendee history matches on the last 10 digits of a mobile number (an
  Indian number); international numbers need E.164 matching.

## Behaviour quirks kept from RIZones

- AG / district dashboard amounts named `...Inr` are USD totals (the RIZones
  INR rate constant is 1). Rename to `...Usd` / neutral names when the web is
  wired.
- AG dashboard joins `district_citation_category.pk_category_id`, which does not
  exist; RIZones swallows the error, so per-category citation points are 0.
- District mass emails are stored with `fk_club_id = 0`, so sending them checks
  and deducts email credits on club 0 (always "Insufficient email credits");
  editing a district "All members" email rebuilds recipients from club 0.
  Should use the district credit pool (`deductDistrictWithHistory`).
- The District Admin assignment email's role table never shows the district
  (it reads `fk_district_id` that the query does not select).
- Mass email sender is `Brevo:MassEmailSenderEmail` (RIZones hard-coded its
  own domain); it must be a Brevo-verified sender.
- The district committee sub-group "add as non-member" insert omitted its
  sort order in RIZones (the insert failed); ROW passes the next sort order.
- Password reset token lives 480 minutes; the email says 30.
- **TRF fund settings always 403**: `api/clubs/:clubId/trf/settings/funds` (create/update/delete) checks a `roleName` claim that no token carries, so no one can manage funds through the API (ported as-is from RIZones). Fix: use the `roles` claim (SuperAdmin).
- **CMR submission email suppression**: RIZones skips the submission email whenever the DB host is not localhost. ROW suppresses only when `APP_ENVIRONMENT=Development`, because an IIS production server may use a separate MySQL host.
- **CMR documents**: Word uses `docx`, PDF uses `pdfmake` (Times standard font instead of Georgia). Project cost is shown in the brand currency (RIZones printed ₹). Photos that are not JPEG/PNG (e.g. WebP) are converted with sharp for the PDF and skipped in Word, as in RIZones.
- **Club admin assignment email verification**: before sending, RIZones probes the recipient's mail server over SMTP port 25 (EmailVerifier). Outbound port 25 is commonly blocked on cloud/IIS hosts, so the probe usually ends "inconclusive" (sent anyway, warning logged). Consider dropping the probe and relying on Brevo bounce webhooks.
- **Club website hosting = Plesk (Windows/IIS)**: ported as-is (`PleskSettings:*`). If the ROW IIS servers are not managed by Plesk, provisioning needs an IIS-native provider (appcmd / Microsoft.Web.Administration) behind the same PleskService surface; until configured, activation logs "PleskSkippedNotConfigured" and just marks the site Active.
- **Club website pricing / gateway endpoints** (`pricing/*`, `default-pricing*`, `pricing/route-account`, `pricing/send-reminders`) are NOT ported yet: RIZones built them on Razorpay Route accounts and Indian GST. They come with the ROW payments work (Stripe/PayPal, tax %). Pay-link tokens are ported (`Payments:PayLinkKey`, else the JWT secret).
- **Project count rule 5** (only Zones 4–8, minus three exempt districts in RIZones) is configuration: `ProjectCount:ZoneNames` / `ProjectCount:ExemptDistrictNumbers` (empty = all active zones count).
- Club-website emails: RIZones signed them "Rotary Zones 4–8 Admin Team", listed its staff phones, named Razorpay and priced in ₹ incl. GST; ROW uses the brand name, `Brand.support` contacts, brand currency and "incl. applicable taxes". The activation email CC (a vendor mailbox in RIZones) is `Brand.support.internalCc`.

## Reports (ported 2026-10-09)

- **Daily statistics report** (`api/daily-stats-report/*`, 06:00 email): RIZones scoped every count to its Zones 4–8 and three exempt districts and mailed two staff addresses. ROW uses `Brand:Scope:Zones` / `Brand:Scope:ExemptDistricts` (empty = all zones / none), recipients only from `DailyStatsReport:Recipients` (first = To, rest = CC; none = nothing sent), runs only with `DailyStatsReport:Enabled=true`, at `DailyStatsReport:Hour` in the brand time zone (RIZones: IST).
- **Blood group / family columns** in the SuperAdmin reports hub, club report and district report follow `member.bloodGroup` / `member.familyDetails` (as the AG reports): off = blood group null, blood-group call list and family list empty, `members-full-details` one row per member.
- **Rotaract clubs** are excluded from district reports (RIZones `ClubScopeSql`, added upstream 2026-10-09; `src/services/club-scope.helper.ts`).
- **Club officers from RI** (`district-report/club-officers-ri`) calls Rotary.org live; without `RotaryOrgApi:Username/Password` every club comes back with empty officer columns.
- **Not ported**: `ClubProfileReport` (API-key integration feed for a RIZones partner; PORTING.md §4). `DistrictPerformanceReport` waits for the Goal Setting port (it reads `GoalSettingService`); its RIZones version hard-codes live/test recipients, test districts and a one-off preview date, all of which become configuration.
- Report "Generated"/file-name timestamps use the brand time zone; project links use `FrontendUrl` (else the brand admin origin).

## Goal Setting (ported 2026-10-10)

- **Split pilot**: RIZones hard-coded the target-split pilot to its own club and district ids. ROW reads `GoalSetting:SplitPilot:Enabled` (default true = everyone), `GoalSetting:SplitPilot:ClubIds` / `DistrictIds`. `admin/src/utils/goalSplitPilot.ts` still carries the RIZones ids — fix in the web phase.
- **Excel imports** (Foundation MCR, membership "Comparison to 1 July" / gender / Rotaract / Interact files) are read with exceljs instead of ClosedXML. Rotary.org exports that exceljs cannot open fail with "Failed to read the Excel file: …" — needs a run against real export files.
- **Membership import cut-over** `2026-07-01` is kept as in RIZones.
- Import success messages named RIZones; ROW uses the brand product name.
- **Errors**: every action answers `InvalidOperationException` with 400 `{ message }`; a few RIZones mobile actions only caught `UnauthorizedAccessException`, so the same failure was a 500 there.
- File-name timestamps use the brand time zone (RIZones: server local time); message "now" values are UTC.
- Not ported: dead C# `BuildMultiCategoryExcel` and `BuildRevokeNotifyInfoAsync` (no callers).

## District Performance Report (ported 2026-10-10)

- RIZones hard-coded everything about this report; ROW reads it from settings:
  - schedule on/off `DistrictPerformanceReport:Enabled` (default **off**; RIZones: on), `:Mode` Test/Live (default Test; RIZones: Live), hour `Brand:Scope:DistrictReportSendHour` (7) in the brand time zone (RIZones: IST), live days `Brand:Scope:DistrictReportDaysOfMonth` (1, 16);
  - test recipients `:TestRecipients` (first = To, rest = CC), live CC `:LiveCc`, sample districts `:TestDistricts` (else `Brand:Scope:TestDistrictNumber`), one-off rehearsal `:PreviewDate` (yyyy-MM-dd). RIZones had staff addresses, two sample districts and a 2026-10-06 rehearsal date in code. With no test recipients, "Send test email" answers 400.
  - zones / exempt districts from `Brand:Scope:Zones` / `ExemptDistricts` (empty = all zones / none); excluded clubs = the COG club (`Brand:Scope:CogClubId`), Rotaract clubs, and name patterns in `:ExcludedClubNames` (RIZones excluded clubs named like its own partner programme).
- Money is printed `<currency> 1,234` for every currency (RIZones printed `₹` for INR); numbers use the brand culture instead of en-IN lakh grouping. Districts with no currency fall back to the brand default (RIZones: INR).
- The email footnote names the brand portal (RIZones named its zones), as does the Goal Setting intro line.
- Scheduled-send suppression follows the CMR rule (remote DB **and** `APP_ENVIRONMENT=Development`).
- Run-log `RunDate` and "already ran today" use the brand-time-zone date (RIZones: MySQL `CURDATE()` on an IST server).
- "Goals - Clubs": only the "Club Goal Setting is coming soon" sheet is ported (RIZones' live setting); the per-category split of the clubs workbook comes back with club goals.
- Excel: ClosedXML `CopyTo` / `AdjustToContents` are approximated with exceljs (`copyWorksheet`, width by text length).

## RI Director group (ported 2026-10-10)

- `api/ri-director/*` keeps RIZones' access rule: any signed-in user (no role check). Flag for review.
- Upcoming-event and newsletter images, documents and announcement images use the shared readable-name upload helper (same naming as RIZones). Credit proof files use the shared GUID helper (hyphenated GUID; RIZones used the 32-hex form).
- Credit validity ("today BETWEEN FromDate AND ToDate") uses the brand-time-zone date (RIZones: server date).
- Report "Generated" stamps and file names use the brand time zone.
- **Website training**: times are wall clock in the brand time zone (RIZones: IST), and emails print the zone name instead of "(IST)". The booker confirmation CC is `Training:BookerCc` (RIZones hard-coded a vendor mailbox). Zoom meetings use `Zoom:Timezone`, default the brand zone. The unused C# `Training:Slots` setting is not ported.
- District Governor / International President photo file names use the brand-time-zone clock.

## Mobile group (ported 2026-10-10)

- The mobile dashboard twins share their routes with the web controllers through base classes; only the not-found message and the Rotary.org-only routes differ, as in RIZones.
- **Calendar**: family birthdays/anniversaries and the spouse name follow `member.familyDetails` (off in ROW → empty lists / null), like the other family data. Month defaults use the brand time zone.
- **App versions**: a new version with no URL got RIZones' own App Store link; ROW uses `MobileApp:DefaultUpdateUrl` (else null).
- **Notification feed**: the 30/90-day windows are counted in UTC (RIZones: server IST clock).
- **App screens for the new modules** (Phase 3, 2026-10-26). Drawer section "Me", each item shown only while its
  module switch is on: Volunteering (sign up / cancel a slot), My meeting duties, Invite a guest (shares the member's
  invite link per club), Chat (direct chats in the member's clubs; REST polled every 5 s while a chat is open; long
  press reports a message), My Foundation designations, Next year (planning roles, launchpad, team and club elects,
  read-only). Settings > Communication: email and push consent, the email language (read-only until the app language
  switch), the personal calendar feed link (copy, share, make a new one). Club e-governance tiles Targets and Grants
  (status, read-only); district quick links Goal Messages and Targets. Prospects show and edit the pipeline stage and
  notes. The feed labels highlight, celebration, meeting, meeting duty, volunteer, grant, invite and follow-up items;
  volunteer and meeting-duty items open their screens. Later the same day: group chats (name + members of one club),
  club Speakers (add, edit, remove; photos on the web) and grant applications (new in an open cycle, edit with expense
  lines, the club's next steps such as submit or submit the report, comments, history; income lines, partners,
  qualified members and files stay on the web). Drawer items open on top of home so their screens have a back arrow;
  the calendar feed offers "Create my calendar link" (a member has no link until one is made).
  Not built: per-tenant logo and colours (the API has no tenant branding; branding is per instance).
  Check: `kb/tools/app_contract_e2e.py` (every endpoint these screens call answers with the fields they read).
- **Accessibility, public sites** (Phase 4, 2026-10-26): `kb/tools/a11y_check.py` (axe-core, WCAG 2.1 AA) on 9 club and
  7 district pages: district 0 problems; club had gold accent text on white (contrast 1.9:1), grey 400 text and an
  unlabelled date field. Fixed: `brand-accent-ink` (the accent mixed 60% with black, about 5:1) for accent text on
  light backgrounds in the default classic-blue theme and the shared sections, grey 500, an aria-label; now 0. The
  other 7 club themes were not checked.
- **Non-functional checks** (Phase 4, build spec 5, 2026-10-26). Email queue: mass email recipients were inserted one
  row per statement (50,000 took 92 s on a local database, before any network time), now 1,000 rows per INSERT in one
  transaction (0.7 s for 50,000). Console: page load p95 on the admin production build 1.0-1.1 s for Club Admin,
  District Admin and AG over 319 pages each (local machine, largest local district 1,871 members; the spec's 5,000
  member test through the CDN needs the real environment). App: `test/accessibility_test.dart` runs Flutter's tap
  target, label and contrast guidelines on new screens (pass); cold start under 3 s needs a phone (profile builds
  do not run on the emulator).
- **App language switch** (Phase 3b, N13, 2026-10-26). Settings > Language (30 languages, each under its own name).
  `lib/core/i18n/text.dart` is a drop-in `Text` (same arguments, `const` too); every screen imports it in place of
  Flutter's (`hide Text`, 241 files, import lines only). `LiveTranslator` sends missing strings in batches to the
  admin's `POST /api/i18n/translate` with the member's token (same provider, cache and limits as the web; the address
  is the brand's `adminOrigin`, else the `ADMIN_BASE_URL` build setting) and keeps a cache per language on the device.
  Only text written in the app's code is translated (`lib/core/i18n/ui_strings.g.dart`, made by
  `tool/gen_ui_strings.py`; run it after changing UI text), so names, club names and what members write stay as
  entered. Not translated: text built at run time ("93 Members"), `Tab(text:)`, field labels and hints, tooltips.
  Production needs a real provider key on the admin (DeepL or LibreTranslate): MyMemory's free quality is weak
  ("Club Finder" came back as golf clubs).

## Admin tools and OCV group (ported 2026-10-10)

- **Blood group / family data** follow the brand flags, as elsewhere: Find Rotarian, Global Member Search, the duplicate-member popup (`pair`) and the Live Documents member export return `bloodGroup` null while `member.bloodGroup` is off; the duplicate popup returns empty family lists while `member.familyDetails` is off. The merge **snapshot** still stores everything, so a revert restores the record exactly.
- **WhatsApp log**: `POST backfill` is not ported (it imported RIZones' old provider log files from a server path). The Excel column "Interakt Msg Id" is "Provider Msg Id".
- **SuperAdmin approval OTP** goes by ROW's SMS provider to `SuperAdminApproval:OtpMobile` (E.164) and by email to `:OtpEmail`, the same config keys as RIZones (whose SMS went through its Indian gateway). Welcome / revoked emails are branded.
- **Directory data collection**: contact-person passwords use the same PBKDF2-SHA256 format (`salt:hash`, 100k iterations), so stored RIZones hashes still verify. The public form link is built from `PublicFrontend:BaseUrl`, else `FrontendUrl`, else the brand admin origin (RIZones fell back to its own domain). The reminder WhatsApp uses the template `district_directory_form_incomplete_final` (8 body values) in the brand's default language; it must be approved in ROW's Meta account before reminders go out by WhatsApp.
- **Project classification** keeps the Gemini suggestion (`Gemini:ApiKey`, `Gemini:Model`; 501 when no key), as in RIZones.
- **OCV report**:
  - The Excel subtitle names the brand portal (RIZones named its zones). The Word "Amount" prints `<currency> 1,234.50` in the brand currency (RIZones printed ₹).
  - "Generated" stamps and file names use the brand time zone.
  - PDFs and Office files are not drawn inline in the Word report. They get the labelled entry and download link that RIZones used when rendering failed. See STATUS §8.
- **Public Live Documents** (`api/public/ocv-live-documents`) is on the open-CORS path list, matching RIZones' `[EnableCors("PublicOpen")]`.
- Quirks kept on purpose:
  - OCV document delete does not check that the document belongs to the club in the URL.
  - The upload limit is 20 MB while the message says 10MB.
  - OCV settings check the `roleName` claim.
  - In Live Documents export, `community_service` returns projects from every module, and the hyphenated keys (`vocational-service`, …) match no `module_master.ModuleKey`, so those exports come back empty.
  - Member-duplicate and WebSso support tables are created on first use (`CREATE TABLE IF NOT EXISTS`), as in RIZones.

## Public site group (ported 2026-10-10)

- **Currency**:
  - A project with no stored currency reads as the brand default (RIZones: INR).
  - Club impact and public project-stats totals are converted per stored currency into the district / brand default. RIZones used fixed INR/USD/NPR/LKR buckets; ROW makes one bucket per brand currency.
  - `valueInr` and `totalCost` keep their field names for the client, but hold the brand default currency.
- **Dates**: the public feeds' `yyyy-MM-ddTHH:mm:ss` values keep ROW's UTC "Z" marker. "Today" for the club calendar is the brand time zone (RIZones: server IST).
- **Share links and directory form**:
  - The share-link fallback page, the directory form link and the website-directory parent domain use config / brand values (`PublicFrontend:BaseUrl`, `FrontendUrl`, `Brand:Domains`). RIZones fell back to its own domains.
  - The share card is drawn as SVG + sharp (RIZones: QuestPDF). It has the same layout and colours, and the fonts come from the server's font stack.
- **Directory form**:
  - OTP channels follow `Brand.providers.otpPolicy` (email / WhatsApp, SMS as fallback). RIZones sent SMS in India and email elsewhere. `otpChannel` in the masked step is the first policy channel the member can receive.
  - The admin-contact token key is `AdminProxyToken:SigningKey`, else the JWT secret. RIZones also had a constant dev fallback, which ROW drops.
  - An address with no country takes the member's own country. RIZones used country id 1 (India).
  - A new spouse row always includes `Name` (as ""), so a form without a spouse-name field no longer fails the NOT NULL insert (RIZones bug).
  - The admin-login lockout is per API process, in memory, as in RIZones.
- **Public CORS (any origin)** now also covers `api/public/ocv-live-documents` and `api/public/projects/{id}/share*`, matching RIZones' `[EnableCors("PublicOpen")]`.
- **Not ported (Payments)**: PublicClubWebsite (website purchase by pay link) and ClubWebsitePublic `renew-link`.
- Quirks kept on purpose:
  - The public project page's officers match designations named exactly "President" / "Secretary".
  - District default menus never seed the newsletter sub-menus, because no default menu links to "newsletter".
  - ClubWebsiteTheme is open to any signed-in user.

## Rotary.org group (ported 2026-10-10)

- **Credentials**: Rotary.org access comes from `RotaryOrgApi:*`, as in RIZones. ROW needs its own account (STATUS §8). Without it, calls answer with Rotary.org's error, and the daily /clubs cache refresh does not start (RIZones always ran it).
- **Scope**:
  - The cache refresh runs at 08:00 in the brand time zone (RIZones: India time).
  - Exempt districts come from `Brand:Scope:ExemptDistricts`, and the placeholder zone from `RotaryOrgSync:PlaceholderZoneName` (default "Zone 0"). RIZones hard-coded both.
  - The summary's country breakdown lists `Brand:Scope:Countries` plus "Other Zones" (RIZones: India / Nepal / Sri Lanka).
  - The COG club is `Brand:Scope:CogClubId`.
- **Data from Rotary.org**:
  - States are stored as Rotary.org sends them. RIZones expanded Indian state codes; that India-only map is not ported.
  - New clubs take the brand time zone (RIZones: Asia/Kolkata).
  - A cached club with no country is stored with none (RIZones assumed India).
  - A new member address takes the member's own country (RIZones: country id 1).
  - Youth age uses the brand-time-zone date.
- **Club Rotary.org credentials** are encrypted with AES-256-GCM (`Credentials:EncryptionKey`, else the JWT secret). ASP.NET DataProtection's format cannot be read outside .NET, so credentials saved under RIZones read as "not set", which is the same answer RIZones gave for undecryptable values.
- **Project-sync token** uses the pay-link key (`Payments:PayLinkKey`, else the JWT secret; RIZones: `Razorpay:PayLinkKey`). There is no constant fallback key.
- **Member match**: the `rizonesCount` field is renamed `localCount` (ROW carries no RIZones names). The web port must use the new name.
- **Upstream drift picked up**: the district live terminated fetch now skips Rotaract clubs, as current RIZones does.
- **Not ported**:
  - `api/RotaryThirdParty/get_member_details_For_Sagar_Sangama`, an anonymous partner feed of members' contacts for three RIZones districts.
  - The member-sweep worker program. The launch endpoints still start whatever `RotaryOrgSync:WorkerExePath` points at; with nothing configured they answer 500 "Worker executable is not configured", as in RIZones.

## Testing against the .NET API (2026-10-10)

Both APIs ran side by side on the same scratch database (fixture data, the .NET start-up migrations applied to both), and every route was called on both and the answers compared. The fixes below make ROW answer as ASP.NET does; they are not behaviour changes.

- **Model binding, as ASP.NET does it**:
  - A missing non-nullable string / list query parameter answers 400 "The X field is required." (16 handlers, `requireQuery`).
  - `[FromBody]` actions (the 368 listed in `src/auth/body-params.ts`, generated from the .NET controllers) answer 415 to a body that is not JSON, and 400 "A non-empty request body is required." plus "The {parameter} field is required." to an empty one; nullable bodies accept an empty request.
  - A `[FromBody] List<T>` given a non-array answers 400 "The JSON value could not be converted to …" (`requireArrayBody`).
  - Actions with an `IFormFile` parameter only accept `multipart/form-data` (415 otherwise, before authorisation, as the route constraint does). Uploads the .NET action read from `Request.Form` are marked `@ReadsRequestForm()` and accept any type.
  - A required `IFormFile` that is missing answers 400 "The file field is required." (`requireFile`, 42 upload handlers).
  - Malformed JSON is not matched: ASP.NET quotes the parser's byte position, which Node's parser does not give.
- **Errors**: a MySQL error is reported as `"type": "MySqlException"`; a PPH date that does not parse as `FormatException`.
- **Client IP**: IPv4-mapped addresses lose their `::ffff:` prefix (audit log, login, public directory, Rotary.org sync), as ASP.NET reports them.
- **DTO values from the database**: Dapper's conversions are followed: a DATETIME read into a string property is formatted with the general date pattern ("G"), a boolean read into a string is "True"/"False", and a NULL column leaves the property's initializer (`= ""`) in place.
- **Request defaults**: a TRF contribution without a date is saved with DateTime.MinValue (0001-01-01), as the non-nullable C# property binds; RIZones then fails on the foreign key, not on a NULL date.
- **Mobile dashboards**: the two mobile dashboard controllers declared no constructor and got no services injected (every call failed); fixed.
- **PPH readings**: Name and Mobile number are required, with the [Required] message, as in the DTO.
- **District admin dashboard**: per-club citation rows carry `totalPoints` and skip Rotaract clubs, as current RIZones does.
- **Seed and schema**: the module marketplace URL seeded RIZones' site (now empty), and `club_master.Timezone` defaulted to Asia/Kolkata (now UTC).
- **Quirk kept**: the v1 upcoming-events `years` endpoint queries `upcoming_events.fk_year_id`, which does not exist, so it fails in both (the V2 controller is the working one).
- **Expected differences** that remain: anything carrying the brand (names, logos, links, time zone, currency), the ROW-only endpoints, the daily statistics and District Performance Report test sends (ROW has no built-in recipients, so they stop at "no recipients configured" where RIZones tried to send), and Payments (not ported).

## Background services (2026-10-10)

- **`BackgroundJobs:Enabled`** (default true) now stops the hosted loops, as in RIZones: credit expiry, citation auto-points, zonal awards, scheduled emails, club leadership emails, website reminders, the Rotary-year rollover loop, the Rotary.org cache refresh and the push workers.
- **Rotary-year rollover**: every 6 hours the calendar's Rotary year is added if missing and flagged current. Its first pass runs on every start-up (it stands in for the .NET start-up migration that did the same). "Today" is the brand time zone (RIZones: the server's IST clock).
- **Credit expiry**, **zonal awards auto-calculation** (still behind `ZonalAwards:AutoCalcEnabled`): ported as-is.
- **Club website reminders and auto-expiry**: ported, but without the one-click renewal link until Payments is ported (there is no `/pay` page yet). The email then asks the club to contact the admin team; the WhatsApp reminder, whose template carries the link, is not sent. The template name comes from `WhatsApp:ClubWebsiteReminderTemplate` (RIZones: `Interakt:ClubWebsiteReminderTemplate`).
- **Push notifications**: the Firebase Admin SDK is replaced by the FCM HTTP v1 API (the same per-token sends), signed with the service account. The account file is `Firebase:ServiceAccountAbsolutePath`, else `Firebase:ServiceAccountPath` (default `App_Data/firebase-admin.json`). Without it, due items wait, as in RIZones. The push-log clean-up runs at 04:00 brand time.
- **Scheduled emails**: ported as-is. The email shell shows the brand's logo (`look.logoDarkUrl`, else `look.logoUrl`) and product name (RIZones: its own logo and domain).
- **Not ported**: the scheduled **WhatsApp** sender (see STATUS, open decision 12), the website provisioning service and the two payment reconcilers (Payments).

## Upstream sync (2026-10-10, reference cb3e678)

- **Photo uploads**: every uploaded JPEG / PNG / WEBP is re-saved at most 2560 px, JPEG quality 88 (transparent logos keep their format and are re-saved only when shrunk), as RIZones' global upload filter does. ROW uses sharp instead of SkiaSharp, so the bytes differ slightly (same size and dimensions in testing). BMP uploads are kept as sent (sharp cannot read BMP; RIZones re-encoded them).
- Rotaract clubs hidden, `eff_parent` project grouping, the negative-points check on the club citation form, `route-maintenance` and the mobile foundation goals endpoints: ported as-is (see STATUS 6a).

## Session 3 (2026-10-12)

- **Privacy (ROW-only, `privacy.enabled`):** new `api/privacy/*` and `PUT api/members/me/language` (see STATUS 6b). Not in RIZones.
  - Erasure anonymises instead of deleting where the schema forbids hard deletes (`trg_prevent_hard_delete_*` on member, address, family, club rows): personal columns blanked, row soft-deleted. Rows that record events (payments, attendance, projects) stay, pointing at "Erased member".
  - Export links are signed (HMAC with `Privacy:LinkKey`, else the JWT secret) and expire after 7 days, because the admin opens them with a plain link. Files are kept under `Privacy:ExportRoot` (default `App_Data/privacy-exports`), outside the web root.
  - Tombstone hash = SHA-256(`Brand:Privacy:TombstoneSalt`, else the JWT secret, + Rotary id). The worker must get the same salt from the same environment variables.
  - Announcements, events, newsletters and other broadcast content by email and push go only to members who accepted the current policy (once `Brand:Legal:PolicyVersion` is set). One-time codes and receipts are not affected.
  - The policy pages carry RIZones' Indian texts (DPDPA); ROW needs counsel's texts (Q6). The `/cookies` page lists the storage keys the admin really uses.
- **Rotary-year rollover** also creates the current year's `rotary_projects_*` / `rotary_project_photos_*` tables (RIZones created them on the first save or by a one-off script, so a new database could not list projects).
- **`sync_exception_log.inserted`** (written by the sweep worker, read by the sync-exceptions screen) added to `schema-drift.sql`; RIZones never created it in code.
- **Rotary.org summary key** `rotaryIndia` is `local` (no client read it; same name as in the .NET edition).

## 2026-10-19 — WhatsApp and SMS removed (ROW is in-app + email only)
- API: WhatsApp/SMS services, controllers, log/info endpoints, Twilio/Meta config and the mobile OTP endpoints (incl. the TestAccount OTP path) are gone. WhatsApp credit grants (offline + RI Director), WhatsApp wallet top-ups and pay links, and WhatsApp directory reminders are refused (400). Email recipient estimate moved to `GET /api/recipient-info/{club|district}/{id}`.
- Workers: GreetingsWorker sends email and push only.
- Admin: every WhatsApp toggle, reminder button, log page, credit card, report and badge removed; `/settings/email-whatsapp-credits` renamed `/settings/email-credits`; `WhatsAppRecipientBadge` replaced by email-only `RecipientBadge`.
- Mobile: WhatsApp compose toggles, reminder actions, wallet type, contact buttons (wa.me), social-link type and icon asset removed.
- Kept on purpose: DB columns named after WhatsApp (no destructive migration).
- Test: `python kb/tools/no_whatsapp_e2e.py`.

## 2026-10-21: Tenant lifecycle and editions (Wave 1 Task 5, build spec items 1 and 5)

- Tables `edition_catalogue` (district, club, club_basic, rotaract, zone), `edition_modules` (edition_code,
  module_key), `tenant_subscriptions` (one row per district with `fk_club_id = 0`, plus one per club). In
  `DatabaseInitializer` and `database/schema-drift.sql`; additive only.
- `TenantsController` (SuperAdmin): `GET/PUT api/editions[/{code}]`, `GET api/tenants`, `GET/PUT api/tenants/{districtId}`,
  `POST api/tenants/{districtId}/apply-edition`; `GET api/tenants/{districtId}/state` for any signed-in user.
  Writes also need role 3 in `member_roles` (ScopeWriteGuard RoleOnly list). Every change is audited.
- Saving a district subscription provisions every club (`club_basic`, `rotaract` for `ClubType = 'Rotaract Club'`);
  a club that already has a row keeps its edition.
- Applying editions only flips `district_modules` / `club_modules.IsEnabled`; rows are never deleted.
- `PlanningWriteGuardMiddleware`: while a district is `planning`, writes on routes with `{yearId}` plus `{clubId}` or
  `{districtId}` return 409 for the current year; other years pass. Not covered: endpoints that take the year in the
  body or query.
- Admin: Settings > Tenants (subscription form, apply edition, club editions) and Settings > Editions (module checklist).
- Not built yet: changing a single club's edition (e.g. upgrade to `club`), invoices and billing (Wave 2).
- e2e: `kb/tools/tenant_lifecycle_e2e.py` (20 checks; restores demo module switches and state afterwards).
- Browser check (2026-10-21): Tenants save failed when a date was empty (`""` cannot bind to `DateTime?`); the
  page now sends `null`. Editions and Tenants pages render and save.

## 2026-10-21: String catalogue (Wave 1 Task 6, build spec item 3)

- Table `i18n_strings` (namespace, msg_key, locale, text, reviewed, updated_by, updated_at; unique per
  locale + namespace + key). In `DatabaseInitializer` and `database/schema-drift.sql`.
- `I18nController`: `GET api/i18n/{locale}` (public; ETag + `Cache-Control: no-cache`, so clients revalidate and get
  304). A `max-age` is not used because the global `UseResponseCaching()` would then serve stale text after an edit.
  `PUT` / `DELETE api/i18n/{locale}/{namespace}/{key}` are SuperAdmin only (also role 3 in ScopeWriteGuard), audited.
  Empty text is refused: removing the override is how a string goes back to English.
- Admin: `src/i18n/messages.ts` `applyOverrides` + `fetchOverrides` (3 s timeout, bundled messages if the API is
  down). Order: bundled English + `en` overrides, under bundled locale + locale overrides. Machine-translated locales
  apply their overrides after LiveTranslate. Settings > Translations editor (language, area, missing / not reviewed
  filter, search, save, reviewed, "Use English").
- Not done: the app (ARB) side, listed for the app i18n step. Most admin screens are not extracted to the catalogue
  yet (about 100 keys in 4 namespaces), so the editor covers only extracted strings.
- Tests: `src/i18n/messages.test.ts` (3, RED then GREEN); `kb/tools/i18n_catalogue_e2e.py` (11).

## 2026-10-19: Fellowship design port (admin + mobile)

Plan: `docs/superpowers/plans/2026-10-19-fellowship-design-port.md`. The admin portal and the app now follow the
marketing website's design (`row/website/design.md`) under the FRONTEND-RULES gate:
- Typefaces: Bricolage Grotesque (display) and Figtree (body) replace Inter (admin) and Google Fonts calls (app,
  now bundled TTFs with their OFL licence).
- Colours: Fellowship tokens (cream, ink, azure, marigold for accents only); no pure white surfaces, gradients or
  default drop shadows; separation by 1px line borders. Semantic red / green / amber kept.
- Icons: Lucide replaced by Phosphor through one module (`row/admin/src/components/icons.ts`); the app keeps
  Material Icons.
- App: palette, gold and font pickers removed (old preferences cleared at start-up); `AppColors` is one fixed
  Fellowship palette; `PillButton` and `ToneCard` widgets added.
- All dashboard sidebars look the same (light, ROW logo); "Foundation" renamed "Projects / Events".
- Gate: `node row/admin/scripts/check-design.mjs` (all counts 0 is required).

## 2026-10-23: Skipped modules removed, 10 new spec modules, security fixes

Removed completely (user decision 2026-10-22, TRACKER section 2): Club Moderator Dashboard and project approval
(the approval columns too, and Club Moderator Assignment), RI Director dashboards and reports (with Settings > RI
Director Management, the RI scope traces in shared content tables, and the all-zones Performance Report: user
decision), Zonal Dashboard, Zonal Awards, goal lock/unlock (club, district, zone, bulk), Goal Setting Roles (goal
imports moved to `/settings/goal-imports`, every SuperAdmin gets Goal Overview), direct beneficiary limit and
approvals, PPH camps, project Category / Sub-category (user: projects use Area of Focus only), the roles
ClubModerator (5), ZonalCoordinator (4) and RIDirector (7), WhatsApp and SMS leftovers. Code, admin, app, workers,
schema, seeds and route seeds are clean (84 trace patterns, 0 hits). `SystemSettingsController` went too: no caller
was left and it returned any setting to any signed-in user.

- Existing databases keep the old tables, columns, procedures and rows until
  `row/database/maintenance/2026-10-23-drop-removed-modules.sql` runs: only with the user's go-ahead, after the new
  code is deployed and a backup is taken. Tested on a throwaway copy of `row_prod_copy`.
- API contract changes: the AG club picker sends `excludeMemberId`; removed endpoints answer a plain 404.

New spec modules (TRACKER section 5), API + admin + public sites, each behind a FeatureGate flag that is OFF until a
SuperAdmin switches it on in Settings > Features; app screens later (their endpoints exist):
`membership_fields` (N1 Foundation designations, duplicate check naming the member, district committee documents),
`engagement` (N9 milestones, PHF highlights, spotlight cards), `grants` (N2), `volunteers` (N4 volunteers and
speakers), `contacts_growth` (N3 contacts, prospect stages, public join form, invite prompts, growth target),
`target_dashboard` (N10, no lock flow), `meetings` (N8 pasted links, iCal feed, reminders, compliance),
`communication` (N5 templates per language, sender domains, Brevo webhook, consent, unsubscribe, allowances, member
language, Governor note), `website_languages` (N6 multilingual sites, Rotaract template, RI themes), `chat` (N11 API,
SignalR hub, web moderation). Plans and open points: `docs/superpowers/plans/2026-10-23-*.md`. e2e in `kb/tools`.

Security fixes: the website price-change OTP is no longer returned in the API response outside Development
(`ClubWebsitesController`); the Gemini API key moved from the URL to the `x-goog-api-key` header.

## 2026-10-23 (part 2): security and read review, time zones, planning mode, escalation, rebranding

Security and access (Phase 1):
- Calendars: `GET /api/mobile/club-calendar/{id}` and `/district-calendar/{id}` use the read guard's rule (members and
  managers of that club or district, SuperAdmin); they were open to any signed-in user.
- Mass email: ids from another club or district answer 404; recipient sub groups and members must belong to the club or
  district (400 otherwise); lists, details and recipients are for managers only; district edits keep their recipients.
- Admin `/api/i18n/translate`: signed-in admins (token checked by the new `GET /api/auth/session`) get higher limits;
  visitors get per-IP limits and a fixed daily budget of new characters. Email addresses are masked in every log line
  (`Services/LogMask.cs`); `email_log` rows are unchanged.
- Read review of every GET route outside `/api/clubs/{id}` and `/api/districts/{id}`: 758 routes reviewed, 77 fixed
  (notes: `docs/superpowers/plans/2026-10-24-read-review-a-l.md` and `-m-z.md`). `ScopeWriteGuardMiddleware
  .ReadAllowedAsync` is shared (optional managers-only mode).
- Guards: a member registers only their own push device token; module master writes are SuperAdmin-only; club id 0
  no longer passes club writes for district Admin rows.
- Admin crawl findings F1-F6 fixed in shared code (no calls to switched-off modules, no club id 1 default, AG pages for
  AGs, session drops). The older e2e scripts take `<api> <port> <db>` and sign JWTs (no demo logins).

New (Phase 2), each switched off until a SuperAdmin turns it on unless noted:
- Time zones (N12, platform behaviour): `district_master.Timezone` (IANA, edited on the district pages next to the
  currency); `Services/ZoneTime.cs` gives each district's local now/today; greetings, District Performance Report, invite
  prompts, milestones, meeting reminders and iCal, volunteer reminders and the target dashboard use the district's
  zone. The GreetingsWorker Task Scheduler job now runs hourly: re-import its XML on the server. App dates follow the
  device locale.
- Planning mode (N7, flag `planning_mode`): a SuperAdmin starts planning for a district; elect roles (DGE, district
  secretary and treasurer elect, PE and SE per club) edit only the year being planned; DGE invitations by email;
  `/planning` workspace and launchpad; cut-over (1 July by default, runnable earlier) makes next year current and
  queues the RI steps in an outbound table (stubbed); edition auto-provisioning of Club Basic and Rotaract; trials.
- Escalation ladder (#32, flag `escalation`): missed targets or meeting rules alert the president, then the AG, then
  the DG after district-set delays; every alert logged. Target celebration (#35, flag `celebration`): once per target,
  feed message, DG note and a spotlight card for approval. Per-district Foundation giving link in greetings and
  milestones. Draft DPA page linked from tenant onboarding and the footer (legal review required).
- Rebranding from `row/website`: favicon and icons, email and document palette, money labels follow the brand or
  district currency (no INR / "Rs." in labels), India copy removed from the about page and sync badges, app launcher
  icon and splash. Payment screens and legal pages keep India text until Stripe and legal review.

## 2026-10-28: Build spec completion (plan `docs/superpowers/plans/2026-10-28-build-spec-completion.md`)

- **S1 (in the main tree, tested):** an Assistant Governor can read the credit balance of a club assigned to them
  (`district_ag`), read-only; other clubs stay 403 (`kb/tools/ag_credit_balance_e2e.py`). Meeting times typed in the
  forms are the club's wall-clock; when stored times are UTC (`ZoneTime.StoredUtc`) they are converted on save
  (`ZoneTime.ClubInputToStoredAsync`). Not run on a UTC server yet.
- **S2:** cookie consent banner on the district website (same as the club site: essential only / allow all, footer
  "Cookie settings" link, `ConsentGate` for future embeds). It was dropped in the 21 Oct rebuild. Browser-checked.
- **S3, year switcher (3.16): no code needed.** Checked 2026-10-28 page by page: the club, district and AG dashboards
  carry a topbar year picker (`?yearId=`) that their pages read; 95 year-scoped admin pages read it or have their own
  year select. The 40 without one are add/edit forms, pages with the year in the route, token / payment pages and the
  year master. App: 49 year-scoped screens have a year bar; the 18 without are forms and detail screens that take the
  year from their parent. The OMS note "found in 2 places" counted only the picker components.
- **S4, event times in the viewer's zone (3.3):** `GET /api/time-zone?clubId=|districtId=` (signed in) returns the
  IANA zone events are in (a club uses its district's). The app and public club calendars carry `timeZone`. Shown as
  the event zone's time with its abbreviation, plus "(… your time)" when the viewer's zone differs at that moment:
  admin `fmt.eventDateTime` (`lib/format.ts`, `hooks/useEventZone.ts`) on the attendance list and detail and the club
  upcoming events list; app `DateFormatter.eventDateTime` (package `timezone`, already a transitive dependency) on
  attendance, upcoming events and calendar event detail; club site `components/EventTime.tsx` on the calendar themes.
  Lists that show only a date are unchanged. e2e `kb/tools/event_time_zone_e2e.py`.
- **S5, messages in the member's language (3.3, 3.16; plan `docs/superpowers/plans/2026-10-28-s5-message-language.md`):**
  ASP.NET Core localization with our own `IStringLocalizerFactory` (`Services/Localization/`): the English text with
  `{0}` placeholders is the key, translations are machine-made into `server_strings` by
  `StringTranslationBackgroundService` and held in memory (`ServerStrings`). `MessageCulture.Use(language)` sets
  `CurrentUICulture` (text) and `CurrentCulture` (dates, numbers) per recipient; call it in the method that writes
  the text, since a culture set inside an awaited method is undone on return. Only the English wording with
  placeholders reaches the provider, never names, links, tokens or passwords; a translation that loses or adds a
  placeholder is refused and the English is sent. Provider `Translation:Provider` = `none` (default, nothing sent,
  all English) | `libretranslate` | `deepl` | `mymemory`, with `Translation:ApiUrl` / `Translation:ApiKey` from env.
  A text seen for the first time is stored as a `language = ''` row and translated into every language in use
  (tenant languages and members' own), so a new language catches up on all known texts.
  Language: the member's `PrimaryLanguage`, else their club's (club, district, platform). English counts as "not
  chosen" because the column defaults to 'English' (`shortcut:` in `MessageCulture`).
  Covered: `EmailService`'s member emails (credentials, password reset and changed, welcome, role assignment, now one
  shared copy instead of two, role removed, club admin assignment, AG assigned and removed, now shared instead of
  inline twice, website reminder and activation), planning invites, the CMR not-submitted reminder, renewal and
  dunning mails, the onboarding nudge, milestone emails, the in-app feed's fixed titles, the CMR submission email
  and its PDF (club language; it now uses the scoped attachment send with type "Monthly Report"), the club citation
  export, push titles (tenant language: one multicast per club or district), and the GreetingsWorker digest and
  personal pushes (it reads `server_strings`; the API translates). Translated senders pass the email-log type from
  their English subject.
  Left in English on purpose: Super Admin and operations emails and reports (daily stats, sync and auto-points
  reports, award-config notices, email log, Rotary.org exports), the payment modules on hold (dues, event payment
  links, Razorpay, Cashfree, credits, the website pay link and its branch of the reminder), import templates (Goal
  Setting) and the Word documents. Added after the first commit: training appointment emails (booker and club
  admins in the club's language; the internal team copy stays English), the feed's and highlight list's
  congratulation sentences (`EngagementService.Label` / `Sentence`), the club analytics export (club or district
  language; the all-clubs Super Admin export stays English), and the share and spotlight cards (club language; the
  public card's cache key now includes the language). Texts are translated only inside a `MessageCulture.Use`
  scope, so code without one stays English whatever the server OS culture is.
  shortcut: the district performance report stays English. Its rendering compares header text (`PctHeader`, "#")
  to style cells, so translate it at the three render points (email HTML, two Excel layouts) and not in the model.
  e2e `kb/tools/message_language_e2e.py` (fake Brevo and fake LibreTranslate; 9/9), schema in
  `DatabaseInitializer.SpecCompletion.cs`, `schema-drift.sql`, undone by the build-spec down script.
- **S6, speakers in the bulletin (3.13):** a club newsletter email lists the speakers booked for the next 30 days
  (date, name, topic; never contact details) while the volunteers module is on
  (`EmailScheduledSendBackgroundService.UpcomingSpeakersAsync`). e2e `kb/tools/bulletin_speakers_e2e.py` (fake Brevo,
  API with `BackgroundJobs__Enabled=true`).
- **S7, automatic anonymisation (3.14):** Settings > Tenants has "Anonymise terminated members after (months)"
  (`tenant_subscriptions.anonymise_after_months`, district row; empty or 0 = off). The daily privacy retention job
  (`PrivacyService.AnonymiseTerminatedAsync`) erases, through the normal registry erasure that keeps attendance and
  payment totals, members with no active membership whose every membership ended, with a termination date, longer
  ago than its district's rule; logged as a system erasure request. Super Admin can run the pass now:
  `POST /api/privacy/retention/run`. Schema: `DatabaseInitializer.SpecCompletion.cs`, `schema-drift.sql`; undo:
  `database/maintenance/2026-10-28-build-spec-completion-down.sql`. e2e `kb/tools/anonymise_retention_e2e.py`.
- **S8, RI fields (3.12):** Settings > Designations sets each designation's RI officer title (one of the six;
  `designation_master.ri_title`, the six PlanningService mapped by name start mapped, and the cut-over now reads the
  stored title). Settings > RI codes (new, Super Admin) keeps RI member types (Active and Honorary to start), join
  reasons and termination reasons (`ri_codes`); enter RI's own codes, none are guessed. Each membership stores
  `ri_member_type`, `join_reason_code` (member edit page opened from a club) and `termination_reason_code` (picked
  in the removal dialog, web and app). Sending them to RI waits for Rotary.org access. e2e `kb/tools/ri_fields_e2e.py`;
  `planning_mode` still passes.
- **S9, tax labels per country (3.14): deferred to the payments work.** They only have a use on receipts, invoices
  and statements of the payment modules, which are on hold for the Stripe rebuild.
- **S10, district target setting (B.29):** `district_target_proposals`; the district's managers propose a target
  per club, Rotary year and metric (membership growth, meetings, dues collection, service projects, Foundation
  giving) on District Admin > Targets; the club's managers accept or counter (value and note) on Club Admin >
  Targets and in the app's Targets screen; both see the status, a new proposal asks the club again. No locking
  (module sheet). Behind the target_dashboard switch (`/api/{districts|clubs}/{id}/targets/proposals`). e2e
  `kb/tools/district_targets_e2e.py`.
- **S11, trial lock-out and renewal reminders (3.5):** when every district a member belongs to (active memberships
  and district admin roles) is on a trial that has ended, sign-in is refused (web and app, 401 with the reason)
  and signed-in requests answer 403 `trial_expired` (`TrialLock`, `TrialLockMiddleware`, 2-minute cache cleared when
  Super Admin extends or converts the trial). Super Admins are never locked; data is kept. Renewal reminders
  (`TenantRenewalService`, daily with background jobs, or `POST /api/tenants/renewals/run`): the district's admins
  get a notice 60 days before term end (renews / ends, from the new "Renews automatically" setting) and reminders
  7, 14 and 30 days after an unrenewed term end; a new term end starts over. Email only; no charge until Stripe;
  no in-app banner yet (the app shows the API's message on each screen). e2e `kb/tools/trial_renewal_e2e.py`.
- **S12, DGE booth sign-up and onboarding kit (3.1, 3.2):** public page `/public/booth` (planning mode on): a
  governor-elect picks the district, plan and member band (`booth_signups`, rate limited; nothing is set up yet).
  Settings > Booth sign-ups: "Mark paid and set up" is the payment stub until Stripe; it creates the district tenant
  in planning with Club Basic (or Rotaract) for every club and starts planning with the governor-elect matched by
  email, who is emailed the launchpad (otherwise the note says to start planning by hand). PE / SE invitations stay
  on the launchpad. The district's planning page has an onboarding kit per club: a printable page with the steps
  to authorise ROW in My Rotary and the Showcase extension link (`Brand:Onboarding:RiAuthorisationSteps`,
  `Brand:Onboarding:ShowcaseExtensionUrl`; RI's own form cannot be pre-filled without Rotary.org access) and an
  email of it to the club's current president and secretary. Roster snapshot import stays blocked (needs a real My
  Rotary export). e2e `kb/tools/booth_onboarding_e2e.py`.
- **S14, Rotary Showcase extension (3.12):** `row/showcase-extension` (Chrome, Manifest V3, ROW-branded popup): sign
  in to ROW, pick a club and a service project, and fill the Rotary Showcase add-project form in the current tab;
  the user checks and submits on Showcase. Projects come from the new `GET /api/clubs/{clubId}/showcase/projects`
  (the club's and district's managers; no website needed). The Showcase form's field selectors are a best guess
  in `mapping.js` and must be checked with a Showcase account before the store listing; see its README. Tests:
  `node --test row/showcase-extension/mapping.test.mjs`, e2e `kb/tools/showcase_projects_e2e.py`.

## 2026-11-04: Simulated payments behind a gateway seam; India defaults removed

Owner's ask: build and test every payment module with a simulated gateway now, add Stripe later without touching the
modules. The 2026-10-26 gate "payments after the Stripe meeting" is lifted for this part only.

- **Seam:** `api/Services/Payments/PaymentCheckoutService.cs`: `IPaymentGateway` (one hosted page), `PaymentCheckoutService`
  (picks the gateway from `Payments:Provider`, stores sessions), `PaymentSettlementService` (marks the record paid).
- **Flows on the seam:** wallet top-up, club website purchase, district (club) dues, membership dues, event payment
  links. Web pay pages, dashboards and the app all go through it. Each flow's existing paid logic is reused and stays idempotent.
- **Simulator:** `/pay/simulated/{token}` (admin) with Pay, Simulate a decline, Cancel; API `api/public/payments/checkout/{token}`.
- **Set-up modules without a gateway:** Cashfree vendor accounts and Razorpay Route accounts save locally when simulated;
  settlement reports get `SIMULATED` rows, only for sessions the simulator took.
- **Payment accounts:** `/api/payments/accounts` and `/coverage` built (the `/payment-accounts` pages were 404).
- **Safety:** provider unset = old code paths unchanged. Simulated is refused in Production unless
  `Payments__AllowSimulatedInProduction=true`. Amounts always come from the server; return URLs are local paths only;
  a paid session cannot change; sessions expire after 1 hour.
- **To add Stripe:** implement `IPaymentGateway` with a Checkout Session (Flow, FlowRef, token in metadata), register it in
  `Program.cs`, set `Payments__Provider=stripe`, add a signed webhook that closes the session and calls
  `PaymentSettlementService.SettleAsync`, add credentials to `payment_accounts`. No module changes.
- **Not simulated or still to do:** wallet and website prices still add the 18% tax from `Razorpay:GstPercent` (tax labels are
  planned with Stripe); vendor forms still ask for IFSC and PAN; Razorpay settlement sync has no simulated rows; platform fee
  modes, proration, late fees, invoices, donations and subscriptions are not built; old Razorpay and Cashfree code remains until Stripe replaces it.
- **Fixed:** event thank-you page read `orderId` while the return URL sends `order_id`.
- **India defaults:** API models and DTOs default Country to empty; `club_master.Country` default is NULL.
- **Database:** `database/maintenance/2026-11-04-payment-checkout.sql` and `2026-11-04-club-country-default.sql` (each with a
  `-down` script), applied to `row_prod_copy` and `row_production` on 2026-11-04.
- **Checks:** `kb/tools/payments_simulated_e2e.py` all pass; browser run of an event payment to its thank-you page; dotnet
  build 0 errors; admin tsc 0, vitest 131/131; app analyze 0 errors, tests 61/61. A real phone run of the app flow is not done.

## 2026-11-04: Localization service

One translation service in the API for web, app and server texts (`api/Services/Localization/LocalizationService.cs`).
It replaces the admin's own translate route and the second provider client in the background worker.

- **Order per text:** skip what must not be sent, translation memory (`translation_memory`, corrections win), provider, English.
- **Protected:** product and Rotary terms (`Translation__ProtectedTerms` adds more), `{placeholders}`, emails, links and tags are
  sent as `XQ0X` tokens (tested live: this shape survives machine translation, `⟦0⟧` does not). A lost token keeps the English.
- **Never sent:** text that is only an email, link, number or protected term. Text over 5,000 characters stays English.
- **Limits:** `Translation__MonthlyCharLimit` (default 450,000, under DeepL's free 500,000), `Translation__VisitorDailyChars`
  (default 200,000, shared by signed-out visitors), 120 batches a minute per IP. Past a limit new text stays English; memory still answers.
- **Failures:** 8-second timeout, no retry, 30-second pause after a failure, English shown. The server-text worker no longer gives up on an outage.
- **Corrections:** Settings > Translations > Machine translations (SuperAdmin, audited). `GET api/i18n/memory/version` makes web and app drop saved translations.
- **Fixed:** web and app saved English as if translated, so turning a provider on later changed nothing; requests were chunked, which some servers refuse.
- **Settings:** `Translation__Provider` (none, deepl, libretranslate, google, mymemory), `Translation__ApiUrl`, `Translation__ApiKey`. Old `TRANSLATE_*` admin settings are gone. Default none: English, nothing sent.
- **Database:** `database/maintenance/2026-11-04-translation-memory.sql` (with `-down`).
- **Checks:** `kb/tools/localization_e2e.py` all pass against a local fake provider; browser run of the sign-in page in French; admin tsc 0, vitest 125/125 (6 tests of the removed route gone); app analyze 0 errors, tests 61/61.
- **Open:** no real provider key tested. The web translator walks the page, so names shown on screen can reach the provider and the memory table; the app sends only text from its code. Needs an owner decision before real member data is translated.

## 2026-11-04: Go-live checks: security, payments, load, self-hosted translation

- **Security check:** `security_guards` and `scope_read_guard` pass. Exception text no longer reaches clients from the Rotary.org ping, Plesk delete, Cashfree calls, the district terminated-members warning or the email verifier.
- **Bug fixed, club dues could not settle:** `club_dues_member_account_payments` was used by the code but never created, in the schema or any database. Online and offline settlement failed. `database/maintenance/2026-11-04-club-dues-member-account-payments.sql`. **Must be run on production before dues are collected.**
- **Tax:** the built-in 18% is gone. `Payments:TaxPercent` sets wallet and default website tax (default 0); the rule that 0% needs the Razorpay Route gateway is gone; new pricing rows default to 0 (`2026-11-04-website-pricing-tax-default.sql`). JSON and column names keep `gst` so stored data and older apps still work.
- **Wording:** IFSC is "Bank code", PAN is an optional "Tax ID" with no Indian format check, GST is "Tax", and the rupee signs and Cashfree India footer line are gone from payment screens. Column and field names are unchanged.
- **Wallet minimum:** web and app now agree with the server's 10. The web wallet shows the server's tax.
- **Website purchase:** the "Payment received" notice was lost when the page reloaded after payment; it now stays.
- **Club list:** the page query is about 4x faster at the database (`club_websites` join rewritten, same rows; index `idx_club_list_name` in `2026-11-04-club-list-index.sql`), but the API call did not get faster: about 0.6 s alone, p95 1.2 s with 5 users, 3.3 s with 25 (local Debug build). The SQL is about 0.2 s of that; the rest is not traced yet.
- **Self-hosted translation:** `deploy/iis/install-libretranslate.ps1`. Tested locally on Windows with all 8 languages, on real text and in the app on an emulator. `kb/tools/translation_quality.py` checks real text.
- **Translation fix:** a language with no model on the server no longer pauses translation for everyone.
- **Quality warning:** LibreTranslate is good on sentences but often wrong on short labels, worst in Korean and Japanese. Correct them in Settings > Translations.
- **Load test:** every other route measured stays under 1 s at p95 with 25 users at once.
- **New tools:** `kb/tools/load_test.py`; real-price cases in `payments_simulated_e2e.py`.
- **Open:** website default prices are still 14,999 and 10,999 from `Razorpay:WebsitePrice`, now shown as US$. Translation languages on the server are 8, while the app offers 30 and the web more; the others stay English.

## 2026-11-05: Fixes from the live test

- **Translation refused for signed-in users:** the SuperAdmin-only rule on `/api/i18n` also blocked `/api/i18n/translate`. Now open to everyone signed in.
- **Temporary password:** a session opened with one can only change it (`TemporaryPasswordGuard`, token claim `mustChangePassword`). The web dialog cannot be dismissed. The app now asks for a new password at sign-in (new `mustChangePassword` in the mobile login answer).
- **Rupee signs:** the ones written as `&#8377;` and `₹` on dues, event and project pages now use the configured currency. Terms page no longer names rupees.
- **Security headers:** HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy and CSP on the API and the three Next.js apps. Plain http redirects to https (API in code, root and admin in `web.config`).
- **Paid dues:** membership dues with a payment cannot be deleted (409). Club dues and event links still can.
- **Public site phones:** now `NEXT_PUBLIC_SITE_PHONES` at build time, empty hides the phone blocks.
- **Smaller:** `/api/clubs` paging no longer 500s on a negative page; website quote dates carry no server offset; hydration errors on `/admin/admin*` fixed (`RootShell` reads the route tree, because `usePathname` removes the base path twice there).
- **New test:** `kb/tools/go_live_fixes_e2e.py`.


## 2026-11-09: RIZones pull of 2026-11-06, web items (done)

Plan: `docs/plans/2026-11-09-rizones-pull-build-plan.md`. Check: `python -I kb/tools/rizones_pull_e2e.py <api> 3317 <db>`.

- **Inactive zone, district or club hides everything below it** (`Services/HierarchyScopeSql.cs`, ported from RIZones
  `2f604269`): lists, reports, counts, searches, dashboards, public sites, push and email audiences. Nothing is
  written to child rows: switching the parent back on brings everything back. Only the Zone, District and Club master
  listings show inactive rows (`includeInactive=true`, SuperAdmin only); SuperAdmin may still open an inactive unit
  (read-only, marked Inactive). About 300 queries in 70 files; RIZones call sites in modules ROW removed were skipped.
  Not ported: the mobile login block (mobile item M4).
- **Member T-shirt size**: `member_master_profile.fk_tshirt_size_id` (sizes XS to XXXL from Event Masters). Returned
  only to the member, Admins and SuperAdmin; on mobile only the member edits it. Member forms and the Club, District
  and SuperAdmin member reports. Production: `database/maintenance/2026-11-09-member-tshirt-size.sql` (start-up adds
  it too).
- **One Business and one home address per member**: "Residence" and "Residential" are the same home slot
  (`admin/src/lib/memberAddress.ts`, `MemberService.OneAddressPerType`). Saves keep one row of each; lists use the
  newest row; a re-join restores only the last removed batch; the Rotary.org sync upsert matches either name.
- **Public Image**: cost, funding (with Global Grant / CSR details), man hours and Rotarians involved are optional.
- **Goal %** is no longer capped at 100 (24 of 12 = 200%).
- **Project years** always include the current Rotary year.
- **Club Analytics Excel**: "Club Meeting Count" renamed "Attendance Meeting Count".
- **Rotary.org "Comparison to 1 July" import**: uses the last two "# Club" / "# Member" pairs, so the new file with a
  "PRIOR YEAR" block in front still imports. Not tested with a real file yet.
- **Not built (owner 2026-11-09)**: goal group messages (web W7, app M5). RIZones builds every group from the goal
  oversight roles (RI Director, Zone Coordinator, co-ordinators and assistants), which ROW removed per the module
  sheet. The existing district goal messages stay.

## 2026-11-09: RIZones pull of 2026-11-06, app items (done)

- **Public Image** (app): funding (with Global Grant / CSR details), man hours, Rotarians and Rotaractors are optional,
  as on the web (`_ModuleCaps.financialImpactOptional`). The other avenues keep them required.
- **Home address** (app): "Residence" and "Residential" are one slot (`isHomeAddressType` in `member_model.dart`) on
  the profile and member edit forms, the board of directors detail and the district directory detail.
- **T-shirt size** (app): own profile only, set or clear ("Not set"); sent only when changed. Sizes from the new
  `GET /api/mobile/member-profile-options` (XS to XXXL and blood groups).
- **Sign-in blocked when the member's only club, its district or its zone is inactive**: the existing login guard now
  uses the cascade, at sign-in and on app open (`api/auth/my-context` answers 401 with X-Force-Relogin).
- **Goal % above 100**: no app change needed; the app shows the API's value.
- Checks: `flutter analyze` (no new issues), `flutter test` 62/62 (new `test/member_address_test.dart`).

## 2026-11-09: Year-wise Admin Rights (RIZones `3bc6080e` + `aca901bd`), backend done, web in part

Admins may add, edit and delete only in the Rotary years they hold, with a SuperAdmin ON/OFF switch per district
and per club. Owner decisions 2026-11-09: every current admin gets **All Years**; the rule ships **OFF**.

- **API (done)**: `AdminYearService`, `AdminYearGuard`, `YearRuleScopeHelper`, `YearRuleMessagesHelper`,
  `YearRuleSettingsController` (SuperAdmin only). Tables `member_admin_years`, `year_rule_scope_settings` (platform
  default seeded OFF), `year_rule_messages` (start-up creates them). 226 guarded writes in the controllers ROW kept
  (RIZones has 320; the rest are in removed modules). Make Admin (club and district) takes `yearIds` / `allYears`,
  clamped to the years the caller holds; a DG row now also makes that member a District Admin. `my-context` carries
  the year rights and the editable "View only" wording. Goal-role year rights are not ported (ROW has no goal roles).
- **Production data**: `database/maintenance/2026-11-09-year-wise-admin-rights.sql` (All-Years grant per active
  admin, re-runnable, ends with a check that must read 0), rollback `...-down.sql`. On `row_prod_copy`: 132 grants,
  0 admins left without one.
- **Web (part)**: Settings > Year-wise Admin Rights (switches, preflight, wording), `AdminYearsDialog` on the club
  members page Make Admin, `ViewOnlyBadge`, `lib/adminYears.ts`, `lib/yearRuleMessages.ts`.
  **Still to do**: the year dialog on the other three Make Admin pages and the View only gating on about 85 pages.
  Until then a page may offer a button the server refuses when the rule is ON for that scope (no data risk: 403,
  nothing written). With the rule OFF nothing changes.
- **App**: not started (View only notice).
- UI copy: RIZones' em dashes replaced ("View only: ...").
- Check: `python -I kb/tools/year_admin_rights_e2e.py <api> 3317 <db>` (needs the grants script first).

## 2026-11-09 (later): Year-wise Admin Rights finished; DG Sync and AI Assistant ported (off); browser + device checks

- **Year-wise Admin Rights, web (done)**: the upstream web commit applied (about 490 hunks); Make Admin year picker
  on the club and district member pages; View only badge and Add / Edit / Delete gating on the year-wise pages; the
  Actions column header follows the same rule as its cells. Settings "Edited" badge fixed (a seeded default no
  longer counts as edited; upstream bug).
- **Year-wise Admin Rights, app (done)**: `my-context` now carries `currentYearId`; `AuthProvider.canEditClub` /
  `canEditDistrict` check the year (64 write checks in module screens); `ViewOnlyNotice` on the club and district
  dashboards when the admin does not hold the current year.
- **New Goal Setting (Rotary.org)**: API parts ported behind the `goal_setting_rotary` feature (off). Web pages NOT
  ported: they need the newer upstream goal module (per-category goal locks, source dates, goal messages) that ROW
  does not have. Owner decision pending.
- **DG Sync from Rotary.org**: `workers/RccGoalsFetcher` (Playwright; blank `appsettings.json`, secrets only in
  `appsettings.secrets.json` or environment), API `api/goal-setting-rotary/sync` behind `rotary_org_dg_sync` (off),
  tables `goal_rotary_org_values` and `rotary_org_club_member_sync_status`. The login is stored encrypted with
  `RotaryOrgSync:CredentialKey` (server only). No sync button yet: it lives on the New Goal Setting pages.
- **AI Assistant**: API (`Services/Assistant`, `api/assistant`, behind `ai_assistant` (off) and `Assistant:Enabled`),
  index worker `workers/AssistantIndexWorker`, chat site `assistant-web` (static export), tests `api.Tests`.
  No keys anywhere: Anthropic, Gemini and Qdrant keys go in the server settings only. ROW wording, UTC (not IST),
  ROW logo and font, ROW domain in the CSP. Goal-role scopes removed. Tests: 34 pass against `row_prod_copy`
  (every tool's SQL runs on ROW's schema); 4 skipped (they expect upstream's own data).
- **Bug found by the device test and fixed**: the T-shirt size was saved only on the admin path, not on the
  member's own profile save (`MemberService.UpdateAsync`).
- **Checked in a browser** (headless Chromium, local): Year-wise settings, member edit (T-shirt), Public Image add,
  district drill-in with an inactive district (banner, clubs marked Inactive), club members, Settings link; no
  console errors. **On the Android emulator**: sign-in, T-shirt set and clear (saved and cleared in the DB), home
  address on a "Residence" row, Public Image form (optional fields), current year listed, no View only notice with
  the rule off.
- **Rotary.org goals page (owner 2026-11-09, "create that page too and keep it off")**: District dashboard >
  "Rotary.org Goals" (`admin/src/app/district-admin-dashboard/goal-setting-rotary`): the district's Rotary.org
  figures by year, District and All clubs Excel reports, and the DG "Sync from Rotary.org" panel. One module
  switch `goal_setting_rotary` ("Rotary.org goals and DG Sync") covers the page, its menu link and every
  `api/goal-setting-rotary` route, sync included; off until a SuperAdmin turns it on in Settings > Features (the
  API caches switches for 30 s). Figures are readable by SuperAdmin and the district's own admins / current DG.
  Checked locally: off = page and link hidden; on = page renders, both Excel reports build, sync status answers
  "not configured" until the credential key is set.

## 2026-11-12: Eight languages only

ROW offers only the eight launch languages from the build spec: English, French, German, Italian, Japanese, Korean,
Portuguese, Spanish (`en fr de it ja ko pt es`). Before this, the web offered 110+ languages and the app 30, while
the server translated only 8.

- **API:** `CommsTemplates.SupportedLanguages` / `IsSupported`. `LanguageOf` returns null for any other language, so a
  member whose stored language is, say, Hindi gets their tenant's language, then English. `LocalizationService.TranslateAsync`
  returns English for other targets (nothing is sent to the provider). Comms settings and templates reject other codes.
  Test: `api.Tests/LanguageTests.cs`.
- **Web:** the UI picker, Settings > Translations, the website languages editor and the member "Primary Language" field
  use `SUPPORTED_LOCALES` (`admin/src/i18n/config.ts`). `admin/src/i18n/worldLanguages.ts` deleted. `isLanguageCode`
  (comms) accepts only the eight.
- **App:** Settings > Language and the member language field list the eight.
- **Fixed (app):** the member and profile forms set an unlisted stored language to null and saved it, so editing a
  profile erased it. The stored value is now kept unless the member picks another.
- Stored data is not changed: a member's existing "Hindi" stays in the database and is shown blank in the select.
- **App string list refreshed:** `lib/core/i18n/ui_strings.g.dart` was out of date after the RIZones pull, so new text
  such as "Quick access" was never sent for translation. Re-ran `tool/gen_ui_strings.py` (4,704 strings).
- **App home, Quick access labels:** fixed line height (`StrutStyle`); the Japanese and Korean fonts are taller and the
  second line was cut off.
- **Language test, 2026-11-12:** LibreTranslate on the dev machine (not the server script, no scheduled task); web pages
  crawled in all 8 languages with `kb/tools/admin_crawl.py lang=<code>` and compared by `kb/tools/i18n_crawl_report.py`;
  app checked on the emulator (home, menu, settings, language screen) in all 8.
- **UI label glossary (owner decision 2026-11-12: glossary + DeepL):** machine translation gets one- and two-word labels
  wrong (Korean "Club" -> "(주)", "Sign In" -> "이름 *"; German "Sign In" -> "Zeichen"). 1,995 short labels (one to four
  words) from the web and app: menus, buttons, headings, field names, status messages and first screens, are translated in `database/translations/ui-labels-*.json` (Rotary
  terminology: Club, District, Dues, Governor, avenues of service, Foundation funds; Brazilian Portuguese). They load
  into `translation_memory` as `is_override = 1, provider = 'glossary'`, which beats the provider; a hand correction
  from Settings > Translations is never overwritten. Build: `python -I row/database/translations/build_sql.py`
  (checks every key is real web or app text). Output: `database/maintenance/2026-11-12-ui-label-glossary.sql` (+ `-down`).
  - **Batch 10 (2026-11-12):** labels LibreTranslate returned unchanged (still English) and cached, found by the
    all-language crawl. Left in English on purpose: brand names, language names, people and place names in demo
    text, and words the language itself uses (German "Dashboard", "Past President"; Italian "Email"; French "Total").
  - **Batches 11-20 (2026-11-13), app without a provider:** every app UI string in `ui_strings.g.dart` that the
    glossary did not cover (1,760 strings, 7 languages each; glossary now 3,755 labels, 26,285 rows). With these the
    app runs in all 8 languages on `Translation__Provider = none`: the API serves memory rows and sends nothing out,
    and what users type is never translated. Left out on purpose (about 1,400 entries): code fragments, field keys,
    date formats, MIME types, e-mail placeholders, network error tokens, and the Indian demo names and places from
    the mock data.
  - **Batches 21-28 (2026-11-13), web labels:** text from the 2026-11-12 English admin crawl that is in the admin
    source but not in the glossary (839 labels: page headings, help text, empty states, Super Admin settings, and the
    country list in `constants/countries.ts`). Glossary now 4,594 labels, 32,158 rows. Left out on purpose: route
    paths, time-zone IDs, code tokens, brand and platform names, counts with numbers in them, and the text of the
    legal pages (terms, privacy, cookies, refunds, data processing agreement): legal text needs a reviewed
    translation, not a glossary one. `build_sql.py` now also checks keys against `.ts` files, not only `.tsx`.
  - **Full review, all 7 languages (2026-11-17):** every label read, one term per Rotary concept per language
    (corrections in `review/corrections/`, applied with `fix_labels.py`). Not a native-speaker review.
  - **Split sentences (2026-11-17):** the app translates a text only when the whole string is in `uiStrings`, and Dart
    joins adjacent literals, so the ~35 sentences split over several source lines always showed in English.
    `tool/gen_ui_strings.py` now also lists the joined sentence; `join_split.py` writes their translations from the
    reviewed pieces (`ui-labels-29.json`, rerun after fixing a piece) and `ui-labels-30.json` holds five translated
    whole. The project "I Agree" notices (app and web) showed in English for the same reason: the app now translates
    the notice and its shared note separately (`{app}` stands for the product name in the note), and the web renders
    each paragraph as its own element (`components/AgreeText.tsx`); their translations are in `ui-labels-31.json`.
  - **Production:** run the SQL file, then recycle the API app pool (the API caches translations in memory). Web and
    app drop their saved translations by themselves (the file bumps `translation_memory_version`).
  - **DeepL for the rest:** in the server's `api\web.config` set `Translation__Provider = deepl` and
    `Translation__ApiKey = <key>` (a free key ends in `:fx`; the free plan is 500,000 characters a month and
    `Translation__MonthlyCharLimit` defaults to 450,000). Then recycle. Note: page text, member names included, then
    goes to DeepL's servers.
  - Not covered: longer sentences (DeepL handles them well) and text built at run time. Add any label DeepL gets wrong
    to the JSON files and rebuild.
  - Found while building it: `mobile/lib/data/mock/district_overview_mock.dart` holds Indian demo clubs and people
    (Airoli, Dombivli, Agarwal...) and `core/services/district_analytics_service.dart` still reads it. To check.

## 2026-11-16: District and Club subscriptions (KIS/ROW/SUB/01), OMS ROW-48 to ROW-51, website price and link

Spec: `document/ROW District and Club Subscription Flow.docx`. Everything is behind `Subscriptions:Enforce` (default
false; `Subscriptions:GraceDays` default 30). With it off nothing is locked and the jobs and links behave as before.

- **Access levels** (`Services/SubscriptionAccess.cs`): a club is None, Reporting (district subscribed) or Full (club
  subscribed). Both subscriptions are rows of `tenant_subscriptions` (district row: `fk_club_id = 0`).
- **Lock** (`Services/SubscriptionGateMiddleware.cs`, before the scope guard): 403 with a `code`:
  `subscription_required`, `club_subscription_required`, `executives_only`, `app_subscription_required`. Covers
  `api/clubs/{id}`, `api/districts/{id}`, the club / district / AG dashboards, `api/mobile`, and every other route
  that names `clubId` or `districtId` in the route or the query. A club id carried only in a request body is closed
  for level None through `ScopeWriteGuardMiddleware.AllowedAsync / ReadAllowedAsync`. Super Admins always pass.
  A club at Reporting is closed the same way on a route that needs the Club subscription
  (`SubscriptionGateMiddleware.OpenUnderReporting`, read by the scope checks), and the features whose controllers run their own access checks
  (`FullMemberPrefixes`: chat, wallet, club website and its billing, payment accounts, training bookings, the
  assistant, mass email, the email and push logs) need a seat that works: member or Admin of a club with a Club
  subscription, or a district Admin or AG of a district whose subscription works. Not covered: a person with a
  seat in one Full club who names a second, district-only club in the body of one of those routes.
- **Buy and renew** (`Services/SubscriptionBillingService.cs`, `Controllers/SubscriptionsController.cs`): the price is
  a Super Admin setting (`subscription_prices`), the office is checked against RI officers, checkout goes through
  `PaymentCheckoutService` (flow `subscription`). Paying while active adds a year to the end of the term. Offline
  payments: `POST api/subscriptions/activate-offline` (Super Admin). After a district is activated its clubs'
  officers are read in the background, not in the payment request.
- **Officers** (`Services/SubscriptionOfficers.cs`): RI club officers in `ri_club_officers`; an RI error is recorded
  as `error` and is never read as "no officers" (`GetClubOfficersAsync(..., throwOnFailure: true)`).
- **Executive sign-in** (`Services/ExecutiveSignInService.cs`, `/exec-signin`): a 6-digit email code; gives the club
  Admin role marked `member_roles.via_subscription = 1`. A current executive of a club with no subscription may sign
  in too, only to buy.
- **Daily pass** (`Services/SubscriptionDailyService.cs`, behind `BackgroundJobs:Enabled`; by hand:
  `POST api/subscriptions/run-daily`): reminders to the buyer 30, 7 and 1 days before the end; officer sync for clubs
  with access, invitations to officers new on record, and the `via_subscription` role of people who left office is
  switched off (roles given by hand stay). `TenantRenewalService` leaves bought subscriptions to this pass.
- **Expiry**: scheduled emails (announcements, events, newsletters, projects, event reminders), push jobs, meeting
  reminders, volunteer and duty reminders, guest invite prompts and the GreetingsWorker skip owners whose
  subscription no longer works (`SubscriptionAccess.OwnerWorksSql`; the worker reads the same two settings from its
  own appsettings). Public event and club dues pay links answer "This payment link is closed." Nothing is deleted.
- **Admin**: `/club-admin-dashboard/subscription`, `/district-admin-dashboard/subscription`,
  `/settings/subscriptions` (prices, offline activation); locked pages show "Available with Club subscription" and
  locked sidebar entries are marked (`components/subscriptions/`).
- **App**: `app_subscription_required` raises a full-screen locked screen
  (`lib/presentation/widgets/common/subscription_lock_screen.dart`).
- **Schema**: `database/maintenance/2026-11-13-subscriptions.sql` (+ `-down`), run on `row_production` on 2026-11-16.
- **Tests**: `api.Tests/SubscriptionAccessTests.cs`; `kb/tools/subscriptions_e2e.py` (45 checks) and
  `kb/tools/subscriptions_officers_e2e.py` (13 checks, the script is the RI server on port 5599). See their headers
  for the API settings they need.

Other fixes the same day:

- **OMS ROW-49**: "Back to Search" on a dashboard opened from Global Search skipped the `/admin` base path and hit a
  404 (`components/dashboard/DashboardShell.tsx`, `withBase`).
- **OMS ROW-51**: clubs of the test district (`Scope:TestDistrictNumber`) may add a non-member board member for the
  current Rotary year; elsewhere past years only.
- **OMS ROW-48**: no code change. Production `email_log` shows every email failing at Brevo (key missing, then
  invalid). Needs a valid `Brevo:ApiKey` in the server's `api\web.config`.
- **OMS ROW-50**: the club was moved to district 5656 in production on 2026-11-13.
- **Dark inputs**: the Astryx `Theme` defaulted to mode "system" and removed `data-theme` from `<html>`; now
  `mode="light"` (`components/ClientProviders.tsx`).
- **Club website price**: the defaults `Razorpay:WebsitePrice` 14999 / 10999 were RIZones rupee prices and showed as
  US$14,999. They are 0 now; with no price set the quote and the order answer "The club website price is not set
  yet." A Super Admin sets the price; there is no currency conversion.
- **Club website link**: with no parent domain the link was `https://rcthane.`; it is hidden now
  (`WebsiteReachability`, `MemberScopesHelper.BuildWebsiteUrl`). `ClubWebsiteParentDomain` was set to
  `test.rosteronwheels.com` in production on 2026-11-16 for the demo; the wildcard DNS record
  `*.test.rosteronwheels.com`, the IIS site and its certificate (deploy guide section 4) are still needed.

## 2026-12-03: Stripe payments (Checkout + Connect), tested in a Stripe sandbox with test cards

Owner, 3 Dec: the Stripe person has not answered, so build Stripe fully from the public docs and test with Stripe's test
cards; only the real account details and prices are left. This replaces the "payments after the Stripe meeting" gate.

- **Gateway:** `api/Services/Payments/StripePaymentGateway.cs` implements the existing `IPaymentGateway` seam with a Stripe
  Checkout Session (Stripe.net 53.2.0). No payment module changed: wallet, club website, subscriptions, club dues,
  membership dues, event payment links and donations all use it once `Payments__Provider=stripe`.
- **Who gets the money:** ROW's own sales (subscriptions, club websites, wallet credits, instance-wide donations) stay on
  ROW's Stripe account. Money owed to a district or club (club dues to the district; membership dues and club event
  links to the club, else the district; district/club donation campaigns) is a destination charge with `on_behalf_of`
  to that owner's connected account, so it is the seller of record. No connected and enabled account = the payment is
  refused with a clear message (ROW never collects it in their place). No platform fee is taken.
- **Connect onboarding:** Payment accounts > Connect > Stripe creates a connected account with controller settings (Stripe's
  replacement for the deprecated `type=express`: Express dashboard, Stripe collects details, ROW pays fees and is liable
  for losses) and sends the admin to Stripe's
  own onboarding page; ROW stores only the `acct_` id (`payment_accounts.gateway_account_id`, migration
  `database/maintenance/2026-12-03-payment-accounts-stripe.sql`, undo `...-down.sql`; the API also adds it on start).
  Verified = Stripe reports `charges_enabled` (re-check button, or the `account.updated` webhook). The old "paste your
  secret key" fields are gone for Stripe.
- **Webhook:** `POST api/public/payments/stripe/webhook` (`StripeWebhookController`), the only place a Stripe payment is
  marked paid. Signature checked (5-minute tolerance); amount and currency must equal what the server priced or
  nothing is settled; repeats change nothing; a late webhook still settles (money was taken); bank-debit style
  payments settle on `async_payment_succeeded`. Events: `checkout.session.completed`,
  `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`,
  and (Connect scope) `account.updated`.
- **Errors (https://docs.stripe.com/api/errors):** every call has a 30 s timeout, 2 SDK retries with an idempotency key
  (409/429/5xx/connection drops). Payers see card-error text from Stripe; everything else gets a plain message
  (busy, set-up problem, below minimum); type, code and request id go to the log only.
- **Amounts:** Stripe minor units per currency, including zero-decimal (JPY, KRW, ...), ISK/UGX and three-decimal
  (KWD, ...). Adaptive Pricing is switched off, so the payer pays exactly ROW's price in the district's currency.
- **Apps:** no change needed. The app opens the Stripe page in the browser and polls the session the webhook closes.
- **Settings (env or server `api\web.config`, never the repo):** `Payments__Provider=stripe`,
  `Payments__Stripe__SecretKey`, `Payments__Stripe__WebhookSecret`, optional `Payments__Stripe__ConnectWebhookSecret`.
- **Tests:** `api.Tests/StripePaymentsTests.cs` (13); `kb/tools/payments_stripe_e2e.py` (19 checks: real Stripe Checkout
  pages in a sandbox, cards 4242 pays, 4000...0002 and 4000...9995 declined, webhook forgery, replay, tampered amount
  and currency); `kb/tools/payments_stripe_connect_e2e.py` (14 checks against stripe-mock: onboarding, access, payee
  routing, async payments, account disabled). `payments_simulated_e2e.py` 55/55 and `dotnet test` 1025 pass. Browser:
  Connect dialog to Stripe onboarding, 3 Dec.
- **Sandbox:** an unclaimed Stripe sandbox was made with the Stripe CLI for web@kaizeninfotech.com (expires 2026-12-10
  unless claimed). Its key is only in the session scratchpad. Unclaimed sandboxes refuse Connect calls, which is why
  Connect was tested on stripe-mock.
- **Left for the owner:** the Stripe account (claim the sandbox or sign up), live keys and the two webhook endpoints
  in the Dashboard, enable Connect (Express) in the Dashboard, the subscription and website prices, and whether ROW
  takes a platform fee on dues (none today). Refunds are done in the Stripe Dashboard; ROW has no refund screen.

### 2026-12-03 (later): payer pays the card fee; service price = platform + provider

Owner: on every payment the payer sees the price plus Stripe's fee; the receiver (ROW, or the district/club for dues
and event fees) gets the full price and the fee pays Stripe. Services such as email credits are priced as ROW's charge
+ the third-party provider's cost, with the card fee on top at checkout.

- **Card fee, all flows:** `PaymentCheckoutService` adds `GatewayFee` to every checkout: fee = (price + fixed) /
  (1 - percent) - price, rounded up, so after Stripe's cut the price is left. Stripe Checkout shows it as its own line
  "Card processing fee". For dues/event fees the connected account receives exactly the price
  (`transfer_data.amount`); the fee stays with ROW, which pays Stripe's fee. Stored in
  `payment_checkout_sessions.fee_amount` (migration appended to `2026-12-03-payment-accounts-stripe.sql`);
  `amount` is what the payer is charged. A dues campaign's own `OnlineSurchargePercent` is separate and comes on top:
  set it to 0 where it was meant to cover card fees.
- **Rates are settings, per currency:** `Payments__Stripe__Fees__USD__Percent=2.9`, `Payments__Stripe__Fees__USD__Fixed=0.30`.
  A currency with no rate gets no fee. Leave out currencies where card surcharges are not allowed (the EU and UK ban
  them on consumer cards; some US states limit them): check before setting each one.
- **Email credits:** price per email = `Wallet__Email__PlatformCharge` + `Wallet__Email__ProviderCost` (instance currency
  per email, decimals allowed); minimum `Wallet__Email__MinAmount`. Neither set = the old single rate. The wallet quote
  now returns the per-email split, the card fee and the payable total, and the admin top-up screen shows all of them
  from the server (its own hard-coded 0.30 / minimum 10 table, which disagreed with the server, is gone).
- **Tested:** sandbox e2e 22/22 with fees on (Stripe charged 5,149.64 for a 5,000 top-up at 2.9% + 0.30); Connect
  e2e 15/15 with fees; `GatewayFee` unit tests; `dotnet test` 1029.
- **Not done:** the app's wallet screen still shows the old breakdown (the card fee appears on Stripe's page); the
  other pay pages show the price and Stripe's page shows the fee line. Club website and subscription prices are single
  figures the owner sets (include any provider cost in them).

### 2026-12-03 (evening): Stripe Connect accounts made with Accounts v2

Stripe refuses v1 account creation (`POST /v1/accounts`) for new Connect platforms ("Stripe no longer recommends
Accounts v1 for new Connect integrations"); the owner's platform (Marketplace, platform liable for losses, Express
dashboard) is new, so `StripePaymentGateway.CreateConnectedAccountAsync` now calls `POST /v2/core/accounts`
(Stripe.net `Client.V2.Core.Accounts`): dashboard express, fees and losses collected by the application,
merchant config (card_payments, so the club can be seller of record) + recipient config (stripe_transfers, so it
receives the destination charge). Everything else stays v1, which accepts v2 accounts (checked on the sandbox):
onboarding link, account read (`charges_enabled`), Checkout destination charge, `account.updated` webhook.

v2 needs two things v1 did not: the **country** before the merchant part, taken from `club_master.Country` /
`district_master.Country` via `country_master`, plus a table for the names Rotary's data spells differently
(England/Scotland/Wales/Northern Ireland = GB, "Korea, Republic of", territories; every unmatched name in the data is
covered by a unit test); and a **contact email**: the admin who clicks Connect (their profile email). Missing country
or email = a clear message, no Stripe call.

Tested on the real sandbox: ROW's Connect created the account, the test onboarding was completed in Chrome (Stripe
shows a CAPTCHA to scripted browsers), `account.updated` marked the club verified, dues of 120.00 paid with 4242 charged
123.90 and transferred exactly 120.00 to the club (`kb/tools/payments_stripe_connect_sandbox.py`). stripe-mock has no
v2, so `payments_stripe_connect_e2e.py` now seeds the account row (11/11). `dotnet test` 1043.

## 2026-12-05: pen test fixes (sign-in email length, email_log secrets, reset cooldown) and club header

- Sign-in emails capped at 200 chars on every DTO that reaches `sp_auth_get_member_by_email` (VARCHAR(200)): an
  oversized email was a 500, now [ApiController] answers 400.
- `email_log` keeps a copy of every email body for Super Admins; it held temporary passwords, one-time codes (incl. the
  Super Admin approval OTP) and live reset / magic links. Templates wrap secrets with `EmailSecret.Wrap`; the log insert
  runs `EmailSecret.Redact` (wrapped values + reset/magic link tokens become `[hidden]`). The inbox gets the real value.
  Old rows: `database/maintenance/2026-12-05-email-log-hide-secrets.sql` (one way, back up first).
- Forgot Password: one reset link per member per 2 minutes (same generic reply), matching the magic-link limit. Checked
  by the link expiry the API writes, not `created_date`, whose default differs between databases.
- `ClubScope` (club admin header on `/clubs/{id}` pages) names the selected club when it is not one the user holds,
  instead of the picker's fallback to their own first club.
- Server-side checks on announcements, documents, newsletters and upcoming events (club + district DTOs): title
  required, max 50 (column size), publish and expiry dates required, expiry not before publish, events need the
  event date (`DTOs/PublishWindow.cs`). "Not in the past" stays a form rule so old records can still be edited.
- `useSyncClubIdFromUrl` follows a `/clubs/{id}` URL into the selected club only for a club the user can act on
  (SuperAdmin, AG, District Admin with all-clubs access, the club's own admin), as AuthContext's reconcile does.

## 2026-12-05: side menu sections open as tabs

Owner's side menu change (4 Dec), follow-up: the combined menu items were dropdowns; each is now one link that opens
the section's first page, and the section's pages are a tab bar above the content (components/ag/AgShell.tsx,
`sectionTabs` in components/ag/navSections.ts). Every page keeps its own URL, so old links, bookmarks and notification
links still work. Module switches still hide pages; a section with one page left is a plain link with no tab bar.
Menu search lists pages found inside a section as "Section › Page".

## 2026-12-06: Super Admin pages full width, no back-to-Settings buttons; Districts & Clubs tabs; district growth table removed

- 51 Super Admin pages dropped their centred `max-w-7xl` (Global Search `max-w-[1200px]`) wrapper and use the full
  content width, like Settings and Audit Log.
- Back-to-Settings buttons removed (~30 pages, the Districts list and Modules): the side menu has every main page and
  All Settings. SaHeader no longer defaults to a back link. Kept: back links that return to a parent record or list
  (forms, drill-downs), and app-maintenance's Access Denied button (non-Super Admins have no Super Admin menu).
- Super Admin menu: Districts and Clubs are one item, "Districts & Clubs", with the two lists as tabs. Section tabs
  are not shown on one record's pages (an id next in the URL, e.g. /districts/12/members).
- District Admin Overview: the "Membership growth by club" table is removed (owner 6 Dec). The component
  (components/growth/DistrictGrowthCard.tsx) is no longer used anywhere.
- Districts & Clubs (owner 6 Dec, follow-up): one design for both (the Clubs hero, toolbar and list). The tabs sit in a
  notch cut into the hero's top-left corner (components/ag/HeroTabs.tsx); no separate tab header (NavItem.ownTabs).
  Switching tabs keeps the page: the navy pill moves like a water droplet and sends out a ripple, and the hero text and
  list crossfade (HeroTabs starts the view transition itself; styles/page-transitions.css). Both lists load on open;
  the "Search to list" step is gone.

## 2026-12-14: RIZones modules with zero errors (owner: "same as RIZones, every single thing")

Full log: docs/plans/2026-12-14-rizones-zero-errors.md; coverage: docs/rizones-coverage-2026-12-14.md.
- Rule used for every finding (owner 14 Dec): check how RIZones does it and do the same. Changed only real errors
  (500s, 403 to the right user, wrong messages, silent failures); RIZones behaviour kept where it is a design choice.
- District managers may VIEW (not change) their clubs' event payment links, as in RIZones (EventPaymentLinksController
  ViewsAsync / CanViewLinkAsync; writes keep the manager checks).
- Credit packs: Add Credit tops up the existing pack and delete removes the pack: same as RIZones, kept.
- Goal message threads: a District Admin needs AllClubsAccess for a club thread: same as RIZones, kept. Likewise the
  club module pages a District Admin opens only with AllClubsAccess (Super Admin grants it).
- OCV document types and TRF fund masters: Super Admin check fixed (the code read a roleName claim ROW never issues).
- Club leadership Make admin: an email failure answers 200 "now an admin, email not sent" (the role is given).
- Club dues: a rejection needs a reason on the API too; CMR email settings refuse a bad CC address; District Governor
  create needs district + year; zone / club Rotary ID held by a deleted row answer clearly (no 500).
- Rotary.org club login GET still returns the saved password to the club admin (RIZones same; the Flow-Bot setup shows
  it). Flagged to the owner, not changed.
- AI assistant: stays OFF (owner 14 Dec). Tested on a separate local instance; scopes and injection checks pass.
  Read-only DB user script ported: database/maintenance/assistant_readonly_user.sql (run before ever switching it on).
- App: Clubs / Districts lists called the API without /api (RIZones' base URL includes it) and never loaded; fixed.
  Rotary Years screen is a list + "Add next year" as in the admin; club monthly report project paths carry the year.

## 2026-12-15: Block in chat; Super Admin > Menus also controls the app

- Chat: a member can block another member of one of their chats (press and hold a message > Block this member; Chat >
  Blocked members to unblock). Their messages disappear at once everywhere, neither can write in their direct chat,
  groups go on for everyone else, and the message goes to the club / district admins as a report. Table `chat_blocks`
  (the API makes it on first use; `database/maintenance/2026-12-15-chat-blocks.sql` + `-down.sql`). Reason: App Review 1.2.
- Owner 15 Dec: the features hidden on 9 Dec stay hidden; Super Admin > Menus turns them on. Until now that switch
  reached only the web menus. The app now follows the same switches: club tiles, district quick links and the member's
  own drawer items (`mobile/lib/core/features/menu_switches.dart`; a test compares it with the admin's nav files).
  RIZones' own app screens and Chat itself are not affected.
- District > Meeting Compliance had a page but no menu entry, so nothing could turn it on: it is now a hidden entry like
  the others (47 in all).
- The Menus page says when an entry is switched on but still held back by Features, Modules or the site.

### 2026-12-15, later: email balance, phones, Events
- **One email balance.** Every email sender uses the monthly allowance first, then bought credits
  (`Services/EmailMeter.cs`). Emails the provider refused are given back. Before, refusals were swallowed for
  announcements, events, newsletters and projects, so they were charged and counted as sent.
- **Unsubscribed and bounced addresses** are skipped, and not charged, for announcements, events, newsletters and
  projects, as mass email already did. The count shown before sending follows the same rule.
- **Phone notifications** go to every signed-in phone of a member, follow their switches, and stop after sign-out
  (`Services/Push/PushTokens.cs`; `database/maintenance/2026-12-15-phone-tokens.sql` + `-down.sql`, not run yet).
- **Events** caught up to 81b24581, with go-live approval: `docs/plans/2026-12-15-events-catchup.md`.

### 2026-12-15, evening: build items 5 to 15

- **Governor-visit files** open only for signed-in people who may see that visit (`Services/PrivateFiles.cs`). The app and
  web send the sign-in with the download.
- **Signing out** ends that sign-in on the server, not only on the device (`Services/SignedOutSessions.cs`, table
  `signed_out_sessions`). Also fixed: the app's daily sign-in renewal.
- **Events** made in the Events system show on the club and district websites next to ROW's own events.
- **Targets** count from the district's goals and the targets the club accepted, so the Targets page and Goals agree.
- **Member import** (Super Admin): upload a list, see every row as new, duplicate or not valid, then import.
- **Monthly report:** a meeting recorded in Attendance is offered on the report of its month and added with one click. It is
  not added by itself: the officer decides what the district sees (this closes the open question of 11 Dec).
- **Collecting offline:** the public pay and donation pages say so and show no Pay button (`GET api/public/collects-online`).
- **Club accounts:** donations and event payments paid online post to the club's accounts as dues do, from 15 Dec 2026 on.
  Older ones are not posted: clubs may have entered them by hand.
- **Compare with Rotary.org** (club members page): each member's name, email, mobile, birthday, gender and joining date on
  both sides; an admin takes over one field at a time, in the audit log. The joining date is shown only. A club can fetch
  a new list once a day.
- **Background jobs** (Settings > System): every job's last run, result and last failure. Jobs go through `JobRuns.RunAsync`;
  an error a job only logs counts as a failed run. A new job must use it too.
- **Removed:** Cashfree and Razorpay code, Disha Goals and the component preview page. Kept on purpose: the database
  tables and column names (live rows use them, also for Stripe payments), `DishaRccGoals.cs` and `DishaGoalLinks.cs` (RCC and
  District Set Goals use them), and the hidden split step inside the dues and event payment forms.
- Website orders are now recorded as paid "Online"; the payment email no longer names Razorpay.
- Monthly report: a member with no joining date counts as already a member. They were missing from the count.
- Next-year planning dates are checked against the year the district is planning. The cut-over text says the officers must be entered at
  My Rotary: ROW does not send them.
- Each of the three new tables / columns has a script with an undo in `database/maintenance/2026-12-15-*.sql`. None has run on live.

### 2026-12-15: the feature guard

`python -I kb/tools/smoke_all.py` runs one check per feature against a throwaway local copy. `kb/tools/feature_checks.json` lists
every feature (the 54 from ClubRunner and DACdb and ROW's own modules from RIZones) and the checks that cover it.
**Run it after every change; a new feature needs a line there.** Reason: the owner asked how the features are kept from
breaking; a list nobody runs does not do that.

## 2026-12-15: Booth sign-ups off, testing switch for the menus

- Booth sign-ups has its own switch (`booth_signup`, Settings > Features), off by default: Settings card, admin API and public page are closed.
- Super Admin > Menus has one Testing switch. It shows every entry hidden by default (47) to all club and district admins. It is kept as `test:` rows in `menu_switches` over the saved choices, so off restores them exactly. Check: `kb/tools/menu_testing_e2e.py`.

## 2026-12-16: Events and QR has one switch, and opens inside the own dashboard

- **One switch** (owner): on in Settings > Features means on for every district and club. Nothing is assigned per district or club
  any more, and Events is gone from their module lists. Only a plan (edition) that switched the module off leaves one out.
- A district or club gets its place in Events when its Events page is first opened, not when a Super Admin opens the list
  (the list holds every club of ROW).
- **No second dashboard:** the Events tab shows the district's or club's own events. New event, event groups and the event pages
  keep the same side menu, also from a direct link (`app/events/layout.tsx`, `lib/events/frame.ts`). Event groups and, for a
  Super Admin, the recycle bin are buttons on that page.
- "All districts and clubs" and "Approvals" are Super Admin pages (`RoleGate`); others are sent to their own dashboard.
- When Events cannot be reached the page shows only that message, without buttons that would fail.
- The `/events` admin pages now sit inside `FeatureGate` and `RoleGate`; before, the root frame took them for public pages.
- Check: `kb/tools/events_everywhere_e2e.py`.

## 2026-12-16: One Contacts page; Report Builder tab removed for good
- **Friends is a contact type only** (owner: "keep one thing"). The "Friends of the club / district" button and page are gone from
  web admin; `/contacts/friends` redirects to `/contacts`. Type "Friend" in the Contacts filter shows them, and the API still keeps
  the "Friends of the club / district" email group. The app's Friends screen is unchanged.
- **Report Builder** is opened from the button on E-Governance > Reports only (owner 9 Dec). Its menu entry had come back as a
  `defaultOff` entry on 10 Dec, so the testing switch showed it as a tab. The entry is deleted from both `nav.ts` files.

## 2026-12-16: district Committees merged into District Committee

- Owner: one page. Each committee group and sub-group on District Committee has its private documents and committee email.
  The separate Committees entry is gone; `/district-admin-dashboard/committees` redirects.
- Sub-groups are a third committee type (`subgroup`) in `CommitteeService`. No schema change: `committee_kind` holds it.
- "Sits under" is gone for districts, sub-groups replace it. The API refuses a move of a district committee (400).
  `district_committee_group.fk_parent_group_id` is no longer read; its values are kept.
- For a Rotary year the admin does not hold, the upload and compose forms are hidden.
- Club Committees behaves as before and shares the two cards (`components/committees/CommitteeFilesAndEmail.tsx`).
- App: "Committee files and email" (district quick link) and "My committees" follow the `committees` feature only, not the
  club menu switch, so a district committee member can open the files. Both lists include sub-groups.
- Check: `kb/tools/enhanced_committees_e2e.py`.

## 2026-12-16: Surveys are pushed to phones
- A published survey goes out as a phone push once, when it opens (checked every minute, `Push/SurveyPushBackgroundService.cs`), to the
  people in its audience who are signed in on a phone and did not switch push off. A tap opens that survey (`/surveys/{id}`); older app
  versions only open the app. No email. Edits to a published survey send nothing.
- Surveys published before this change count as sent. Super Admin > Push Logs shows surveys and can resend an open one.
- Database: `database/maintenance/2026-12-16-survey-push.sql` BEFORE the new API starts (undo: `-down.sql`).
- Tests: `api.Tests/SurveyPushTests.cs` (needs `ROW_TEST_DB`), `mobile/test/survey_push_test.dart`.

## 2026-12-16 (evening): event website instead of a form page

- **`/e/<slug>` is the event's website** (`components/events/EventSite.tsx`, `EventSiteSection.tsx`, rules in
  `lib/events/eventSite.ts`): opening with picture or large date, date and place, the builder's sections, contact, Register
  buttons. Without a landing page it is built from the event's details. Empty sections and items are left out.
- **The form is only on `/register/<slug>`**, with a link back. Preview and invitation tokens are kept between the two.
  A closed, externally handled or already registered event shows a message instead of the button.
- **Builder**: main colour, and picture upload for the banner and speakers (was: picture address fields).
- **Fixed**: a package's Description was dropped on save, because Events stores package text as `features`. The box is now
  "What is included", one line each. Text typed there earlier was never stored.

## 2026-12-16 (night): a guide for everyone in the documentation

- Settings > "Guide and documentation" (was "Documentation and QA") opens on a Guide in plain words: what ROW is, a "Choose who you are"
  list, 49 topics (what, why, how by role, good to know) and a word list. The old sections are under "Technical reference".
- Text: `admin/src/app/document/guideTopics.ts`. Menu names are read from the real menus (`guide.ts`), with the live
  hidden/shown state from Super Admin > Menus.
- Search covers the guide, ignores filler words ("how do I ...") and puts the best hit first.
- `guide.test.ts` fails when a club, district, AG or Super Admin menu page has no topic.
- No API or database change. Still Super Admin only.

## 2026-12-18: page changes run behind a curtain, no white loading screen

- Owner: no click may show a "page load"; use a curtain transition like motion.dev's "curtains, mixed". The old
  `NavigationLoader` put a white screen with a spinner over every page on every link click, tabs included (AG and club
  dashboards excepted).
- `admin/src/components/NavigationLoader.tsx` is now the curtain: six navy blinds close from the top, one after another,
  over the old page; the link's navigation is held until they are closed; then the whole curtain wipes away upwards.
  A loader appears on the curtain only when the next page takes longer than 250 ms after the cover. Everywhere, all roles.
- No curtain for tabs: a link that only changes the query (`?tab=`), or one inside `role="tablist"` or
  `data-curtain="off"` (AgShell section tabs, HeroTabs such as Settings > System), swaps in place with the existing crossfade.
- The AgShell view-transition crossfade is switched off while the curtain is up (`styles/page-transitions.css`): the
  browser paints view transitions above every element, so the new page showed through the closing curtain.
- Full page reloads removed: member table row click (`router.push`), Club Committees "Open Sub Groups", and internal links
  on the legal, about, contact and invite pages (now `<Link>`).
- Buttons too: every `useRouter` now comes from `admin/src/lib/curtainRouter.ts` (same API as Next's). `push` / `replace`
  to another page close the curtain first; a query-only change goes at once. 226 files had their import switched.
- Checks: `kb/tools/page_curtain_e2e.py` (browser, in `feature_checks.json` as `page-curtain`) and
  `admin/src/lib/curtainRouter.test.ts`.
- Not changed: page data that loads after the page appears still shows each page's own skeleton.
