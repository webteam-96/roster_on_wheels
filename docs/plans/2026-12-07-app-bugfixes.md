# ROW app bug fixes, 7 Dec 2026 (from 2026-12-07-app-member-test.md)

Code: `C:\row\row\mobile` (uncommitted). Evidence folder: `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\appfix\`.
Emulator `row_qa`, debug build of this checkout, `API_BASE_URL=https://test.rosteronwheels.com`, signed in as the AG test account (CA login was not used in the app).

## Checks
- `flutter analyze`: 368 issues, 0 errors. None on a changed line (checked by matching analyzer lines to the diff hunks). The baseline was 367; the parity agent is editing other files in the same checkout at the same time, so the total moves with them.
- `flutter test`: all 239 pass, including the new `test/core/app_fixes_1207_test.dart` (date locale and Japanese spacing).

## Per bug

| # | Bug | Cause | Fix | Evidence | Status |
|---|---|---|---|---|---|
| 1 | File attachments do nothing (newsletter File, Web Link of type PDF) | Two causes. (a) **Data:** Thane City View newsletter files return HTTP 404 at both `/Documents/ebulletin/Group1/...` and `/api/Documents/...` on the live server. They are missing on the server; the app path is correct. The ROW Test Club newsletter file at `/Documents/ebulletin/Group31753/...` returns 200 and opens. (b) **Data:** the "Google" web link has `linkType: PDF` but `pdfPath: null`, so it has nothing to open. (c) **App:** silent returns. `file_download_utils.dart` returned without a message on an empty path and ignored the result of `launchUrl` for other-host URLs. `weblinks_section.dart` relied on `canLaunchUrl`, which is unreliable on Android 11+. | `file_download_utils.dart`: an empty path now shows "No file is attached to this item."; other-host files open through `_launchOrNotify`, which shows "This file could not be opened." when nothing opens them. `weblinks_section.dart`: uses `launchUrl`'s own result; a PDF link with no file shows "No file is attached to this link.", anything else that fails shows "Cannot open this link". | `b03.png` (list), `fix4-offline-attendance.png` (it shows the PDF viewer that View opened, still in front) and logcat `START u0 ... PdfViewerActivity` after View on Newsletter_2 (ROW Test Club) | FIXED (app). The Thane City View newsletter files must be re-uploaded or copied to the server (server task). I did not see the 404 message on screen: the CA account was not used in the app. |
| 2 | English left after a language switch | These texts never reached the translator: assembled strings (`'Total: $n'`, `'$label: $count'`, `'Event: $date'`, `' (Current)'`), tooltips and semantics labels (plain `String`, not `Text`), uppercase headers (`title.toUpperCase()` is no longer the known source text), and drawer roles assembled as `'Club Admin · <club>'`. | Template strings through `TranslationScope.of(context, ...)` and `replaceAll`, the same way `growth_card.dart` and `login_screen.dart` do it: `attendance_screen.dart` (Total, count chips), `rotary_year_bar.dart` ("{year} (Current)"), `upcoming_events_screen.dart` ("Event: {date}"), `profile_screen.dart` (translate, then uppercase), `home_screen.dart`, `members_list_screen.dart`, `find_rotarian_detail_screen.dart`, `rotarian_contact_actions.dart` (Menu, Notifications, Share contact), `custom_drawer.dart` (translates the role part before " · "). | Unit-level only. Not checked on the emulator in French. | FIXED in code. The new templates translate after the other agent regenerates `ui_strings.g.dart`. "My attendance and makeups" is a const `Text` that is already in `ui_strings`; on 7 Dec it most likely had not been translated or cached yet. Not changed, re-check in French. |
| 3 | Dates in English in other languages | `DateFormatter._locale` (`lib/core/utils/date_formatter.dart`) used the device locale, not the app language. | `DateFormatter.localeFor(appLanguage, deviceTag)`: the app language when it is not English; for English, the device's English variant, else `en_US`. Date symbols are already loaded by `DateFormatter.init()`. | `test/core/app_fixes_1207_test.dart` | FIXED for every date that goes through `DateFormatter` (attendance list, events). Screens that build their own `DateFormat('...')` still use English patterns (the existing shortcut comment in the file). |
| 4 | Attendance offline shows "Select a year to continue" | `attendance_screen.dart` build: `_selectedYearId == null && _years.isEmpty && !_loading` won over `_error`, and the years call swallowed its error. | The condition also needs `_error == null`, so the shared `ErrorStateWidget` (offline icon, "You're offline", Try Again) shows. Try Again reruns `_bootstrap` (years and list) when no years loaded. | Not captured: the PDF viewer from check 1 was still in front when airplane mode was on (`fix4-offline-attendance.png` shows the viewer). | FIXED in code, NOT VERIFIED on the emulator |
| 5 | Snackbar stays after logout | There was no app-level messenger, so nothing cleared snackbars on sign-out. | `lib/app.dart`: `scaffoldMessengerKey` plus an `AuthProvider` listener that clears snackbars when the session goes from signed in to signed out. | not captured | FIXED in code, NOT VERIFIED on the emulator |
| 6 | AG overflows | (a) `ag_clubs_tab.dart` `_StatCell`: the grid's fixed `childAspectRatio` was too short for 120% text (1.4 px). (b) `ag_service_projects_tab.dart:755`: the monthly bar column (130 px) holds a 90 px bar plus two text lines (13 px). (c) `ag_service_projects_tab.dart:1248`: an unbounded club-name chip in the project row (11-14 px right, x10). | (a) The label and value sit in a `FittedBox(scaleDown)`. (b) The bar is `Flexible`, so it gives up height. (c) The chip is in `Expanded` + `Align`, with one line and an ellipsis. | `fix6-ag-myclubs.png`, `fix6-ag-service.png`. After a hot restart, every AG tab was opened and `run.log` printed no overflow. | FIXED (checked at 1080 px wide; narrower widths not run) |
| 7 | Chat: delete own message | API (read only): `ChatController` / mobile chat routes have no delete endpoint for a message (only report). | none | - | NOT FIXED: needs API |
| 8 | Event detail broken-image placeholder | `DetailHeroGallery` (`detail_hero_layout.dart`) already hid an empty URL list but showed the error box when a single image failed. | Failed indexes are tracked from the ratio pre-resolve; a single failed image hides the hero. | not captured | FIXED in code, NOT VERIFIED on the emulator |
| 9 | Japanese label breaks at a space ("地区会費を 支払う") | The machine translation contains a space between Japanese characters. | `LiveTranslator.lookup` returns `joinJapanese(hit)` for `ja`: it removes spaces only between kana, kanji or full-width characters; a space next to Latin text stays. | `test/core/app_fixes_1207_test.dart` | FIXED |
| 10 | Pull-to-refresh after reconnecting does not reload Notifications | `notifications_screen.dart` `_buildBody`: the error state had no `RowRefresh` at all ("Pull to retry" could not be pulled). | The error state is wrapped in `RowRefresh` with the same `_load(reset: true)` as Try Again. `_upperThird` (`empty_state_widget.dart`) uses `AlwaysScrollableScrollPhysics` so a short state message can be pulled. | not captured | FIXED in code, NOT VERIFIED on the emulator |

Note on #7: I checked the API for a chat message delete route (read only) and found none. Confirm with `grep -rn "HttpDelete" row/api/Controllers/*Chat*` before building the app side.

## New English strings (for `tool/gen_ui_strings.py`, run by the other agent)
- `{year} (Current)`
- `Total: {count}`
- `{label}: {count}`
- `Event: {date}`
- `No file is attached to this item.`
- `This file could not be opened.`
- `No file is attached to this link.`

## Files changed
`lib/app.dart`, `lib/core/i18n/live_translator.dart`, `lib/core/utils/date_formatter.dart`, `lib/core/utils/file_download_utils.dart`,
`lib/presentation/widgets/weblinks/weblinks_section.dart`, `lib/presentation/widgets/common/rotary_year_bar.dart`,
`lib/presentation/widgets/common/empty_state_widget.dart`, `lib/presentation/widgets/common/custom_drawer.dart`,
`lib/presentation/widgets/detail/detail_hero_layout.dart`, `lib/presentation/screens/clubs/modules/attendance/attendance_screen.dart`,
`lib/presentation/screens/clubs/modules/upcoming_events/upcoming_events_screen.dart`, `lib/presentation/screens/profile/profile_screen.dart`,
`lib/presentation/screens/home/home_screen.dart`, `lib/presentation/screens/members/members_list_screen.dart`,
`lib/presentation/screens/find_rotarian/find_rotarian_detail_screen.dart`, `lib/presentation/screens/find_rotarian/rotarian_contact_actions.dart`,
`lib/presentation/screens/notifications/notifications_screen.dart`, `lib/presentation/screens/ag/widgets/ag_clubs_tab.dart` (`dart format` also
reflowed this file), `lib/presentation/screens/ag/widgets/ag_service_projects_tab.dart`, new `test/core/app_fixes_1207_test.dart`.

## Changes needed in files I could not edit
None.

## Not done
- No French / Japanese pass on the emulator. Fixes 2, 4, 5, 8 and 10 still need an emulator re-test, signed in as the CA test account.
- Other "(Current)" labels assembled the same way remain in `club_info_screen.dart`, `board_of_directors_screen.dart` and `club_citation_screen.dart` (not reported). The "your time" part of event times and search-field hint texts (InputDecoration strings) are also still English.
- No live writes were made. The flutter run on `row_qa` is stopped and airplane mode is off again.
