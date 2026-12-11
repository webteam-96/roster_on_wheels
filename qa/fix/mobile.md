# Mobile app fix pass (11 Dec)

Only files under `row/mobile` were changed. Nothing committed, built for upload, or run against any server. Nothing was checked on a phone or emulator: the proof is `flutter analyze` and `flutter test` only.

| Item | What was wrong | Files changed | Check | State |
|---|---|---|---|---|
| APP-1 RCC Involved (club projects) | No `rccInvolved` anywhere in the form; API writes `dto.RccInvolved ?? 0`, so every app edit reset it to 0. Also found: on edit the form did not load Man Hours, Rotarians, Rotaractors at all (RIZones fixed this on 28 Oct), so they opened blank and saved as 0 on avenues where they are optional | `lib/presentation/screens/clubs/modules/projects/projects_screen.dart` (model field + fromJson, detail row, controller, load on edit for all four numbers, switch-draft save / restore, dispose, request body, form field under the Rotaractors row) | analyze 0 errors, tests pass | fixed, not run on a device |
| APP-1 RCC Involved (district projects) | Same: field absent, edit reset it to 0 | `lib/presentation/screens/districts/modules/district_projects_screen.dart` (model, both load paths, controller, dispose, body, form field beside Rotaractors, detail row + list fallback) | same | fixed, not run on a device |
| APP-1 sibling numbers | Cost, Direct Beneficiaries, Man Hours, Rotarians, Rotaractors are all present in both ROW forms. Only RCC was dropped | none | code read | nothing else missing |
| APP-2 club menu switch | Sent the whole menu to `PUT menu_list/{id}`, which refuses default menus | `lib/presentation/screens/clubs/modules/website_data/club_website_menu_list_screen.dart`: now `PUT /api/clubs/{clubId}/website-data/menu_list/{id}/active` body `{isActive}`, 9-active check first, server message on failure | same | fixed, not run on a device |
| APP-2 district menu switch | Same on `PUT menus/{id}` | `lib/presentation/screens/districts/modules/website_data/district_website_menu_list_screen.dart`: now `PUT /api/districts/{districtId}/website-data/menus/{id}/active`, server message on failure. No 9-menu check: RIZones has none here and ROW's district route has none either | same | fixed, not run on a device |
| APP-4 TRF save | Fixed "Failed to save" | `lib/presentation/screens/clubs/modules/trf/trf_screen.dart`: shows `ApiException.message`; amount input limited to digits with at most two decimals, no minus | same | fixed |
| APP-4 payment link save | Fixed "Failed to save" (also called without a `mounted` check) | `lib/presentation/screens/clubs/modules/event_payment_links/event_payment_links_screen.dart` | same | fixed |
| APP-4 membership dues save | Fixed "Failed to save" | `lib/presentation/screens/clubs/modules/membership_dues/membership_dues_screen.dart` | same | fixed |
| District payment link, offline payment | Fixed "Failed to record payment" | `lib/presentation/screens/districts/modules/district_event_payment_link_members_screen.dart` | same | fixed (message only; amount field left as it was) |
| OCV dues amount | Both saves already print the error (`Upload failed: $e`, `Save failed: $e`; `ApiException.toString()` is the server message), so only the input was open | `lib/presentation/screens/clubs/modules/ocv_gov/ocv_gov_screen.dart`: two-decimal formatter on both amount fields | same | fixed |
| Goal amount inputs | Allowed any number of decimals | `lib/presentation/screens/districts/overview/foundation_goal_edit_screen.dart` (dollar goal field), `lib/presentation/screens/goal_setting/widgets/goal_form_fields.dart` (currency fields only; integer / percentage fields unchanged) | same | fixed |

Formatter: the app had no two-decimal formatter. Used Flutter's own `FilteringTextInputFormatter.allow(RegExp(r'^\d*\.?\d{0,2}'))` (the class is already used across the app). No package added.

## Checks
- `flutter analyze` (C:\src\flutter\bin\flutter, not on PATH): `368 issues found. (ran in 25.8s)`, 0 errors (all infos and warnings that were there before).
- `flutter test`: `00:38 +256: All tests passed!`
- No test added: the changes are form fields, request bodies and messages inside large screen widgets with no existing test harness for these screens.
- Side effect: running flutter rewrote `row/mobile/pubspec.lock` (intl 0.20.3, matcher, meta, test_api, vector_math: versions pinned by the local Flutter SDK). Left as is; drop that file from any commit if unwanted.

## UNSURE items: facts only, nothing built

**APP-3 goal setting views.** RIZones-only files (none in ROW): `goal_setting/goal_oversight_screen.dart` (1627 lines) and widgets `goal_club_matrix_sheet` (813), `goal_district_inbox` (448), `goal_district_matrix_table` (600), `goal_district_messages_sheet` (463), `goal_messages_feed` (415), `goal_messages_sheet` (555), `goal_month_wise_sheet` (545), `goal_target_split_sheet` (576), `goal_zone_messages` (655). Also larger in RIZones: `goal_setting_api.dart` 479 vs 80 lines, `goal_setting_models.dart` 1182 vs 187, `goal_setting_entry_screen.dart` 662 vs 424, `goal_form_fields.dart` 625 vs 420. ROW has its own `district_goal_messages_screen.dart` and `district_set_goals_club_screen.dart`.
- ROW API already serves: month-wise forms and saves (`api/mobile/goal-setting/monthly/clubs|districts/{cat}`), target split (`targets/split/clubs|districts/{cat}`), district messages and inbox, club matrix (`api/goal-setting/districts/{cat}/clubs-matrix`, `clubs-monthly-matrix`, with `/oversight` variants), `district-summary-matrix`, `messages/has-unread`, `messages/report`.
- ROW API does not serve: `my-assignments`, `scoped/bulk-lock`, `scoped/clubs/{cat}`, `messages/mark-seen`, `messages/roster`, `zone-threads`, `owner-thread`, `report/zone|district|club/{id}`. These belong to the goal oversight roles (RI Director, zone co-ordinators).
- Notes found: ROW-CHANGES 2026-11-09 "Not built (owner 2026-11-09): goal group messages (web W7, app M5)"; ROW-CHANGES 2026-11-20 brought the web goal module back ("do not skip anything") but "Goal Setting Roles are NOT back"; `docs/plans/2026-12-07-web-to-app-parity.md` D21 lists goal oversight as built on Goal Reports (Excel). No note says the app's Month-wise, target split or club matrix sheets were dropped on purpose.
- Size: month-wise + target split + club matrix sheets with their models and API calls: about 4 widget files (about 2,500 lines) plus roughly 1,000 lines of models and 150 of API client. The oversight screen and zone / owner message widgets (about 4,200 lines) need roles and routes ROW removed.

**APP-5 Theme Settings / font family.** Removed on purpose: ROW-CHANGES (Fellowship design port, plan `docs/superpowers/plans/2026-10-19-fellowship-design-port.md`): "App: palette, gold and font pickers removed (old preferences cleared at start-up); AppColors is one fixed Fellowship palette". RIZones files: `color_theme_screen.dart` 212 lines, `font_family_screen.dart` 233 lines, plus their providers. ROW keeps `preferences/text_size_screen.dart`.

**APP-6 role management.** No note removes it by name. PENDING-WORK.md line 126: "`role_management_screen.dart` calls `/api/admin/roles`, which neither API has (a RIZones bug)". Confirmed: ROW's API has no `admin/roles` route, so the RIZones screen (489 lines, one file) cannot work as it stands; a port would also need the API routes written.

## Owner decisions
- APP-3: port the Month-wise, target split and club matrix sheets to the app (API is ready) or leave them web-only.
- APP-6: build role assignment in the app (needs new API routes) or leave it on the web.
- Rotaractors field: RIZones makes it optional on every avenue except New Generation (web change of 5 Oct); ROW's app still requires it wherever Man Hours is required. Not changed.

## Not checked
- Nothing on a device or emulator, and no call against a running API: the new field, the menu switch and the error messages were verified by reading the API code and by analyze / test only.
- Whether ROW's project list / detail responses return `rccInvolved` for every route the app reads was checked only for the district route (`DistrictModulesController` selects it) and the DTO (`ProjectDtos.cs` has it); the club list query was not traced line by line.

---

# RIZones parity pass (11 Dec, evening)

Owner ruling: "all these things are in RIZones already so follow that only, no new thing to be done here". Only files under `row/mobile` changed. Nothing committed, nothing deployed, no call made to any server. Nothing was run on a phone or emulator: the proof is `flutter analyze`, `flutter test` and reading ROW's API code.

## 1. Rotaractors field on the project forms

| Form | RIZones | ROW before | Now |
|---|---|---|---|
| Club project form (`clubs/modules/projects/projects_screen.dart`) | Required only on New Generation Service (`_rotaractorsRequired`), optional on every other avenue | Required wherever Man Hours is required (every avenue except Public Image) | Same rule as RIZones: `_rotaractorsRequired` getter added, label and validator use it. Man Hours and Rotarians untouched |
| District project form (`districts/modules/district_projects_screen.dart`) | Optional, no validator | Already optional, no validator | No change needed |

## 2. Goal setting sheets ported from the RIZones app

Files added (all under `row/mobile/lib/presentation/screens/goal_setting/widgets/`):
- `goal_target_split_sheet.dart` (Quarterly / Month-wise targets, editable)
- `goal_month_wise_sheet.dart` (Month-wise Collection, read-only, one table per category)
- `goal_club_matrix_sheet.dart` (all clubs of the district: Goals view with RAG, Month-wise view with metric picker and club search)
- `goal_district_matrix_table.dart` (districts of a zone as cards with a total). Ported, NOT shown on any screen: see "Left out"
- `row/mobile/test/goal_month_wise_models_test.dart` (5 tests: JSON shape, running figures, split body)

Files changed:
- `lib/data/models/goal_setting_models.dart`: RIZones models for the summary matrix, club matrices, month periods, month-wise form (`GoalMonthlyForm`, `GoalMonthlyField`, `fmtGoalNumber`). Added over RIZones: `monthlyAchievedRunning`, `isEditable`, the monthly metric's `groupName`.
- `lib/core/services/goal_setting_api.dart`: 6 calls (table below).
- `lib/core/constants/api_constants.dart`: their URLs.
- `lib/presentation/screens/goal_setting/goal_setting_entry_screen.dart`: a button row under the category tabs. Club and district: Quarterly, Month-wise (target split, where RIZones has them). District only: Month-wise Collection, Club Goals.
- `lib/core/i18n/ui_strings.g.dart`: regenerated with `python tool/gen_ui_strings.py` so the new fixed texts are translated (it also picked up the texts of the earlier fix pass, 63 lines added in all).

ROW look: translating `Text`, `AppFonts.body`, AppColors (table headers `rotaryBlue` / `primaryDeep` / `rotaryGold` in place of RIZones' navy hex), no em dashes ("-" for an empty cell, as the rest of the ROW app), no emoji. Split amount boxes use the same two-decimal formatter as `goal_form_fields.dart`.

| App call | ROW route | Served by | JSON checked against |
|---|---|---|---|
| `getDistrictMonthlyForm` | `GET /api/mobile/goal-setting/monthly/districts/{categoryId}?yearId&districtId` | `MobileGoalSettingController.GetDistrictMonthly` | `GoalMonthlyFormDto` / `GoalMonthlyFieldDto` / `GoalMonthPeriodDto` |
| `getClubMonthlyForm` | `GET /api/mobile/goal-setting/monthly/clubs/{categoryId}?yearId&clubId` | `MobileGoalSettingController.GetClubMonthly` | same |
| `saveTargetSplit` | `POST /api/mobile/goal-setting/targets/split/districts/{categoryId}?districtId` and `.../split/clubs/{categoryId}?clubId`, body `{yearId, period: "month"/"quarter", fields: [{fieldId, values: {"7": n ...}}]}` | `SaveDistrictTargetSplit` / `SaveClubTargetSplit` | `SaveGoalTargetSplitRequest`, `GoalTargetSplitFieldDto`; refusal is 400 `{message}`, shown as it is |
| `getDistrictClubsMatrix` | `GET /api/goal-setting/districts/{categoryId}/clubs-matrix?yearId&districtId` | `GoalSettingController.GetDistrictClubsGoalMatrix` | `GoalClubMatrixDto`, `GoalMatrixColumnDto`, `GoalMatrixRowDto` |
| `getDistrictClubsMonthlyMatrix` | `GET /api/goal-setting/districts/{categoryId}/clubs-monthly-matrix?yearId&districtId` | `GoalSettingController.GetDistrictClubsMonthlyMatrix` | `GoalClubMonthlyMatrixDto`, `GoalMatrixMonthlyFieldDto`, `GoalClubMonthlyRowDto` |
| `getDistrictSummaryMatrix` (no screen calls it yet) | `GET /api/goal-setting/district-summary-matrix?zoneId&yearId` | `GoalSettingController.GetDistrictSummaryMatrix` | `GoalDistrictSummaryMatrixDto` and its category / metric / cell / row DTOs |

Where this differs from the RIZones app, and why:
- **Routes.** RIZones opens the Month-wise Collection and the club matrix from its oversight screen through the `/oversight` routes. In ROW those sheets open from the district's own goal screen, so they use the District Admin's own routes (the two clubs-matrix routes above also leave Rotaract clubs out for a district admin, as the web does). The mobile login token carries the same `roles` claim these routes check.
- **Per-month Achieved.** The RIZones app adds the months up itself starting from the July 1st figure, while the server's running Target now starts from 0 (today's port, port-c 16a). Shown side by side that reads as Target 8 / Achieved 130. The sheet uses the server's `monthlyAchievedRunning` (from 0) when it is sent and falls back to the RIZones sum when it is not. The year's Achieved and % columns are as in RIZones. `monthlyStatus` (red / yellow / green) is not used: the RIZones app does not colour months.
- **Pilot list.** RIZones hides the split buttons outside its pilot club / district (ids of RIZones). ROW's API opens the split to everyone unless `GoalSetting:SplitPilot` is configured, so the app shows the buttons to every club and district; if a pilot list is set the server refuses the save with its own message.
- **Metric picker.** Shows "Group: Label" (ROW's DTO sends `groupName` because "Achieved" repeats in every group).
- **Club matrix download button** left out: the RIZones button fetches the file and never saves it. The same all-clubs Excel is already on District Reports.
- RIZones' "Coming soon" cover over club goal setting (`kClubGoalSettingComingSoon`) not ported: ROW's club goal setting is live.

## Left out, and why
- `goal_oversight_screen.dart`, `goal_district_inbox`, `goal_district_messages_sheet`, `goal_messages_feed`, `goal_messages_sheet`, `goal_zone_messages`, and the API calls `my-assignments`, `scoped/*`, `messages/*`, `zone-threads`, `owner-thread`, `report/zone|district|club`, lock / unlock: goal roles and group messages were ruled out (9 and 20 Nov) and ROW does not serve most of these routes. The "Messages" button RIZones has on the district entry screen is not added (ROW keeps its own Goal Messages screen on Quick Links).
- The `oversight` switch of the split sheet (reads `monthly/districts/{cat}/oversight` for goal roles): removed.
- **District matrix table has no entry point.** In RIZones it lives only on the oversight screen. ROW's `district-summary-matrix` answers Super Admin only (an empty matrix for anyone else) and needs a zone id; the app has no Super Admin goal screen. The widget, models and API call are in place for when a screen is decided. Owner decision: where (if anywhere) the app should show it.
- Month-wise Collection for a club: RIZones has it for districts only, so the club goal screen gets the two split buttons only.

## Checks
- `flutter analyze`: `368 issues found. (ran in 79.1s)`, 0 errors, same count as before this pass (no new infos or warnings in the new files).
- `flutter test`: `00:20 +261: All tests passed!` (256 before, 5 new).
- Not checked: nothing on a device or emulator, no call against a running API. The sheets were never seen on screen: layout (wide tables, the button row on a narrow phone, text scale) is unverified. No widget test for the sheets (the API client is built inside them).
- Whether a district admin's `clubs-matrix` call passes on the real token was read from code (`IsAuthorisedRole` + `ResolveDistrictIdAsync`), not replayed.
- `bash kb/rebuild.sh` not run.
