# ROW app member test, 7 Dec 2026 (live API)

**Build:** committed app at `8e4adb04f` (worktree `C:\row-lanes\app-test\row\mobile`), debug build, `API_BASE_URL=https://test.rosteronwheels.com`.
**Device:** emulator AVD `row_qa` (Pixel-class, 1080x2400, Android, font scale 1.0, time zone Asia/Calcutta; Europe/Berlin for one check).
**Accounts:** club admin login (CA, member of Thane City View + admin of ROW Test Club 31753), district admin 5656 (DA), assistant governor (AG). The AG pass started from an existing AG session on the emulator; at the end the corrected AG password was used to sign in fresh (works).
**Screenshots:** `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\apptest\` (file names below). Screens with the wrong-password attempt were deleted because they showed the login email.
**Flutter log:** `...\apptest\run.log`.

## Results

| # | Screen | Action | Result | Evidence |
|---|---|---|---|---|
| 1 | Sign in | Wrong password | PASS | Red banner "Invalid email or password." (screenshot removed, shows login email) |
| 2 | Sign in | Correct login (CA, DA, AG) | PASS | 16-ca-home, 94-da-login, 108-ag-login: welcome screen lists the member's clubs, Get Started opens home |
| 3 | Sign out | Menu > Logout > confirm | PASS | 09-logout, 10-login: confirm dialog, back to sign-in |
| 4 | Sign in after logout | Leftover snackbar | FAIL | 10-login, 11-forgot: "All My Clubs saved (4 rows). OPEN" from the AG report download stays on the sign-in and Forgot screens of the next user |
| 5 | Forgot password | Open, submit empty | PASS | 11-forgot, 12-forgot-empty: "Email is required." (no reset sent) |
| 6 | Home (CA) | Load tiles, connections | PASS | 17-ca-home: Club Dues, Pay District Dues (admin only, by design), Calendar, websites, 3 connections with counts |
| 7 | Club page (member, Thane City View) | Module list | PASS | 18-tcv-club |
| 8 | Upcoming events | List + detail | PASS | 19-events, 19b-event-detail |
| 9 | Event detail | Image | FAIL (minor) | 19b-event-detail: grey broken-image placeholder fills the header |
| 10 | Events, other time zone | Device in Europe/Berlin | PASS | 93-events-berlin: "11:23 AM IST (6:53 AM your time)" |
| 11 | Announcements | Empty state | PASS | 20-announce: "No Announcements" |
| 12 | Newsletters | List | PASS | 21-newsletters |
| 13 | Newsletter (File) | View / Download | FAIL (major) | 21c-newsletter-view, 21d-newsletter-dl: nothing happens, no snackbar, no activity start in logcat |
| 14 | Documents | Empty state | PASS | 22-documents |
| 15 | Attendance (member) | Meeting list, My attendance | PASS | 23-attendance, 23b-my-attendance: 0% of 1 meeting, missed list, Log a makeup |
| 16 | Web Links | URL link | PASS | Chrome opened rizones45678.org link (logcat START u0) |
| 17 | Web Links | PDF-type link "Google" | FAIL (major) | 24b-weblink-open, 24c-pdf-link: tap does nothing, no intent, no message |
| 18 | Directory | List + member profile | PASS | 26-directory (24 members + 2 honorary, matches 26 on home), 27-own-profile |
| 19 | My profile | View | PASS | 28-my-profile |
| 20 | Edit profile | Change Business > Classification, save, revert | PASS | 30-save-profile shows "Developer QA", 31-revert-profile back to "Developer" |
| 21 | Notifications | List, open item, filter chip, badge | PASS | 32-notifications, 33-notif-tap, 34-notif-announce (empty filter state), badge 1 cleared after visit |
| 22 | Menu: Next year, Foundation, Committees, Volunteering, Meeting duties, Surveys | Open each | PASS | 37 to 42: data or proper empty states |
| 23 | Menu: Birthdays and anniversaries | Open | PASS | 69-birthdays |
| 24 | Menu: Member map, Business directory | Open | PASS | 70-membermap, 71-bizdir |
| 25 | Menu: Jobs, Share our website, Friends, Other districts, Invite a guest, Prospect follow-ups, Service hours, Donations | Open each | PASS | 72 to 79 |
| 26 | Menu: Helpline | Open | FAIL (minor) | 68-helpline: only the website is listed, no support email or phone |
| 27 | Chat | New chat > member > send to ROW Test AG | PASS | 43 to 47; message received on the AG account (109-ag-chat, unread 1) |
| 28 | Chat | Delete own message | FAIL (minor) | long-press does nothing on own messages (`chat_screens.dart:248` only reports others' messages); no way to remove the test message |
| 29 | Settings | Open | PASS | 49-settings |
| 30 | Language | English > French > Japanese > English | PASS (switch) | 50, 51-fr, 59-ja, 61-settings-en |
| 31 | French | Home, menu, settings, club modules | PASS | 52-fr-settings, 53-fr-home, 54-fr-menu, 55-fr-club |
| 32 | French | Attendance, events, profile | FAIL (major) | 57-fr-attendance: "(Current)", "My attendance and makeups", "Total:", "Members:", "Anns:", "Annets:", "Visitors:", "25 Nov 2026, 2:20 PM" in English; 58-fr-events: "Event:" + English date; profile (after switch): "PERSONAL DETAILS", "BUSINESS", "ROTARY ID" in English; drawer header "Club Admin" untranslated; accessibility labels "Menu", "Notifications", "Share contact" stay English |
| 33 | Japanese | Home | PASS (cosmetic note) | 60-ja-home: translated; tile labels break at an inserted space ("地区会費を 支払う") |
| 34 | My data | Open (no delete) | PASS | 62-mydata: Download, Withdraw consent, Delete account rows |
| 35 | Help | List + article | PASS | 63-help, 63b-help-article, 63c-help-bottom |
| 36 | Communication | Open | PASS | 64-communication |
| 37 | Privacy | Open | PASS | 65-privacy |
| 38 | Club admin (ROW Test Club) | Module list, Admin button | PASS | 80-rtc-admin |
| 39 | Admin: Attendance, Reports, Goal Setting, TRF, District Awards, OCV/GOV, Club Dues, Event Payment Links | Open each | PASS | 81 to 88 |
| 40 | Offline (airplane mode) | Notifications | PASS | 90-offline-notif: "Something went wrong ... Pull to retry" + Try Again |
| 41 | Offline | Attendance | FAIL (major) | 89-offline-attendance: shows "Select a year to continue" with no year picker and no error or retry |
| 42 | Back online | Pull to retry on notifications | FAIL (minor, unconfirmed) | 91-online-retry: still error after pull ~8 s after airplane off; "Try Again" button then loaded (92-retry) |
| 43 | AG dashboard: My Clubs | Load | FAIL (minor) | 02-ag-dash: every stat cell overflows 1.4 px at the bottom, values clipped (`ag_clubs_tab.dart:572`) |
| 44 | AG: Membership, Service Projects, District View, Reports tabs | Open each | PASS | 03, 04, 05, 06 |
| 45 | AG: Reports > Download | Export | PASS | 07-ag-download: share sheet with MyClubs_2026-12-07.xlsx |
| 46 | AG tabs 3 to 5 | Layout | FAIL (minor) | run.log: 10 more RenderFlex overflows of 11-14 px on the right (+1 of 13 px bottom), source not printed (Flutter prints only the first trace) |
| 47 | DA home + district 5656 | Module list | PASS | 95-da-home, 96-da-5656 |
| 48 | DA: District Dues | Totals | FAIL (minor, check data) | 97-da-dues: "Total via Offline $4,000 · 1/4 clubs paid" and "Total via Online $4,000 across 4 clubs": same figure in both, looks double counted |
| 49 | DA: Sub Groups | Create "QA-0712 Subgroup", delete | PASS | 102 to 107: saved, listed, delete confirm, gone |
| 50 | DA: District Projects | List | FAIL (minor) | 99-da-projects: project "Test" shows "₹ -2,000.00" and "-4 beneficiaries" (negative values accepted somewhere) |
| 51 | DA: District Events, Web Links | List | PASS | 100-da-events, 101-da-weblinks |

**Totals:** 51 checks, 37 PASS, 14 FAIL (5 major, 9 minor). No blocker.

## Bugs, ranked

**Major**
1. **File attachments do nothing (newsletters, web links of type PDF).** Club > Newsletters > "30th PDF Newsletter" > View or Download; Club > Web Links > "Google" (PDF). No snackbar, no download, no intent (logcat shows no `START u0`). URL-type links open Chrome fine. `downloadAndOpenServerFile` / `shareServerFile` (`lib/core/utils/file_download_utils.dart:125/199`) return silently when the path is empty, and call `launchUrl` without checking the result when the URL is on another host. Check the `filePath` the API returns for these items.
2. **Untranslated text after language switch (French).** Attendance list labels and counts, "(Current)" year label, "My attendance and makeups", Events "Event:" prefix, dates in English format ("25 Nov 2026, 2:20 PM"), profile section headers "PERSONAL DETAILS / BUSINESS / ROTARY ID", drawer role "Club Admin", accessibility labels Menu / Notifications / Share contact.
3. **Attendance offline shows a wrong state.** Airplane mode on > Club > Attendance: "Select a year to continue", no year picker, no error, no retry. Expected the same error + Try Again as Notifications.
4. (counted with 1) Web Links PDF item.
5. (counted with 2) Dates in non-English languages use English month names and AM/PM on attendance and events.

**Minor**
6. Snackbar from one session ("All My Clubs saved (4 rows). OPEN") stays on screen after logout, over the sign-in and Forgot password screens.
7. AG Dashboard > My Clubs: stat cells overflow by 1.4 px, numbers clipped (`lib/presentation/screens/ag/widgets/ag_clubs_tab.dart:572`). More 11-14 px right overflows in the other AG tabs (source not in log).
8. District Dues: offline and online totals both $4,000; verify the sums.
9. District Projects accept and show negative cost and negative beneficiaries.
10. Chat: own messages cannot be deleted (only others' messages can be reported).
11. Helpline lists only the website; no support email or phone (owner item from 25 Nov still open).
12. Event detail shows a large broken-image placeholder when the event has no or a failing image.
13. Notifications error state: pull-to-refresh right after reconnecting did not reload; Try Again did (may be timing).
14. Japanese tile labels break on a space inserted in the translation ("地区会費を 支払う").

## Not covered
- Loading skeletons were not captured on purpose (loads were fast on emulator); no blank screens or lone spinners seen.
- Club admin writes on ROW Test Club (announcement, event, document, attendance) were not made: they can email or push to the club's members, and the test rules forbid notifying real members.
- Payments (hidden for plain members by design, `kMemberPaymentsEnabled=false`); "Pay District Dues" / "Club Dues" tiles show only because this account is an admin. Not tapped through to checkout.
- iOS, release build, real phone, rotation.

## Data left on live
- Profile classification edit reverted ("Developer QA" > "Developer").
- Sub group "QA-0712 Subgroup" (district 5656) created and deleted.
- One chat message "QA-0712 test message" from the CA account to the ROW Test AG test account. The app has no delete for own messages, so it is still there. No real member was messaged.
