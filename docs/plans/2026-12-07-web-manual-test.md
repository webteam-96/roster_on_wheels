# ROW web manual test (functional flows), live test server, 2026-12-07

Evaluator pass on https://test.rosteronwheels.com/admin, API https://test.rosteronwheels.com/api, public sites
http://rctcv.test.rosteronwheels.com and the district site (real address `d5656.test.rosteronwheels.com`; the
`rid5656` address in the brief answers "Website Not Configured" because no site is registered under that host).
Earlier passes (page crawls per role, scope checks, pen test) were not repeated.

Method: Python Playwright scripts (scratch: `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\webtest\`,
screenshots in `shots\`, `flows*\`, downloads in `dl\`). Per role: every side-menu page opened with API status
codes, JS errors, error text, search with a no-match term, export click + file check. Then create / list / edit /
delete flows on records named `QA-0712 ...` in district 5656 (id 1) and ROW Test Club (31753), validation with
empty forms, 375 px mobile, French, public sites.

## Coverage

| Role | Pages opened | Functional flows | Notes |
|---|---|---|---|
| Super Admin | 13 of 13 menu pages | search, export (Modules, Audit log) | read-only, as agreed |
| District Admin | 39 of 39 menu pages (run on 5656 and, first, on 5657) | add / edit / delete of announcements, upcoming events, newsletters, documents, contacts; validation; exports | |
| Club Admin | 47 of 47 menu pages | add / list / delete of announcements, upcoming events, newsletters, club service, potential members, documents, contacts; edit of announcements and contacts; validation; exports; 11 pages at 375 px; French | |
| Assistant Governor | 11 of 11 (6 menu pages, 3 hidden pages, `/ag-reports`, club detail x4) | search, sort, filters, pagination, drill-in, 19 exports, chart hover, 375 px, Spanish | first attempt refused (401); the later AG pass signed in fine (see "Assistant Governor" below). AG has no write actions, so no QA records. |

Totals: 99 menu pages opened without API 4xx/5xx or JS errors; 28 functional flows: 23 PASS, 5 FAIL/finding.

## Super Admin

| Module | Flow tested | Result | Evidence / finding |
|---|---|---|---|
| Global Search | search no-match term | PASS | `GET /api/admin/global-search?q=...` 200, "no results" text |
| Member Search, Districts, Clubs, Login Logs | open, search box | PASS (open) | no API errors; search is on Enter / button, not on typing (not a bug) |
| Modules | open, search, Excel export | PASS | search filters 25 -> 0 rows with empty message; `modules_2026-12-07_*.xlsx` 33 KB valid XLSX |
| Club Modules, District Modules, Features, Subscriptions, Reports, All Settings | open | PASS | no API errors (no writes, per rules) |
| Audit Log | open, Excel export | PASS | `audit_log_*.xlsx` 460 KB valid XLSX |

## District Admin (district 5656, id 1)

| Module | Flow tested | Result | Evidence / finding |
|---|---|---|---|
| Landing | sign-in landing district | FAIL (minor) | Account is admin of 5656 (id 1) and 5657 (id 483). `GET /api/dashboard/resolve-landing` lists 5656 first, but the session opens on **5657** (`auth_selectedDistrictId=483`), an empty district (0 clubs). Switching via the "District Admin: D5657" picker at the bottom of the menu works. |
| All 39 menu pages | open | PASS | 0 API errors, 0 JS errors; Events page redirects to Overview (Events module off, by design) |
| Clubs | search | PASS | `GET /api/clubs?search=...&districtId=1` 4 -> 0 rows |
| Membership, District Committee | search | PASS | search runs on Enter (`GET /api/districts/1/members?...search=` / `committee/members?...search=`) |
| Targets, Foundation, Club Dues | search | PASS | rows filter |
| Contacts | Excel export | PASS | `contacts-2026-12-07.xlsx` valid |
| Service Hours | Excel export | PASS | `district-5656-service-report-2026-27.xlsx` (on 5657 the file is named 5657: correct per selected district) |
| Report Builder | Excel export | not tested | button needs a report run first; no download without one (expected) |
| Announcements | empty submit | PASS | "Title is required.", no POST |
| Announcements | add (image), get, edit title, delete | PASS | POST 200 id 1778, PUT 200, title change persisted, DELETE 200. Stored publish 10:00 local as `04:30Z` (IST browser): UTC storage correct |
| Upcoming events | empty submit; add, edit, delete | PASS | "Title is required."; POST/PUT/DELETE 200 (id 2958) |
| Newsletters | add, edit, delete | PASS | id 1029 |
| Documents | add without file | PASS | "Please upload a file." alert, no POST |
| Documents | add PDF, list, delete via row "More actions > Delete" | PASS | ids 128, 130; listed on `/districts/1/documents`; DELETE 200 from the menu |
| Announcements list `/districts/1/announcements` | new item visible | PASS (by design) | list defaults to status "Published"; a record with tomorrow's publish date is not shown until the filter changes |
| Contacts | add, validation | PASS | empty name: "Please enter a name."; add POST 200 |

## Club Admin (ROW Test Club, 31753)

| Module | Flow tested | Result | Evidence / finding |
|---|---|---|---|
| All 47 menu pages | open | PASS | 0 API errors; Events and Participation Points redirect to Overview (module / flag off, by design) |
| Membership, Board of Directors, Privacy, Speaker Bureau | search | PASS | rows filter, empty message shown |
| Member Lists | search | PASS | filter runs on Enter (`POST /api/clubs/31753/smart-lists/preview`) |
| Board of Directors | CSV export | PASS | `board-of-directors-2026-27.csv` with header + 2 rows |
| Anniversaries | CSV export | PASS | `anniversaries-2026-12.csv` |
| Contacts | Excel export | PASS | valid XLSX |
| Report Builder | export | not tested | needs a report run first |
| Announcements v2 | add (image), list, edit, delete from list UI | PASS | ids 1777, 1779; edit persisted; UI delete -> `DELETE` 200, GET 404 after |
| Upcoming events v2 | add, list, delete | PASS | the form created 4 rows (ids 2954-2957) for one save: the harness picked a repeat option on the first radio group; all 4 deleted |
| Newsletters v2 | add, list, delete | PASS | id 1028 |
| Club service project | add with photo + documents, list, delete | PASS | id 484 |
| Community service project | add | not completed | harness picked "Joint project"; form correctly refused: "Co-host name is required for joint projects." (validation PASS). Note: the photo upload (`POST /projects/upload?strict=true` 200) happened before validation, so a file is left in uploads with no record (minor, see bugs) |
| Potential members | add, list, delete | PASS | id 14 |
| Documents | add PDF, list, delete from list UI | PASS | id 129, UI DELETE 200 |
| Announcements / upcoming events | empty submit | PASS | "Title is required.", no POST |
| Contacts | add, edit (pencil), delete (bin), reload checks | PASS | POST 200 id 88, PUT 200, name change shown after reload, DELETE 200, gone from list |
| Contacts | email "name@example" (no dot in domain) | FAIL (minor) | accepted by form and API (`POST /api/clubs/31753/contacts` 200) |
| Mobile 375 px | 11 pages (overview, membership, communication, attendance, contacts, announcements list + add, accounts, member lists, board, website) + menu | PASS | no sideways scroll on any page; hamburger opens the menu (`shots\m375_*.png`) |
| Language (French) | login page, overview, membership, announcements list | FAIL (major) | Switch offers the 8 languages; login page fully French. In the admin, many labels stay English: menu "Member Insights", "Meetings & Events", "Foundation & Giving", "District Reporting", "Money", "Member Lists", "Profile Updates", "RI Data"; page text "Notices the club publishes to members...", "Matching the status filter", "Expiring in 7 days" (`shots\lang_fr_*.png`) |
| Language switch in admin shell | find the control | FAIL (minor) | The new club / district shell header has no language picker (SA header and old-chrome pages have "English"); the language can only be chosen on the login page |

## Public sites

| Site | Flow | Result | Evidence / finding |
|---|---|---|---|
| Club site rctcv | home, 32 same-site links | FAIL (minor) | 30 links 200; 2 e-bulletin PDFs 404 (`/Documents/ebulletin/Group1/Keshod_Monthly_Report_December_2025-26_...pdf`, `..._February_...pdf`); 5 banner images 404 at load (`/uploads/banner/fbfdcdb4-....png`, `3f445f54-....jpg`, `08ee5e27-....png`, `22c0a6c9-....jpg`, `71b6cd29-....jpg`) |
| Club site rctcv | join / contact form | not testable | the site has no form and no Join / Contact page |
| District site d5656 | home | **FAIL (blocker)** | blank page. The root `index.html` is a redirector whose only code is an inline `<script>`; the server sends `Content-Security-Policy: script-src 'self' https://www.googletagmanager.com ...` (no inline allowance), so the browser blocks it: no API call, no redirect, nothing rendered (`shots\pub_d5656.png`). `GET /api/public/district/by-host?host=d5656...` answers `{"themeKey":"prism"}` and `/ether/` answers 200, so only the redirector is broken. Same CSP is on the club site (from `row/club-website/public/web.config`). |
| District site rid5656 | home | info | "Website Not Configured" (`/api/public/club-website/by-host?host=rid5656...` 404): wrong host in the brief, not a bug |

## Assistant Governor (ROW Test AG, group of 4 clubs in 5656: Thane City View 1, ROW Test Club 31753, Lake Shore 31764, Wagle estate 31765)

Scope refusals were checked on 5 Dec and not repeated. Scratch: `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\webtest-ag\` (`shots\`, `dl\`, `*.json`).

| Module | Flow tested | Result | Evidence / finding |
|---|---|---|---|
| All AG pages | open My Clubs, District View, Targets, Membership, Service Projects, Reports, hidden TRF / Goals / Youth, `/ag-reports` | PASS | 0 API 4xx/5xx, 0 JS errors on open. Note: every page fetches `ag-dashboard/{projects,clubs,membership,district}` twice, first without `yearId` then with it (wasted calls, not wrong) |
| Club detail | `/ag-dashboard/clubs/{1,31753,31764,31765}` | PASS | KPIs, monthly chart, TRF by fund, recent projects shown for each; figures equal the My Clubs row |
| Data vs club data | 3+ spot checks | PASS | members 7 / 6 / 3 equal `GET /api/clubs/{31753,31765,31764}/members` (all active); Thane City View 24 = 26 on roster minus 2 honorary; TRF $6,689 and $50 equal `/api/clubs/{1,31765}/trf/year-total`; avenue tabs 62+8+6+6+14 = 96 projects; Reports "Avenue of Service" 125 rows = 96 projects + 29 club service |
| Year selector | change year | PASS (by design) | the AG holds an assignment only for 2026-27, so the picker is disabled with one year (`available-years` returns 47 only). `?yearId=46` in the URL resets to 47; API for 46 returns empty lists. Targets fires one `GET /api/districts/1/targets?yearId=46` 403 before the reset (console noise only) |
| My Clubs | search, no-match, sort | PASS | "Wagle" 4 -> 1 row; no-match shows "No clubs match your search."; sort by Members / Name / TRF reorders correctly |
| Service Projects | club, funding, month, avenue tab, search, pagination, project detail | PASS | ROW Test Club 10 of 96, CSR 12, Nov 2026 11, Vocational 14, search 14, no-match "No projects match these filters."; Next -> 21-40, page 5 -> 81-96 (16 rows); row opens a detail panel with funding, man hours, photos |
| Targets | AG group, status, search, drill-in, export | PASS | Behind 3, On track 1, No AG 0 ("No clubs match."), search "Lake" 1; club name opens the drill-in with "Open the club page" -> `/ag-dashboard/clubs/31764`; `targets_2026-27_*.xlsx` header + 4 clubs. Column headers do not sort (none promised) |
| District View | Export comparison | PASS | `district_view_2026-27_*.xlsx`: 10 columns (Club, Members, Club service, Projects, TRF, DCK, National Rank, Vocational, International, NewGen), 4 rows, matches the page |
| Reports (`/ag-dashboard/reports`) | 12 Excel downloads, club filter | PASS (10) | Members (42), BOD, Avenue of Service (125), TRF, Attendance, Upcoming Events, AG Allocation, Prospective Members, Non Synchronized Clubs, Club Monthly Report (Submission): each a valid XLSX titled "... District 5656, RY 2026-27" with header + rows |
| Reports: Terminated Members | Excel | FAIL | `GET /api/district-admin-dashboard/rotary-network?districtId=1` 403 -> dialog "Failed to load Terminated Members." (DA-only endpoint used on the AG page) |
| Reports: Club Analytics | Excel | FAIL | `GET /api/club-analytics/excel?yearId=47&districtId=1` 403 -> nothing happens, no message (only a console error) |
| My Reports (`/ag-reports`) | 5 downloads | PASS | Members basic (42), Rotary Projects (1453, "All Years"), TRF (109), Leadership (4), Attendance (150); success dialog after each |
| Charts | labels, tooltips, hover | PASS | axes and legends labelled (months, $ ticks, club names); tooltips on Projects, TRF, Goals, Youth; hover on 27-103 chart marks per page moved nothing on the page except the tooltip itself (no flicker) |
| Empty states | no-match search on 3 lists | PASS | messages above; a year with no data cannot be reached (picker has one year) |
| Mobile 375 px | My Clubs, club detail, Projects, District View, Targets, Membership, Reports + menu | PASS | no sideways scroll on any page; hamburger opens the AG menu (`shots\m375_*.png`) |
| Language (Spanish) | My Clubs, Targets, Projects, Reports | FAIL (major) | `html lang=es`, shell words translated ("Mis clubes", "Socios", "Metas", "Informes"), but most AG page text stays English: menu "Service Projects & Public Image", "Data"; "4 clubs in your group.", "Project leaderboard", "Your clubs", "Not assigned", all Targets legend / status words ("Slightly behind", "Export targets"), Projects KPIs ("Volunteer hours", "Project spend (INR)", "Showing 1 to 20 of 96 ..."), Reports intros (`shots\lang_es_*.png`). Same cause as bug 3 |
| Goals page (hidden) vs Targets | same per-club figures | FAIL (minor) | "New members" Thane City View 10 on Goals vs 9 on Targets, ROW Test Club 5 vs 6; attendance 7.7% vs 8.3%. Two pages count new members / attendance differently |
| Club detail, member export | display | FAIL (cosmetic) | club detail TRF card shows "$6,689" and again "$6,689" as its sub-line; member exports show join dates as "Jul 13, 2026, 12:00 AM" (a fake time on a date) |
| Write actions | QA-0712 record | n/a | the AG pages have no add / edit / delete (AG dashboard controllers are GET only); nothing created |

## Ranked bug list

**Blocker**
1. District public site renders blank: inline redirector script in the district site root `index.html` is blocked by the site CSP (`script-src` without inline). URL http://d5656.test.rosteronwheels.com/. Fix: move the script to a file (e.g. `/redirect.js`, allowed by `'self'`) or add its sha256 hash to `script-src`. CSP source: `row/club-website/public/web.config` (and the server copy for the district site folder); the redirector file is not in the repo (server only), find it under the district site root on the server / `_local/deploy`.

**Major**
2. Assistant Governor test login refused (401 "Invalid credentials") on live; AG flows untested. Check whether the AG account's password was changed or the account reset (account in `_local/live-logins.env`).
3. French (and presumably other languages) only partly translated in the admin: section menu names and page intro / tile texts stay English (club shell nav labels from `row/admin/src/app/club-admin-dashboard/nav.ts` section names; page texts on `/clubs/31753/announcements`). Likely the new section names (4 Dec menu regroup) and new page copy have no translation keys.

**Minor**
4. District Admin with two districts lands on the second (empty) district 5657 instead of 5656, although `/api/dashboard/resolve-landing` lists 5656 first. Look at how `auth_selectedDistrictId` is chosen after login (AuthContext / resolve-landing consumer in `row/admin/src`).
5. No language picker in the new club / district admin shell header (only on login, SA header and old-chrome pages).
6. Contacts accept an email without a dot in the domain (`x@example`): client `type=email` and API both allow it (`api/Controllers` contacts save DTO has no email format check).
7. Club site: 2 e-bulletin PDF links and 5 banner images return 404 (data / missing files on the server, see table).
8. Project forms upload the photo before validation (`POST /api/clubs/31753/projects/upload?strict=true` 200 then the form stops on "Co-host name is required"): failed saves leave orphan files in uploads.
9. Inconsistent search behaviour: some lists search as you type (Clubs, Modules, Board), others only on Enter (DA Membership, District Committee, Member Lists, SA Districts / Clubs / Member Search). Not wrong, but users typing and waiting see no change.

**AG pass additions** (bug 2 is resolved: the AG login in `_local/live-logins.env` now works; why the first attempt got a 401 was not investigated)

Major
10. (AG) Reports > Terminated Members Excel fails for an AG: the shared `DistrictReportContent.tsx` row calls `GET /api/district-admin-dashboard/rotary-network?districtId=1` (`DistrictAdminDashboardController.cs:100`), which refuses the AG (403); the user gets "Failed to load Terminated Members.". Allow the AG for its own clubs (as the other AG report rows do) or hide the row for AGs.
11. (AG) Reports > Club Analytics Excel fails silently for an AG: `GET /api/club-analytics/excel?yearId=47&districtId=1` 403 (`ClubAnalyticsController.cs` `IsAuthorised()`), no message shown. Same fix choice as 10, and show the error.
12. (AG) Spanish (and presumably the other languages): most AG page text stays English on My Clubs, Targets, Service Projects, Reports (strings listed in the AG table). Same root as bug 3: new copy has no translation keys.

Minor
13. (AG) Goals page (hidden from the AG menu) and Targets disagree on per-club new members (TCV 10 vs 9, ROW Test Club 5 vs 6) and attendance (7.7% vs 8.3%).
14. (AG) Each AG page loads the 4 summary endpoints twice (without and then with `yearId`); and Targets requests a year the AG does not hold (403) before the URL year resets.
15. (AG) Cosmetic: club detail TRF card repeats the total as its own sub-line; member exports print join dates with "12:00 AM".

## QA records

Created and deleted: announcements 1777, 1778, 1779, 1780, 1781; upcoming events 2954-2958; newsletters 1028, 1029;
project 484; potential member 14; documents 128, 129, 130; contacts 85, 86, 87, 88. All deleted (DELETE 200, re-checked).
Left behind: no records. Possibly orphan uploaded files (images/PDFs from the uploads above and the refused
community-service save) on the server's uploads folder, which have no delete API.
AG pass: read-only (no AG write actions exist), nothing created, nothing left behind.
