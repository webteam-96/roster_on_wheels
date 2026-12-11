# Slow pages, BUG-089, BUG-111 (fixer "perf", 11 Dec)

Local stack only: API on 127.0.0.1:5092 against `row_prod_copy` (127.0.0.1:3317), admin `next dev` on 3017. Build folder `C:/rowfix/perf`.
Nothing committed, nothing deployed, nothing run against the test site or the live database. No load testing: one page load at a time.

How the figures were taken: Playwright signs in, opens the page twice (the first visit lets `next dev` compile) and records every `/api` response of the second visit: count, bytes, time. `next dev` runs React in strict mode, which fires each mount effect twice, so "calls" is higher than on the test site; "distinct" is the number of different requests and equals the tester's count on the test site for every page where nothing was repeated (13, 12, 8, 8, 9, 14, 24). "ms" is the sum of the API times on this PC.

## Twelve "more than 8 s" pages

| Bug | Page (role) | Cause | Change | Before: calls / distinct / KB / ms | After: calls / distinct / KB / ms | State |
|---|---|---|---|---|---|---|
| BUG-318 | /settings/daily-stats-report (Super Admin) | ROW code. `GET /api/daily-stats-report/preview?format=counts` built the whole emailed report to show 15 counts: two club lists with one member count per club (about 31,700 clubs), the district summary and the Excel workbook. 3.5 s on this PC for one call | `BuildReportAsync(includeAttachment)`: the counts screen skips the Excel-only queries, the workbook and the email body. Download Excel and Send email are unchanged (Excel still 200, 4 sheets) | 13 / 8 / 22 / 7098 (the call: 3568 ms) | 13 / 8 / 22 / 333 (the call: 134 to 223 ms) | fixed. Answer identical before and after (2224 bytes, same SHA-1) |
| BUG-290 | /district-admin-dashboard/rcc-goals (Super Admin, District Admin) | ROW code, three causes. (1) A fresh load has no `?yearId`; the 5 dashboard tabs (93 KB), the 4 goal forms and the 2 monthly splits were loaded once without a year, then all again when the year picker wrote the current year into the URL. (2) `RotaryOrgSync` asked for the sync status again on every re-render of the page (the page passes a new `onSynced` function each render): 15 calls here, the 22 repeats in the tester's 69. (3) The year list was asked for by 3 to 4 parts of the screen at once | (1) The district dashboard cache and the page wait for the current year and load once. (2) `onSynced` is held in a ref. (3) Overlapping `getRotaryYears()` callers share one request | 84 / 47 / 402 / 1030 | 47 / 36 / 152 / 329 | fixed. Every endpoint still called answers with the same body as before |
| BUG-352 | /district-admin-dashboard/my-district-website/banners (District Admin) | ROW code: cause (1) and (3) above. The 5 dashboard tabs were loaded twice on every freshly opened District Admin page | Same shared fix (district dashboard cache, shared year request) | 42 / 24 / 353 / 496 | 27 / 19 / 144 / 173 | fixed |
| BUG-357 | /club-admin-dashboard/past-presidents (District Admin) | Mostly the test server. The page's own data is 1 call (1.4 KB). The other 8 are the club dashboard's tab prefetch (24 KB in total), by design: it starts after the page has drawn and makes tab changes instant. Only the repeated year request was removable | Shared year request | 36 / 24 / 92 / 352 | 32 / 23 / 73 / 277 | not a ROW code issue beyond the year request (fixed). The prefetch is left as designed |
| BUG-270 | /clubs/[id]/vocational-service/v2 (Super Admin, District Admin, Club Admin) | Test server speed. 13 different calls, none repeated, 64 KB in total, the slowest 39 ms here. No call per row, no large answer, no outside service | Shared year request only | 20 / 13 / 64 / 225 | 19 / 13 / 58 / 122 | not a ROW code issue |
| BUG-314 | /clubs/[id]/club-service/v2 (District Admin) | Same as BUG-270: 14 different small calls | Shared year request only | 21 / 14 / 91 / 204 | 20 / 14 / 86 / 129 | not a ROW code issue |
| BUG-355 | /clubs/[id]/new-generation-service/v2 (District Admin) | Same as BUG-270 | Shared year request only | 21 / 14 / 80 / 309 | 20 / 14 / 75 / 128 | not a ROW code issue |
| BUG-358 | /clubs/[id]/public-image-initiative/v2 (District Admin) | Same as BUG-270 | Shared year request only | 21 / 14 / 80 / 265 | 20 / 14 / 75 / 155 | not a ROW code issue |
| BUG-288 | /clubs/[id]/past-presidents/v2 (Super Admin, District Admin) | Test server speed. 12 different calls, largest 11.9 KB (the club's member list for the picker), slowest 29 ms | Shared year request only | 20 / 12 / 58 / 201 | 19 / 12 / 52 / 119 | not a ROW code issue |
| BUG-356 | /clubs/[id]/ocv-gov/v2 (Club Admin on the test site; measured here as District Admin) | Test server speed. 12 to 13 different small calls, slowest 33 ms | Shared year request only | 19 / 12 / 54 / 194 | 20 / 13 / 57 / 143 | not a ROW code issue |
| BUG-325 | /districts (Super Admin) | Test server speed. 8 calls, 28 KB, the list itself 5.7 KB in 16 ms | none | 13 / 8 / 28 / 76 | 13 / 8 / 28 / 74 | not a ROW code issue |
| BUG-335 | /settings/help-centre (Super Admin) | Test server speed. 9 calls, 28 KB, 52 ms in total; no polling or timer on the page, the network goes quiet here. "Never went quiet in 15 s" was the server, not the page | none | 14 / 9 / 28 / 52 | 14 / 9 / 28 / 59 | not a ROW code issue |

No index was needed: no slow query was found on these pages apart from the daily statistics report, which was work the screen never shows. `2026-12-11-scale-indexes.sql` is not changed by this pass.

The one-call difference on /club-admin-dashboard/past-presidents (`/api/modules/coming-soon` no longer called) is not from this pass; no file changed here asks for it.

## BUG-089 (district dues clubs page, district not synced from Rotary.org)

Not a bug: the screen and the API are correct. The tester's script clicked "Include non-synced clubs", but that box is ticked when the page opens, so the click took the tick off; the API then rightly returned no clubs for a district where every club is non-synced (`qa/deep/mny/cd1.py` line 76).

Reproduced on the local copy with a temporary district (no sync), 2 clubs (3 and 1 members) and a plan:

| Step | Result |
|---|---|
| `GET /api/club-dues/{id}/clubs` (default) and `?includeNonSynced=true` | 200, both clubs, 3 and 1 members |
| `GET ...?includeNonSynced=false` | 200, `[]` |
| Page as opened | box ticked, "Clubs fully paid 0 / 2", "Members pending 4", both clubs listed as non-sync |
| After the tester's click | box not ticked, "0 / 0", "No clubs match these filters" (word for word the tester's text) |

Temporary rows: the plan's club and member rows were deleted; the district, 2 clubs, 4 club-member links and the plan are soft-deleted (isdeleted = 1, inactive) because the database's own triggers refuse a hard delete. Local copy only.

Owner decision, not changed: both dues screens say a non-synced club "has no members to bill: sync this club first" while the totals do bill its members (4 members, $47.5 in the tester's case). The wording and the totals disagree.

## BUG-111 (/disha-goals 5 px wider than a 390 px phone)

Void: no role can open the page. `row/admin/src/app/disha-goals/page.tsx` is a server redirect to `/settings/global-search` for everyone (owner, 3 Dec: Disha Goals is not part of ROW), with no role check, which is why every role was sent away locally. `GET /disha-goals` without signing in already answers with `NEXT_REDIRECT;replace;/settings/global-search;307`.

At 390 x 844, after opening /disha-goals: Super Admin lands on /admin, District Admin on /district-admin-dashboard/overview, Club Admin on /club-admin-dashboard/dashboard/overview; `scrollWidth` 390, `clientWidth` 390 on all three. The tester's row for the same URL as AG shows 0 API calls and a 502, so the 5 px was measured on an error or redirect page, not on Disha Goals. The QA AG login is not in the local copy (401), so the AG landing page itself was not measured here.

## Files changed

- `row/api/Services/DailyStatsReportService.cs`, `row/api/Controllers/DailyStatsReportController.cs`
- `row/admin/src/services/api.ts` (`getRotaryYears` only)
- `row/admin/src/hooks/useRotaryYears.ts` (adds `loaded`)
- `row/admin/src/contexts/DistrictAdminDashboardCacheContext.tsx`
- `row/admin/src/components/goal-rotary/RotaryOrgSync.tsx`
- `row/admin/src/app/district-admin-dashboard/rcc-goals/page.tsx`
- new test `row/admin/src/services/rotaryYearsShared.test.ts`

## Checks

- `dotnet test row/api.Tests --artifacts-path C:/rowfix/perf`: Passed! Failed 0, Passed 1515, Skipped 4, Total 1519
- `npx tsc --noEmit`: exit 0, no output
- `npx eslint` on the changed files: 0 errors, 7 warnings. Six were there before (set-state-in-effect, a missing dependency, an unused disable); one is new: "Cannot access refs during render" on the `onSynced` ref in RotaryOrgSync, the same pattern `ClubAdminDashboardCacheContext` already uses
- `npx vitest run`: Tests 323 passed (323)
- Ports 5092 and 3017 free; MySQL on 3317 left running

## Not done, not checked

- The same "load without a year, then again with it" happens for page-level data on other District Admin pages that read `?yearId` themselves (only rcc-goals was changed at page level; the shared dashboard cache fix covers all of them).
- A stale `?yearId` in a bookmarked District Admin URL still loads the dashboard tabs twice (the year picker replaces it with the current year).
- `GET /api/club-dues/{id}/clubs` runs a sync and two vendor queries per club on every read. Not part of these bugs, not changed.
- No API unit test for the daily statistics change (it needs a database); the proof is the identical answer.
- `bash kb/rebuild.sh` not run (other fixers are editing the same working copy).
