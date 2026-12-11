# Round 2: admin (frontend) fixes

11 Dec. Only files under `row/admin` changed. Nothing committed. Local stack: API on 127.0.0.1:5086 (database copy `row_prod_copy`), admin dev server on localhost:3014, real browser (Playwright, one page at a time). Both stopped at the end; ports 5086 and 3014 are free.

| Bug / case | Result | Files changed | Test added | Local proof (before -> after) |
|---|---|---|---|---|
| Phone width 390, Super Admin screens: DEEP-DST-SAV-* (23 rows), DEEP-MNY-PHN-17 to 22, DEEP-MTG-ATQ-10 / AQ2-01, DEEP-COM-LAN-12, DEEP-DST-XDA-09, DEEP-DST-DAV-16, BUG-018, 020, 021, 023, 031, 033 to 064, 067, 068, 071 to 078, 082 to 086 | already fixed in the working copy (tab strip), now measured | none | | 54 pages measured in the browser at 390 px: scrollWidth 390 on every one except App maintenance (next row). Test site before: 909 / 735 / 656 / 553 / 400 / 183 / 128 / 30 / 12 px too wide |
| BUG-033 / DEEP-DST-SAV-32 (/settings/app-maintenance) | fixed | `app/settings/app-maintenance/page.tsx` | none (one class) | scrollWidth 619 -> 390 |
| BUG-024, 070, 081 (5 px wide) | already fixed in the working copy | | | potential members 390 (Super Admin and club admin), district projects 390, district sub groups 390 |
| BUG-045 (/disha-goals 5 px wide) | not measured: the page sends Super Admin, district admin, club admin and AG to their dashboards on the local build | | | all four roles land on their own dashboard |
| DEEP-DST-DAV-16 (district report at 390) | already fixed | | | as district admin: 390 |
| Page guards (AG, club admin, Super Admin) | checked in the browser, all correct | | | see "Guards" below |
| DEEP-DST-DWL-02 (district wallet blank when the feature is off) | fixed: the feature-off card now shows its text | `components/ag/AgShell.tsx` | none (text only) | "Wallet / Why you see this" and nothing else -> "Wallet is turned off for Roster On Wheels. Ask ROW support if your club or district needs it." |
| DEEP-MTG-ENG-02, EN2-02 (Anniversary years card stale) | fixed: the card had a fixed text, it now reads the saved years | `app/district-admin-dashboard/engagement/DistrictEngagement.tsx` | none | load "1, 3, 5, 10"; save 2, 4, 6 -> card "2, 4, 6" at once and after reload; put back |
| DEEP-MTG-PRJ-09 / 16 / 24 / 32 / 40 (Auto-Suggest shows no message) | fixed: the server's message is shown beside the button | `components/projects/ClassificationAssist.tsx` | none | 501, nothing shown -> "Auto-suggest is not switched on for this site. Pick the area of focus from the list. Use the search or the dropdowns." |
| DEEP-MEM-MBR-01 (add-member form opens for club admin by address) | fixed: the form route is closed like the hidden button | `components/RoleGate.tsx` | `RoleGate.test.ts` | club admin on /members/new-v2 -> sent to the club dashboard; Super Admin opens it |
| MBR-04, PRO-02, BOD-02, SUB-01, WEB-01, past presidents (no input limit) | fixed: maxlength 200 name, 300 title, 20 mobile | `lib/inputLimits.ts`, `components/MemberForm.tsx`, `app/members/new-v2`, `app/members/edit-v2/[id]`, board-of-directors v2 add / edit, potential-members add / edit / page, `sub-groups/page.tsx`, `weblinks/page.tsx`, past-presidents page / add / edit | none (attribute) | board: Full name 200, Mobile 20; potential member 200 / 20; sub group 300; weblink 300. Member add / edit and past presidents by type check only |
| Server validation messages in plain words | fixed in the shared error helper | `lib/apiError.ts` | `apiError.test.ts` | unit test only |
| DEEP-COM-WBN-11, WAD-11 (Deactivate drops the link) | fixed on the screen too (API also keeps it) | 4 banner pages, 4 advertisement pages (club and district) | none | type check only, not replayed in the browser |
| DEEP-MTG-EVT-05, EVC-05 (rename an event type) | fixed: rename in the row | `components/club-events/EventSetupPanel.tsx`, `services/api.ts` | none | add, rename (PUT 200, new name on screen, box limit 60), remove (204) |
| DEEP-MTG-DUT-12 (edit a meeting duty) | fixed: edit button per row, the add form becomes "Change the duty" | `app/club-admin-dashboard/speakers/page.tsx`, `services/api.ts` | none | PUT 200, changed note in the table, form back to "Assign duty"; test duties removed |
| DEEP-MTG-YTH-12 (delete a youth participant) | fixed: remove button for applied / withdrawn / declined | `app/club-admin-dashboard/youth-programs/ClubYouthPrograms.tsx`, `services/api.ts` | none | row and button shown; DELETE 204; row gone. District screen has no delete call, left |
| DEEP-COM-STO-14 (take an approved story down) | fixed: "Remove story" on the Approved tab | `app/clubs/[id]/stories/page.tsx`, `services/api.ts` | none | approved card with the button; DELETE 200; card gone |
| DEEP-MEM-INS-04 (export login activity) | fixed: "Export CSV" | `app/club-admin-dashboard/member-insights/page.tsx`, `services/api.ts` | none | file login-activity-31753.csv, first line "Member,Email,Last web sign-in (UTC),Last app visit (UTC)" |
| DEEP-MEM-SRT-02 (sort the member list) | fixed: Member Name and Status headings sort | `app/clubs/[id]/members/page.tsx`, `services/api.ts` | none | click: sort=name (Accounts first), sort=-name (Vansh Sharma first), third click back to the default; aria-sort follows |
| Money boxes, third decimal (coordinator item) | fixed: one helper stops a third decimal; step 0.01 | `lib/money.ts` and 14 pages (district dues create / clubs, membership dues create / members, invoices, donation campaigns, public donate, TRF add / edit / list, OCV two views, event payment links create / edit) | `money.test.ts` | TRF add: typed 12.345, box holds 12.34. The other 13 by type check only. Percent splits not touched |
| District dues rate save shows only "Failed to update rate." | fixed: the server's message is shown | `app/settings/club-dues/[duesId]/clubs/page.tsx` | none | type check only |
| SEC-S-007 (dompurify 3.4.18) | fixed: 3.5.1 | `package.json`, `package-lock.json` | none | lockfile diff: only the dompurify entry (version, address, hash) |
| Permissions-Policy blocks the map picker's location | fixed: `geolocation=(self)` in the admin template only | `row/admin/web.config` | none | not replayed (IIS header). The server's own file is not touched |
| DEEP-DST-MOD-03 (page opens with the club module off) | not changed: `modules-api.md` line 50 says owner decision, the switches are menu switches by design | | | |
| DEEP-DST-DRP-01 (Word / Download buttons do nothing) | not a bug: the row is PASS in results.csv now. Word needs the two dates first and says so; Download Excel / Word stay disabled until a club is picked ("Please select a club to download") | | | read in code |
| DEEP-MNY-CDU-41 (non-synced clubs not listed) | not fixed, not reproduced: the screen asks with "Include non-synced clubs" on by default and the API gives the rows on the copy | | | QA district is not in the copy |
| DEEP-MTG-PJ2-02 (project view page has no title) | not fixed: there is no `/community-service/[id]` view page in the admin (only v2 list, add, edit) | | | |
| DEEP-COM-LST-01, 03, 05, 07 (list headings do not sort) | not fixed: these lists have no sort and the API has no sort parameter for them | | | new feature, see owner decisions |
| DEEP-DST-CGL-03 (huge goal target saved) | API side, fixed in round 1 (0 to 999,999,999.99) | | | |
| DEEP-DST-CMR-32, 33 (add project in the report) | not a bug: the form answered "Funding is required", the script left Funding empty | | | |
| DEEP-COM-WHL-01, DEEP-DST-DCG-04 | API (WHL-01 fixed by "modules"; DCG-04 duplicate group name is an API rule) | | | |
| CIT-10 footer, CMR-05 / 06, MBR-06 | as round 1: not a bug / owner decision, not changed | | | |
| BUG-022 (/api/ag-dashboard/clubs/1 404) | not reproduced on the copy; the API answer is correct when the club is not in the AG's group | | | AG page for club 1 opens with no refused call |
| BUG-089 (502 console error on potential members) | not code: a server answer on the test site | | | page loads clean locally |
| BUG-137, BUG-161 | already fixed (round 1) | | | |
| Other "UI quality" bugs (broken images) | not code: files missing on the test server | | | |
| Performance bugs (12) | not fixed, not looked at in this round | | | |

## Guards (browser, local)

- Club admin: /admin/login-logs, /settings, /clubs/1/announcements, /districts/484/members, /zones/1/clubs, /members/new-v2 all land on /club-admin-dashboard/dashboard/overview.
- AG (member 2210, token made locally because the QA AG login is not in the copy): the same routes plus /clubs/31753/announcements, /districts/483/members, /districts/1/members all land on /ag-dashboard/clubs; no 401 or 403 calls.
- Super Admin: all open.

## Checks

- `npx tsc --noEmit`: exit 0, no output.
- `npx vitest run`: Test Files 67 passed (67), Tests 320 passed (320).
- `npx eslint` on the 94 changed files: 638 problems (0 errors, 638 warnings); the warnings are the existing ones.

## Owner decisions (not changed)

- Per-club module switches are menu-only; whether a switched-off module's page and API should refuse (MOD-03).
- Club admin cannot add or remove members (MBR-01, MBR-06); only the form route was closed to match the hidden button.
- Club monthly report preview download buttons and access-rule items (CMR-05, 06): left as they are.
- Sorting on the mass email, email log and banner lists (LST-01, 03, 05, 07): a new feature.
- BUG-019, 032, 065, 066, 093, 144, 173, 174 and by-design 054, 079 as in round 1.

## Not sure / not checked

- The AG checks used a token made on this PC, not a real AG sign-in.
- Money boxes: one of 14 pages checked in the browser; maxlength on the member add / edit forms and the banner / advertisement toggle change by type check only.
- `web.config` change takes effect only when that template is used at the next upload; the server's own file was not touched.
- Test rows made on the local copy (event type, two duties, story, youth participant, youth officer) were removed; the story removal is whatever the API's take-down does.

## Round 3

Two screen changes for API work finished on 11 Dec. Only `row/admin` changed.

| Case | Status | Files changed | Test added | Local proof (browser, local stack) |
|---|---|---|---|---|
| DEEP-COM-IMG-04 (media library delete while a published page uses the file) | fixed: on 409 the server's message (it names the pages) shows in the existing confirm dialog with "Delete anyway"; confirm resends with `?force=true`; Cancel keeps the file; any other error keeps the inline error as before. One component, so club and district website managers both get it | components/website-builder/WebsiteBuilder.tsx, lib/websiteBuilder.ts (`mediaInUseMessage`), services/api.ts (`deleteWebsiteMedia` force flag) | lib/websiteBuilder.test.ts (409 with message, 409 without, 404, network error) | Club 31753 as Super Admin, a picture on a published page: first confirm, then "File in use: This file is used on the published page "Fix3 proof page". Take it off the page first, or delete it anyway." Cancel: DELETE 409 only, tile stays. Delete anyway: DELETE 409 then DELETE ?force=true 200, tile gone |
| DEEP-COM-DME-08 (district resend to those who did not open) | fixed: the club card and dialog moved into one shared component, used by the club dashboard page and both district sent-email pages (dashboard and /districts/{id}); shown as on the club page: Sent email, user may manage | components/comms/ResendNonOpenersCard.tsx (new), services/api.ts (two district calls), app/district-admin-dashboard/quick-links/mass-email/[emailId]/page.tsx, app/districts/[id]/mass-emails/[emailId]/page.tsx, app/club-admin-dashboard/communication/mass-email/[emailId]/page.tsx (now uses the shared card) | none (wiring only) | District 1, email 766 as district admin: GET non-openers 200, card shows the "everyone has opened it" text (real count 0). With the count answer faked to 3 in the browser: "Resend to 3" button, confirm dialog, POST resend-non-openers reaches the real API and its 400 message shows in the error box. /districts/1/mass-emails/766 shows the card. Club page after the move: email 767 shows "1 member was delivered..." and "Resend to 1" |

Checks: `npx tsc --noEmit` exit 0, no output. `npx vitest run`: Test Files 67 passed (67), Tests 321 passed (321). `npx eslint` on the 7 changed files: 0 errors, 10 warnings (existing kinds: `any` in catch, img element, set-state-in-effect; one `any` warning is in the new card, copied from the club page).

Not checked in a browser: a district follow-up that really goes out (the local copy has no delivered and unopened district recipients and no mail key), so the redirect to the new email after a successful district resend is by type check only; the media library on the district website manager page (same component as the club one); the old club page /clubs/{id}/mass-emails/{emailId} was not touched and keeps its own copy of the card.

Local rows: one picture and one page were made on club 31753 and removed again. Screenshots in qa/evidence/fix-admin3/. API (5088) and admin (3015) stopped, both ports free.
