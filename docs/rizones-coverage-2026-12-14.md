# RIZones feature coverage in ROW, 14 Dec 2026

Read-only audit: which items of `docs/rizones-feature-inventory.md` have test evidence in ROW and which do not. One row per inventory bullet (261 rows, 14 sections); a bullet that lists several functions gets the status of its main function, and untested parts are named after "Gap:" in the evidence and repeated in the lists at the end.

## Counts

| Status | Web admin | App |
|---|---|---|
| TESTED-PASS | 91 (23 only from 11 Dec) | 1 |
| FIXED-TODAY | 9 | 1 |
| SAME-AS-RIZONES | 0 | 0 |
| PAGE-ONLY | 64 (4 only from 11 Dec) | 73 |
| NOT-TESTED | 49 | 28 |
| REMOVED | 28 | 28 |
| Items that exist in this column | 241 | 131 |
| Not applicable (web-only or app-only item) | 20 | 130 |

No item has SAME-AS-RIZONES as its main status: every known difference left on purpose sits inside an item that was otherwise tested or opened, and is marked "SAME" in its evidence (1.12/2.2 club admin cannot add or delete directory members; 3.10 sends fail without a mail key; 6.27 Access Denied to non-AG; 8.29 delete = deactivate; 12.3 mass email not in the email log; 6.29 report files built in the browser; 5.8/5.11 app goal parts left to the web).

## How statuses were decided (strict)

- TESTED-PASS: a real action (create, edit, delete, download, send, or a server-side refusal of a bad value sent by a script) ran and passed. "(11 Dec)" = the only action evidence is the 11 Dec QA on the test site (`qa/results.csv`, DEEP-/CRUD-/SA- rows), before the 14 Dec fixes; nothing from today.
- PAGE-ONLY: only the page (web) or the screen's data call (app, a GET that answered 200) was opened. For the web this is mostly the 14 Dec lean page pass (446 pages for Super Admin and District Admin, 0 page errors). An opened form refusing an empty save, a filter, a tab or a copied link is not counted as an action.
- FIXED-TODAY: failed on 14 Dec (or 11 Dec), fixed, and re-checked on 14 Dec. Fixes that were only compiled (tsc / flutter analyze) and not re-run are not FIXED-TODAY; they keep the status their other evidence gives.
- App widget tests (`row/mobile/test`, 264/264 on 14 Dec) run on fake data, so they are noted but do not make an app item TESTED-PASS. The only app action runs today: app-token sign-in and the goal lock / unlock check.
- Backend unit tests (`row/api.Tests`, 1621 passed / 0 failed on 14 Dec) are noted where they are the only evidence; they do not change a status.
- REMOVED: out of ROW on purpose, with the source.

## Evidence keys

- `A#n` = `qa/local/agents/blockedA/results_raw_all_runs.json` index n (browser, local stack, 14 Dec)
- `B#n` = `qa/local/agents/blockedB/results_FINAL.json` index n (browser, 14 Dec)
- `C#n` = `qa/local/agents/blockedC/results.json` index n (browser, 14 Dec)
- `PLAN:Lnn` = line of `docs/plans/2026-12-14-rizones-zero-errors.md` (the Log)
- `LEAN` = 14 Dec lean page pass (PLAN:L156-171; `qa/local/lean_crawl*.py`, `qa/local/agents/regress/lean_district_admin.json`); 157 routes with ids other than club/district were skipped there
- `t_*.py`, `ui_*.py`, `reports_all.py` = scripts in `qa/local/` (results quoted in the PLAN Log); `t_money.py`, `t_cit.py`, `t_goal.py` are in `qa/local/agents/fails/` (their output was not saved to files; the Log line PLAN:L234 is the record)
- `APP <path>` = `qa/local/agents/app/get_sweep.json`, `get_pass2.json`, `get_pass3.json` (app API calls, GET only, 14 Dec)
- `R11 <case>` = `qa/results.csv` case id (11 Dec, test site)
- `TRACKER Sn` = `row/TRACKER.md` section 2 (modules removed by the owner); `PENDING-WORK` = `row/PENDING-WORK.md`
- Roles: SA Super Admin, DA District Admin (5656), CA Club Admin (ROW Test Club 31753), AG Assistant Governor

## 1. Sign-in, roles and dashboards

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 1.1 | Web login, logout | TESTED-PASS | TESTED-PASS | Login: every QA script signs in SA/DA/CA on the local API (PLAN:L80, qa/local/session.py); app token sign-in (qa/local/agents/appapi/session_m.py, PLAN:L189). Gap: logout not exercised (BUG-054 sign-out still unchecked, PLAN:L89) |
| 1.2 | Forgot, reset, change password | TESTED-PASS | NOT-TESTED | C#60 Send Reset Link (unknown address), C#61 Reset (invalid token): refusal paths only. Gap: success path, change password |
| 1.3 | Login logs | PAGE-ONLY | n/a | C#18 filter Reset only; LEAN |
| 1.4 | Secretary session (goal secretary) | REMOVED | REMOVED | Not in ROW, classed INTENDED with goal setting roles (PLAN:L103-104; qa/fix/rizones-compare-clients.md WEB-17) |
| 1.5 | Web single sign-on (issue, exchange token) | PAGE-ONLY | n/a | LEAN; R11 UI-CL-80106-00955 (/sso opened only) |
| 1.6 | Dashboard resolver (home per role) | PAGE-ONLY | PAGE-ONLY | LEAN sign-ins for SA/DA (PLAN:L156-171); APP auth/my-context 200 |
| 1.7 | App OTP request, verify (SMS auto-read), logout | n/a | NOT-TESTED | No OTP call in the APP sweep. SMS auto-read is gone with SMS (TRACKER S13) |
| 1.8 | App "My context" (clubs, districts, roles) | n/a | PAGE-ONLY | APP /api/auth/my-context 200 |
| 1.9 | Mobile login check (SA tool) | PAGE-ONLY | n/a | LEAN; R11 UI-SU-88931-01230 page only |
| 1.10 | App welcome and terms screens | n/a | NOT-TESTED | No evidence |
| 1.11 | App version check, forced update, maintenance | TESTED-PASS | PAGE-ONLY | C#17 Add Version (Add and Activate), old active restored; APP mobile/version-check 200, app/route-maintenance 200. Gap: forced-update and maintenance screens not seen |
| 1.12 | Assign and remove a role; members with roles | TESTED-PASS | NOT-TESTED | A#63 Remove admin role (this club): row and button gone. Gap: assign (C#16 only opens the Add SuperAdmin form) |
| 1.13 | Club and district admin years (year-wise rights) | TESTED-PASS (11 Dec) | PAGE-ONLY | R11 DEEP-DST-YWR-03 (11 Dec); APP /api/admin/club-admin-years 200 (3 others 403) |
| 1.14 | Assign, edit years of, remove a district admin | NOT-TESTED | n/a | No evidence |
| 1.15 | District admin club access (all or selected clubs) | NOT-TESTED | n/a | Seen only as data: the test DA has AllClubsAccess=0 (PLAN:L166) |
| 1.16 | Zonal coordinator | REMOVED | REMOVED | TRACKER S12 |
| 1.17 | RI Director (list, profile, assign, send login, remove) | REMOVED | REMOVED | TRACKER S2 |
| 1.18 | Super Admin list, goal setting access per SA, SA OTP | PAGE-ONLY | n/a | C#16: Add SuperAdmin form opens, cannot remove yourself. Gap: add, remove, OTP |
| 1.19 | Super Admin role configuration | PAGE-ONLY | n/a | C#16 (form open only) |
| 1.20 | Audit log | TESTED-PASS (11 Dec) | n/a | R11 DEEP-DST-SAV-38 Export CSV (11 Dec); C#24 filter reset (14 Dec) |
| 1.21 | Super Admin settings hub | PAGE-ONLY | n/a | C#14 Reports card opens the reports page; LEAN |
| 1.22 | District Admin dashboard tabs (Overview..Rotary Network) | PAGE-ONLY | PAGE-ONLY | LEAN DA 446 pages, 0 page errors (PLAN:L171); R11 DEEP-DST-DAV views; APP /api/districts/1/* 200 x30 |
| 1.23 | DA Rotary Network: terminated members, cache refresh | TESTED-PASS | n/a | A#82 Terminated tab, A#83 Export Excel (qa/local/agents/blockedA/dnet_5656_Terminated_Members.xlsx). Gap: cache refresh |
| 1.24 | DA membership goal, foundation goal, project targets: save | NOT-TESTED | n/a | Only R11 DEEP-DST-AGV-10 (AG export of targets) |
| 1.25 | Club award status and My Rotary status: save | NOT-TESTED | n/a | No evidence |
| 1.26 | DA quick links tab | TESTED-PASS | n/a | B#121 delete sub group, B#122 delete web link (quick-links) |
| 1.27 | App DA stat cards, charts, leaderboard | n/a | PAGE-ONLY | APP /api/districts/1/* 200 |
| 1.28 | Club Admin dashboard tabs (Overview..Payments) | PAGE-ONLY | PAGE-ONLY | LEAN (SA pass covers club pages; the CA pass was still running, PLAN:L173); APP club-admin-dashboard/* 200 |
| 1.29 | CA sub-tabs Directory, Board, Marketplace, Rotary Network | TESTED-PASS | n/a | A#10 delete board row on /club-admin-dashboard/board-of-directors; C#63 Rotary Network tab. Marketplace REMOVED (TRACKER S11) |
| 1.30 | Service projects overview and per avenue (dashboard) | PAGE-ONLY | n/a | C#64 empty submit only; LEAN |
| 1.31 | Terminated members from Rotary.org (club) | TESTED-PASS | PAGE-ONLY | A#78/A#79 Export, A#86 Review and Terminate own QA member; APP /api/clubs/{id}/terminated-members 200 |
| 1.32 | Available years selector | PAGE-ONLY | n/a | LEAN |
| 1.33 | AG dashboard (clubs, detail, District, Membership, Projects, TRF, Excellence, Youth) | TESTED-PASS (11 Dec) | NOT-TESTED | R11 DEEP-DST-AGV-02 Export (11 Dec, QA_AG1). 14 Dec: AG cannot sign in on the copy (401, PLAN:L80, L254); C#70/C#71 not run; APP mobile/ag-dashboard 403 |
| 1.34 | AG app: Overview, Goals, Youth tabs | n/a | NOT-TESTED | AG login refused locally; APP youth/clubs 404 |
| 1.35 | RI Director dashboard | REMOVED | REMOVED | TRACKER S2 |
| 1.36 | Zonal dashboard and approval requests | REMOVED | REMOVED | TRACKER S3 |
| 1.37 | Club Moderator dashboard | REMOVED | REMOVED | TRACKER S1 |
| 1.38 | Member home (app): home, unified modules, My Clubs, all-club access, helpline | n/a | PAGE-ONLY | APP /api/modules, /api/features, /api/auth/my-context, /api/public/help 200 |
| 1.39 | My club websites, my district websites (app) | n/a | PAGE-ONLY | APP /api/clubs/{id}/has-website and website-data 200 |

## 2. Membership

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 2.1 | Members: CRUD, photo upload, device token | TESTED-PASS (11 Dec) | PAGE-ONLY | R11 DEEP-MEM-MBR create (10 pass / 4 fail), DEEP-MEM-MBX edit (13 pass), DEEP-MEM-OLD (11 Dec). 14 Dec: A#66 empty Add refused; length limits (qa/local/agents/fails/ui.log BUG-343). APP members/{id}/profile-fields 200. Gap: photo upload, device token, delete |
| 2.2 | Add member to club, remove with removal preview | TESTED-PASS (11 Dec) | NOT-TESTED | R11 DEEP-MEM-ADM (row menu), DEEP-MEM-END (remove + erase), 11 Dec. Club admin cannot add/delete directory members = SAME as RIZones (PLAN:L85) |
| 2.3 | Member years in a club; terminated members | TESTED-PASS | n/a | A#86 Review and Terminate own QA member. Gap: member years |
| 2.4 | COG designation; COG member search (app) | NOT-TESTED | NOT-TESTED | No evidence |
| 2.5 | My Profile: view, edit; profile options | PAGE-ONLY | PAGE-ONLY | LEAN; APP /api/mobile/member-profile-options 200 |
| 2.6 | Member settings: privacy and notification choices | n/a | PAGE-ONLY | APP /api/mobile/member-settings 200. R11 API-SELF FAIL x2 (empty PUT, 11 Dec), not re-tested |
| 2.7 | Global member search (search, card, soft delete, update contact) | TESTED-PASS (11 Dec) | n/a | R11 DEEP-DST-GMS search (11 Dec). Gap: soft delete, update contact |
| 2.8 | Global search; districts with no zone | TESTED-PASS (11 Dec) | n/a | R11 DEEP-DST-GSR (11 Dec). Gap: no-zone list |
| 2.9 | Find a Rotarian: search and detail | NOT-TESTED | PAGE-ONLY | APP /api/mobile/find-rotarian 200 |
| 2.10 | Club Finder (search, near me, club, members, events, projects) | NOT-TESTED | PAGE-ONLY | APP /api/mobile/club-finder 200 x10 |
| 2.11 | Share contact | n/a | PAGE-ONLY | APP /api/contact-exchange/my-code 200 |
| 2.12 | Duplicate member check (count..merge history) | PAGE-ONLY | n/a | C#75 Merged tab, navigation only; merges checked in code only (PLAN:L246) |
| 2.13 | Board of Directors: CRUD, reorder, years, designations | TESTED-PASS | PAGE-ONLY | A#10-15 delete + add form refuses empty (3 routes); R11 DEEP-MEM-BOD add, duplicate refused (BUG-014); APP board-of-directors 200. Gap: reorder |
| 2.14 | Club leadership: view, save, make admin, schedule leadership email, schedules, log, email status | PAGE-ONLY | n/a | qa/local/agents/blockedA/results_settings_dc3.json Export Excel PASS (23,836 bytes); A#166 tab; R11 DEEP-MEM-LDR-01 read. Gap: save, make admin, schedule email |
| 2.15 | Past presidents: CRUD, member search, years | TESTED-PASS | PAGE-ONLY | A#23/25/27 delete PASS (first tries A#16/18/20 were a script 415); A#17-21 add refuses empty; APP past-presidents 200 |
| 2.16 | Honorary members: view and set | TESTED-PASS (11 Dec) | n/a | R11 DEEP-MEM-HON-02/03 (11 Dec) |
| 2.17 | Potential members: CRUD | TESTED-PASS | PAGE-ONLY | A#72-75 delete + empty refused; R11 DEEP-MEM-PRO (11 Dec); APP potential-members 200. Gap: A#76 "Add task" not found on the v2 edit page |
| 2.18 | District Governor master: CRUD, photo, filters | TESTED-PASS | n/a | A#167 empty refused; A#170 delete PASS (A#168 first try timed out); R11 DEEP-DST-DGV. Gap: photo |
| 2.19 | International President master: by year, save, delete, photo | PAGE-ONLY | n/a | LEAN; R11 UI-SU-99933-01151 |
| 2.20 | District committee: members, groups, group members, sub groups, non-member, removed-by-sync | TESTED-PASS | PAGE-ONLY | A#30-36 delete member/group (4 routes), A#48 delete group member, A#51-59 forms refuse empty; R11 DEEP-DST-DCM/DCG add (11 Dec); APP /api/committees/mine 200. Gap: reorder, non-member, removed-by-sync list |
| 2.21 | Assistant Governors: list, years, clubs, save, delete | TESTED-PASS | n/a | C#28-30 Add AG + Remove (3 routes) |
| 2.22 | Club moderators | REMOVED | REMOVED | TRACKER S1 |
| 2.23 | District directory | PAGE-ONLY | n/a | LEAN |
| 2.24 | Clubs: CRUD, bulk upload, logos | FIXED-TODAY | PAGE-ONLY | C#6/7/12 delete club; re-using a deleted club's Rotary ID gave 500, FIXED and re-checked qa/local/t_fixes_1214.py 10/10 (PLAN:L249-250, L256); APP /api/clubs 200. Gap: bulk upload, logo upload |
| 2.25 | Districts: CRUD, bulk upload, default currency | TESTED-PASS | PAGE-ONLY | C#11 add, C#8/9 delete; APP /api/districts 200. Gap: bulk upload, default currency |
| 2.26 | Zones: CRUD, districts in a zone (Zonal Awards switch removed) | FIXED-TODAY | PAGE-ONLY | C#0 add zone; A#67 500 on a deleted zone's name, FIXED to 409 and re-checked t_fixes_1214.py (PLAN:L211-215, L256); Zonal Awards switch REMOVED (TRACKER S4); APP zones 200 |
| 2.27 | Countries list | PAGE-ONLY | PAGE-ONLY | LEAN; APP /api/countries 200 |
| 2.28 | Rotary Network view (club and district) | PAGE-ONLY | PAGE-ONLY | A#77, C#63 cards and tabs; APP dashboard-rotary-network 200 |
| 2.29 | Membership analytics; club analytics Excel | PAGE-ONLY | n/a | LEAN only |
| 2.30 | Membership summary card (app) | n/a | NOT-TESTED | No call for it found in the APP sweep |
| 2.31 | Attendance: CRUD, years, members for marking | TESTED-PASS | PAGE-ONLY | A#0-9 delete and add refusals (4 routes); R11 DEEP-MTG-ATT add (11 Dec); APP mobile/attendance 200 |
| 2.32 | Attendance by QR (settings; app status, key, today's meetings, scan, mark self) | TESTED-PASS | PAGE-ONLY | A#183 remove club override in /settings/attendance-qr; APP mobile/attendance 200. Gap: scan, mark self |
| 2.33 | Attendance matrix report | PAGE-ONLY | n/a | LEAN |
| 2.34 | Greetings: birthday and anniversary settings (image removed) | TESTED-PASS (11 Dec) | n/a | R11 DEEP-COM-GRE save (11 Dec). Image upload REMOVED with WhatsApp greetings (row/ROW-CHANGES.md:313) |
| 2.35 | Greetings background job | NOT-TESTED | n/a | Jobs off on the copy (PLAN:L14-15); R11 JOB-GreetingsWorker BLOCKED |
| 2.36 | Directory data collection | REMOVED | REMOVED | TRACKER S7 |

## 3. Communication

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 3.1 | Announcements: CRUD, image | TESTED-PASS | PAGE-ONLY | B#60 delete, B#71-77 filters and first-add link; R11 CRUD-CA/DA/TC-ANN create/edit (11 Dec); APP clubs/{id}/announcements 200. Gap: image upload on 14 Dec |
| 3.2 | Login announcement popup: CRUD, on/off, active list, acknowledge | FIXED-TODAY | PAGE-ONLY | qa/local/t_masters.py create/edit/delete (PLAN:L137-145); qa/local/ui_delete.py Delete in the browser; empty text was saved, FIXED to 400, re-checked t_fixes_1214.py; APP mobile/login-announcement 200; widget test login_announcement_popup_test.dart. Gap: acknowledge |
| 3.3 | Upcoming events: CRUD, image | TESTED-PASS | PAGE-ONLY | B#61/62 delete, B#68 remove image, B#69 remove reminder; R11 CRUD-*-UPC (11 Dec); APP upcoming-events 200 |
| 3.4 | District events: CRUD, photos, move year, years | TESTED-PASS | PAGE-ONLY | B#63 delete, B#70 remove photo; APP district-events 200. Gap: move to another year |
| 3.5 | Online event link (district) | NOT-TESTED | n/a | No evidence |
| 3.6 | Calendar (app): my clubs, club calendar, my districts, district calendar, details | n/a | PAGE-ONLY | APP mobile/club-calendar, mobile/district-calendar, mobile/calendar-feed 200 |
| 3.7 | Documents: CRUD, file upload | TESTED-PASS | PAGE-ONLY | qa/local/t_documents.py 23/23 club + district (PLAN:L136-137); B#64/65 delete; ui_delete.py; APP documents 200 |
| 3.8 | Newsletters: CRUD, upload, years | TESTED-PASS | PAGE-ONLY | B#66/67 delete; R11 CRUD-*-NEW (11 Dec); APP newsletters 200 |
| 3.9 | Web links: CRUD, tree, on/off; app links | TESTED-PASS | PAGE-ONLY | A#175 delete; B#122 delete; blockedA/results_subgroups3.json row link opens the URL; APP weblinks 200. Gap: tree view, on/off |
| 3.10 | Mass email: CRUD, send, recipients, sender info, image | TESTED-PASS | PAGE-ONLY | B#134-145 send to 1 member (club and district), delete drafts, edit and resend; B#123-126 signature; APP mass-emails 200. Sends end Failed without a Brevo key = SAME as RIZones (PLAN:L226-227) |
| 3.11 | Sub groups: CRUD, detail, members, years | TESTED-PASS | PAGE-ONLY | A#172 delete, A#173 empty refused, B#121 delete; R11 DEEP-MTG-COM (11 Dec); APP sub-groups 200 |
| 3.12 | Push: device register/unregister, notifications list, push logs (recent, recipients, stuck, send now) | PAGE-ONLY | PAGE-ONLY | LEAN /settings/push-logs; APP mobile/notifications 200; R11 DEEP-COM-NOT list (11 Dec). Gap: register, send now |
| 3.13 | Notification and privacy settings (app) | n/a | PAGE-ONLY | APP mobile/member-settings, privacy/me 200 |
| 3.14 | WhatsApp and SMS | REMOVED | REMOVED | TRACKER S13 |
| 3.15 | District quick links | TESTED-PASS | n/a | B#121, B#122 |
| 3.16 | RI Director's own communication set | REMOVED | REMOVED | TRACKER S2 |

## 4. Service projects

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 4.1 | Club projects: CRUD, move year, years, ongoing | TESTED-PASS | PAGE-ONLY | A#87-119 delete + add refusals on all 5 avenues, v1 and v2; R11 DEEP-MTG-PRJ create (11 Dec); APP monthly-reports/projects 200. Gap: move year, ongoing list |
| 4.2 | Project image and document upload; photos add, delete, set main | TESTED-PASS | NOT-TESTED | A#91/96/101/104/110/113/116/119/158 remove photo + save (2 to 1). Gap: set main photo, document upload; A#70 district project v2 remove photo FAIL, no later pass |
| 4.3 | Avenues (Club, Community, International, Vocational, New Generation) | TESTED-PASS | n/a | A#87-119 cover all five |
| 4.4 | Public Image initiatives | TESTED-PASS | n/a | A#108-113 |
| 4.5 | Project classification: search and suggest | NOT-TESTED | PAGE-ONLY | APP project-classification/search 200 |
| 4.6 | District projects: CRUD, photo, move, years | TESTED-PASS | n/a | A#68 empty refused, A#69 delete; C#69 Add + Delete project (/district-admin-dashboard/foundation). Gap: move; photo removal A#70 FAIL |
| 4.7 | District view of each club's projects, with years | PAGE-ONLY | n/a | LEAN |
| 4.8 | Area of Focus master: CRUD, reorder, image | TESTED-PASS | PAGE-ONLY | C#19 add + delete; t_masters.py; ui_delete.py; APP area-of-focus 200. Gap: reorder, image |
| 4.9 | Project categories and sub-categories | REMOVED | REMOVED | TRACKER S10 (Area of Focus only) |
| 4.10 | Funding and currency master | TESTED-PASS | PAGE-ONLY | C#21 add + delete; t_masters.py; APP funding 200 |
| 4.11 | Project approval (moderation) | REMOVED | REMOVED | TRACKER S1 |
| 4.12 | Direct beneficiaries | REMOVED | REMOVED | TRACKER S8 |
| 4.13 | PPH camps | REMOVED | REMOVED | TRACKER S9 |
| 4.14 | RNI camp (district, app) | n/a | NOT-TESTED | No evidence; in no removal list found |
| 4.15 | Rotary.org project sync: token, confirm, reset; sync log | PAGE-ONLY | n/a | A#166, B#39/40 Project Sync tab/link only |
| 4.16 | Public project page, share link, share image | NOT-TESTED | NOT-TESTED | APP public/projects SKIP; only unit tests (row/api.Tests ProjectShareCardTests) |
| 4.17 | Public project statistics (overview..facets) | PAGE-ONLY (11 Dec) | n/a | R11 PublicProjectStats 72 page/API rows (11 Dec) |

## 5. Goals

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 5.1 | Goal categories, month-wise categories (oversight removed) | PAGE-ONLY | n/a | LEAN; oversight categories went with the removed roles (PLAN:L122-123) |
| 5.2 | Club and district goal form: view, save | TESTED-PASS | PAGE-ONLY | R11 DEEP-DST-CGL / DEEP-DST-GOL save (11 Dec); 14 Dec qa/local/agents/fails/t_goal.py (BUG-129/130 negative and huge values refused, stored goals unchanged). APP goal-setting/districts 200, but mobile/goal-setting answered 404 x8 / 405 x4 |
| 5.3 | Monthly figures (club, district): view, save | PAGE-ONLY | NOT-TESTED | LEAN; widget test goal_month_wise_models_test.dart (model only) |
| 5.4 | Target split (district, club) | PAGE-ONLY | n/a | LEAN |
| 5.5 | Goal matrices (club, monthly, district summary) | PAGE-ONLY | PAGE-ONLY | LEAN; APP goal-setting/district-summary-matrix 200 |
| 5.6 | Zone goal district form | REMOVED | REMOVED | Zone roles removed (TRACKER S3/S6; PLAN:L122-123) |
| 5.7 | Goal overview (scoped overview removed) | PAGE-ONLY | n/a | LEAN |
| 5.8 | Goal lock and unlock (club, district; bulk) | NOT-TESTED | FIXED-TODAY | App gap found and built 14 Dec; app token locks and unlocks a club's goals 7/7, CA refused (PLAN:L121-131, L183-189). Bulk lock left out of the app on purpose (PLAN:L185-186). Web: no lock action run |
| 5.9 | Goal setting roles | REMOVED | REMOVED | TRACKER S6 |
| 5.10 | Goal secretary | REMOVED | REMOVED | PLAN:L103-104 (WEB-17) |
| 5.11 | Goal messages (comments, threads, DMs, groups, district messages, roster, report) | PAGE-ONLY | NOT-TESTED | Web: LEAN only. App: DA messages sheet built 14 Dec, only a widget test (goal_locks_messages_test.dart). Roster, inbox, report left out of the app on purpose, web / SA only (PLAN:L184-187) |
| 5.12 | Goal reports and Excel exports | TESTED-PASS (11 Dec) | NOT-TESTED | R11 DEEP-DST-DAV-30 download on goal-setting/clubs (11 Dec). App goals-excel calls not in the APP sweep |
| 5.13 | Goal imports and sample files | PAGE-ONLY | n/a | LEAN (/settings/goal-imports) |
| 5.14 | Goals against Rotary.org (bands, reports, sync) | PAGE-ONLY | PAGE-ONLY | LEAN; APP goal-setting-rotary/sync 200 (status read) |
| 5.15 | District Set Goals (new flow) | TESTED-PASS (11 Dec) | NOT-TESTED | R11 DEEP-DST-DSG set goals by club (11 Dec) |
| 5.16 | RISAO sources and sync | PAGE-ONLY | n/a | LEAN |
| 5.17 | RCC points, question and category order | PAGE-ONLY | n/a | R11 DEEP-DST-DAV-42 download only; LEAN |
| 5.18 | Club answers | PAGE-ONLY | n/a | LEAN |
| 5.19 | Disha awards: categories, automatic and manual questions CRUD | PAGE-ONLY | n/a | R11 DishaAwards page rows only. "Points For" list FIXED 14 Dec (PLAN:L90-93), tsc only, not seen in a browser |
| 5.20 | Disha goals, answers, reports, refresh, board, groups | PAGE-ONLY | n/a | LEAN; dead links removed 14 Dec (PLAN:L99-102, tsc only) |
| 5.21 | RCC goals (district view/save/lock, club view/save, reports) | TESTED-PASS (11 Dec) | n/a | R11 DEEP-DST-RCG (11 Dec) |
| 5.22 | RCC goals background fetcher | NOT-TESTED | n/a | R11 JOB-RccGoalsFetcher BLOCKED; jobs off |
| 5.23 | Club foundation goals: list, save, delete | NOT-TESTED | n/a | Behind a flag that is off (row/PENDING-WORK.md 11a, orange) |
| 5.24 | District membership goal and foundation goal | NOT-TESTED | n/a | (see 1.24) |

## 6. E-Governance and reports

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 6.1 | Club Monthly Report: years, months, open or create | TESTED-PASS | PAGE-ONLY | C#43 Create + empty Save and Next; C#78 Create first month; R11 DEEP-DST-CMR (11 Dec); APP monthly-reports 200 |
| 6.2 | CMR meetings and projects of the month, member stats | TESTED-PASS | NOT-TESTED | C#68 Add Meeting + Delete. App: edit/delete path FIXED in code 14 Dec (PLAN:L192-194), not exercised |
| 6.3 | CMR preview; Word (two formats) and PDF | FIXED-TODAY | NOT-TESTED | BUG-024 PDF FIXED, re-checked: downloads for SA and DA, 683 KB (PLAN:L237-239, L257-258). Gap: Word (qa/local/agents/fails/ui.log BUG-025 Word FAIL, click timeout) |
| 6.4 | CMR upload to district; send report email | TESTED-PASS (11 Dec) | NOT-TESTED | R11 DEEP-MTG-CMR-09 upload-to-district (11 Dec). Gap: send email |
| 6.5 | CMR district side: years, months, detail, reminder | PAGE-ONLY | n/a | LEAN; R11 DEEP-DST-DMR FAIL x2 (11 Dec) |
| 6.6 | CMR submission email settings per district | NOT-TESTED | n/a | Behind a flag (PENDING-WORK 11a) |
| 6.7 | OCV categories; document types CRUD | PAGE-ONLY | n/a | LEAN |
| 6.8 | OCV documents: upload, edit, delete, download | TESTED-PASS | n/a | C#40 upload + delete, C#39 download |
| 6.9 | OCV report: view, Word, Excel, live tables | TESTED-PASS | n/a | C#33 Download All as Excel (qa/local/agents/blockedC/dl_OCV_Report_ROW_Test_Club_*.xlsx). Gap: Word |
| 6.10 | OCV live documents export; public OCV live (view, Word) | TESTED-PASS | n/a | C#39 download with own upload; C#32 empty case said "Error", FIXED to "Nothing to download" (PLAN:L252), not re-run. Gap: public OCV page |
| 6.11 | District Awards masters (activities, meeting types, area of focus, categories) | PAGE-ONLY | n/a | LEAN |
| 6.12 | Citation categories per district | TESTED-PASS | n/a | C#26/27 add category + delete (2 routes) |
| 6.13 | Citation automatic questions, manual criteria | TESTED-PASS | n/a | 14 Dec qa/local/agents/fails/t_cit.py re-test of BUG-015/016 (PLAN:L234); R11 DEEP-MNY-CIT create (11 Dec) |
| 6.14 | Club points, club report, citation matrix | TESTED-PASS (11 Dec) | PAGE-ONLY | R11 DEEP-MNY-CIT-03 Refresh Auto Points (11 Dec); APP citation-matrix 200 (2 x 400) |
| 6.15 | Club side: view citation, save manual entries, refresh | TESTED-PASS (11 Dec) | n/a | R11 DEEP-MNY-CIT (11 Dec) |
| 6.16 | Awards configuration: set, clear status, clear all, restore all | NOT-TESTED | n/a | No evidence |
| 6.17 | Automatic points background job | NOT-TESTED | n/a | R11 JOB-AwardsAutoCalcWorker, JOB-CitationAutoPoints BLOCKED; jobs off |
| 6.18 | District website: citation performance by year | NOT-TESTED | n/a | No evidence |
| 6.19 | Zonal Awards | REMOVED | REMOVED | TRACKER S4 |
| 6.20 | Club report, annual report, years | TESTED-PASS | PAGE-ONLY | C#34-37 downloads (Club, Community, Vocational Service; Excel); APP club-report 200. Gap: annual report |
| 6.21 | Club and district data collection reports (all members, BoD, district committee) | NOT-TESTED | n/a | Open question (PLAN:L64, L133) |
| 6.22 | Avenue raw data, annual club service raw data, Word avenue report | TESTED-PASS | n/a | C#34-36 avenue downloads. Gap: Word avenue report |
| 6.23 | Club profile report with officer history | REMOVED | REMOVED | row/PENDING-WORK.md:202 (ClubProfileReport partner feed) |
| 6.24 | District report, years | TESTED-PASS (11 Dec) | PAGE-ONLY | R11 DEEP-DST-DRP (11 Dec); APP district-report 200 (7 of 22) |
| 6.25 | District OCV/Governor report; club officers from Rotary.org | PAGE-ONLY | PAGE-ONLY | LEAN; APP district-report/ocv-gov (1 of 6 = 200) |
| 6.26 | District avenue of service (all clubs, by club count); Word | PAGE-ONLY | PAGE-ONLY | LEAN; APP avenue-of-service-all-clubs 200 |
| 6.27 | AG reports (all lists) | PAGE-ONLY (11 Dec) | n/a | R11 AgReports 126 page rows (11 Dec); C#70 not run (no AG login). Non-AG gets Access Denied = SAME (PLAN:L87) |
| 6.28 | AG report settings and Excel (app) | n/a | NOT-TESTED | APP ag/reports 403 (AG login refused) |
| 6.29 | Platform reports (Super Admin), Excel each | TESTED-PASS | n/a | qa/local/reports_all.py: 42 reports x 4 filters = 168 calls, all 200 (PLAN:L135); C#76 Download All Districts / Zones. Known difference: file built in the browser, not on the server (PLAN:L117-120) |
| 6.30 | Daily stats report: preview, run now | TESTED-PASS | n/a | C#59 Send email now (email off locally). Gap: preview |
| 6.31 | District performance report | TESTED-PASS | n/a | C#66 Send test email; R11 DEEP-DST-SAV-08 download (11 Dec) |
| 6.32 | Club award status and My Rotary status (report) | NOT-TESTED | n/a | No evidence |
| 6.33 | Club excellence and youth tracking | NOT-TESTED | NOT-TESTED | Behind a flag (PENDING-WORK 11a); APP youth/clubs, youth/districts 404 |

## 7. Foundation (TRF)

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 7.1 | TRF funds: CRUD | PAGE-ONLY | n/a | LEAN |
| 7.2 | Contributions: CRUD, year and month totals | TESTED-PASS | PAGE-ONLY | C#31 delete, C#38 empty refused, C#42 add + delete; APP trf 200 |
| 7.3 | Foundation goals (club and district) | NOT-TESTED | n/a | Behind a flag (PENDING-WORK 11a) |
| 7.4 | Donate (India public page, admin) | REMOVED | REMOVED | India Donate excluded (PLAN:L17-20; row/ROW-CHANGES.md:752) |

## 8. Payments and dues (ROW: Stripe, sandbox only)

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 8.1 | Membership dues: CRUD, basic edit, on/off | TESTED-PASS | PAGE-ONLY | C#77 add + delete (QA dues on ROW Test Club); t_money.py BUG-347 second plan 400; APP membership-dues 200. Gap: on/off |
| 8.2 | Member fees: list, allocate defaults, edit a fee | TESTED-PASS (11 Dec) | NOT-TESTED | R11 DEEP-MNY-MDS (11 Dec); t_money.py BUG-038 skipped when no fee row |
| 8.3 | Offline payment: record, view, edit, delete, revert | TESTED-PASS (11 Dec) | NOT-TESTED | R11 DEEP-MNY-MDM-06 (11 Dec). Gap: revert |
| 8.4 | Pending offline approvals: approve, reject | PAGE-ONLY | PAGE-ONLY | C#55 tabs, read only; APP pending-offline-approvals 200 |
| 8.5 | Receipts: send by payment or by fee | NOT-TESTED | n/a | No evidence |
| 8.6 | Reminders by email, single and bulk (WhatsApp removed) | NOT-TESTED | n/a | WhatsApp part removed (TRACKER S13) |
| 8.7 | Settlements: refresh, report | NOT-TESTED | n/a | Stripe sandbox only |
| 8.8 | Export members; Google Sheet create/delete | TESTED-PASS (11 Dec) | n/a | R11 DEEP-MNY-MDX Download CSV (11 Dec). Gap: Google Sheet |
| 8.9 | App for club admin: list, offline, approval, receipt, reminder | n/a | PAGE-ONLY | APP membership-dues 200 x6 |
| 8.10 | My Membership Dues (app): my dues, detail, receipt PDF | n/a | PAGE-ONLY | APP mobile/my-membership-dues 200 |
| 8.11 | Public pay page (search, OTP, status, pay, offline, check, report) | PAGE-ONLY | n/a | C#58 view pay page read only; R11 DEEP-MNY-MDS-08 opened signed out (11 Dec) |
| 8.12 | Club dues (club pays district): CRUD, on/off, sync, rate | TESTED-PASS | n/a | C#45 add, C#56 delete, C#47 sync members done (its only fail was the export 401, fixed); t_money.py BUG-022/023. Gap: on/off, rate per club |
| 8.13 | Clubs and club members in a due | TESTED-PASS | n/a | C#47 sync: "my club listed; club rows 1 to 1" |
| 8.14 | Club dues offline record/view/edit; offline bank accounts | NOT-TESTED | n/a | No evidence |
| 8.15 | Club dues approve, reject; send receipt | NOT-TESTED | n/a | No evidence |
| 8.16 | Vendors per club and for all clubs | NOT-TESTED | n/a | Gateway vendors wait for Stripe Connect (row/ROW-CHANGES.md:1539) |
| 8.17 | Club dues reminders, test email | NOT-TESTED | n/a | No evidence |
| 8.18 | Club dues export, pay link, Google Sheet | FIXED-TODAY | n/a | Export was a plain link without the token (401), FIXED to a token download, re-checked "dues Export xlsx" (PLAN:L247-248, L258); C#54 copy 3-hour pay link. Gap: Google Sheet |
| 8.19 | Club officer side: my clubs, view, pay, verify, pay link, offline | PAGE-ONLY | PAGE-ONLY | C#54 copy pay link; APP club-dues/my-district 200 |
| 8.20 | Club dues page content: view, edit | NOT-TESTED | n/a | No evidence |
| 8.21 | Club dues public pay page, check, report; public approval page | NOT-TESTED | n/a | No evidence |
| 8.22 | Dues approval public pages (dues, club dues) | NOT-TESTED | n/a | No evidence |
| 8.23 | Event payment links: CRUD, on/off | FIXED-TODAY | PAGE-ONLY | C#46 add, C#57 delete; "Activate" label on active links and DA read of club links FIXED, re-checked t_fixes_1214.py + ui_fixes_1214.py (PLAN:L204-209, L251, L256-259); APP event-payment-links 200 x1 / 403 x3 |
| 8.24 | Registrations CRUD; designations for registration | TESTED-PASS (11 Dec) | n/a | R11 DEEP-MNY-EPL-04 (11 Dec) |
| 8.25 | Vendor splits | NOT-TESTED | n/a | Waits for Stripe Connect |
| 8.26 | Members, payment detail, offline payment (record, edit) | TESTED-PASS | n/a | C#48 Paid/Unpaid tabs; t_money.py BUG-033 offline saved once, repeat refused (PLAN:L234); guest duplicates still open (PLAN:L243) |
| 8.27 | EPL receipts; reminders single and bulk | NOT-TESTED | n/a | No evidence |
| 8.28 | EPL settlements, export members, Google Sheet | TESTED-PASS (11 Dec) | n/a | R11 DEEP-MNY-EPL-19 export (11 Dec). Gap: settlements, Google Sheet |
| 8.29 | Event masters: T-shirt sizes, food preferences | TESTED-PASS | n/a | t_masters.py create/list/edit/delete (PLAN:L137-141); ui_delete.py t-shirt. Delete = deactivate, SAME as RIZones (PLAN:L140-141); food preference delete not done in the browser (PLAN:L152-153) |
| 8.30 | EPL public page (details, clubs, search, OTP, pay, check, report) | PAGE-ONLY (11 Dec) | n/a | R11 DEEP-MNY-EPL-44 public page opened after disable (11 Dec) |
| 8.31 | Wallet top-up: quote, order, payment check | FIXED-TODAY | PAGE-ONLY | BUG-376 FIXED (server message shown, Pay off), re-checked (PLAN:L241-242, L258-259); C#62 Pay $10 stops at Stripe; APP wallet/quote 200 |
| 8.32 | Public wallet page | NOT-TESTED | n/a | No evidence |
| 8.33 | Wallet links, balances, credit entries, usage reports | PAGE-ONLY | n/a | LEAN |
| 8.34 | Credit management: CRUD, manual deduct, history, balances | TESTED-PASS | PAGE-ONLY | C#23/C#25 Add Credit + Delete (club, district); t_money.py BUG-104/105; APP credit-management/club 200. Owner question on pack top-up (PLAN:L253-254). Gap: manual deduct |
| 8.35 | Cashfree KYC | REMOVED | REMOVED | row/PENDING-WORK.md:199 |
| 8.36 | Razorpay route accounts | REMOVED | REMOVED | row/PENDING-WORK.md:199 |
| 8.37 | PAN verification | REMOVED | REMOVED | India only (PLAN:L17-20; row/ROW-CHANGES.md:1582) |
| 8.38 | Payment webhooks (Cashfree/Razorpay) | REMOVED | REMOVED | Gateways removed; ROW's Stripe webhook has unit tests (row/api.Tests StripePaymentsTests) |

## 9. Websites

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 9.1 | Club site About: CRUD, image | TESTED-PASS | PAGE-ONLY | B#0-6 deactivate, delete, public API hides it; APP website-data/about 200 |
| 9.2 | Club banners and advertisements: CRUD, image, reorder, years | FIXED-TODAY | PAGE-ONLY | B#8-22 deactivate/delete + public API; B#37/38 remove image; "Add Banner"/"Add Ad" opened the lists, FIXED, re-checked (PLAN:L222, L258); APP banners 200. Gap: reorder |
| 9.3 | Club menus and sub-menus: CRUD, on/off, reorder, document | TESTED-PASS | n/a | B#33-36 deactivate/delete + public API. Gap: sub-menu, reorder, document upload |
| 9.4 | Club social links: CRUD, reorder | TESTED-PASS | NOT-TESTED | B#26-28. App: dead district call removed 14 Dec (PLAN:L197-198), not exercised |
| 9.5 | Club contact details: CRUD, years | FIXED-TODAY | PAGE-ONLY | B#24/25/31/32; contacts v2 hint FIXED, re-checked B#44 (blockedB/results_cw3.json); APP contact-details 200 |
| 9.6 | Logos, club theme, website data modules | TESTED-PASS | PAGE-ONLY | t_masters.py + ui_delete.py website data modules; R11 DEEP-COM-WLG logos, DEEP-COM-WTH theme (11 Dec); APP themes 200 |
| 9.7 | District website content (about..logo) | TESTED-PASS | n/a | B#47-56 deactivate/delete + public API |
| 9.8 | District themes: CRUD, image, set active | TESTED-PASS | n/a | t_masters.py themes; R11 DEEP-COM-DWS set Orbit (11 Dec) |
| 9.9 | Club websites (SA): list, status, logs, history, settings, CRUD | PAGE-ONLY | n/a | B#42/43 Export Excel and third party (blockedB/cw2_export_Club_Websites_*.xlsx); B#90 empty refused. Gap: add, edit, delete, logs |
| 9.10 | Activate, retry, SSL, deactivate, bulk trial, reminder (club sites) | NOT-TESTED | n/a | Not run (no hosting panel locally) |
| 9.11 | Domain check; hosting panel tools | TESTED-PASS (11 Dec) | PAGE-ONLY | R11 DEEP-COM-WDM-01 address checker (11 Dec); APP website-billing/check-subdomain 200. Gap: hosting tools |
| 9.12 | Website pricing (default with OTP, by year, batch, reminders) | NOT-TESTED | n/a | Not ported yet (row/ROW-CHANGES.md:1097) |
| 9.13 | Payment account per club website | PAGE-ONLY (11 Dec) | n/a | R11 DEEP-MNY-WAL-09 page opened (11 Dec) |
| 9.14 | District websites: list, status, logs, CRUD, activate, retry, deactivate | TESTED-PASS | n/a | B#57 add, B#58 deactivate, B#59 delete. Gap: activate, retry, logs |
| 9.15 | Themes master: CRUD, image | TESTED-PASS | n/a | B#41 delete theme; t_masters.py themes |
| 9.16 | Website purchase: quote, subdomain, order, status, latest order | PAGE-ONLY | NOT-TESTED | LEAN (quote 400 without a club, PLAN:L159-160); APP website-billing/quote 403/400 |
| 9.17 | Public purchase page; renew link | NOT-TESTED | n/a | No evidence |
| 9.18 | Website training and appointments | PAGE-ONLY | PAGE-ONLY | LEAN; APP training-appointments 200 x1 (403 x3) |
| 9.19 | Data the public club site reads | TESTED-PASS | n/a | B#1/3/9/11/17/19/34/36: public API hides records after deactivate and delete |
| 9.20 | Data the public district site reads | TESTED-PASS | n/a | B#48/50 |
| 9.21 | Website directory (district and club sites list) | NOT-TESTED | n/a | No evidence |

## 10. Public website (ROW's own site; RIZones content is not copied)

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 10.1 | About, contact, tutorial, download page | PAGE-ONLY | n/a | B#132/133 /admin/about-us and /admin/contact-us footer link. Gap: tutorial, download |
| 10.2 | Leaders pages (leaders, regional, DGs, international, committee) | NOT-TESTED | n/a | No evidence |
| 10.3 | Events and past events, projects, websites list | NOT-TESTED | n/a | No evidence |
| 10.4 | Prospective member form | NOT-TESTED | n/a | No evidence |
| 10.5 | Public OCV live documents | NOT-TESTED | n/a | No evidence |
| 10.6 | Legal: privacy, terms, refunds | PAGE-ONLY | n/a | B#127-131 footer links on 5 legal pages |

## 11. Settings and masters (Super Admin)

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 11.1 | Rotary years: list, current, add next year | PAGE-ONLY | PAGE-ONLY | "Add Next Year" checked in code only (PLAN:L245-246); APP rotary-years 200. App Settings > Rotary Years rebuilt 14 Dec (PLAN:L195-196), not exercised |
| 11.2 | Year rule settings (global, district, club), messages, preflight | PAGE-ONLY | n/a | LEAN |
| 11.3 | Designations | TESTED-PASS | PAGE-ONLY | C#20 add + delete; APP designations 200 |
| 11.4 | Module master: modules CRUD, categories, icon, usage, coming soon | TESTED-PASS | PAGE-ONLY | C#1-4 add/delete module and category; R11 DEEP-DST-CAT; APP modules/coming-soon 200 |
| 11.5 | Module assignment per district and club, bulk defaults | TESTED-PASS | n/a | C#13 switch a module for my club. Gap: bulk assign club defaults |
| 11.6 | Static pages: About, Contact, Tutorial (edit) | PAGE-ONLY | n/a | B#132/133 view only |
| 11.7 | App version: list, CRUD, activate, deactivate | TESTED-PASS | n/a | C#17 Add and Activate, old active restored; t_masters.py app versions (no row actions in RIZones or ROW, PLAN:L154) |
| 11.8 | App maintenance; route maintenance | PAGE-ONLY | PAGE-ONLY | LEAN; APP app/route-maintenance 200 |
| 11.9 | System settings: view, save | REMOVED | REMOVED | Controller removed with direct beneficiaries (TRACKER S8) |
| 11.10 | Rotary.org sync: ping, bootstrap, status | PAGE-ONLY | n/a | C#72 tabs; R11 DEEP-DST-SAV-51 Excel (11 Dec); platform syncs checked in code only (PLAN:L245-246) |
| 11.11 | Rotary.org manual sync (compare, refresh, add/update, delete, exceptions, sweep, reconcile, mark synced) | PAGE-ONLY | n/a | C#73/74 tabs, navigation only |
| 11.12 | Club Rotary.org login details: view, save | NOT-TESTED | n/a | No evidence |
| 11.13 | RI admin cleanup: preview, run | NOT-TESTED | n/a | No evidence |

## 12. Logs

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 12.1 | Audit log | TESTED-PASS (11 Dec) | n/a | (see 1.20) |
| 12.2 | Login logs | PAGE-ONLY | n/a | (see 1.3) |
| 12.3 | Email log: list, detail, summary, export (club, district) | PAGE-ONLY | n/a | B#150-152 filter reset (3 scopes); R11 DEEP-COM-MAS-31 (11 Dec). Mass email not in the email log = SAME as RIZones (PLAN:L97-98) |
| 12.4 | WhatsApp log | REMOVED | REMOVED | TRACKER S13 |
| 12.5 | Push notification logs | PAGE-ONLY | n/a | (see 3.12) |

## 13. App-only settings

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 13.1 | App lock and security settings | n/a | PAGE-ONLY | APP account-security/mfa 200 |
| 13.2 | Text size, font family, colour theme | n/a | NOT-TESTED | Widget tests only (fellowship_theme_test.dart: colours locked to the ROW theme, old picks cleared) |
| 13.3 | Helpline | n/a | PAGE-ONLY | APP public/help 200 |
| 13.4 | Web view for linked pages | n/a | NOT-TESTED | No evidence |

## 14. Other

| # | Item | Web | App | Evidence |
|---|---|---|---|---|
| 14.1 | AI assistant | NOT-TESTED | NOT-TESTED | Ported, off behind the ai_assistant flag (row/ROW-CHANGES.md:1684) |
| 14.2 | Third-party API (partner member details) | REMOVED | REMOVED | row/PENDING-WORK.md:202-204 |
| 14.3 | Marketplace tab | REMOVED | REMOVED | TRACKER S11; app sub-tab not ported (PLAN:L200) |
| 14.4 | Background programs (greetings, awards calc, Rotary.org sync, RCC fetcher, reports fetcher, assistant index) | NOT-TESTED | n/a | R11 JOB-* all BLOCKED; jobs off on the copy |
| 14.5 | Repo tools: file usage report, photo compress | NOT-TESTED | n/a | No evidence |

## NOT-TESTED and PAGE-ONLY, grouped by area, with the test to run

Each line: item, which column, then the test (role, page or screen, action, expected result). Tests run on the local stack (row_prod_copy, API :5066, proxy :5080) with QA_TEST_ records, never on the live database.

### 1. Sign-in, roles and dashboards

- **1.2 Forgot, reset, change password** (app NOT-TESTED): web: CA, /forgot-password with the QA account email > Send; take the token from email_log on the copy; /reset-password?token=.. set a new password; sign in with it; /account/security change it back. app: Forgot password on the login screen, same flow
- **1.3 Login logs** (web PAGE-ONLY): web: SA, /admin/login-logs: sign in as CA in another browser, filter by that user; expect the new row with time and IP
- **1.5 Web single sign-on (issue, exchange token)** (web PAGE-ONLY): web: SA, issue an SSO token, open /sso?token=..; expect signed in as that user; reuse the same token; expect refused
- **1.6 Dashboard resolver (home per role)** (web PAGE-ONLY, app PAGE-ONLY): web: sign in as SA, DA, CA, AG in turn; expect /settings, /district-admin-dashboard, /club-admin-dashboard, /ag-dashboard. app: same four logins; expect the matching home
- **1.7 App OTP request, verify (SMS auto-read), logout** (app NOT-TESTED): app: member, OTP login: request, wrong code refused, right code signs in, Log out
- **1.8 App "My context" (clubs, districts, roles)** (app PAGE-ONLY): app: DA who is also a club member: home lists both the district and the club with the right roles
- **1.9 Mobile login check (SA tool)** (web PAGE-ONLY): web: SA, /settings/mobile-login-check with a QA member's mobile/email; expect the reason shown; a made-up number gives "not found"
- **1.10 App welcome and terms screens** (app NOT-TESTED): app: fresh install: welcome shows, terms link opens ROW terms, Continue reaches login
- **1.11 App version check, forced update, maintenance** (app PAGE-ONLY): app: SA activates a version above the installed build with Force on; open app; expect forced-update screen; switch maintenance on in /settings/app-maintenance; expect maintenance screen; switch both back
- **1.12 Assign and remove a role; members with roles** (app NOT-TESTED): web: SA, /clubs/31753/members > QA member row menu > Make admin; expect /club-admin-dashboard opens for them; then remove. app: CA, members list > make admin if offered
- **1.13 Club and district admin years (year-wise rights)** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **1.14 Assign, edit years of, remove a district admin** (web NOT-TESTED): web: SA (and DA for DA-assigns-DA), district 5656: add QA member as district admin for 2026-27, edit years, remove; expect /district-admin-dashboard access gained then lost
- **1.15 District admin club access (all or selected clubs)** (web NOT-TESTED): web: SA, set the QA DA to selected clubs = ROW Test Club; sign in as DA; only that club opens (others 403); then all clubs
- **1.18 Super Admin list, goal setting access per SA, SA OTP** (web PAGE-ONLY): web: SA, /settings/super-admin-role-config: add QA member as SA (OTP if asked), sign in as them, remove; access granted then gone
- **1.19 Super Admin role configuration** (web PAGE-ONLY): web: SA, change one permission of a test SA role, save, reload; expect kept and enforced
- **1.21 Super Admin settings hub** (web PAGE-ONLY): web: SA, /settings: click every card; each opens its page (static link scan already clean, PLAN:L105-106)
- **1.22 District Admin dashboard tabs (Overview..Rotary Network)** (web PAGE-ONLY, app PAGE-ONLY): web: DA, each tab: one figure per tab vs SQL on row_prod_copy. app: DA home cards vs the same figures
- **1.24 DA membership goal, foundation goal, project targets: save** (web NOT-TESTED): web: DA, /district-admin-dashboard/targets: membership goal 5 for ROW Test Club, save, reload; expect 5; clear
- **1.25 Club award status and My Rotary status: save** (web NOT-TESTED): web: DA, award status: tick one award for ROW Test Club, save, reload; expect kept; untick
- **1.27 App DA stat cards, charts, leaderboard** (app PAGE-ONLY): app: DA home: stat cards vs web overview for district 5656
- **1.28 Club Admin dashboard tabs (Overview..Payments)** (web PAGE-ONLY, app PAGE-ONLY): web: CA, each tab of /club-admin-dashboard: one figure per tab vs SQL. app: CA home cards
- **1.30 Service projects overview and per avenue (dashboard)** (web PAGE-ONLY): web: CA, add a QA Club Service project; the dashboard Club Service count goes up by 1; delete it; back
- **1.31 Terminated members from Rotary.org (club)** (app PAGE-ONLY): app: CA, terminated list matches the web list
- **1.32 Available years selector** (web PAGE-ONLY): web: CA, change the year on projects and attendance; lists change to that year
- **1.33 AG dashboard (clubs, detail, District, Membership, Projects, TRF, Excellence, Youth)** (app NOT-TESTED): web + app: reset the AG password on row_prod_copy, sign in as AG, open each tab, export the clubs list; expect only the AG's clubs
- **1.34 AG app: Overview, Goals, Youth tabs** (app NOT-TESTED): app: AG (after the password reset): Overview, Goals, Youth tabs show the AG's clubs, no 404
- **1.38 Member home (app): home, unified modules, My Clubs, all-club access, helpline** (app PAGE-ONLY): app: member of two clubs: switch club, open one module tile per scope; each opens
- **1.39 My club websites, my district websites (app)** (app PAGE-ONLY): app: CA, My club website shows the site address and content

### 2. Membership

- **2.1 Members: CRUD, photo upload, device token** (app PAGE-ONLY): web: SA, /members/new-v2?clubId=31753: create QA member with photo, edit phone, delete; each saved and the photo served. app: member > profile photo upload
- **2.2 Add member to club, remove with removal preview** (app NOT-TESTED): app: CA, members list hides Add/Remove (SA only, as RIZones)
- **2.4 COG designation; COG member search (app)** (web NOT-TESTED, app NOT-TESTED): web: SA, set the QA member's COG designation, save, reload. app: COG member search finds that member
- **2.5 My Profile: view, edit; profile options** (web PAGE-ONLY, app PAGE-ONLY): web: member, My Profile: change phone, save; saved (or queued for approval by ROW's profile-update rule). app: same on Profile
- **2.6 Member settings: privacy and notification choices** (app PAGE-ONLY): app: member, Privacy: hide phone, save; another member's directory view hides it; Notifications: turn one type off, save, reload
- **2.9 Find a Rotarian: search and detail** (web NOT-TESTED, app PAGE-ONLY): app: member, Find a Rotarian 'QA_TEST_', open a result; only the fields that member allows are shown
- **2.10 Club Finder (search, near me, club, members, events, projects)** (web NOT-TESTED, app PAGE-ONLY): app: member, Club Finder 'Thane' > club > members > member; events > event; projects by year > project
- **2.11 Share contact** (app PAGE-ONLY): app: two members: show my code, scan from the other; contact saved on both
- **2.12 Duplicate member check (count..merge history)** (web PAGE-ONLY): web: SA on the copy, /settings/rotary-org/duplicates: compare a QA pair, save remark, dismiss, undo, merge, revert; history rows for each
- **2.13 Board of Directors: CRUD, reorder, years, designations** (app PAGE-ONLY): web: CA, BoD v2: drag row 2 above row 1, reload; new order also on the public API
- **2.14 Club leadership: view, save, make admin, schedule leadership email, schedules, log, email status** (web PAGE-ONLY): web: SA, /settings/club-leadership, district 5656: set president of ROW Test Club, save; Make admin; schedule the leadership email +5 min, view, delete the schedule
- **2.15 Past presidents: CRUD, member search, years** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **2.17 Potential members: CRUD** (app PAGE-ONLY): web: CA, potential member v2 edit > Add task with a due date, save; task listed
- **2.19 International President master: by year, save, delete, photo** (web PAGE-ONLY): web: SA, /settings/international-president: add QA IP for 2027-28 with photo, save, delete
- **2.20 District committee: members, groups, group members, sub groups, non-member, removed-by-sync** (app PAGE-ONLY): web: DA, committee: reorder two members, add a non-member, open the removed-by-sync list
- **2.23 District directory** (web PAGE-ONLY): web: DA, district directory: search QA member; found with club
- **2.24 Clubs: CRUD, bulk upload, logos** (app PAGE-ONLY): web: SA, /clubs bulk upload a 2-row QA file; 2 clubs created; upload a club logo; shown
- **2.25 Districts: CRUD, bulk upload, default currency** (app PAGE-ONLY): web: SA, default currency of QA district = EUR; dues created there default to EUR
- **2.26 Zones: CRUD, districts in a zone (Zonal Awards switch removed)** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **2.27 Countries list** (web PAGE-ONLY, app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **2.28 Rotary Network view (club and district)** (web PAGE-ONLY, app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **2.29 Membership analytics; club analytics Excel** (web PAGE-ONLY): web: CA, membership analytics > Excel; file has this club's rows only
- **2.30 Membership summary card (app)** (app NOT-TESTED): app: CA home, membership card vs web Membership tab
- **2.31 Attendance: CRUD, years, members for marking** (app PAGE-ONLY): app: CA marks attendance for a meeting; it shows on the web list
- **2.32 Attendance by QR (settings; app status, key, today's meetings, scan, mark self)** (app PAGE-ONLY): app: member scans today's meeting key shown on the CA screen; marked present once; second scan refused
- **2.33 Attendance matrix report** (web PAGE-ONLY): web: CA, matrix 2026-27: one member's count vs SQL
- **2.35 Greetings background job** (web NOT-TESTED): run GreetingsWorker once on row_prod_copy, email to a sink; QA member with today's birthday gets one email, others none

### 3. Communication

- **3.1 Announcements: CRUD, image** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **3.2 Login announcement popup: CRUD, on/off, active list, acknowledge** (app PAGE-ONLY): web + app: member signs in, popup shows, acknowledge; sign in again; no popup
- **3.3 Upcoming events: CRUD, image** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **3.4 District events: CRUD, photos, move year, years** (app PAGE-ONLY): web: DA, district event v2 > Move to 2027-28; leaves the 2026-27 list, shows under 2027-28
- **3.5 Online event link (district)** (web NOT-TESTED): web: DA, set the online event link, save, reload; shown on the district site API
- **3.6 Calendar (app): my clubs, club calendar, my districts, district calendar, details** (app PAGE-ONLY): app: member, an event created on the web today shows on its date; detail opens
- **3.7 Documents: CRUD, file upload** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **3.8 Newsletters: CRUD, upload, years** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **3.9 Web links: CRUD, tree, on/off; app links** (app PAGE-ONLY): web: CA, switch a web link off; gone from the app list; on again
- **3.10 Mass email: CRUD, send, recipients, sender info, image** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **3.11 Sub groups: CRUD, detail, members, years** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **3.12 Push: device register/unregister, notifications list, push logs (recent, recipients, stuck, send now)** (web PAGE-ONLY, app PAGE-ONLY): app: sign in on a device; device row created; web SA push logs > send now on a stuck QA push; status Delivered
- **3.13 Notification and privacy settings (app)** (app PAGE-ONLY): (see 2.6)

### 4. Service projects

- **4.1 Club projects: CRUD, move year, years, ongoing** (app PAGE-ONLY): web: CA, project v2 > Move to 2027-28; only in the 2027-28 list; ongoing tab lists a project with no end date
- **4.2 Project image and document upload; photos add, delete, set main** (app NOT-TESTED): web: DA, /districts/1/projects/v2/{id}/edit remove 1 of 2 photos, save (re-run A#70); CA set main photo; public project page shows it
- **4.5 Project classification: search and suggest** (web NOT-TESTED, app PAGE-ONLY): web: CA, add project, type 'water' in classification; suggestions appear; pick one; saved
- **4.7 District view of each club's projects, with years** (web PAGE-ONLY): web: DA, ROW Test Club projects 2026-27: count vs SQL
- **4.8 Area of Focus master: CRUD, reorder, image** (app PAGE-ONLY): web: SA, reorder two, upload an image; order and image on the project form
- **4.10 Funding and currency master** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **4.14 RNI camp (district, app)** (app NOT-TESTED): app: DA, RNI camp form: add attendee, save, listed (first confirm ROW keeps RNI)
- **4.15 Rotary.org project sync: token, confirm, reset; sync log** (web PAGE-ONLY): web: SA, create a sync token for ROW Test Club, confirm, reset; sync log: search the club, open a project's history
- **4.16 Public project page, share link, share image** (web NOT-TESTED, app NOT-TESTED): web (signed out): a QA project's public link opens; share image URL returns an image
- **4.17 Public project statistics (overview..facets)** (web PAGE-ONLY (11 Dec)): web (signed out): stats page filtered by district 5656 and a year; totals vs SQL

### 5. Goals

- **5.1 Goal categories, month-wise categories (oversight removed)** (web PAGE-ONLY): web: SA, add a QA goal category with month-wise on; it shows on the club goal form
- **5.2 Club and district goal form: view, save** (app PAGE-ONLY): app: CA, goal form: enter 5, save; shows on the web form; check the 404/405 paths in qa/local/agents/app/get_sweep.json
- **5.3 Monthly figures (club, district): view, save** (web PAGE-ONLY, app NOT-TESTED): web: CA, August = 2, save, reload; app same
- **5.4 Target split (district, club)** (web PAGE-ONLY): web: DA, split 12 over 12 months, save; 1 per month
- **5.5 Goal matrices (club, monthly, district summary)** (web PAGE-ONLY, app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **5.7 Goal overview (scoped overview removed)** (web PAGE-ONLY): web: SA, goal overview for district 5656 vs the district goal form
- **5.8 Goal lock and unlock (club, district; bulk)** (web NOT-TESTED): web: DA, district goal setting > lock ROW Test Club; CA cannot save; unlock; CA saves
- **5.11 Goal messages (comments, threads, DMs, groups, district messages, roster, report)** (web PAGE-ONLY, app NOT-TESTED): web: CA posts a goal comment; DA sees unread, opens (mark seen), replies. app: DA opens the messages sheet, posts; web shows it
- **5.12 Goal reports and Excel exports** (app NOT-TESTED): app: DA, goal report download; xlsx opens
- **5.13 Goal imports and sample files** (web PAGE-ONLY): web: SA, download sample, import a 1-row foundation monthly file for ROW Test Club; value on the goal form
- **5.14 Goals against Rotary.org (bands, reports, sync)** (web PAGE-ONLY, app PAGE-ONLY): web: SA, run the sync for district 5656 (UAT login), see status, cancel; RAG band report opens
- **5.15 District Set Goals (new flow)** (app NOT-TESTED): app: DA, set goals, change one value; shows on the web
- **5.16 RISAO sources and sync** (web PAGE-ONLY): web: SA, RISAO sync for district 5656; source dates update
- **5.17 RCC points, question and category order** (web PAGE-ONLY): web: DA, change one RCC point value, reorder two questions, save, reload
- **5.18 Club answers** (web PAGE-ONLY): web: CA answers one RCC question, save; DA sees it
- **5.19 Disha awards: categories, automatic and manual questions CRUD** (web PAGE-ONLY): web: DA, Disha awards: add an automatic question (Points For one level), save, edit, delete
- **5.20 Disha goals, answers, reports, refresh, board, groups** (web PAGE-ONLY): web: DA, Disha refresh the district, open board and ranking; add a Disha group with one goal, delete
- **5.22 RCC goals background fetcher** (web NOT-TESTED): run RccGoalsFetcher once on the copy; rows for district 5656 update
- **5.23 Club foundation goals: list, save, delete** (web NOT-TESTED): web: SA switches Foundation Goals on for ROW Test Club; CA saves one goal, deletes it
- **5.24 District membership goal and foundation goal** (web NOT-TESTED): (see 1.24)

### 6. E-Governance and reports

- **6.1 Club Monthly Report: years, months, open or create** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **6.2 CMR meetings and projects of the month, member stats** (app NOT-TESTED): app: CA, CMR screen: edit then delete a meeting; 200 and gone on the web
- **6.3 CMR preview; Word (two formats) and PDF** (app NOT-TESTED): web: DA, district view of a club report > Word, both formats; .docx opens
- **6.4 CMR upload to district; send report email** (app NOT-TESTED): web: CA submits December; district list shows Submitted and an email_log row (Failed without Brevo)
- **6.5 CMR district side: years, months, detail, reminder** (web PAGE-ONLY): web: DA, months view > reminder to ROW Test Club; email_log row; re-run DEEP-DST-DMR
- **6.6 CMR submission email settings per district** (web NOT-TESTED): web: SA switches it on; DA sets recipients, save, reload
- **6.7 OCV categories; document types CRUD** (web PAGE-ONLY): web: SA, add, edit, delete a QA document type
- **6.11 District Awards masters (activities, meeting types, area of focus, categories)** (web PAGE-ONLY): web: SA, add and delete a QA activity and meeting type
- **6.14 Club points, club report, citation matrix** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **6.16 Awards configuration: set, clear status, clear all, restore all** (web NOT-TESTED): web: SA on the copy: set config for district 5656, clear status, restore all; points back
- **6.17 Automatic points background job** (web NOT-TESTED): run the auto-points job once on the copy; ROW Test Club points update
- **6.18 District website: citation performance by year** (web NOT-TESTED): public district API citation performance for district 1, 2026-27; clubs ranked
- **6.20 Club report, annual report, years** (app PAGE-ONLY): web: CA, annual report 2025-26 download
- **6.21 Club and district data collection reports (all members, BoD, district committee)** (web NOT-TESTED): web: CA, club report > all members / BoD / committee data collection; xlsx (or confirm removed)
- **6.24 District report, years** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **6.25 District OCV/Governor report; club officers from Rotary.org** (web PAGE-ONLY, app PAGE-ONLY): web: DA, OCV and Governor report download; officers from Rotary.org for ROW Test Club
- **6.26 District avenue of service (all clubs, by club count); Word** (web PAGE-ONLY, app PAGE-ONLY): web: DA, avenue all clubs Excel and Word
- **6.27 AG reports (all lists)** (web PAGE-ONLY (11 Dec)): web: AG (after the password reset), /ag-dashboard/reports: each list + Excel
- **6.28 AG report settings and Excel (app)** (app NOT-TESTED): app: AG, report settings, Excel export
- **6.32 Club award status and My Rotary status (report)** (web NOT-TESTED): (see 1.25)
- **6.33 Club excellence and youth tracking** (web NOT-TESTED, app NOT-TESTED): web: SA switches it on; AG/DA open excellence and youth. app: AG youth tab (404 today)

### 7. Foundation (TRF)

- **7.1 TRF funds: CRUD** (web PAGE-ONLY): web: SA, add, edit, delete a QA fund
- **7.2 Contributions: CRUD, year and month totals** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **7.3 Foundation goals (club and district)** (web NOT-TESTED): (see 5.23)

### 8. Payments and dues (ROW: Stripe, sandbox only)

- **8.1 Membership dues: CRUD, basic edit, on/off** (app PAGE-ONLY): web: SA, switch the QA dues off; pay page says closed; on again
- **8.2 Member fees: list, allocate defaults, edit a fee** (app NOT-TESTED): web: SA, allocate default fees on QA dues, edit one fee to 10; member list shows 10
- **8.3 Offline payment: record, view, edit, delete, revert** (app NOT-TESTED): web: CA, record offline 10 for the QA member, edit to 12, revert; status back to Unpaid
- **8.4 Pending offline approvals: approve, reject** (web PAGE-ONLY, app PAGE-ONLY): web: SA approves one QA offline payment and rejects another; Paid / Unpaid
- **8.5 Receipts: send by payment or by fee** (web NOT-TESTED): web: SA, send receipt for a paid QA fee; email_log row (Failed without Brevo)
- **8.6 Reminders by email, single and bulk (WhatsApp removed)** (web NOT-TESTED): web: SA, single and bulk reminder on QA dues; email_log rows
- **8.7 Settlements: refresh, report** (web NOT-TESTED): web: SA, refresh settlements after a sandbox payment; report shows it
- **8.9 App for club admin: list, offline, approval, receipt, reminder** (app PAGE-ONLY): app: CA records an offline payment and approves it in the app
- **8.10 My Membership Dues (app): my dues, detail, receipt PDF** (app PAGE-ONLY): app: member, paid dues > receipt PDF opens
- **8.11 Public pay page (search, OTP, status, pay, offline, check, report)** (web PAGE-ONLY): web (signed out): search QA member, OTP, pay with a Stripe test card; Paid and receipt
- **8.14 Club dues offline record/view/edit; offline bank accounts** (web NOT-TESTED): web: SA, add an offline bank account; record an offline club-dues payment, edit; Paid
- **8.15 Club dues approve, reject; send receipt** (web NOT-TESTED): web: SA approves the offline payment above, sends receipt; email_log row
- **8.16 Vendors per club and for all clubs** (web NOT-TESTED): web: SA, vendor for ROW Test Club saved (simulated)
- **8.17 Club dues reminders, test email** (web NOT-TESTED): web: SA, test email and a single reminder; email_log rows
- **8.19 Club officer side: my clubs, view, pay, verify, pay link, offline** (web PAGE-ONLY, app PAGE-ONLY): web: CA pays district dues with a Stripe test card; verify; Paid on the district list
- **8.20 Club dues page content: view, edit** (web NOT-TESTED): web: SA edits page content, save; public pay page shows it
- **8.21 Club dues public pay page, check, report; public approval page** (web NOT-TESTED): web (signed out): public club-dues pay link; approval link approves an offline record
- **8.22 Dues approval public pages (dues, club dues)** (web NOT-TESTED): (see 8.21)
- **8.23 Event payment links: CRUD, on/off** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **8.25 Vendor splits** (web NOT-TESTED): web: SA, split a link 70/30 between two QA vendors, save, reload
- **8.27 EPL receipts; reminders single and bulk** (web NOT-TESTED): web: SA, receipt and bulk reminder on a QA link; email_log rows
- **8.30 EPL public page (details, clubs, search, OTP, pay, check, report)** (web PAGE-ONLY (11 Dec)): web (signed out): public link: search QA member, OTP, pay with a Stripe test card; public report shows it
- **8.31 Wallet top-up: quote, order, payment check** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **8.32 Public wallet page** (web NOT-TESTED): web (signed out): public wallet: ROW Test Club, quote 10, pay with a Stripe test card
- **8.33 Wallet links, balances, credit entries, usage reports** (web PAGE-ONLY): web: SA, email usage report by club vs credit entries
- **8.34 Credit management: CRUD, manual deduct, history, balances** (app PAGE-ONLY): web: SA, manual deduct 5 from ROW Test Club; history row; balance -5

### 9. Websites

- **9.1 Club site About: CRUD, image** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **9.2 Club banners and advertisements: CRUD, image, reorder, years** (app PAGE-ONLY): web: CA, banners v2: reorder two; public API order follows
- **9.4 Club social links: CRUD, reorder** (app NOT-TESTED): app: DA, district social links screen loads with no 405
- **9.5 Club contact details: CRUD, years** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **9.6 Logos, club theme, website data modules** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **9.9 Club websites (SA): list, status, logs, history, settings, CRUD** (web PAGE-ONLY): web: SA, /settings/club-websites: add a QA club website (no hosting), edit, open logs, delete
- **9.10 Activate, retry, SSL, deactivate, bulk trial, reminder (club sites)** (web NOT-TESTED): web: SA on a staging host with Plesk: activate a QA site, retry SSL, deactivate, send reminder
- **9.11 Domain check; hosting panel tools** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **9.12 Website pricing (default with OTP, by year, batch, reminders)** (web NOT-TESTED): confirm scope with the owner, then SA pricing by year save
- **9.13 Payment account per club website** (web PAGE-ONLY (11 Dec)): web: CA, connect a Stripe sandbox account; status Connected
- **9.16 Website purchase: quote, subdomain, order, status, latest order** (web PAGE-ONLY, app NOT-TESTED): web: CA, buy website: subdomain check, quote, order to Stripe test; status Paid
- **9.17 Public purchase page; renew link** (web NOT-TESTED): web (signed out): renew link for ROW Test Club shows a quote
- **9.18 Website training and appointments** (web PAGE-ONLY, app PAGE-ONLY): web: CA books a slot, reschedules; SA sees it in all bookings. app: training booking
- **9.21 Website directory (district and club sites list)** (web NOT-TESTED): public website directory API lists ROW Test Club's site

### 10. Public website (ROW's own site; RIZones content is not copied)

- **10.1 About, contact, tutorial, download page** (web PAGE-ONLY): web (signed out): contact form send; download page links to the store builds
- **10.2 Leaders pages (leaders, regional, DGs, international, committee)** (web NOT-TESTED): web (signed out): leaders page lists 2026-27 DGs from the DG master
- **10.3 Events and past events, projects, websites list** (web NOT-TESTED): web (signed out): events page shows a QA district event
- **10.4 Prospective member form** (web NOT-TESTED): web (signed out): submit the form; CA sees a new potential member
- **10.5 Public OCV live documents** (web NOT-TESTED): (see 6.10)
- **10.6 Legal: privacy, terms, refunds** (web PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy

### 11. Settings and masters (Super Admin)

- **11.1 Rotary years: list, current, add next year** (web PAGE-ONLY, app PAGE-ONLY): web + app: SA on the copy, Add next Rotary year; 2027-28 listed once; a second press refused
- **11.2 Year rule settings (global, district, club), messages, preflight** (web PAGE-ONLY): web: SA, club rule closing 2025-26 edits; CA edit of a 2025-26 project refused with the message; preflight shows it
- **11.3 Designations** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **11.4 Module master: modules CRUD, categories, icon, usage, coming soon** (app PAGE-ONLY): view only: compare the figures shown with SQL on row_prod_copy
- **11.6 Static pages: About, Contact, Tutorial (edit)** (web PAGE-ONLY): web: SA edits About text, save; public About shows it
- **11.8 App maintenance; route maintenance** (web PAGE-ONLY, app PAGE-ONLY): web: SA switches one route off; the app shows the off screen for it; on again
- **11.10 Rotary.org sync: ping, bootstrap, status** (web PAGE-ONLY): web: SA, ping with the UAT login (gitignored worker settings); status OK
- **11.11 Rotary.org manual sync (compare, refresh, add/update, delete, exceptions, sweep, reconcile, mark synced)** (web PAGE-ONLY): web: SA on the copy: compare ROW Test Club, add one member from Rotary.org, resolve one exception, mark synced
- **11.12 Club Rotary.org login details: view, save** (web NOT-TESTED): web: SA saves a dummy login for ROW Test Club; reload shows a masked value
- **11.13 RI admin cleanup: preview, run** (web NOT-TESTED): web: SA on the copy, preview, run, preview again shows 0

### 12. Logs

- **12.2 Login logs** (web PAGE-ONLY): (see 1.3)
- **12.3 Email log: list, detail, summary, export (club, district)** (web PAGE-ONLY): web: CA, email log: open a row's detail, export; DA same
- **12.5 Push notification logs** (web PAGE-ONLY): (see 3.12)

### 13. App-only settings

- **13.1 App lock and security settings** (app PAGE-ONLY): app: member turns app lock on, backgrounds the app, reopens; lock screen
- **13.2 Text size, font family, colour theme** (app NOT-TESTED): app: Settings > text size large; screens reflow with no overflow
- **13.3 Helpline** (app PAGE-ONLY): app: Helpline opens; Back returns home
- **13.4 Web view for linked pages** (app NOT-TESTED): app: open a web link item; in-app web view

### 14. Other

- **14.1 AI assistant** (web NOT-TESTED, app NOT-TESTED): ask the owner whether it should be on; if yes, SA switches it on and asks one question
- **14.4 Background programs (greetings, awards calc, Rotary.org sync, RCC fetcher, reports fetcher, assistant index)** (web NOT-TESTED): run each worker once on row_prod_copy, email to a sink; check its table rows and logs
- **14.5 Repo tools: file usage report, photo compress** (web NOT-TESTED): run each on a copy of /Documents; compare file counts

## Gaps inside TESTED-PASS and FIXED-TODAY items

- **1.1 Web login, logout**: logout not exercised (BUG-054 sign-out still unchecked, PLAN:L89). Test: web: CA, any page > avatar menu > Sign out; expect /login, token cleared, Back does not reopen the page. app: member > Settings > Log out; expect login screen, protected calls 401
- **1.2 Forgot, reset, change password**: success path, change password. Test: web: CA, /forgot-password with the QA account email > Send; take the token from email_log on the copy; /reset-password?token=.. set a new password; sign in with it; /account/security change it back. app: Forgot password on the login screen, same flow
- **1.11 App version check, forced update, maintenance**: forced-update and maintenance screens not seen. Test: app: SA activates a version above the installed build with Force on; open app; expect forced-update screen; switch maintenance on in /settings/app-maintenance; expect maintenance screen; switch both back
- **1.12 Assign and remove a role; members with roles**: assign (C#16 only opens the Add SuperAdmin form). Test: web: SA, /clubs/31753/members > QA member row menu > Make admin; expect /club-admin-dashboard opens for them; then remove. app: CA, members list > make admin if offered
- **1.23 DA Rotary Network: terminated members, cache refresh**: cache refresh. Test: web: DA, /district-admin-dashboard/rotary-network > Refresh cache; expect a job with progress and a new list date (needs Rotary.org UAT login)
- **2.1 Members: CRUD, photo upload, device token**: photo upload, device token, delete. Test: web: SA, /members/new-v2?clubId=31753: create QA member with photo, edit phone, delete; each saved and the photo served. app: member > profile photo upload
- **2.3 Member years in a club; terminated members**: member years. Test: web: SA, member edit > years in club: add 2025-26, save, reload; kept
- **2.7 Global member search (search, card, soft delete, update contact)**: soft delete, update contact. Test: web: SA, /settings/global-member-search 'QA_TEST_ Member': update contact email; soft delete then restore
- **2.8 Global search; districts with no zone**: no-zone list. Test: web: SA, districts-with-no-zone list matches SQL (zone 0 / null)
- **2.13 Board of Directors: CRUD, reorder, years, designations**: reorder. Test: web: CA, BoD v2: drag row 2 above row 1, reload; new order also on the public API
- **2.17 Potential members: CRUD**: A#76 "Add task" not found on the v2 edit page. Test: web: CA, potential member v2 edit > Add task with a due date, save; task listed
- **2.18 District Governor master: CRUD, photo, filters**: photo. Test: web: SA, add QA DG with photo; photo shown; delete
- **2.20 District committee: members, groups, group members, sub groups, non-member, removed-by-sync**: reorder, non-member, removed-by-sync list. Test: web: DA, committee: reorder two members, add a non-member, open the removed-by-sync list
- **2.24 Clubs: CRUD, bulk upload, logos**: bulk upload, logo upload. Test: web: SA, /clubs bulk upload a 2-row QA file; 2 clubs created; upload a club logo; shown
- **2.25 Districts: CRUD, bulk upload, default currency**: bulk upload, default currency. Test: web: SA, default currency of QA district = EUR; dues created there default to EUR
- **2.32 Attendance by QR (settings; app status, key, today's meetings, scan, mark self)**: scan, mark self. Test: app: member scans today's meeting key shown on the CA screen; marked present once; second scan refused
- **3.2 Login announcement popup: CRUD, on/off, active list, acknowledge**: acknowledge. Test: web + app: member signs in, popup shows, acknowledge; sign in again; no popup
- **3.4 District events: CRUD, photos, move year, years**: move to another year. Test: web: DA, district event v2 > Move to 2027-28; leaves the 2026-27 list, shows under 2027-28
- **3.9 Web links: CRUD, tree, on/off; app links**: tree view, on/off. Test: web: CA, switch a web link off; gone from the app list; on again
- **4.1 Club projects: CRUD, move year, years, ongoing**: move year, ongoing list. Test: web: CA, project v2 > Move to 2027-28; only in the 2027-28 list; ongoing tab lists a project with no end date
- **4.2 Project image and document upload; photos add, delete, set main**: set main photo, document upload; A#70 district project v2 remove photo FAIL, no later pass. Test: web: DA, /districts/1/projects/v2/{id}/edit remove 1 of 2 photos, save (re-run A#70); CA set main photo; public project page shows it
- **4.6 District projects: CRUD, photo, move, years**: move; photo removal A#70 FAIL. Test: (see 4.2)
- **4.8 Area of Focus master: CRUD, reorder, image**: reorder, image. Test: web: SA, reorder two, upload an image; order and image on the project form
- **6.3 CMR preview; Word (two formats) and PDF**: Word (qa/local/agents/fails/ui.log BUG-025 Word FAIL, click timeout). Test: web: DA, district view of a club report > Word, both formats; .docx opens
- **6.4 CMR upload to district; send report email**: send email. Test: web: CA submits December; district list shows Submitted and an email_log row (Failed without Brevo)
- **6.9 OCV report: view, Word, Excel, live tables**: Word. Test: web: CA, OCV report > Word; .docx opens
- **6.10 OCV live documents export; public OCV live (view, Word)**: public OCV page. Test: web (signed out): public OCV live documents for ROW Test Club; Word download
- **6.20 Club report, annual report, years**: annual report. Test: web: CA, annual report 2025-26 download
- **6.22 Avenue raw data, annual club service raw data, Word avenue report**: Word avenue report. Test: web: CA, avenue report Word
- **8.1 Membership dues: CRUD, basic edit, on/off**: on/off. Test: web: SA, switch the QA dues off; pay page says closed; on again
- **8.3 Offline payment: record, view, edit, delete, revert**: revert. Test: web: CA, record offline 10 for the QA member, edit to 12, revert; status back to Unpaid
- **8.8 Export members; Google Sheet create/delete**: Google Sheet. Test: web: SA, create a Google Sheet for QA dues (needs Google credentials), delete it
- **8.12 Club dues (club pays district): CRUD, on/off, sync, rate**: on/off, rate per club. Test: web: SA, district dues: rate 3 for ROW Test Club, save; club total updates
- **8.28 EPL settlements, export members, Google Sheet**: settlements, Google Sheet. Test: web: SA, refresh settlements after a sandbox payment
- **8.34 Credit management: CRUD, manual deduct, history, balances**: manual deduct. Test: web: SA, manual deduct 5 from ROW Test Club; history row; balance -5
- **9.2 Club banners and advertisements: CRUD, image, reorder, years**: reorder. Test: web: CA, banners v2: reorder two; public API order follows
- **9.3 Club menus and sub-menus: CRUD, on/off, reorder, document**: sub-menu, reorder, document upload. Test: web: CA, add a sub-menu with a PDF under a QA menu; public menus API shows it
- **11.5 Module assignment per district and club, bulk defaults**: bulk assign club defaults. Test: web: SA, bulk assign club defaults for district 5656; one club's module list changes
