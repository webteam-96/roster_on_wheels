# Port-B: RIZones behaviour ported into ROW API (11 Dec 2026)

Source of the findings: `qa/fix/rizones-compare-api.md`. Nothing committed, nothing deployed, no live server or live database touched. Local proof ran on my own API (port 5095) against the local MySQL copy (127.0.0.1:3317). API stopped at the end.

| Finding | Verified against both codebases | Files | Test | Local proof | State |
|---|---|---|---|---|---|
| 6 (High): editing a citation manual criteria orphans club answers | True. ROW soft-deleted every sub-criteria and option and inserted them again; RIZones `DistrictModulesController.cs:5038-5088` updates by id | `row/api/Controllers/DistrictModulesController.cs` (`UpdateCitationManualCriteria`: upstream `keptSubIds` / `keptOptIds` block; today's validation and both year guards kept) | `PortBTests.Manual_criteria_edit_updates_rows_in_place` | Criteria 31 (district 1, year 47), sub-criteria 47, with a club answer row on it. `PUT .../citation/manual-criteria/31` with a new title: 200, sub-criteria id still 47 and not deleted, the answer still joins to a live sub-criteria. Negative points still 400 "Points cannot be negative." Title put back, test answer row removed | Fixed |
| 9 (Medium): inactive club hides everything below it, District Admin dashboard | True: 0 active-club filters in the service | `row/api/Services/DistrictAdminDashboardService.cs` (49 queries) | `PortBTests.District_dashboard_club_joins_skip_inactive_clubs` | See "Inactive rule proof" | Fixed |
| 9: zone totals | True | `row/api/Services/ZoneService.cs` (5 predicates) | `PortBTests.Zone_totals_daily_stats_reports_and_mass_email_use_the_live_rule` | Zone list: clubs 852 -> 851, members 128 -> 125 with the club off | Fixed |
| 9: Daily Statistics Report | True (3 sites). Today's counts-only preview change kept | `row/api/Services/DailyStatsReportService.cs` | same test | Workbook sheets and `?format=counts` identical old vs new while every club is active | Fixed |
| 9 / 9b: district reports `ClubVisible` | True for 5 queries (report club list, OCV/GOV, club officers, available years, avenue club count). `ResolveAgScopeClubIdsAsync` and OCV/GOV `:1391` already have the live rule (ROW moved it to `AgReportScope`) | `row/api/Controllers/DistrictReportController.cs` | same test | See "Inactive rule proof" | Fixed |
| 9: `AttendanceController` (4 drill checks) | Claim wrong for the working copy: all four reads go through `ReadDeniedAsync`, which makes the same check | none | none | Attendance list / years / members of the inactive club: 200 -> 403 "This club, its district, or its zone is inactive" | Already in ROW |
| 9 / 4: `DistrictService` TotalClubs | Already fixed in the working copy by another fixer today (`COALESCE(c.IsActive,1) = 1` in both sub-selects). Member total comes from `DistrictMemberCounts`, which has `ClubLive` | none | none | District list and detail: clubs 4 -> 3, members 29 -> 26 with the club off | Already in ROW |
| 9: `MemberScopesHelper` | `:374` is covered by `DistrictMemberCounts` (ClubLive); `:338` is the Zonal Coordinator block (removed module) | none | none | none | Nothing to port |
| 9: `DashboardResolverController` | `:315` is Club Moderator, `:364` is Zonal Coordinator (both removed modules); the club-admin and district entries already have the rule | none | none | none | Nothing to port |
| 9b: `MembershipDuesService.DuesLiveSql()` | Claim wrong for the working copy: 8 call sites present (same as upstream); the other 2 are the WhatsApp reminders, which ROW does not have | none | none | none | Already in ROW |
| 9b: `ClubMassEmailService.MemberLiveSql` | True: 0 calls | `row/api/Services/ClubMassEmailService.cs` (6 sites: recipient count x3, recipients x3) | same test | Not replayed (no mail sent locally) | Fixed |
| 12: `EnsureDistrictYearAsync` never called | True | `row/api/Services/DistrictAdminDashboardService.cs` (6 calls: membership goal, foundation goal, clear goal, project targets, club award status, My Rotary) | `PortBTests.District_goal_writes_check_year_rights` | Rule ships OFF: no change in answers | Fixed |
| 2, `DistrictModulesController` only | True for the 36 actions listed in Appendix A | `row/api/Controllers/DistrictModulesController.cs` (36 guards; guard calls in the file 66 -> 106) | `PortBTests.District_write_has_the_year_rights_guard` (36 cases) | District admin: create criteria with no year 400 "Choose a valid Rotary year." (not 403); bad category 400; delete of a banner that does not exist 404. Club admin: 403 as before | Fixed |

## Appendix B count (96 sites)

- Ported: 57 (dashboard service 49, zone service 5, daily stats 3).
- Already in ROW, no change: 11 (attendance 4, district service 4, AG scope 1, OCV/GOV 1, `MemberScopesHelper:374` 1).
- Skipped, removed module or no such query in ROW: 26 (club report data collection 3, district report data collection 2, dashboard resolver moderator / zonal 2, district modules moderators / zonal awards 9, reports controller 5, scheduled RI recipients 1, RI Director profile 1, zonal coordinator scope 1, PPH camp grid 1, one new-member gender query ROW does not have 1).
- Not mine: `GlobalMemberSearchController` 2 (port-A).
- 9b helper call sites (outside the 96): ported 11 (`ClubVisible` 5, `MemberLiveSql` 6); already in ROW 8 (`DuesLiveSql`); skipped 6 (WhatsApp dues reminders 2, data collection `ClubVisible` 2 and `IsClubLiveAsync` 2).

## Intended ROW differences kept

- Governor-elect planning (N7): the year check in the membership / foundation goal writes sits inside the "not the elect" branch, beside the district admin check, so the elect can still plan the coming year.
- Finding 2, requests with no year (DCG-16): where upstream passes `dto.YearId` (or `dto.YearId ?? 0`) and would refuse a missing year, ROW checks the sent year when there is one and the current year when there is none. Four actions: create advertisement, save citation description, create auto question, create manual criteria.
- The per-club attendance lookup added by today's performance fix (`GetEGovernanceAsync`) has no upstream twin; it is only read for clubs of the already filtered club list, so it was left alone.

## Inactive rule proof (local copy only)

42 requests (21 as district admin, 21 as Super Admin): 8 district dashboard endpoints, district report, OCV/GOV, available years, avenue club count, avenue all clubs, attendance list / years / members, district list, district detail, zone list, daily stats preview.

1. Old build (`C:/rowfix/portB-old`) vs new build, no inactive club in district 1: 41 of 42 answers byte-identical. The 42nd is the daily stats Excel: every sheet identical, only the zip time stamps differ.
2. `club_master.IsActive = 0` for club 31753 (ROW Test Club), new build: its rows leave every answer. Overview clubs 4 -> 3, members 41 -> 34; its attendance pages 403; district report mentions of the club 59 -> 3 (the 3 left are the home-club label of an AG on rows of other clubs).
3. Club set back to active; checked: all 4 clubs of district 1 active.

## Checks

`dotnet test row/api.Tests --artifacts-path C:/rowfix/portB`: Passed! - Failed: 0, Passed: 1611, Skipped: 4, Total: 1615.

## Unsure / for the owner

- The year guard is not fully silent while the rule is OFF: it also refuses a caller who holds no admin row for the district. The 36 actions now behave like their already guarded neighbours (and like RIZones). Roles that reach these actions by another path (for example a district assistant) were not replayed.
- `MemberScopesHelper` counts Rotaract clubs in `totalClubs` (RIZones counts Rotary clubs only). Not in the findings, not changed.
- Mass email recipient filter and the six goal-write year checks are covered by source tests only, not by a live replay.
- `C:/rowfix/portB-old` and `C:/rowfix/portB-oldbuild` are outside the repo and can be deleted.
