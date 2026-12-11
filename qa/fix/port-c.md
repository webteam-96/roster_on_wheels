# port-C: goal module, RIZones parity (11 Dec 2026)

Nothing committed, nothing deployed, nothing run against a live server. Local API on port 5096 against `row_prod_copy` (127.0.0.1:3317), stopped after the checks.

## Findings from rizones-compare-api.md

| Finding | Verified | Files | Test | Proof (local) | State |
|---|---|---|---|---|---|
| 16a Running Target starts from 0 | True. ROW had `decimal run = fld.Baseline ?? 0m`; `RunningMonthTargets` (Excel) also started from July 1st | `row/api/Services/GoalSettingService.cs` (month-wise form loop, `RunningMonthTargets`) | `GoalMonthWiseRulesTests.Running_target_starts_from_zero` | `GET /api/goal-setting/monthly/districts/1/oversight?districtId=1` 200, district 5656, New Clubs (July 1st = 2, target 120): `monthlyTargetsRunning` Jul 8, Aug 16 ... Jun 118. Before (old rule, July 1st added, worked out from the same data, not re-run): Jul 10 ... Jun 120 | Fixed |
| 16b `MonthlyAchievedRunning` + `MonthlyStatus` | True, fields and loop were missing | `row/api/DTOs/GoalSettingDtos.cs`, `GoalSettingService.cs`, `GoalRotaryCompat.cs` (`MonthStatus` private to internal, for the test) | `Month_colour_compares_achieved_with_target`, `Month_without_a_target_has_no_colour` | Same call now returns both dictionaries (null for months not imported yet, as in RIZones). No imported month in district 5656 this year, so no coloured month seen live | Fixed |
| 16c `SpreadTarget` small total | True (3 over 12 was 0,...,0,3) | `GoalSettingService.cs` | `Small_total_gives_one_per_month_from_the_first_month`, `Total_of_one_sits_in_the_first_month`, `Larger_total_...`, `Money_total_...`, `Split_always_adds_up_to_the_total` | Unit tests | Fixed |
| 16 Excel "Month wise" sheet | True, and wider than the finding said: RIZones also moved the columns (15-16 Oct): Membership keeps "As on July 1st", Foundation drops it; new "Target Details" (Target minus July 1st); Achieved and % Ach. right after Target; achieved cells coloured red / yellow / green; yearly % on the sum of the months | `GoalSettingService.cs` (month-wise sheet block replaced with the RIZones block) | covered by the rule tests | `GET /api/goal-setting/district-report/1` 200; sheet "Month wise" header: Particulars, As on July 1st, Target, Target Details, Achieved, % Ach., Jul Target / Achieved ...; New Clubs row 2, 120, 118, Jul 8, Aug 16 | Fixed |
| 16 admin page | RIZones page `components/DistrictMonthWiseReport.tsx` works the figures out itself (does not read the API status fields). ROW's copy had the old rules | `row/admin/src/components/DistrictMonthWiseReport.tsx`: same rules and columns as RIZones, ROW colours and dashes kept | tsc clean, vitest 326 passed | Not opened in a browser | Fixed, not looked at on screen |
| 17 Membership targets auto-raise after import | True, method and call were absent | `GoalSettingService.cs`: `RaiseLowMembershipTargetsAsync` + call in the membership import + result text; arithmetic in `RaisedMembershipTarget` | `Blank_or_low_membership_target_is_raised`, `Target_at_or_above_july_first_is_left` | Import not run locally (it writes targets for every district in the file) | Fixed, import path not exercised |
| 18 Helpers defined but not called | True. `GoalClubHiddenAsync` 0 calls, `GoalDistrictHiddenAsync` 0 calls, `EnsureYearRightsAsync` 2 calls (+1 in GoalRotaryCompat) | `GoalSettingService.cs`: club hidden x3, district hidden x6, year rights x6 added at the RIZones places. The other RIZones call sites (4312, 4723, 6825) sit in goal-role methods ROW does not have | none (DB calls) | Goal pages for live district 1 still load (200) | Fixed |

## Other dropped logic found in the full read of GoalSettingService.cs (RIZones 9,222 lines against ROW 5,828)

Ported (all unintended, all RIZones rulings of 16-19 Oct):

| Item | RIZones | What it does | State |
|---|---|---|---|
| Foundation (MCR) club import | :8679-8947 | Header row may be row 2; Rotaract rows left out; a non-synced club counts in its district total (its own figures not stored); result text | Ported as it stands. Not run locally (needs the Rotary file) |
| TRF "Highest" column | :3138-3147, :3910-3912 | Reports drop the Highest column when all five funds have none | Ported |
| Goal Messages Report | :8419-8448 | "Entered by" column; group messages listed (`GroupReportRowsAsync` existed in ROW, never called) | Ported. `GET /api/goal-setting/messages/report?zoneId=1&yearId=0` 200, 8 columns |
| `IsLocked` on the club list and district list | :4757-4773, :6790-6814 | List rows say whether the category is locked (ROW admin type already expected `isLocked`) | Ported. `GET /api/goal-setting/districts/1/clubs` and `/scoped/districts/1` 200 with `isLocked` |

Left as they are (ROW decisions, not bugs):
- Everything for Goal Setting Roles (RI Director / Zone Co-ordinator / District Assistant / observer): role assignments, designations, zone and scoped screens, owner / zone threads, bulk lock, `GoalRoleYears`, category filters. Owner 20 Nov: "Module, not roles". This is about 3,000 of the 3,400 missing lines.
- UTC and viewer-zone times, `RoundPct` (one decimal under 10%), no negatives, 999,999,999 ceiling, `Brand.Zones`, ROW wording: today's and earlier ROW fixes, kept.

## Controllers

- `GoalFlowController`, `GoalSettingRotaryController`, `MobileGoalSettingRotaryController`, `GoalRotarySyncController`: same routes as RIZones; differences are ROW access rules, UTC and validation.
- `GoalSettingController`: every route ROW lacks belongs to the goal roles above (role-assignments, designations, zone/*, scoped club drill-down, threads, owner-thread, zone-threads, overview-scoped, report/zone|district|club used only by the roles' viewer).
- `MobileGoalSettingController`: same, plus see "Unsure" 1.

## Checks

- `dotnet test row/api.Tests --artifacts-path C:/rowfix/portC`: Passed! Failed 0, Passed 1611, Skipped 4, Total 1615.
- `row/admin`: `npx tsc --noEmit` exit 0; `npx vitest run` 69 files, 326 tests passed (one earlier run showed 1 failure that did not repeat; not in a file of mine); eslint on the changed component: 0 errors, 2 warnings on lines I did not change.

## Unsure / for the owner

1. Mobile API: RIZones' `MobileGoalSettingController` has lock / unlock (clubs, districts) and the group + one-to-one message routes (`direct/*`, `groups/*`); ROW's mobile controller has none of them (the web controller has the messages). The ROW app does not call them today. Not ported: needs the app screens too.
2. Role 5: RIZones lets `member_roles.fk_role_id = 5` open and edit its club's goals (`ResolveClubIdAsync`). ROW's API uses role 5 nowhere. Not ported; say if ROW has that role.
3. `goal_target_autoraise_log` is created by the import itself (`CREATE TABLE IF NOT EXISTS`, as in RIZones), so the first membership import on any database creates one new table. No script pair written.
4. Year rights now apply on 6 more goal saves, and goal pages of an inactive club / district return "not found", as in RIZones.
5. `bash kb/rebuild.sh` not run (other fixers are still editing).
