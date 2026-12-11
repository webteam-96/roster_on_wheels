# RIZones vs ROW: web admin and app, unintended differences

Written 2026-12-11. Read-only: nothing under `row/` or `reference/` was changed, the reference code was not run.

- ROW side: today's working copy (uncommitted fixes of 11 Dec included).
- RIZones side: `reference/RotaryIndia_Admin_API_Claude` (`WEB/` = `rotary-frontend/src/`, `API/` = `RotaryApi/`) and
  `reference/rotary_zones_45678_flutter` (`RAPP/` = its `lib/`). ROW app paths: `APP/` = `row/mobile/lib/`.
- The 33 questions of `qa/fix/rizones-behaviour.md` are not repeated.

## How it was checked, and what that can and cannot see

1. Route tables rebuilt from today's code for both APIs (all folders, route constants resolved; the kb extractor
   misses routes built from constants). Every static `/api/...` call in `row/admin/src` and `row/mobile/lib` matched
   by path and verb. Paths built at run time from variables are not seen.
2. Web: all 442 pages present in both were compared by machine: API functions, labels and field names used by the
   RIZones page (plus the components it imports) that appear nowhere in the ROW page (plus its components). The hits
   on the priority pages were then read by hand. This finds a lost call, field or button. It does not find a changed
   default sort, a changed condition, or a field that is still in the code but no longer shown.
3. App: the 197 changed screens present in both were compared the same way (API paths, request body keys, labels).
4. Nothing was run. No screen was opened in a browser or on a phone.

## Counts

| Class | Web | App | Total |
|---|---|---|---|
| UNINTENDED | 2 | 3 | 5 |
| UNSURE | 1 | 3 | 4 |
| INTENDED (differences found and matched to an entry or ruling) | 14 | 5 | 19 |

## Coverage

| Page or screen | Coverage |
|---|---|
| Web: API paths called vs served (static literals, path + verb) | compared fully |
| Web: members list, add, edit v2 | machine compare, hits read; no loss found; not read line by line |
| Web: clubs (list, new, edit), districts (list, new) | machine compare, hits read |
| Web: district committee (dashboard + `districts/[id]` pages) | machine compare, hits read (labels only differ) |
| Web: board of directors, past presidents, sub-groups, weblinks, documents, attendance | machine compare; no field or call lost; not read by hand |
| Web: service project forms v2 add + edit (6 avenues) | machine compare, hits read (community add read; others by pattern) |
| Web: upcoming events, announcements, newsletters (club + district, v2) | machine compare, hits read |
| Web: membership dues, club dues, event payment links | machine compare, hits read |
| Web: OCV, club monthly report v2 / v3 + preview | machine compare, hits read (download path only) |
| Web: TRF, citation, rotary network (terminated, potential) | machine compare, hits read |
| Web: goal setting, district-set goals, RCC goals, Rotary.org goals | sampled: these pages were rebuilt in ROW (forked components); only the save calls were traced |
| Web: dashboards (club, district, AG) | not compared in detail: redesigned 2 to 10 Dec, the machine compare is noise there |
| Web: Settings > Reports, District Governor, wallet, email log | sampled |
| Web: default sort, paging size, role / year / status conditions on any page | not reached |
| Web: the other ~300 common pages | machine compare only |
| App: API paths called vs served | compared fully |
| App: 197 changed screens, request body keys and API paths | compared fully by machine, all hits read |
| App: projects (club, district), website menu lists, membership dues, TRF, payment links, OCV, board, committee, documents, district members, member map, business directory, greetings, AG reports, past presidents | read at the lines named below |
| App: goal setting screens | file list only |
| App: every other screen, line by line | not reached |
| App part B(3): each rule changed today | traced to the calling dart lines listed below |

## Findings

`UNINTENDED` rows first. Severity: high = data lost or a feature that fails; medium = a control missing; low = small.

| # | Sev | Where | RIZones file:line | ROW file:line | What differs | Effect | Class | Fix |
|---|---|---|---|---|---|---|---|---|
| APP-1 | high | app | `RAPP/presentation/screens/clubs/modules/projects/projects_screen.dart:4197` (field), `:3726` (sent); `districts/modules/district_projects_screen.dart:1701`, `:1414` | `APP/presentation/screens/clubs/modules/projects/projects_screen.dart` (no `rccInvolved` anywhere; Rotaractors at `:3445`), `districts/modules/district_projects_screen.dart` | "RCC Involved" field is not in the app's project form or detail, and `rccInvolved` is not sent | A project edited in the app loses its RCC Involved figure: the API writes `dto.RccInvolved ?? 0` (`row/api/Services/ProjectService.cs:662`, create `:478`, `:809`). The web form has the field. | UNINTENDED | Put the field back in both app forms (model, detail row, controller, body), as in RIZones |
| APP-2 | medium | app | `RAPP/.../clubs/modules/website_data/club_website_menu_list_screen.dart:288-310` (`PUT .../menu_list/{id}/active`); district screen the same with `menus/{id}/active` | `APP/.../clubs/modules/website_data/club_website_menu_list_screen.dart:261-273`; `APP/.../districts/modules/website_data/district_website_menu_list_screen.dart:262-273` | ROW app switches a menu on / off by sending the whole menu to the edit route. RIZones app uses the "active" route and checks the limit of 9 first | For every default menu the API answers "Default menus cannot be edited." (`row/api/Controllers/ClubMenuController.cs:113`, `DistrictModulesController.cs:2786`), so the switch does nothing; the message shown is "Update failed: ..." | UNINTENDED | Call `PUT .../menu_list/{id}/active` (club) and `.../menus/{id}/active` (district) with `{isActive}`; both routes exist in ROW (`ClubMenuController.cs:135`, `DistrictModulesController.cs:2806`). Show `e.message` |
| APP-4 | low | app | same code in RIZones (`RAPP/.../trf/trf_screen.dart:534`, `event_payment_links_screen.dart:537`, `membership_dues_screen.dart:977`) | `APP/.../clubs/modules/trf/trf_screen.dart:522`; `event_payment_links/event_payment_links_screen.dart:516`; `membership_dues/membership_dues_screen.dart:962` | These three saves show the fixed text "Failed to save". In RIZones the same input was accepted; today's API rules refuse it | A TRF amount with three decimals or above 999,999,999.99, a wrong CC email on dues, or an empty payment link title fails with no reason shown | UNINTENDED (new with today's API rules) | Show `e is ApiException ? e.message : 'Failed to save'` at the three lines (the board screen already does, `board_of_directors_screen.dart:666`) |
| WEB-1 | medium | web | `WEB/app/settings/reports/page.tsx:346` ("Project Count"); `API/Controllers/ReportsController.cs:376` (`GET api/reports/club-project-count`) | `row/admin/src/app/settings/reports/page.tsx` (no entry); no route in `row/api/Controllers/ReportsController.cs` | The Super Admin report "Project Count" (one row per club: website, president, secretary, public image chair, project count) is not in ROW, page or API. No entry in ROW-CHANGES removes it | Super Admin cannot export it | UNINTENDED (owner to confirm: the RIZones code comment says "India zones 4-8 only") | Port the action (`ProjectCountRules` already exists in ROW) and add the list entry |
| WEB-2 | low | web | `WEB/app/settings/district-governor/page.tsx:43-48` (filter lists from `filter-districts` / `filter-years`) | `row/admin/src/app/settings/district-governor/page.tsx:48-51, 290-301` | ROW's list filters do not call the two routes (they exist: `row/api/Controllers/DistrictGovernorController.cs:250, 266`), so the dropdowns are not limited to districts / years that have a governor record | Picking a district or year with no record gives an empty list | UNINTENDED | Load the two filter lists as RIZones does (`getDistrictGovernorFilterDistricts`, `getDistrictGovernorFilterYears` are missing from `row/admin/src/services/api.ts`) |
| APP-3 | medium | app | `RAPP/presentation/screens/goal_setting/widgets/` (9 files: month-wise sheet, target split sheet, club matrix, district matrix, messages feed / sheet, district inbox) | `APP/presentation/screens/goal_setting/` (`goal_setting_entry_screen.dart` 424 lines vs 662, `widgets/goal_form_fields.dart` only, plus ROW's `district_goal_messages_screen.dart`) | Month-wise / Quarterly views, target split, club matrix and the messages sheet are not in the ROW app | A club or district admin cannot do these goal steps on the phone | UNSURE | Owner: does the 20 Nov ruling ("port the goal module, skip nothing") cover the app? It was given on the web pages; ROW-CHANGES:1628 (9 Nov) had said goal group messages not built for web and app |
| APP-5 | low | app | `RAPP/presentation/screens/settings/color_theme_screen.dart`, `preferences/font_family_screen.dart`; tile at `RAPP/.../settings/settings_screen.dart:156` | `APP/presentation/screens/settings/settings_screen.dart` (no "Theme Settings" tile) | The member's own colour theme and font choice screens are gone | No personal theme in the app | UNSURE | Owner: is this covered by "app is ROW-branded only"? |
| APP-6 | low | app | `RAPP/presentation/screens/admin/role_management_screen.dart` | not in ROW | Role management screen is not in the ROW app | Super Admin cannot assign roles from the app | UNSURE | Not traced to a ruling; check `row/TRACKER.md` section 2 or ask |
| WEB-3 | low | web | `WEB/app/settings/reports/page.tsx:748` (server Excel, `POST api/admin/reports/excel`, columns can be links) | `row/admin/src/app/settings/reports/page.tsx:687-694`, `row/admin/src/utils/csvExport.ts:278` | ROW builds the Super Admin report files in the browser; RIZones asks the server | File layout may differ (title rows, link columns) | UNSURE | Export one report on each and compare; not run here |
| WEB-4 | - | web | `WEB/app/clubs/[id]/community-service/v2/add/page.tsx:687-689` | `row/admin/src/app/clubs/[id]/community-service/v2/add/page.tsx:241-252` | "Add this project to Rotary International?" prompt after save is gone on the six v2 add forms | None: RIZones shows it only for a club with a moderator | INTENDED | Club Moderator removed (ROW-CHANGES "2026-10-23: Skipped modules removed") |
| WEB-5 | - | web | `WEB/app/clubs/[id]/rotary-network/terminated-members/v2/[terminationId]/edit` | page absent | Edit of a termination and its date / notes inputs | - | INTENDED | ROW-CHANGES:642-644 |
| WEB-6 | - | web | `WEB/services/api.ts:4589` (`api/public/event-payment/{id}/report`) | `row/admin/src/services/api.ts:3871` | `/report/[linkId]`, `/report/dues/[id]`, `/report/club-dues/[id]` need a manager sign-in | - | INTENDED | `kb/PR-public-endpoint-security.md:21` |
| WEB-7 | - | web | `WEB/app/clubs/[id]/greetings/page.tsx:294` | `row/admin/src/app/clubs/[id]/greetings/page.tsx` | Greeting image upload gone (club and district) | - | INTENDED | ROW-CHANGES:313 (WhatsApp greeting image dropped) |
| WEB-8 | - | web | `WEB/app/clubs/edit/[id]/page.tsx:221` | `row/admin/src/app/clubs/edit/[id]/page.tsx:208` | Pincode required became Postal code optional (new and edit) | - | INTENDED | ROW-CHANGES "2026-11-04: India defaults removed"; users outside India |
| WEB-9 | - | web | `WEB/app/districts/[id]/projects/add/page.tsx` (372 lines) | `row/admin/src/app/districts/[id]/projects/add/page.tsx:9` | District project v1 add / edit redirect to v2 | - | INTENDED (comment in the file: v1 retired) |
| WEB-10 | - | web | `WEB/app/admin/club-modules/page.tsx:132` | `row/admin/src/app/admin/club-modules/page.tsx:5` | Club / district module assignment pages redirect to `/admin/modules` | - | INTENDED | ROW-CHANGES "2026-12-08: Settings hub" |
| WEB-11 | - | web | `WEB/app/club-admin-dashboard/e-governance/page.tsx:33` | `row/admin/src/app/club-admin-dashboard/e-governance/page.tsx:37` | Attendance tab left E-Governance for its own menu page | - | INTENDED | 4 Dec, noted in the file; 9 Dec menu trim |
| WEB-12 | - | web | `WEB/services/api.ts:3998` | absent | `downloadClubMonthlyReportPdf` (old server PDF) not in ROW | None: both use the newer Design B file path (`downloadCmrFile`); the old call is unused in RIZones too | INTENDED / same | - |
| WEB-13 | - | web | `WEB/app/clubs/[id]/membership-dues/v2/page.tsx:379` | `row/admin/src/app/clubs/[id]/membership-dues/v2/page.tsx:357-360` | "Download CSV" is "Download Excel report" (.xlsx) | Same data | INTENDED | `qa/fix/money-api.md` MDX-02 |
| WEB-14 | - | web | `API/Controllers/DistrictModulesController.cs:4590, 4601` | `row/admin/src/services/goalFlowApi.ts:117, 120` | `api/district-modules/citation/categories` and `sub-categories` (no district id) not served | None: only the Disha sub-items call them, Disha is off | INTENDED | Projects: Area of Focus only (2026-10-23) |
| WEB-15 | - | web | `WEB/services/api.ts:3919` | `row/admin/src/services/api.ts:3300, 3305` | `api/clubs/{id}/monthly-reports/trf/{reportId}` not served | None: RIZones' API does not serve it either; no page calls it | same as RIZones | - |
| WEB-16 | - | web | `WEB/app/clubs/[id]/community-service/v2/page.tsx:87` | same page | "Approval Status" column gone from the project CSV export | - | INTENDED | Project approval removed (2026-10-23) |
| WEB-17 | - | web | 76 pages only in RIZones (`ri-director/*`, `pph-camps/*`, `club-moderator/*`, `zonal-*`, `goal-secretary`, `settings/categories`, `sub-categories`, `direct-beneficiaries-limit`, `directory-data-collection/*`, `whatsapp-log`, `donate`, `pan-verify`, `goal-overviews-rotary/*`) | absent | Whole modules | - | INTENDED | PENDING-WORK 11a red list; WhatsApp ruling. `donate` and `pan-verify` are India payment pages (Stripe replaces them); not traced to a named entry |
| APP-7 | - | app | 56 screens only in RIZones (RI Director, club moderator, zonal, PPH / RNI camps, marketplace tab, categories, mobile OTP login) | absent | Whole modules | - | INTENDED | same red list; OTP login: ROW-CHANGES "2026-11-25: email-only sign-in" |
| APP-8 | - | app | `RAPP/.../projects/projects_screen.dart` (`categoryId`, `subCategoryId`, AI suggestion step, `sendWhatsapp`, `requestedBeneficiaries`) | `APP/.../projects/projects_screen.dart` | Not sent / not shown | - | INTENDED | Area of Focus only; WhatsApp; beneficiary approvals removed |
| APP-9 | - | app | `RAPP/.../districts/modules/district_club_dues_screen.dart:166` (`GET /api/club-dues`) | `APP/.../district_club_dues_screen.dart:121` (`/api/club-dues/my-district`) | Different list route | None seen | INTENDED (tenant scope) |
| APP-10 | - | app | `RAPP/.../reports/club_report_screen.dart` (data collection, camp columns) | ROW screen without them | Data collection and PPH report tabs | - | INTENDED | Directory Data Collection, PPH camps removed |
| APP-11 | - | app | `RAPP/.../settings/rotary_years_screen.dart` | `APP/.../settings/rotary_years_screen.dart:348` | `POST /api/rotary-years` is not served | Same in RIZones (its API has `add-next` only) | same as RIZones | - |

Groups of "lost" web API functions and where they went (from the machine compare of 442 pages): WhatsApp (11 functions,
INTENDED), RI Director (6), club moderator (1 function on 31 pages), categories / sub-categories (3), beneficiary
approval + system setting (2, 12 pages), PPH camps (3), zonal awards / co-ordinator (8), directory data collection (6),
goal lock / acting-as / view-as / oversight (9: goal roles stay out by the 20 Nov ruling), zone performance report (3),
RIZones district themes (7: ROW has its own 7 district themes, 23 Nov). RCC forms: renamed
(`getClubGoalForm` in `row/admin/src/app/club-admin-dashboard/rcc-goals/page.tsx:22`), not lost.

## Part A(1): admin API paths

No RIZones-origin call is unserved by mistake. Of the 33 paths in `kb/admin-diff.md`: 28 are ROW-only modules
(event types / templates, meeting duties, service hours, speaker bureau, job board, custom reports, grants, prospect
tasks, MFA, member insights, participation points, volunteer sheets) and are served: their controllers build the
route from a constant, which the kb extractor cannot read. 2 are test or helper strings (`lib/events/http.ts`).
The other 3 are WEB-14 and WEB-15 above. `PUT /api/members/me/language` (`services/api.ts:236`) is served by `row/api/Privacy/PrivacyController.cs:133, 141`
(a second controller in that file, outside the Controllers folder). No verb mismatch found.

## Part B(1): app API paths

No RIZones-origin call is unserved. The list in `kb/mobile-diff.md` is ROW-only modules (served, same extractor
limit), test files, and `ocv-gov/report/{word|excel}` which is served (`row/api/Controllers/OcvGovController.cs:186, 249`).

## Part B(3): today's API changes and the app

| Rule changed today | App call (file:line) | What the app sends | Result now | Does the user see the server's message |
|---|---|---|---|---|
| Money: at most two decimals, not negative, limit 999,999,999.99 (TRF amount must also be above 0) | `APP/.../clubs/modules/trf/trf_screen.dart:496` (value), `:506` PUT, `:513` POST `api/clubs/{id}/trf` | `double.tryParse` of free text; the form only checks `>= 0` (`:602-603`) | 400 for 0, three decimals or a huge amount | No: fixed "Failed to save" (`:522`). See APP-4 |
| Money on membership dues amounts | The app has no create form for dues; it edits text and pictures only: `membership_dues_screen.dart:951` (`PATCH api/membership-dues/{id}/basic`) | no amounts | not affected | - |
| CC email must be a list of valid emails (dues) | `membership_dues_screen.dart:939` (`emailCC`), sent at `:951` | free text | 400 if not valid emails | No: "Failed to save" (`:962`). APP-4 |
| Payment link: title required | `event_payment_links_screen.dart:480-482`, POST `:502` / PUT `:495` (`api/event-payment-links`) | `title` from a form field | 400 when empty (not checked whether the form already requires it) | No: "Failed to save" (`:516`). APP-4 |
| Payment link: at least one registration type | only on `create-full` (`row/api/DTOs/EventPaymentLinkDtos.cs:217`); the app uses the simple create | - | not affected | - |
| OCV dues amount (money rule) | `ocv_gov_screen.dart:931` (POST `:939`, `.../ocv-gov/documents`), `:1663` | text amount | 400 for three decimals or negative | Not read (the catch block was not opened) |
| Phone format | `board_of_directors_screen.dart:643` (`nonMemberMobile`); `districts/modules/committee/committee_member_form_screen.dart:297` (`mobile`) | free text | 400 for a number that is not 6 to 15 digits; a picked member's stored number is not judged (final-api item 5) | Yes: board `:666` shows `e.message`; committee `:318` shows "Save failed: " + the message |
| Duplicate checks on update (board, committee, group) | same two screens | - | 400 with a plain message | Yes |
| Upload allow list (pictures, PDF, Office, text, csv, ics) | `clubs/modules/documents/documents_screen.dart:665` (any file type), upload `:756` (`api/clubs/{id}/documents/upload`); `committees/my_committees_screen.dart:150` (any type, ROW-only) | any file | 400 "Files of type .zip cannot be uploaded." for zip, video, audio and similar | Yes: "Failed: " + the message (`:800`). Every other picker in the app already limits to allowed types |
| Token older than the last password change is refused (10 s slack) | `presentation/providers/auth_provider.dart:810-822` (temporary password: change, then sign in again) | - | Works. After an admin resets a member's password the app's next call gets 401 and the app signs out (`core/network/api_client.dart:639`, `:92`) | Sign-in screen |
| Page size cap of 100 | Non-club, non-district lists asked for more: `clubs/clubs_list_screen.dart:66`, `clubs/club_form_screen.dart:100` (districts, 200); `districts/districts_list_screen.dart:66`, `districts/district_form_screen.dart:85` (zones, 200); `unified_dashboard/unified_module_detail_screen.dart:201, 219`; `zones/zone_districts_screen.dart:63, 96` (clubs / districts of a zone, 200) | 200 | Not cut: districts and zones allow 1000 (`DistrictsController.cs:44`, `ZonesController.cs:23`), clubs with a zone allow 10,000 (`ClubsController.cs:49`). All other large requests are `api/clubs/{id}/...` or `api/districts/{id}/...`, which keep the 10,000 ceiling | - |
| District member map / business directory: own-club rows for a member | `member_map/member_map_screen.dart:57`; `member_map/business_directory_screen.dart:64` | - | 200 with the member's own club(s) only (was 403 before today's fix) | No error. Screen wording about "district" was not checked |
| `api/districts/{id}/members`: managers only | `districts/modules/district_members_screen.dart:118` (tile "directory" of the district dashboard, `district_dashboard_screen.dart:171`; `my_district_access_screen.dart:86`); `moderation/admin_more.dart:266` | - | 403 for a plain member | Yes: the message is shown as the screen error (`:139`) |
| `api/district-directory/{number}`: managers only | no app caller | - | - | - |
| Pending offline approvals: managers only | no app caller found | - | - | - |
| One paid offline entry per member per registration type (ruling D4) | `districts/modules/district_event_payment_link_members_screen.dart` (offline payment) | - | 400 on a second entry | Not read |

No request was found that the app sends and the API now refuses in normal use, apart from the cases above. The
client turns both `{message}` bodies and ASP.NET field errors into plain text (`core/network/api_client.dart:536-546,
680-691`), so any screen that shows `e` or `e.message` shows the server's words; the three screens in APP-4 do not.

## Not reached

- Web: default sort, paging and role / year / status conditions were not compared on any page.
- Web: dashboards (club, district, AG), goal pages and district-set goals were only sampled; they are rebuilt in ROW.
- Web: about 300 smaller common pages have the machine compare only.
- Web: request bodies were compared by field name, not by value or type.
- App: screens were not read line by line except at the lines named; layout-only loss of a control would not show.
- App: OCV and district payment link error handling not opened.
- Nothing was run on a browser, phone or API.
