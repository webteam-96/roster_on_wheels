# Round 1: admin (frontend) fixes

11 Dec. Only files under `row/admin` changed. Nothing committed. No API was running locally (ports 5081 and 5000 down), so signed-in screens could not be opened in a browser: those rows are checked by code, tsc, eslint and vitest only. The legal pages (public) were checked in a browser.

| Bug / case | Result | Files changed | Test added | Local proof |
|---|---|---|---|---|
| DEEP-DST-DMR-01 / 02 (district PDF / Word of a club's monthly report: 404, no /admin) | fixed | `src/lib/cmrFileDownload.ts`, `src/app/clubs/[id]/club-monthly-report/v2/view.tsx` (hidden frame address now through `withBase()`) | none (one-line address) | code + tsc. Not run in a browser (needs sign-in and NEXT_PUBLIC_BASE_PATH=/admin build) |
| Same class: plain `<a href="/...">` links without base path | fixed | `club-admin-dashboard/committees/ClubCommittees.tsx`, `district-admin-dashboard/committees/DistrictCommittees.tsx` | none | code + tsc. Every other window.open / frame / fetch in src was checked: all go to the API, an outside site, or already use withBase |
| DEEP-DST-CMR-05 / 06 (Download PDF / Word hidden on the club's draft preview) | not fixed: owner decision | none | | The buttons are hidden on purpose (code note dated 2 Dec: the club preview shows today's data, PDF / Word give only the last uploaded copy, from the report list). Showing them again reverses that decision |
| DEEP-COM-BUL-20 (Sub groups opens on next Rotary year) | fixed | `clubs/[id]/bulletins/[bulletinId]/page.tsx`; same fault in `clubs/[id]/mass-emails/compose/page.tsx` and `club-admin-dashboard/communication/mass-email/compose/page.tsx` | none (uses existing tested `rotaryYearOf`) | code + tsc |
| Phone width 390: BUG-018, 020, 021, 031, 033 to 064, 067, 068, 071 to 078, 082 to 086; DEEP-DST-SAV-* (23 rows), XDA-09, COM-LAN-12 | already fixed in the working copy | `src/components/ag/HeroTabs.tsx` (earlier uncommitted change: tab strip capped to the hero width and scrolls inside itself) | | The overflow sizes match the tab sets one to one (Districts 909, Clubs 735, Setup 656, App 553, System 400, Modules 183, Rotary.org 128), so the tab strip was the one cause. Shared tables (`AgTable`, `rowTable.wrap`) already have their own scroll box. After-measurement not taken: no API to sign in |
| BUG-023 / DEEP-DST-DAV-16 (district report 173 px wide) | already fixed in the working copy | `src/components/dashboard/DistrictReportContent.tsx` (earlier change) | | by code |
| BUG-024, 045, 070, 081 (5 px wide: potential members, disha goals, district projects, district sub groups) | not fixed | | | Needs a signed-in browser to find the element; no API was up |
| DEEP-MNY-MDX-02 ("Download CSV report" gives an .xlsx named .csv) | fixed (admin) | `clubs/[id]/membership-dues/page.tsx`, `clubs/[id]/membership-dues/v2/page.tsx`, `club-admin-dashboard/membership-dues/page.tsx` | none | The API sends an Excel workbook on purpose and names it .xlsx; the admin renamed it .csv. Now saved as .xlsx and the button reads "Download Excel report" |
| DEEP-MNY-WAL-21 (Pay enabled for absurd top-up) | fixed in the screen; server limit still needed | `club-admin-dashboard/wallet/ClubWalletTopup.tsx`, `district-admin-dashboard/wallet/DistrictWalletTopup.tsx`, `components/wallet/WalletTopup.tsx` | none | Largest single top-up 100,000: box shows the message, Pay is disabled, no quote call. No limit exists in the API today |
| DEEP-COM-LEG-02 (legal pages: blank company name, empty "Help line:", "within the zones") | fixed in the pages; real values still to be set by the owner | `src/lib/merchantInfo.ts`, `src/components/public/PublicHeader.tsx`, `src/app/admin/contact-us/page.tsx`, `src/app/terms-and-conditions/page.tsx` | `src/lib/merchantInfo.test.ts` | Browser, /privacy-policy at 390 px: "explains how Roster On Wheels ("we") collects", "Platform is Roster On Wheels.", no "Help line" line, scrollWidth 375 = screen |
| DEEP-MTG-ATT-34 (attendance standing falls back to first tab after a save) | fixed | `clubs/[id]/attendance/standing/page.tsx` | none | code + tsc |
| DEEP-COM-WBN-02, DEEP-COM-WAD-02 (a PDF picked as the image opens the crop box) | fixed, in the shared crop hooks (about 20 screens) | `src/lib/uploadValidate.ts`, `src/hooks/useImageCropUpload.ts`, `src/hooks/useImageCropQueue.ts` | `src/lib/uploadValidate.test.ts` | vitest |
| DEEP-DST-OCV-40 (dues upload accepts -50) | fixed in the form; server check still needed | `clubs/[id]/ocv-gov/v2/[categoryCode]/view.tsx` | none | code + tsc |
| BUG-161 ("is required" stays under filled fields on New district) | fixed | `src/app/districts/DistrictForm.tsx`, `src/app/districts/new/page.tsx` | none | They were fixed hints, not errors; now shown only while the field is empty |
| BUG-094, 095, 126, 154, 171 (NaN id in the address calls the API) | already fixed in the working copy | | | id guards present |
| BUG-096 (same, old monthly report preview) | fixed | `clubs/[id]/club-monthly-report/[yearId]/[month]/preview/page.tsx` | none | same guard as its sibling page |
| BUG-087, 088 (/events/manage/...) | already fixed in the working copy | `events/[eventId]/layout.tsx` | | |
| BUG-006 to 008, 013 to 016, 069, 080, 145 to 216 (page opens for a role that should not see it) | already fixed in the working copy, left as it is | `src/components/RoleGate.tsx` | `RoleGate.test.ts` (existing) | vitest passes |
| DEEP-MTG-CMP-02 (district meeting rule accepts 0) | not a bug in the admin | | | 0 to 31 is the written rule (`parseMeetingCount`, with its test and the message "whole number from 0 to 31") |
| DEEP-MNY-CIT-10 (auto points footer) | not a bug | | | The footer cells are the bonus total and the points total; there is no count total |
| DEEP-MTG-VOL-17, DEEP-MTG-ENG-02 (no message seen after save) | not reproduced by code | | | Both set a notice after the call succeeds. The Engagement header tile "Anniversary years 1, 3, 5, 10" is a fixed text about the defaults |
| BUG-054, 079 (refresh lands on another address) | by design | | | /settings and an edit address without an id forward to their list |
| BUG-092, 097 to 136 (broken images) | not code | | | Files missing on the test server |
| BUG-112, 130, 132, 156, 159, 163, 166, 172, 175, 182, 187, 191 (slow pages) | not fixed | | | No small safe fix; most of the time is API calls |
| BUG-019, 093 (/astryx-preview), BUG-032, 144 (/ag-reports as Super Admin), BUG-065, 066, 173, 174 (district admin on /districts/new, /clubs/new) | not fixed: access rules | | | See owner decisions |

## For the API agent
- Wallet top-up: add a server maximum (the screen uses 100,000 per top-up); the quote call answers 500 for a huge amount (WAL-21).
- Member search on `GET /api/clubs/{id}/members?search=` matches name and mobile only; the box says "Name, email or Rotary ID" (MEM-MBR-12, MBX-12).
- Advertisement link accepts `javascript:` (WAD-03); OCV dues amount accepts negatives (OCV-40); TRF amount has no upper limit (TRF-04); goal targets accept 14 digits (GOL-02); district number format (BUG-162).
- Survey save answers 400 with a database transaction message (SUR-06).
- Over-long names answer 400 with the framework's technical text (MBR-04, PRO-02, BOD-02, SUB-01, WEB-01): a plain message is needed.
- BUG-137: broken character in "Subdomain must be 3 to 30 characters".
- Credit packs: deleted packs still listed and counted on Super Admin > Wallet (SUB-09) comes from the API list.

## Owner decisions
- Club monthly report draft preview: show Download PDF / Word before upload (CMR-05/06)? Today they are hidden on purpose.
- Company details for the legal pages and header are unset configuration. Fill in the API settings `Brand:Support:LegalName`, `Phones`, `Hours`, `Email`, `PrivacyEmail`, `Address` (server `api\web.config`). Until then the product name stands in for the company, and the empty phone, hours and email lines are hidden. The privacy and terms text still has "email us at" sentences that read empty until `Email` is set.
- Terms, section 2: "that fall within the zones (as defined by Rotary International)" named no zone; the clause now reads "Rotary clubs in Rotary International Districts, authorised representatives...". Confirm the wording.
- Largest wallet top-up: 100,000 was chosen for the screen. Confirm the number.
- Club admin cannot add or remove members (MBR-01, MBR-06, MBD-01); no edit for a duty or an event type (DUT-12, EVT-05); no way to take down an approved story (STO-14); no export on login activity (INS-04); cross-district grantee has no place to open the granted district (XDA-05); Goal Setting page still opens with the module switched off (MOD-03): each is a feature or access choice.
- /ag-reports for Super Admin, /districts/new and /clubs/new for a district admin: refused today; say if they should open.

## Checks
- `npx tsc --noEmit`: no output, exit 0.
- `npx vitest run`: Test Files 66 passed (66), Tests 316 passed (316).
- `npx eslint` on the changed folders: 0 errors (warnings only, all in code that was there before).
