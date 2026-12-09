# ROW app device QA, 7 Dec 2026 (round 5 screens + bug fix re-test)

Emulator `kaizen_phone` (emulator-5556, 1080 px), debug APK of this checkout, `API_BASE_URL=https://test.rosteronwheels.com`.
Screens opened directly with `am start -n com.kaizen.roww/.MainActivity --es route <path>` (Flutter's initial-route extra;
go_router uses it because `initialLocation` does not override the platform route). No manifest change was needed.
District 5656 is district id 1; ROW Test Club is 31753. Screenshots: `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\appqa\`
(`d_sheet.png`, `e_sheet.png`, `f_sheet.png`, `g_sheet.png`, `h_sheet.png`, `b_sheet.png`, `q4.png`, `q5.png`, `m3.png`).
logcat was grepped after every screen for `overflowed` / `EXCEPTION CAUGHT`: none, except the crash below.
No real records were changed, no email sent, no QA-0712 records needed.

Note: the emulator process died once mid-run (adb lost both emulators); it was restarted and the pass continued.

## Quick Links reachability (district admin)
OK. Path: District dashboard, admin pill in the app bar, District overview (`/districts/:id/overview`), tab 8 of 9 "Quick Links".
The tab bar scrolls: Quick Links is off screen to the right until the tab bar is swiped. All round 5 links are listed
(District Admins ... Youth Programs, Donation Campaigns, Email Settings, Email Delivery, Subscription; `q3.png`, `q4.png`).
Opening Email Delivery from there and pressing back returns to Quick Links. Not a bug.

## Part A: round 5 screens

| Screen | Login | Result | Evidence |
|---|---|---|---|
| District Admins | DA | OK: 5+ admins listed with Admin years / Remove admin (not tapped) | d1 |
| Rotary.org Sync | DA | OK: "Not synced yet", Start sync (not tapped) | d2 |
| Monthly Report Emails | DA | OK: 2026-27 settings, Edit (not saved) | d3 |
| Speaker Bureau | DA | OK: empty state, three chips | d4 |
| Youth Programs | DA | OK: 1 officer (Raj Shah) | e1 |
| Donation Campaigns | DA | OK: empty state | e2 |
| Goal Reports | DA | OK: 5 downloads listed | e3 |
| Email Settings | DA | OK: all "Not set", Edit (not saved) | e4 |
| Email Delivery | DA / CA | FIXED. Red error screen "_Map<dynamic, dynamic> is not a subtype of Map<String, dynamic>". Cause: the Usage row is built as `{'_usage': true, ...d}` from a `Map<dynamic, dynamic>`, and `ReviewQueueScreen` did `rows.cast<Map<String, dynamic>>()`. Fix in the shared `review_queue_screen.dart`: each row is copied with `Map<String, dynamic>.from`, so every queue screen that builds its own rows is safe. Now shows "Month 2026-12: 0 sent, Allowance 175, left 175". | q5 (before), h1 (after) |
| Duplicate Contacts | CA | OK: "No duplicate contacts found." (as DA on the club route: "Not available", expected) | f1, a01 |
| Transfer In from RI | CA | OK: "Everyone in the RI list is in the club." | f2 |
| Youth Programs | CA | OK: empty state | f3 |
| Donation Campaigns | CA | OK: empty state | f4 |
| Goal Reports | CA | OK: 3 downloads listed (downloads not run) | f5 |
| Points Rules | CA | OK as a screen: "Not available, This feature is not available." The API refuses it for 31753 (participation points off for the club). Not checked whether the club tile is hidden in that case. | g1 |
| Points Awards | CA | Same as Points Rules (year chips load, list says not available) | g2 |
| Chart of Accounts | CA | OK: default accounts with balances | g3 |
| Accounts Reports | CA | FIXED. Labels were raw API keys ("totalIncome", "totalExpenses", "net"). `accountsReportRows` (`admin_more.dart`) now passes keys through new `reportKeyLabel` ("Total income", "Total expenses", "Net"; list lines too). Test updated in `test/parity_round5_test.dart`. | g4 (before), h3 (after) |
| Email Settings | CA | OK | h2 (first run) |
| Subscription | CA | OK: Level Full, club plan active until 29 Nov 2027 | h_sheet |
| OCV report screen | CA | OK: opens, Generate OCV Report and categories (Word/Excel download not run) | k1 |

Back: every screen opened by route is the only page on the stack, so back closes the app; back was checked in-app from Quick Links (Email Delivery, OK).

## Part B: bug fixes re-test (club admin)

| Fix | Result |
|---|---|
| #4 Attendance offline | OK (VERIFIED). Airplane mode on: "You're offline", "Check your internet connection and try again.", Try Again. Airplane off, Try Again: years load ("2026-27 (Current)") and the list shows (Total: 18, count chips). `b_sheet.png` |
| #5 Snackbar after sign-out | OK as far as seen: sign-in screen after Logout shows no snackbar (`m3.png`). No snackbar was on screen before logout, so this is a weak check. |
| French / Japanese pass (#2, #3, #9) | NOT RUN: out of steps after the emulator restart. |
| #10 Notifications pull-to-refresh, #8 event without image, #1 newsletter file | NOT RUN. |

## Part C: code changes (analyze + tests only, not seen on device in another language)
- New `currentYearLabel(context, label, isCurrent)` in `widgets/common/rotary_year_bar.dart` (uses the existing `{year} (Current)` template). Every assembled `" (Current)"` year label now goes through it: club info (2), board of directors, citation, OCV/GOV (3), live documents, projects, club website data, CMR month report, dues management, assign clubs, committee member form, district committee group form, district sub-group form, district website advertisements / banners / contact details, foundation goal edit, membership goal edit.
- `DateFormatter.eventDateTime`: the device-time part is the template `{time} your time` through `LiveTranslator.instance.lookup`.
- Search hints: `EmbeddedSearchAddBar` and `ModuleFilterBar` hints go through `TranslationScope.of` (`SearchBarWidget` and `CustomTextField` already did). About 50 screens still pass a literal `hintText:` to their own `InputDecoration`: not done.

## Checks
- `flutter analyze`: 367 issues found, 0 errors.
- `flutter test`: +245, All tests passed!
- `tool/gen_ui_strings.py`: 6455 strings. New keys: `{time} your time`, `{time}` (the second is picked up from the `replaceAll` placeholder; harmless). Removed: `' (Current)'`, `'  (Current)'`.

## Files changed this round
`lib/presentation/screens/moderation/review_queue_screen.dart`, `lib/presentation/screens/moderation/admin_more.dart`,
`test/parity_round5_test.dart`, `lib/presentation/widgets/common/rotary_year_bar.dart`, `lib/core/utils/date_formatter.dart`,
`lib/presentation/widgets/common/embedded_search_add_bar.dart`, `lib/presentation/widgets/common/module_filter_bar.dart`,
`lib/core/i18n/ui_strings.g.dart` (regenerated), and the 18 year-picker screens listed in Part C.

## Seen, not fixed
- District Admins rows show roles as "District Admin,Member" (no space after the comma, API text).
- Subscription "until 29 Nov 2027, 12:00 AM": a date-only value shown with a midnight time.

## Language pass (club admin, ROW Test Club 31753)

Emulator kaizen_phone came back as emulator-5554 after it crashed mid-run (same AVD). Screenshots in `/c/Users/USER/AppData/Local/Temp/claude/s/008774572493/scratchpad/appqa2`.

| Check | Result | Evidence |
|---|---|---|
| FR attendance totals and chips | OK: "Membres: 2", "Visiteurs: 2", "Rotariens: 9", "Délégués: 1", date "19 nov. 2026, 15:44 IST". "Total: 18" and "Anns"/"Annets" read the same in French | f01, f04 |
| FR "(Current)" year label | EXPECTED: goes through `currentYearLabel` (`{year} (Current)` is in ui-labels-40, not on prod yet) | f04 |
| FR "Event: {date}" on events | NOT SEEN: ROW Test Club has no upcoming events. Code goes through `TranslationScope` | f02 |
| FR "your time" on an event in another zone | NOT RUN (no such event) | |
| FR profile headers | NOT RUN: `/profile` by route needs a member id ("You do not have access to this member") | f03 |
| FR drawer role | OK: "Membre", "Administrateur du club . ROW Test Club", menu in French | f08 |
| FR dates | OK: "19 nov. 2026", Subscription "29 nov. 2027" | f04, f05 |
| FR search hints | FIXED. "Search by event name..." / "Search by title..." stayed English although they were translated in ui-labels-18. Cause: about 56 screens passed a literal `hintText:` to their own `InputDecoration`, which never reaches the translator. Every literal `hintText: '...'` in `lib/` now goes through `TranslationScope.of(context, ...)` (56 files; `const` dropped from those decorations, `dart fix` re-added `const` to their children). After: "Rechercher par nom d'événement...", JA "イベント名で検索..." | f02 (before), f04, j02 |
| FR "Scan Attendance", "My attendance and makeups" | EXPECTED: through `Text`, not in the old glossary | f04 |
| JA tiles | Mostly OK: labels in Japanese, no newline in code. "マイクラブの ウェブサイト" / "地区の ウェブサイト" break at a space that is in the translation text itself (data). "クラブ / 会費" on the big dues tile wraps after 3 characters: not confirmed whether that is width or a break | j01 |
| JA dates | OK: "2026年11月19日, 15:44 IST" | j02 |
| Notifications offline, pull to refresh | NOT RUN (steps used by the emulator crash and the hint fix) | |
| Event detail without image | NOT RUN | |
| Newsletter File view | NOT RUN | |
| District Admins roles | FIXED: `roleNames` split on commas and joined with ", " (`admin_more.dart`). Not seen on device (needs a DA login) | |
| Subscription date-only | FIXED: `queueWhen` (`review_queue_screen.dart`, shared by every queue screen) shows a zone-less midnight value as the date only through `DateFormatter.toDisplay`. Now "Active, until 29 nov. 2027". Test in `test/parity_round5_test.dart` | f05 |
| Points Rules / Awards tiles | OK in code: `club_egovernance_tab.dart` already maps both routes to `participation_points` in `_tileFeature` and filters with `FeatureController.isOn`, like the other tiles. Note: `/api/features` is platform-wide; a per-club or per-district module switch-off is not in that list, so it would not hide the tile. Not checked on device | |

Checks: `flutter analyze` 367 issues, 0 errors. `flutter test` +246, all passed. `tool/gen_ui_strings.py`: 6457 strings; no new real UI keys (only code fragments picked up from the roles line). App set back to English, airplane mode off, app force-stopped.
