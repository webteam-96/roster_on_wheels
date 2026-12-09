# Web-to-app parity (2026-12-07)

Goal: every capability the web admin gives a non-Super-Admin role (member, club admin, district admin / DG, AG) is
also in the Flutter app (`row/mobile`). Super Admin tools (`/settings/*`, `/admin/*`, zones, tenants) stay web-only by
decision. Removed modules (TRACKER.md §2, flags off) are not added. Member payments stay hidden
(`kMemberPaymentsEnabled=false`).

The "215 gaps" list of 4 Dec was not saved. This list is rebuilt from the web side menus
(`admin/src/app/{club-admin-dashboard,district-admin-dashboard,ag-dashboard}/nav.ts`) and the `clubs/[id]/*` /
`districts/[id]/*` module pages, compared with the app's routes (`core/routing/app_router.dart`) and the API paths the
app calls. One row is one user-visible capability, not a page; the old v1/v2/v3 page copies count once. A rough
endpoint diff (scratch script `gap.py`: API paths each web page reaches through `services/api.ts` vs `/api/...`
strings in `lib/`) was used as a pointer, then checked by hand.

Status: **done** = in the app before today; **wired** = screen was in the uncommitted copy from E:\websites\row but
not reachable, now routed and given a tile; **built** = built today; **partial** = the member or read side is in the
app, the managing side is not; **missing** = not in the app. Priority: P1 daily club-admin / member work, P2 regular
admin work, P3 rare district setup and reports.

No gap needs a new API endpoint: every row below has endpoints in `row/api/Controllers` (live API answers 401, not 404,
for the ones probed). So "needs API" = 0.

## Club admin

| # | Web page / capability | Role | App status | API endpoints | Priority |
|---|---|---|---|---|---|
| C1 | Club dashboard overview (+ growth card) | CA | done | club-admin-dashboard/* | P1 |
| C2 | Member Insights (age bands, last sign-in) | CA | **built** | GET clubs/{id}/member-insights/{ages,logins} | P2 |
| C3 | Membership / directory, add and edit member, honorary | CA | done | clubs/{id}/members, members/* | P1 |
| C4 | Member Lists (smart lists, tags, custom profile fields, list mass email/export) | CA | **built r2** (lists + members + member tags, tags, profile fields, list mass-email draft; CSV export web-only) | clubs/{id}/smart-lists/*, tags/*, profile-fields/* | P2 |
| C5 | Contacts (CRUD, groups, import, duplicates/merge, invite to event, export) | CA, DA | **built r2/r4/r5**: CRUD, type filter, groups, tags, Excel export (r4); duplicates + merge, invite a group to an event (mass email draft) (r5). Import: web-only, by design (file mapping wizard) | {clubs,districts}/{id}/contacts/*, contact-groups/* | P2 |
| C6 | Guest invite prompts | CA | **wired** | clubs/{id}/invite-prompts/* | P2 |
| C7 | Profile update requests | CA | **wired** | clubs/{id}/profile-updates/* | P2 |
| C8 | Password reset log | CA | **wired** | GET clubs/{id}/password-resets | P3 |
| C9 | RI Data: officers compare, transfer-in | CA | **built r5**: RI officers compare (before), transfer in (add, create or link one RI-listed person) | clubs/{id}/ri-tools/{officers,transfer-in} | P3 |
| C10 | Board of directors, officer progression | CA | done | clubs/{id}/board-of-directors, officer-progression/* | P1 |
| C11 | Committees admin (tree, documents, messages) | CA, DA | **built r3** (tree per Rotary year, move under another, open; document upload and remove in the committee screen) | committees/tree, committees/{kind}/{id}/* | P2 |
| C12 | Past presidents | CA | done | clubs/{id}/past-presidents | P3 |
| C13 | Attendance, standing, calendar feed | CA | done (feed sheet from E: copy, wired in attendance) | clubs/{id}/attendance/*, calendar feed | P1 |
| C14 | Speakers and meeting duties (assign duties) | CA | **built r2** (assign, list, delete duties) | clubs/{id}/meeting-duties/* | P2 |
| C15 | Speaker bureau (bookings, ratings) | CA, DA | **built r5**: club bureau, booking, rating, cancel (before); district bureau management: list, reject, edit, add, delete. Hiding single rating comments still web | speaker-bureau bookings/ratings | P3 |
| C16 | Club upcoming events incl. event types, templates, repeats | CA | done (EventSetupSheet from E: copy) | clubs/{id}/upcoming-events, event-setup | P1 |
| C17 | Service projects and public image (5 avenues + projects) | CA | done | clubs/{id}/projects, avenue pages | P1 |
| C18 | Volunteer sheets admin (create sheets, slots) | CA | **built r2** (create, edit with slots, delete); hours entry, archive, copy web-only | clubs/{id}/volunteer-sheets/* | P2 |
| C19 | Service hours review (approve/reject) | CA | **built** | GET clubs/{id}/service-hours, POST .../{id}/review | P1 |
| C20 | Service hours report + Excel export, contributions | CA, DA | **built r4** (report by project/member/club with totals, Excel download; club project contributions add/delete per year) | {clubs,districts}/{id}/service-hours/report(/export), contributions | P3 |
| C21 | Youth programs admin (officers, clearances, participant status) | CA, DA | **built r5**: officers (add, remove), participant status, clearance dates (club and district). Adding a participant still web | youth/clubs/{id}/{officers,clearances,participants} | P3 |
| C22 | The Rotary Foundation (TRF entries, foundation goals) | CA | done | clubs/{id}/trf, club-foundation-goals | P2 |
| C23 | Foundation designations admin | CA, DA | **built r4** (club and district recognition report: PHF, Major Donors, Bequest Society); adding a designation stays the member's own screen | members/{id}/foundation-designations | P3 |
| C24 | Donation campaigns admin, receipt letter | CA, DA | **built r5**: campaigns list, add, edit, delete, donations Excel (club and district). Campaign image upload still web | donations campaigns/* | P3 |
| C25 | Grants (applications, attachments) | CA | **built r3** (files: add, open, remove while the stage allows) | grants/* | P2 |
| C26 | Goal setting (club goals, monthly) | CA | done | mobile/goal-setting/* | P1 |
| C27 | Targets + target proposals | CA, DA | done | {clubs,districts}/{id}/targets(/proposals) | P2 |
| C28 | RCC goals / Rotary.org sync report | CA, DA | **built r5**: Rotary.org and RCC goals reports (Excel) for the club; district: all clubs | goal-setting-rotary/*, rcc-goals/report/* | P3 |
| C29 | District set goals (club answers, monthly, report) | CA | **built r2** (club goals + answers); monthly and report views web-only | goal-flow/district-set-goals/club/* | P2 |
| C30 | E-Governance: CMR, OCV/GOV, district awards, club report | CA | **built r5**: OCV report Word and Excel download (CMR Word and club annual report were there) | clubs/{id}/monthly-reports, ocv-gov/*, club-report/* | P2 |
| C31 | Report builder (build, run, send) | CA, DA | done (round 7): name and source, columns, filters, group and sort, monthly email; run, Excel / CSV / PDF export, save, edit, delete, email now | {scope}/{id}/custom-reports/{catalog,run,export,send} | P3 |
| C32 | Communication: announcements, newsletters, documents, weblinks, sub groups, greetings, bulletins, stories | CA | done | clubs/{id}/* | P1 |
| C33 | Mass email incl. attachments and languages | CA, DA | done (extras from E: copy, wired in both mass email screens) | {scope}/{id}/mass-emails/*/attachments, comms | P1 |
| C34 | Surveys and polls admin (create, edit, results) | CA, DA | **built r2** (create, edit, publish, close, delete, results; CSV export web-only) | surveys/* | P2 |
| C35 | Engagement (spotlight cards approve) | CA, DA | **wired** (club tile + district quick link) | {scope}/{id}/engagement/cards, engagement/spotlight-cards/* | P2 |
| C36 | Engagement settings (district) | DA | **built r3** (milestone years, Governor message) | districts/{id}/engagement/settings | P3 |
| C37 | Birthdays and anniversaries | CA | done | clubs/{id}/anniversaries | P1 |
| C38 | Participation points rules and awards | CA | **built r5**: rules (settings) and manual awards per year; switch `participation_points` (off on test, not checkable live) | participation-points rules/awards | P3 |
| C39 | Member map, business directory + listing review | CA, DA | done (review screen from E: copy, wired) | business-directory/* | P2 |
| C40 | Chat moderation (reports, hide, mute, resolve) | CA, DA | **built** | {scope}/{id}/chat-moderation/* | P2 |
| C41 | Club dues (membership dues, members, offline) | CA | done | clubs/{id}/membership-dues/* | P1 |
| C42 | Accounts (chart, journal, reconciliation, budgets, P&L, vendors) | CA | **built r5**: chart of accounts (add, edit), vendors (add, edit), reports (income and expenses, balance sheet, budget, money owed) with Excel. Bank reconciliation, budget entry: web-only, by design (statement import and wide grids) | clubs/{id}/accounts/* | P3 |
| C43 | Payment accounts (Stripe Connect onboarding) | CA, DA | missing (payments wait for Stripe go-live) | payments/accounts/*, payments/coverage | P3 |
| C44 | District dues paid by the club | CA | done | club-dues/* | P2 |
| C45 | Wallet top-up | CA, DA | done | wallet | P3 |
| C46 | My club website (data, theme, purchase) | CA | done | clubs/{id}/website-data/*, website-purchase | P2 |
| C47 | Email settings (domains, templates, suppressions, opt-outs, usage) | CA, DA | **built r5**: settings, usage, sender domains (add, check DNS, delete), blocked addresses (unblock), opt-outs. HTML templates: web-only, by design (HTML editor) | {scope}/{id}/comms/* | P3 |
| C48 | Subscription (plan, status, buy) | CA, DA | **built r5**: plan status (club, district with flagged clubs). Buying waits for the payment go-live, like C43 | subscriptions/{club,district}/{id}, orders, prices | P3 |
| C49 | Privacy: former members erase | CA | **built r3** (former members list, erase with reason and typed name) | privacy/clubs/{id}/former-members, privacy/members/{id}/erase* | P3 |
| C50 | Year-end rollover (selection, undo) | CA, DA | done (selection from E: copy) | rollover/* | P3 |
| C51 | Meeting compliance (club read-only) | CA | **wired** | clubs/{id}/meeting-compliance | P2 |
| C52 | Event payment links | CA, DA | done | {scope}/{id}/event-payment-links | P2 |
| C53 | Rotary network: potential + terminated members, terminate member | CA | done (terminate screen from E: copy) | clubs/{id}/rotary-network/* | P2 |

## District admin / DG

| # | Web page / capability | Role | App status | API endpoints | Priority |
|---|---|---|---|---|---|
| D1 | District overview | DA | done | district-admin-dashboard/* | P1 |
| D2 | Member directory incl. assign/remove district admin, admin years | DA | **built r5**: district admins: make admin (years), change years, remove | districts/{id}/members/{id}/{assign-admin,remove-admin,admin-years} | P3 |
| D3 | Clubs list and club detail | DA | done | districts/{id}/clubs | P1 |
| D4 | District team: committee groups, sub-groups, members, officer progression | DA | done; **r6** reorder (5 lists), re-add as non-member; photo upload was already in the member form | districts/{id}/committee/* | P2 |
| D5 | AG management (assign clubs) | DA | done | districts/{id}/ag/* | P2 |
| D6 | Goal setting district + goal messages | DA | done | goal-setting/districts/*, district-messages | P2 |
| D7 | RCC and district goals, awards config (categories, criteria, points, clear/restore) | DA | **r6** RCC points built; web-only by design: Disha config (module off, Super Admin only), awards switch and clear/restore (Super Admin only) | disha-awards/*, districts/{id}/awards-* | P3 |
| D8 | Rotary.org goals sync | DA | **built r5**: status, start (saved or typed Rotary.org login), cancel | goal-setting-rotary/* | P3 |
| D9 | District set goals (setup, locks, monthly, reports) | DA | **r6** built: goals per club, section locks, monthly figures (r5 report) | goal-flow/district-set-goals/district/* | P3 |
| D10 | Escalation alerts and settings | DA | **built r3** (alert log by rule, settings) | districts/{id}/escalation/{alerts,settings} | P3 |
| D11 | E-Governance district matrix, CMR settings, exports | DA | **built r5**: CMR email settings (who gets a copy) (CMR, citation, reports before) | district-admin-dashboard/egovernance, cmr-email-settings, goals-excel | P3 |
| D12 | Projects / events (district projects, district events, online event link) | DA | done | districts/{id}/projects, district-events | P2 |
| D13 | Grants district review | DA | **built r3** (list by status; approve with amount and signature, other steps, comments, files to open; payments web-only) | grants (district) | P3 |
| D14 | Communication (announcements, newsletters, documents, upcoming events, greetings, weblinks, sub groups, mass email) | DA | done | districts/{id}/* | P1 |
| D15 | Job board review | DA | **built** | GET districts/{id}/job-board, PUT .../{id}/review | P2 |
| D16 | District dues | DA | done | districts/{id}/club-dues | P2 |
| D17 | District website (all sections) | DA | done | districts/{id}/website-data/* | P3 |
| D18 | Privacy requests (approve/reject, erase) | DA | **built r3** (approve erasure with confirm, reject) | privacy/requests/*, privacy/members/{id}/erase* | P3 |
| D19 | Meeting compliance (rule, per-club numbers) | DA | **wired** | districts/{id}/meeting-compliance(/rule) | P2 |
| D20 | Next-year planning (appointments, invites, cutover, onboarding kit) | DA | **r6** built: governor-elect actions on Next year (appoint, invite, revoke, onboarding kit, cut-over); a DA only reads, as the API allows | planning/districts/{id}/*, onboarding-kit/* | P3 |
| D21 | Goal oversight (zone/district goal overviews) | DA | **built r5**: goal oversight (Excel) on Goal Reports | goal-setting/*/oversight, district-report | P3 |

## AG

| # | Web page / capability | Role | App status | API endpoints | Priority |
|---|---|---|---|---|---|
| A1 | My clubs, club detail, district view, membership, projects, targets, TRF, youth, excellence tabs | AG | done | ag-dashboard/* | P1 |
| A2 | AG reports (Excel) | AG | done | ag/reports | P2 |

## Member

| # | Web page / capability | Role | App status | API endpoints | Priority |
|---|---|---|---|---|---|
| M1 | Account security (MFA, recovery codes) | all | done | account-security/* | P2 |
| M2 | Profile, privacy (my data), notifications, language, comms preferences | all | done | mobile/* | P1 |

## Counts

| | Count |
|---|---|
| Gaps (rows) | 78 (club 53, district 21, AG 2, member 2) |
| Done before today | 33 (7 of them finished by the E: copy and checked wired today: C1 growth card, C13, C16, C33, C39, C50, C53) |
| Wired today (E: copy screens that had no route or tile) | 6 (C6, C7, C8, C35, C51, D19) |
| Built today | 4 (C2, C19, C40, D15) |
| Remaining partial | 18 |
| Remaining missing | 17 |
| Needs API | 0 |

Exact remaining (not done, not wired, not built): C4, C5, C9, C11, C14, C15, C18, C20, C21, C23, C24, C25, C28, C29,
C30 (exports), C31, C34, C36, C38, C42, C43, C47, C48, C49, D2, D4 (extras), D7, D8, D9, D10, D11, D13, D18, D20, D21.

## Next, in value order

1. C34 Surveys admin (create/edit/close, results) for CA and DA.
2. C18 Volunteer sheets admin; C14 meeting duty assignment.
3. C4 Member lists / tags; C5 contacts management.
4. C29 District set goals for clubs.
5. C11 committees admin; C25 grant attachments.
6. The P3 rows (settings-like district and money pages) last; C43 waits for Stripe go-live.

## Files (app)

New: `lib/presentation/screens/member_insights/member_insights_screen.dart`,
`lib/presentation/screens/moderation/review_queue_screen.dart` (service hours review, job board review, chat
moderation on one queue screen), `test/parity_admin_screens_test.dart`.
Changed: `lib/core/routing/app_router.dart` (12 routes), `clubs/overview/widgets/club_egovernance_tab.dart` (8 tiles,
each behind its module switch), `districts/overview/widgets/quick_links_tab.dart` (4 links behind switches).

## Round 2 (2026-12-07, later)

Built on the review queue screen: it now takes an add button and per item form, delete and open actions
(`moderation/admin_form.dart`: one form page from field specs, incl. dates in the club's wall clock, UTC instants,
lists and repeating groups). New: `moderation/admin_lists.dart` (surveys admin + results, volunteer sheets, meeting
duties, member lists, tags, profile fields, contacts, contact groups), `goal_setting/district_set_goals_club_screen.dart`.
12 routes; club E-Governance tiles (volunteer/contact tiles behind `volunteers` / `contacts_growth`), district quick
links for surveys and contacts. Field names checked against the live API (ROW Test Club, district 5656); QA-0712
survey, sheet and list created through the same bodies and deleted. One mismatch fixed before shipping: the volunteer
sheet list is a summary (slotCount, filled, hours), the slots come from GET sheet/{id}.

Done this round: C4, C14, C18, C29, C34 (built), C5 (partial, CRUD part). Still open: C5 extras, C9, C11, C15, C20,
C21, C23, C24, C25, C28, C30 exports, C31, C36, C38, C42, C43 (Stripe), C47, C48, C49, D2, D4 extras, D7, D8, D9, D10,
D11, D13, D18, D20, D21.

## Round 3 (2026-12-07, evening)

On the same review queue / form screens. New in `moderation/admin_lists.dart`: `committeesAdminScreen` (Rotary years as
chips through `YearsGate`, GET committees/tree, PUT {kind}/{id}/parent), `AdminSettingsScreen` (one settings object:
GET, Edit form, PUT) used for escalation and engagement settings, escalation alerts, district grant review, privacy
requests, former members. `QueueAction.confirm` asks before a non-delete action (approve erasure).
`committees/my_committees_screen.dart`: upload document, remove when `canDelete`. `grants/grant_application_screen.dart`:
files section (API `attachmentKinds`), and a `districtId` mode for the district's review (approve takes amount and
signature). 8 routes; club tiles Committees (switch `committees`), Former Members; district quick links Grant
Applications (`grants`), Escalation Alerts and Settings (`escalation`), Engagement Settings (`engagement`), Privacy
Requests, Committees (`committees`). Field names checked against the live API (31753, district id 1); a QA-0712
committee document was uploaded and removed.

Done this round: C11, C25, C36, C49, D10, D13, D18. Still open: C5 extras, C9, C15, C20, C21, C23, C24, C28, C30
exports, C31, C38, C42, C43 (Stripe), C47, C48, D2, D4 extras, D7, D8, D9, D11, D20, D21.

## Round 4 (2026-12-07, night)

Device check of rounds 1-3 on emulator `kaizen_phone` against https://test.rosteronwheels.com (screenshots looked at):
club admin: Committees (years, open a committee, documents tab), Former Members: OK. Grant files: not checkable, ROW Test
Club has no grant application (no open cycle). District admin (5656): Grant Applications, Escalation Alerts, Escalation
Settings, Engagement Settings, Privacy Requests, Committees, Surveys, Contacts, Meeting Compliance, Engagement, Chat
Moderation, Job Board Review: OK (data or empty state, no overflow, back works). Contact Groups was not reached by the
scripted walk. Nothing needed fixing.

Built: `ReviewQueueScreen` takes `rows` (pick a list out of one report object per chip) and `exportUrl` (app bar
download, opened through `downloadAndOpenServerFile`). New in `admin_lists.dart`: `serviceHoursReportScreen`,
`serviceContributionsScreen`, `foundationDesignationsReportScreen`; contacts get the Excel download. 5 routes; club
tiles Service Hours Report, Project Contributions (switch `service_hours`), Foundation Recognition; district quick links
Service Hours Report (`service_hours`), Foundation Recognition. Live: a QA-0712 contribution was added and deleted;
both Excel exports answer 200 xlsx. Test: `test/parity_round4_test.dart`.

Done this round: C20, C23 (built), C5 (export). Web-only, by design: C5 contact import (column mapping wizard over a
spreadsheet). Still open: C5 duplicates/merge and invite to event, C9, C15, C21, C24, C28, C30 exports, C31, C38, C42,
C43 (Stripe), C47, C48, D2, D4 extras, D7, D8, D9, D11, D20, D21.

## Round 5 (2026-12-07, late night)

New `moderation/admin_more.dart` on the same blocks (ReviewQueueScreen, AdminSettingsScreen, YearsGate, admin form):
contact duplicates + merge, invite a contact group to an event (action on Contact Groups; makes a mass email draft),
RI transfer in, subscription status, chart of accounts, vendors, accounts reports (Excel), CMR email settings,
district admins, goal reports (`ReportDownloadsScreen`), Rotary.org sync, youth programs, participation points rules and
awards, district speaker bureau, email settings, email delivery, donation campaigns. `admin_form.dart`: `obscure`
(password field), year options read `yearLabel`. OCV report screen: Word and Excel download. 24 routes; club tiles
(behind `contacts_growth`, `goal_setting_rotary`, `youth_programs`, `participation_points`, `communication`) and
11 district quick links. Live (31753 / district 5656): two QA-0712 contacts merged through the app's body and deleted;
a QA-0712 donation campaign added, listed, exported (200) and deleted; a QA-0712 bureau speaker added, rejected and
deleted; invite-event body checked (404 for a missing event, QA-0712 group deleted); every report and Excel URL answers
200. Not written live: district admin assign/remove, CMR settings save, youth officers, comms settings (real records).
Test: `test/parity_round5_test.dart`.

Done this round: C5 (rest), C9, C15, C21, C24, C28, C30, C38, C42, C47, C48, D2, D8, D11, D21. Web-only, by design:
C42 reconciliation and budget entry, C47 HTML templates (plus C5 import from r4). Still open: C31 (report builder),
D4 extras (reorder, photo upload, add non-member), D7 (Disha/RCC goals and awards config; awards switch and
clear/restore are Super Admin only), D9 setup, locks, monthly entry, D20 (next-year planning), C43 (Stripe).

## Round 6 (2026-12-07, night)

Built on the same blocks: `districts/modules/committee/committee_tools.dart` (CommitteeToolsMenu: drag-to-reorder screen
over `PUT .../reorder {orderedIds}` for office-bearers, groups, group members, sub-groups, sub-group members; "Removed
with a non-sync club" queue with Add as non-member), on the More menu of the committee, group and sub-group screens
(managers only). `moderation/admin_goals.dart`: District set goals (chips Goals / Locks / Monthly; Set goals form per
club over `PUT district-set-goals/district/{id}`, Lock / Unlock all sections per club; actions only when the API says
`canEdit` / `canLock`) and RCC points (Edit when `canEdit`). Routes `/districts/:id/set-goals`, `/districts/:id/rcc-points`,
quick links under `goal_setting_rotary`. Next year screen: when the overview says `canManage` and the district is
planning (governor-elect), appoint DS/DT, invite PE/SE (member search over `committee/search-members`), revoke, email
the onboarding kit, run the cut-over. Test: `test/parity_round6_test.dart`.

Live (district 5656 = id 1): two QA-0712 office-bearers added, reordered through the reorder endpoint (order read back
B, A), refused for the club admin (403), deleted. Read only: non-sync-removed (200, empty), set-goals, locks
(`canLock` true), monthly, rcc-points (`canEdit` true, 26 items), planning overview (state live, `canManage` false for
the DA: planning writes are governor-elect / Super Admin only), awards-clear-status (`isSuperAdmin` false). Not written:
goals, locks, RCC points, planning (real records; 5656 is not planning). Device (emulator-5554, DA): committee More
menu, Reorder office-bearers (not saved), Removed with a non-sync club (empty), District set goals Goals and Locks,
RCC points: OK, no overflow in logcat. A 13 px overflow of the year bar from the new menu was fixed by moving the menu
beside the search field. Not seen on device: Monthly chip, the Set goals form, group / sub-group menus, Next year
actions (no planning district).

Done this round: D4, D7 (district part), D9, D20. Web-only, by design: D7 Disha config and awards switch, clear and
restore (Super Admin). Still open: C31 builder, C43 (Stripe).

## Round 7 (2026-12-07, night)

Built C31 in `custom_reports/custom_reports_screen.dart` (same routes `/clubs/:id/custom-reports`,
`/districts/:id/custom-reports`; tile and quick link renamed Report Builder, still hidden by the path switch). List of
saved reports with New report and a menu per report (Run, Email officers now, Delete with confirm); tap opens the
builder: a Stepper with Name and source (Rotary year for projects), Columns (checkboxes), Filters (field, condition by
type, value: text / number / date picker / Yes-No), Group and sort (group by, sort by Count or totals when grouped,
largest first, totals per group), Monthly email (day 1-28, Excel / CSV / PDF). Run opens the rows in a sideways
scrolling table; Save posts or puts `SaveCustomReportDto`; the app bar download posts the definition to `/export` and
opens the file (new `ApiClient.postBytes`). Definition helpers mirror `admin/src/lib/customReports.ts` (ops per type,
source switch drops foreign fields, problems said before the round trip). The API decides scope (club officers for a
club, district officers for a district; a club admin gets 403 on the district). Test: `test/parity_round7_test.dart`.

Live (club 31753 / district 5656 = id 1): catalog 200 (5 sources), run with columns + filter + sort (7 rows) and
grouped by gender sorted by count, district run grouped by club with a total; Excel and CSV export 200 with the right
content types; a QA-0712 report saved, read back and deleted (club), a second one saved from the device and deleted from
the device (district); club admin on the district catalog: 403. Device (emulator-5554, DA): all five steps walked, run
(42 rows, sideways scroll), grouped run with the total column, save and reopen, Excel download handed to Android, delete;
no RenderFlex overflow in logcat. Fixed on device: first field's floating label clipped at the top of each step, Add
filter button centred. Not seen: the emulator has no spreadsheet app, so the opened Excel file was not viewed; Email
officers now not pressed (no emails).

Done this round: C31. Still open: C43 (Stripe).
