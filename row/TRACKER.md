# ROW work tracker

One list of all ROW work: done, to do, blocked and removed, across frontend (admin web, public sites), backend
(API, workers), database and mobile app. Update the row when work moves. Started 2026-10-22. **Last updated
2026-11-17.** Live date 30 Nov 2026; work to be complete by 23 Nov.

Since the 28 Oct crawl: simulated payment gateway for all five money flows (11-04), localization service and UI
label glossary in 7 languages (11-04 to 11-13), RIZones pull build (11-06 to 11-13: year-wise admin rights, AI
assistant), production schema catch-up script (e451e4c), District and Club subscriptions behind
`Subscriptions:Enforce` = off (11-16), and on 11-17: security, backend and frontend audit fixes, UTC time storage
(code done, production migration pending), RIZones legal texts with the ROW name, district time zones on
production (483 districts), a full review of all 7 translations, and split sentences that always showed in English
(app and web) now translated.

Sources: `document/ROW Build Specification.docx` v4.1, `document/ROW Platform Build Decisions for Engineering.docx`,
the module sheet "RotaryIndia_Modules_and_Labels" (Google Sheet), decisions in memory and `PENDING-WORK.md`.
Plans: `docs/superpowers/plans/2026-10-22-web-completion.md`, `docs/superpowers/plans/2026-10-22-row-spec-remaining-build.md`.

Status words: **Done**, **In progress**, **To do**, **Blocked** (says on what), **On hold** (payments, until
Stripe), **Removed**.

## 1. Summary

| Area | Done | In progress | To do | Blocked / on hold |
|---|---|---|---|---|
| Existing modules, web (93 in scope) | 84 pages exist (+8 app-only, 1 removed); crawled as Super Admin, Club Admin, District Admin, AG | | Manual tests (OMS page 9, Testing) | 7 payment modules: built on the simulated gateway, wait for Stripe |
| Existing modules, mobile app | 59 | | none: the 28 Super Admin tools stay web-only (decision), duplicate check runs in the API | 7 payment modules: as web |
| Subscriptions (KIS/ROW/SUB/01) | Gate, purchase, jobs, screens, e2e (2026-11-16) | | | Prices, club website USD price, wildcard DNS; `Subscriptions:Enforce` stays off until the owner decides |
| Translation (8 languages) | Runtime translation, glossary 4,638 labels, full review of all 7 languages, split sentences fixed (2026-11-17) | | Native-speaker check | |
| UTC time storage | Code, tests, migration tool rehearsed on a copy (2026-11-17) | | Production window (see section 7) | Waits for the owner to stop the site |
| Skipped modules (14 sheet rows) | Removed completely (2026-10-22/23) | | Drop leftover objects on prod: `database/maintenance/2026-10-23-drop-removed-modules.sql`, user go-ahead | |
| Phase 1 web hardening | 7 of 7 | | | |
| New spec modules (section 5) | N1-N13 web + API + app (flags off until a SuperAdmin turns them on) | | | 9 items blocked (section 6) |
| Launch items (section 7) | 4 | | 5 | 3 |

## 2. Skipped modules: remove completely

User decision 2026-10-22: skipped modules leave **no trace and no way to reach them**: no page, menu entry,
route, API endpoint, service, DTO, app screen, role option or seed row. This replaces the 2026-10-21 approach
(code kept, hidden, API 404). Database tables: dropped from the schema in `DatabaseInitializer` / `database/*.sql`;
dropping them on the live production database needs the user's go-ahead first (it deletes data).

| # | Skipped module (sheet) | FeatureGate key | Code today (files that mention it: API / admin / app) | Status |
|---|---|---|---|---|
| S1 | Club Moderator Dashboard, Project Approval (Moderation) | `club_moderation` | 24 / 26 / 13 | Done 2026-10-23: API, admin, app, schema; approval columns and Club Moderator Assignment removed too |
| S2 | RI Director Dashboard, Zone / RI Director Reports | `ri_director` | 34 / 51 / 31 | Done 2026-10-23: incl. Settings > RI Director Management, RI scope traces, the all-zones Performance Report (user: remove) |
| S3 | Zonal Dashboard | `zonal_dashboard` | 7 / 13 / 6 | Done 2026-10-23 (with S8) |
| S4 | Zonal Awards | `zonal_awards` | 15 / 14 / 5 | Done 2026-10-23: 5 tables, zone flag, Is_healthy_club leave the schema |
| S5 | Goal Lock / Unlock | `goal_lock` | endpoints in goal setting | Done 2026-10-23: club, district, zone and bulk locks |
| S6 | Goal Setting Roles | `goal_setting_roles` | 7 / 4 / 1 | Done 2026-10-23: goal imports moved to /settings/goal-imports; every SuperAdmin gets Goal Overview |
| S7 | Directory Data Collection | `directory_data_collection` | removed: API (4 files deleted, report sections, search), admin (settings + public pages, report rows), app report tiles, schema | Done 2026-10-22; 3 empty tables left in old DBs, drop after release |
| S8 | Direct Beneficiary Approvals, Direct Beneficiaries Limit | `direct_beneficiaries` | 25 / 27 / 2 | Done 2026-10-23: also SystemSettingsController (no caller left, read any setting) |
| S9 | PPH Camps | `pph_camps` | 21 / 30 / 20 | Done 2026-10-23 |
| S10 | Categories & Sub-categories (editing the masters) | `category_masters` | edit pages + write endpoints only; project forms keep reading categories | Done 2026-10-23, widened by the user: projects have no Category / Sub-category at all, Area of Focus only |
| S11 | Market Place | `marketplace` | removed: API, admin, app, seed; existing tile soft-deleted by the initializer | Done 2026-10-22 |
| S12 | Roles left without a module: ClubModerator, RIDirector, ZonalCoordinator | | auth, role lists, write guard; prod has no member with these roles (checked 2026-10-22) | Done 2026-10-23: roles 4, 5, 7 out of code and seeds; ids stay reserved |
| S13 | WhatsApp (no WhatsApp in ROW) | | sending removed 2026-10-19; WhatsApp-named DB columns and the WhatsApp Log page remain | Done 2026-10-23: WhatsApp columns, log, procedures; SMS leftovers too |
Confirmed by the user 2026-10-22: every S row above, including Club Moderator Dashboard (red on "Modules by Role",
green on "District Admin": red wins), S12 roles and S13 WhatsApp leftovers.

Done when: a search of `row/api`, `row/admin`, `row/mobile`, `row/workers` for each module's names finds nothing,
the API and admin build, and the crawl shows no request to a removed path.

## 3. Existing modules (the module sheet, 93 in scope)

Web page: the admin page exists. API + DB: endpoints and tables exist (not re-verified one by one). Mobile app:
matched by screen names in `row/mobile`. Error crawl: result of `kb/tools/admin_crawl.py` (2026-10-28: SuperAdmin, Club Admin, District Admin and AG, 319 pages each, every problem rechecked clean; the 6 switched-off modules crawled with their switch on, as SuperAdmin and their roles).

| # | Category | Module | Scope | Web page | API + DB | Mobile app | Error crawl | Next step |
|---|---|---|---|---|---|---|---|---|
| 1 | Communication | Announcements | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 2 | Communication | Club & District Calendar | In scope | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 3 | Communication | District Events | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 4 | Communication | Documents | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 5 | Communication | Login Announcement | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 6 | Communication | Mass Email | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 7 | Communication | Newsletters | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 8 | Communication | Notification & Privacy Settings | In scope | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 9 | Communication | Push Notifications | In scope | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 10 | Communication | Sub Groups | Flagged off | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 11 | Communication | Upcoming Events | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 12 | Communication | Web Links | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 13 | Dashboard | Assistant Governor Dashboard | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 14 | Dashboard | Club Dashboard (Overview) | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 15 | Dashboard | District Dashboard (Overview) | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 16 | Dashboard | Login & Role-based Home | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 17 | Dashboard | Member Mobile Home | In scope | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 18 | Dashboard | SuperAdmin Settings Hub | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 19 | E-Governance | AG Reports | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 20 | E-Governance | CMR Submission Email Settings | Flagged off | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 21 | E-Governance | Club Award Status & My Rotary Status | In scope | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 22 | E-Governance | Club Excellence / Youth Tracking | Flagged off | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 23 | E-Governance | Club Monthly Report | Flagged off | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 24 | E-Governance | Club Report / Annual Report | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 25 | E-Governance | District Awards (Citation) | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 26 | E-Governance | District Report | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 27 | E-Governance | OCV / Governor Visit | Flagged off | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 28 | Foundation/TRF | Foundation Data Import | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 29 | Foundation/TRF | Foundation Goals | Flagged off | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 30 | Foundation/TRF | TRF Contributions | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 31 | Goal Setting | Club Goal Setting | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 32 | Goal Setting | District Goal Messages | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 33 | Goal Setting | District Goal Setting | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 34 | Goal Setting | Goal Overview (Oversight) | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 35 | Goal Setting | Membership & Youth Goal Import | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 36 | Goal Setting | Membership Goal | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 37 | Logs | Audit Log | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 38 | Logs | Email Log | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 39 | Logs | Login Logs | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 40 | Logs | Push Notification Logs | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 41 | Logs | WhatsApp Log | Removed (no WhatsApp) | Removed | Removed | Removed | Pending | Done |
| 42 | Membership | Add / Edit Member | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 43 | Membership | Assistant Governor Assignment | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 44 | Membership | Attendance | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 45 | Membership | Board of Directors | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 46 | Membership | Club Leadership Master | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 47 | Membership | Club Moderator Assignment | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 48 | Membership | Clubs Management | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 49 | Membership | District Committee | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 50 | Membership | Duplicate Member Check | In scope | Done | Exists | Done (the API check also runs on app adds) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 51 | Membership | Global Member Search | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 52 | Membership | Global Search | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 53 | Membership | Greetings (Birthdays & Anniversaries) | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 54 | Membership | Honorary Members | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 55 | Membership | Members Directory | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 56 | Membership | Membership Analytics | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 57 | Membership | My Profile | In scope | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 58 | Membership | Past Presidents | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 59 | Membership | Potential Members | In scope | App only | Exists | Done | n/a (app only) | Manual test in the app (OMS page 12) |
| 60 | Membership | Rotary Network | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 61 | Membership | Zones Management | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 62 | Payments & Dues | Credit Management | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 63 | Payments & Dues | District Dues | On hold (payments) | Done | Exists | Done | Pending | Wait for Stripe |
| 64 | Payments & Dues | Dues Approval | On hold (payments) | Done | Exists | Done | Pending | Wait for Stripe |
| 65 | Payments & Dues | Event Payment Links | On hold (payments) | Done | Exists | Done | Pending | Wait for Stripe |
| 66 | Payments & Dues | Membership Dues (Club Dues) | On hold (payments) | Done | Exists | Done | Pending | Wait for Stripe |
| 67 | Payments & Dues | My Membership Dues | On hold (payments) | Done | Exists | Done | Pending | Wait for Stripe |
| 68 | Payments & Dues | Payment Gateway Setup | On hold (payments) | Done | Exists | To do | Pending | Wait for Stripe |
| 69 | Payments & Dues | Wallet & Credits | On hold (payments) | Done | Exists | Done | Pending | Wait for Stripe |
| 70 | Reports | Daily Stats Report | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 71 | Reports | District Performance Report | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 72 | Reports | Platform Reports | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 73 | Service Projects | Avenues of Service | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 74 | Service Projects | District Projects | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 75 | Service Projects | Project Categorization & Area of Focus | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 76 | Service Projects | Public Image Initiatives | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 77 | Service Projects | Rotary.org Project Sync | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 78 | Service Projects | Service Projects | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 79 | Settings/Masters | Club & District Module Assignment | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 80 | Settings/Masters | Currency & Funding | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 81 | Settings/Masters | Designations | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 82 | Settings/Masters | District Governor / Intl President / RI Director Masters | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 83 | Settings/Masters | Event Masters | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 84 | Settings/Masters | Mobile App Version & Maintenance | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 85 | Settings/Masters | Module Master & Categories | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 86 | Settings/Masters | Rotary Years | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 87 | Settings/Masters | Rotary.org Sync | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 88 | Settings/Masters | Static Pages (About, Contact, Tutorial) | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 89 | Settings/Masters | Super Admin Role Config | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 90 | Website | Club Website | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 91 | Website | District Website | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 92 | Website | Website Management (All) | In scope | Done | Exists | Web only (Super Admin tool) | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |
| 93 | Website | Website Purchase & Themes | In scope | Done | Exists | Done | Clean 2026-10-28, 4 roles | Manual test (OMS page 12) |

## 4. Phase 1: web hardening (in progress)

| # | Task | Status | Notes |
|---|---|---|---|
| P1 | Off modules redirect to the role home, no "Not available" page | Done | `admin/src/components/FeatureGate.tsx`, 2026-10-22 |
| P2 | Read guard: club and district reads limited to members and managers | Done | `api/Services/ScopeWriteGuardMiddleware.cs`; e2e `kb/tools/scope_read_guard_e2e.py` 7/7 pass |
| P3 | Error crawl tool | Done | `kb/tools/admin_crawl.py` |
| P4 | Error crawl as SuperAdmin, fix every finding | Done 2026-10-23 | 319 pages crawled on the merged tree; 6 flagged were dev-server compile noise, clean on re-probe |
| P5 | Crawl as District Admin, Club Admin, AG | Done 2026-10-26 | local test logins (`kb/tools/local_test_logins.py`); 319 pages each: 17 / 36 / 41 flagged, now 0 / 0 / 1 after `components/RoleGate.tsx` (Super Admin, district and club-manager pages), the goal-report club list and the provisioning card. Left: an AG on a club dashboard is refused the club's credit balance (manager-only, ignored by the page) |
| P6 | e2e scripts use accounts from env vars | Done 2026-10-23 | every `kb/tools/*_e2e.py` takes `<api> <port> <db>` and signs JWTs; 30 scripts, 1,250 checks PASS |
| P7 | Reads where the club / district id is in the query string, not the URL | Done 2026-10-23 | 758 GET routes reviewed, 77 fixed; follow-ups in STATUS-REPORT (nested ids under the club prefix) |

Crawl findings (SuperAdmin, 2026-10-22):

| # | Finding | Where | Status |
|---|---|---|---|
| F1 | Pages call the Foundation Goals API while that module is flagged off (404) | club admin dashboard, every tab: `api/club-foundation-goals/list` | Done 2026-10-23 |
| F2 | Pages call the Club Monthly Report API while flagged off (404) | club e-governance, `clubs/[id]/club-monthly-report` | Done 2026-10-23 |
| F3 | SuperAdmin opens the club admin dashboard with club id 1 (no club picked) | `api/clubs/1/...`; `rotary-org-credentials` answers 403 | Done 2026-10-23 |
| F4 | AG pages reachable by a non-AG (404 / 403) | `/ag-dashboard/*`, `/ag-reports` | Done 2026-10-23 |
| F5 | `rotary-org-terminated-members` answers 400 | `clubs/[id]/club-report/v2` | Done 2026-10-23 |
| F6 | Session drops to `/login` on some pages | AG dashboard, club monthly report | Done 2026-10-23 |
## 5. New spec modules (Build Specification v4.1)

Web = admin pages + public sites. All To do unless noted.

| # | Module | Spec | API | DB | Web | Mobile app | Notes |
|---|---|---|---|---|---|---|---|
| N1 | Membership fields: designations, duplicate check, sub-committees | 3.12, #9 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (my designations, read-only) | designations entered by hand until RI access |
| N2 | Grants | 3.8, #17 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (club grant applications: new, edit, submit, comments) | |
| N3 | Contacts, prospects, growth, invite prompts | 3.13, #18, #33, #34 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (prospect stage + notes, guest invite link) | join form as a plain form until C8 |
| N4 | Volunteers and speakers | 3.13, #20 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (volunteer sign-up, my meeting duties, club speakers) | |
| N5 | Communication upgrades, member language, Governor note | 3.10, #7, #24, #25 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (email / push consent; language choice with N13) | Brevo webhook |
| N6 | Multilingual websites, Rotaract template, RI themes | 3.11, #8 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | n/a | |
| N7 | Planning mode without RI or payment | 3.1, #1, #5 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (next-year workspace, read-only) | flag planning_mode; cut-over RI steps stubbed |
| N8 | Meetings: pasted links, calendar, compliance | 3.17, #23, #31 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (calendar feed link) | Zoom / Google blocked |
| N9 | Engagement: milestones, PHF, spotlight, escalation, celebration | B.2-B.4 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-26 (highlights, celebrations, follow-ups labelled in the feed) | feed + email; push blocked |
| N10 | Live target dashboard | B.3, #30 | Done 2026-10-23 | n/a | Done 2026-10-23 | Done 2026-10-26 (club + district targets) | lock flow red on the sheet |
| N11 | Chat | 3.10, #19 | Done 2026-10-23 | Done 2026-10-23 | moderation only | Done 2026-10-26 (direct + group chats, polling every 5 s, report) | |
| N12 | Time zones and formats (district zone, UTC, no IST) | guide pkg 4 | Done 2026-10-23 | Done 2026-10-23 | Done 2026-10-23 | Done (dates in device locale) | meeting and volunteer slot forms round-trip in the club zone (2026-10-28); UTC branch to check on staging |
| N13 | App language switch through the translation API | 3.3, guide pkg 13 | n/a | n/a | Done (live translation) | Done 2026-10-26 (Settings > Language; app text only, data stays as entered) | provider: `TRANSLATE_PROVIDER` on the admin, owner picks |

## 6. Blocked or on hold

| Item | Spec | Waiting on |
|---|---|---|
| Payments: Stripe, fees, refunds, webhooks; dues invoices; donations; wallet | 3.4-3.6, #4, #5, #14, #16, #21 | On hold: Stripe meeting not held yet. All five money flows already run through one gateway seam with a simulator (2026-11-04) |
| Subscription prices, club website price in USD | KIS/ROW/SUB/01 | owner |
| ~~Brevo key on the server~~ | | Done (owner 2026-12-04): mails are sent and received on the test server |
| Club sites and district sites | | Done and live on the test server (owner 2026-12-04): wildcard DNS works, district themes live. SSL is not attached on purpose; it goes on at the production move |
| Events inside ROW, form builder, QR check-in | 3.7, #15, #22 | 2026-12-01: built as ROW module over ROW's own Kaizen Events instance (plan `docs/plans/2026-12-01-events-qr-integration.md`); live-tested locally; waits: Events branch merge, browser/phone pass, Stripe for payments, server install |
| RI outbound sync, reason codes, officer titles, reconciliation | 3.2, #2, #9 | Rotary.org live login works since 2026-11-13 (server `web.config`); these items still to review against it |
| Roster snapshot and Foundation report imports | 3.2 | a real My Rotary export file |
| Data migration, booth mode, ClubRunner site importer | 3.9, #6 | real ClubRunner / DACdb exports |
| Zoom / Google meeting creation and attendance | 3.17 | Zoom and Google OAuth apps |
| Push notifications | many | Firebase project `roww-54213` exists (config files outside git); real sends to check on devices |
| Pen test, load test, CDN, support desk | 3.18, #13 | not started; IIS test host runs since 2026-10-30 |
| Translation check of the 7 languages | 3.3 | Owner 2026-12-04: there are no native speakers; Claude owns correctness of every translated string |

## 7. Launch items (build guide)

| Item | Status |
|---|---|
| Brand configuration | Done (verify "done when") |
| Master data seed files | Done (verify) |
| Privacy: export, erasure, consent, audit | Done |
| Rotary.org sync from configuration | Done (2026-10-21) |
| Phone E.164 | Done |
| Locale, time zone, currency | Done (N12, 2026-10-23) |
| App build and store listings | To do: Android debug build works; iOS needs a Mac build (the `AppDelegate.swift` time-zone channel is not compiled yet); store listings `com.kaizen.roww` |
| UTC window on production | To do, owner stops the site: backup (taken 2026-11-17), `database/maintenance/utc_migration.py --apply`, deploy the new build, re-run the UI label glossary SQL, smoke test |
| Drop leftovers of removed modules on production | NOT RUN, owner 2026-12-04: leave the prod data alone; instead nothing in the project may use or show a removed module until the owner says so. Warning: the script's S5/S6 drop `goal_*` tables, which the goal module ported on 2026-11-20 now uses, so it must not run as it is |
| Smoke suites for regression | Done 2026-10-26: `kb/tools/smoke_all.py` runs the 31 e2e scripts, 31/31 PASS on row_prod_copy |
| Prod schema catch-up (tables the code has, prod lacks) | Script ready (`e451e4c`, 15 tables); run with the next deploy |
| Secret scan, rotate committed demo passwords (repo is public) | Scan done 2026-10-26: no keys, tokens or private keys in history; old e2e scripts hold demo-account passwords (the dropped demo DB and the local SuperAdmin): change any such password on production before go-live (owner) |
| Payments, club subdomains | Blocked / on hold |

Dates (user, November): go live 30 November 2026, work complete by 23 November. The build guide's 28 Oct freeze and
15 Nov launch no longer apply.
