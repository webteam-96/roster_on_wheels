# RIZones API vs ROW API: unintended behaviour differences

Written 2026-12-11. Read-only comparison; nothing under `row/` or `reference/` was changed, the reference was not run.
RIZones = `reference/RotaryIndia_Admin_API_Claude/RotaryApi` at `e8990fa2` (REF). ROW = `row/api` working copy (uncommitted fixes of 11 Dec included).

## Findings

| # | Severity | Area | RIZones file:line | ROW file:line | What differs | User-visible effect | Class | Fix |
|---|---|---|---|---|---|---|---|---|
| 1 | Medium | Members list (`GET api/members`) | `Services/MemberService.cs:309` | `Services/MemberService.cs:338` | The page query lost `hiddenMemberFilter` (members whose active clubs are all in non-live districts); the count query (`:284`) still has it. | Super Admin member list shows members of hidden / non-live districts that RIZones hides, and the total / page count no longer matches the rows (last pages short or missing). | UNINTENDED | `:338` use `scopeSql + hiddenMemberFilter + @"` as on `:284`. |
| 2 | Medium (latent: the rule ships OFF) | Year-wise Admin Rights | 67 endpoints, list in Appendix A (e.g. `Controllers/DistrictModulesController.cs:2820`, `Controllers/ClubsController.cs:359`, `Controllers/MembershipDuesController.cs:131`) | same methods, e.g. `Controllers/DistrictModulesController.cs:2744`, `Controllers/ClubsController.cs:478`, `Controllers/MembershipDuesController.cs:154` | RIZones calls `_guard.*Year*Async` (year rights) at the top of these writes; ROW's port of 13 Nov (`74ffda397`) left the call out: 343 guard calls in the shared controllers upstream, 260 in ROW. ROW-CHANGES 2026-11-09 says only removed modules were left out. Scope (own club / district) is still enforced by `ScopeWriteGuardMiddleware` and, for dues, `WriteDeniedAsync`. | When Super Admin switches the year rule ON for a club or district, an admin who holds only a past year can still edit district website menus / about / social links / banners / adverts, district and club mass emails, club logos, club menus, OCV document types, TRF funds, weblinks, district citation questions, create payment links, and every Club Dues write (membership dues). RIZones answers 403 "View only". | UNINTENDED | Add the same guard line RIZones has to each method in Appendix A (`ClubYearlessAsync` / `DistrictYearlessAsync` / `DistrictYearAsync` / `DistrictRecordYearByTableAsync` / `MembershipDuesYearAsync`; all exist in ROW's `AdminYearGuard`). |
| 3 | Low | Terminated members of an inactive club | `Controllers/ClubsController.cs:186` | `Controllers/ClubsController.cs:293` | RIZones refuses non-Super-Admin with 403 "This club, its district, or its zone is inactive" (`IsClubDrillReachableAsync`); ROW has no check on `GET clubs/{id}/terminated-members`. | A club / district admin can still open the terminated list of a club that was deactivated. | UNINTENDED | Put the two lines back before the service call. |
| 4 | Low | District list / detail club count | `Services/DistrictService.cs:89,141` | `Services/DistrictService.cs:97,148` | RIZones counts only active clubs (`COALESCE(c.IsActive,1) = 1`) in `TotalClubs`; ROW has the line from before upstream added the filter and counts deactivated clubs too. | Districts list and district header show a club total that includes deactivated clubs. | UNINTENDED (upstream change not ported) | Add `AND COALESCE(c.IsActive,1) = 1` to both sub-selects. |
| 5 | Info | District member total | `Services/DistrictService.cs:90-94,342-358` | `Services/DistrictService.cs:98,369,478` + `Services/DistrictMemberCounts.cs` | ROW counts a person once, honorary-only people under Honorary, Rotaract clubs and non-live clubs out (ROW QA fix N08, 30 Nov). RIZones: distinct people incl. honorary on the card; one per membership in the district member list. | Totals differ from RIZones for districts with honorary members or people in two clubs. | UNSURE (deliberate ROW QA fix, not on the rulings list) | Owner confirms N08 stays; otherwise restore the three RIZones counts. |
| 6 | High | District Awards (citation) manual criteria edit | `Controllers/DistrictModulesController.cs:5026-5090` (sub-criteria and options updated in place by id, only removed ones soft-deleted; upstream `1beba854`, 17 Nov) | `Controllers/DistrictModulesController.cs:4580-4625` (line 4601: every sub-criteria and option soft-deleted, then all inserted again) | ROW still has the pre-17-Nov "delete all, insert again" save, so every edit of a manual criteria gives its sub-criteria and options new ids. | After a district admin edits a manual criteria (even the title), answers and points clubs already saved against its sub-criteria / options (District Awards manual entry, District Set Goals option answers) point at deleted rows: the points drop out of club totals and rankings. In RIZones the ids stay and the answers survive. | UNINTENDED (upstream change not ported) | Port the upstream block of `UpdateCitationManualCriteria` (`keptSubIds` / `keptOptIds` upsert). |
| 7 | Info | District monthly-report reminder credits | `Controllers/DistrictModulesController.cs:3639-3720` (balance checked, mails sent, credits deducted after) | `Controllers/DistrictModulesController.cs:3635` (`TryDeductWithHistoryAsync` before sending, refund of the unsent part) | ROW reserves credits first (fix of 4 Dec, `078394e32`). | With too few credits ROW sends none and logs "failed"; RIZones sends all and may overdraw. | UNSURE (deliberate ROW QA fix) | Owner confirms; no change recommended. |
| 8 | Medium | District Dues receipt email | `Services/ClubDuesService.cs:1305-1336` + `Controllers/ClubDuesController.cs:263-268` | `Services/ClubDuesService.cs:1342` + `Controllers/ClubDuesController.cs:266-269` | RIZones: when the payment has no payer (paid from the public pay link) the receipt goes to the club's President / Secretary / Treasurer (first To, rest CC), and the API answers 400 "Receipt not sent: no email found..." when there is nobody. ROW: `if (string.IsNullOrWhiteSpace(toEmail)) return;` and the API still answers "Receipt sent." | Payments made from the public link get no receipt email at all, and "Send receipt" reports success while nothing was sent. | UNINTENDED (upstream change not ported) | Port the officer fallback and the `bool` result (`GetClubOfficerRecipientsAsync` is the helper; check it exists in ROW) and return 400 on false. |
| 9 | Medium | "Inactive club / district / zone hides everything below" (upstream `2f604269`, 21 Oct; ROW port of 9 Nov) | `Services/DistrictAdminDashboardService.cs` 51 queries (e.g. `:168,186,216,228,234,242`); `Controllers/AttendanceController.cs:28,36,89,97`; `Controllers/DistrictReportController.cs:74,1391`; `Services/DailyStatsReportService.cs:254,257,277`; `Services/ZoneService.cs:44-52`; `Services/MemberScopesHelper.cs:374`; `Controllers/DashboardResolverController.cs:315`; `Services/DistrictService.cs:89-144` (full list: Appendix B) | same methods; ROW has 0 active-club filters in `Services/DistrictAdminDashboardService.cs` (e.g. `:167,185,215,223,235,241`), 1 of 4 drill checks in `Controllers/AttendanceController.cs` | The port missed whole files. RIZones adds `COALESCE(c.IsActive,1) = 1` / `HierarchyScopeSql.ClubLive` / `IsClubDrillReachableAsync` at these places; ROW does not. | A deactivated club still counts in every District Admin dashboard figure (clubs, members, projects, CMR grid, citation, foundation, Rotary network: 22 builder methods), in the Daily Statistics Report, in zone totals, in the AG report scope and the district OCV/GOV report; its attendance pages still open for club / district admins (RIZones: 403 "This club, its district, or its zone is inactive"); the dashboard switcher does not mark it not-live. | UNINTENDED (upstream change ported only in part) | Add the same predicate at each site in Appendix B (skip the sites in removed modules, marked there). |
| 9b | Medium | Same rule, helper calls dropped | `Services/MembershipDuesService.cs:53` `DuesLiveSql()` used at `:125,754,2109,2230,2346,2422,2545,2555,3224,3367`; `Services/ClubMassEmailService.cs:33` `MemberLiveSql` used at `:411,420,428,506,515,523`; `Controllers/DistrictReportController.cs:40-46` `ClubVisible()` 8 uses (`:105,1180,1231,1386,1479,1564,1782`), `IsClubLiveAsync` `:1173,1224` | ROW defines `DuesLiveSql` (`Services/MembershipDuesService.cs:53`), `MemberLiveSql`, `ClubVisible`, `IsClubLiveAsync` but calls them 0, 0, 1 and 0 times | Helper copied, call sites not. | Club Dues lists, member-fee lists, reports and reminder recipients still include the dues of a deactivated club; club / district mass emails still go to members whose only club is deactivated (and the recipient count shows them); district reports (club lists, Club Wise filter, OCV/GOV, monthly report grid) still list deactivated clubs. | UNINTENDED | Append the helper at the listed upstream sites. |
| 10 | High | Board of Directors: officer becomes club admin | `Controllers/BoardOfDirectorsController.cs:122,150` (call) + `:225-235` | `Controllers/BoardOfDirectorsController.cs:245` (helper defined, never called; create `:131`, update below it) | RIZones calls `EnsureOfficeHolderIsClubAdminAsync` after a board member is created or updated: a President, Secretary or Executive Secretary gets the club Admin role at once. ROW copied the helper but not the two calls. | A club that enters its new President / Secretary on the Board page does not get that person as an admin; they sign in as a plain member until someone uses Make Admin. | UNINTENDED | Add `await EnsureOfficeHolderIsClubAdminAsync(dto.MemberId, clubId, dto.DesignationId);` after the create and after the update, as upstream. |
| 11 | Low | Club / district Email log | `Controllers/EmailLogController.cs:250-254` (upstream `0e84e724`, 3 Nov) | `Controllers/EmailLogController.cs:243-249` (no type filter) | RIZones limits a club's log to the credit types (Announcement, Upcoming Event, Club Service, Project, Newsletter, Reminder, Club Dues, Mass Email) and a district's to its list; ROW shows every type that matches the scope. | Club and district admins see rows such as password / role / OTP mails to their members in the Email log, which RIZones hides; totals differ from the wallet's credit use. | UNINTENDED (upstream change not ported) | Add the `c.Add(scopeKind == "club" ? ... : ...)` line (ROW type names: check they match ROW's `email_type` values first). |
| 12 | Low | Year guard inside services | `Services/DistrictAdminDashboardService.cs:2447,2521,2600,2667,2739` (`EnsureDistrictYearAsync`), `Services/FoundationGoalsService.cs:254,318` (`EnsureYearRightsAsync`) | helpers defined at `Services/DistrictAdminDashboardService.cs:52` and in `FoundationGoalsService.cs`, 0 calls | Same family as #2: helper copied, calls not. | With the year rule ON, a district admin without the year can still save district membership / foundation goals, project targets, club award status and My Rotary tracking; a club admin can save Foundation goals. | UNINTENDED | Add the calls at the upstream sites. |
| 13 | Low | Inactive rule, more sites | `Services/ModuleService.cs:452,505,595,657` (`IsDistrictHiddenAsync` / `IsClubHiddenAsync` return null), `Controllers/GlobalMemberSearchController.cs:128-140` (`RoleScopeLive`) | helpers present, calls missing | Same family as #9. | Module lists of a deactivated club / district still load; Global Member Search still lists roles held in a deactivated club / district. | UNINTENDED | Add the calls. |
| 14 | Low | Settings > Reports (Super Admin) | `Controllers/ReportsController.cs:376-440` (`GET admin/reports/club-project-count`), `:1521-1570` (`POST admin/reports/excel`, server-built Excel, upstream 29 Oct) | no such routes; ROW's page builds the Excel in the browser | Two upstream additions never ported: the "Project Count" report card and server-side Excel for every report. The Project Count SQL is tied to RIZones' India zones (`z.ZoneName IN @IndiaZones`). | Super Admin has no Project Count report; Excel files come from the browser build (figures may be text, no link columns). | UNSURE | Owner: is Project Count wanted in ROW (without the India-zones filter)? If yes port both endpoints. |
| 15 | Low | Club leadership save (President / Secretary) | `Controllers/ClubLeadershipController.cs:233-247` | `Controllers/ClubLeadershipController.cs:256` (credentials only in send-credentials, `:366-383`) | RIZones creates a login row with a temporary password when the officer is saved; ROW grants the Club Admin role on save and creates the login only when "Send credentials" is pressed. | An officer saved without "Send credentials" has the role but possibly no login row. | UNSURE | Settle by saving an officer who has never signed in and trying "Forgot password"; if that fails, restore the block after `EnsureActiveClubAdminRoleAsync`. |
| 16 | Medium | Goal Setting, month-wise view and its Excel | `Services/GoalSettingService.cs:1725-1744`, `:949-967`, `:3706-3722` | `Services/GoalSettingService.cs:1586-1594`, `:884-895`, `:3310` | Three upstream rulings of 15-16 Oct are missing: (a) running Target starts from 0, ROW still starts from the July 1st baseline (`decimal run = fld.Baseline ?? 0m`); (b) `MonthlyAchievedRunning` and `MonthlyStatus` (red / yellow / green per month) are not produced, the DTO fields do not exist; (c) `SpreadTarget` for a total smaller than the slot count gives one per month from the first month (3 over 12 = 1,1,1,0...), ROW puts all of it in the last month (0,...,0,3). The "no 100% cap" ruling of the same day IS ported. | Month-wise targets show different numbers from RIZones for the same goals; no month colouring; small targets sit in June. | UNINTENDED | Port the three blocks as they stand upstream (running from 0, the achieved/status loop + two DTO dictionaries + `MonthStatus`, the `extra`/`step` lines in `SpreadTarget`). |
| 17 | Medium | Goal Setting, Rotary.org membership import | `Services/GoalSettingService.cs:2190-2321` (call `:2220`) | absent (no `RaiseLowMembershipTargetsAsync` anywhere in `row/api`) | After an import RIZones raises a blank or too-low New Clubs / New Members target to July 1st +10% / +3% and logs it in `goal_target_autoraise_log`; ROW leaves the target as is. | Districts with a blank or below-baseline membership target keep it after import; percentages differ from RIZones. | UNINTENDED | Port the method, its call and the result text. |
| 18 | Low | Goal Setting, inactive rule and year rights (same family as 9b and 12) | `Services/GoalSettingService.cs:1220,2727,2916,4723` (`GoalClubHiddenAsync`), `:1294,2530,2546,2870,2890,3784,4312` (`GoalDistrictHiddenAsync`), `EnsureYearRightsAsync` 9 calls | helpers defined at `Services/GoalSettingService.cs:89` and `:30`; `GoalClubHiddenAsync` 0 calls, `GoalDistrictHiddenAsync` 0 calls, `EnsureYearRightsAsync` 2 calls (`:1063,:1074`) | Helpers were copied, the call sites were not. | Goal pages of an inactive club / district still open; year-rights rule (ships OFF) not applied on 7 goal writes. | UNINTENDED | Add the calls at the same places as upstream. |

## Counts

| Class | Count | Items |
|---|---|---|
| UNINTENDED | 15 | 1, 2, 3, 4, 6, 8, 9, 9b, 10, 11, 12, 13, 16, 17, 18 (High: 6, 10. Medium: 1, 2, 8, 9, 9b, 16, 17. Low: 3, 4, 11, 12, 13, 18) |
| UNSURE | 8 | 5, 7, 14, 15, and route-level R1 to R4 below |
| INTENDED | 17 groups | listed under "Differences checked and classed INTENDED" |

Item 2 covers 67 endpoints (Appendix A). Items 9 and 9b cover 96 query sites (Appendix B). The year-rights rule ships OFF in ROW, so item 2, 12 and the year part of 18 change nothing until it is switched on.

## Route level

RIZones has 1,708 routes, ROW 1,831 (working copy). 360 RIZones routes have no ROW route. All map to a documented removal except these:

| # | RIZones routes | State in ROW | Class | What would settle it |
|---|---|---|---|---|
| R1 | `api/rcc-goals/club/{id}/{cat}`, `district/{id}/{cat}`, `.../lock` (`Controllers/RccGoalsController.cs`, `Services/GoalSettingService.Rcc.cs`) | No such controller; ROW's RCC pages use other endpoints. RIZones rule here: district goals are set by the higher level, club goals by the District Admin. | UNSURE | Owner: is the RCC goal-entry screen (with "set by higher level") in ROW's scope. |
| R2 | `clubs/{}/monthly-reports/pdf/{}/{}` and server-built `PdfBase64` on upload (`Controllers/ClubMonthlyReportController.cs:276-277`) | Skipped on 8 Dec ("ROW has no such endpoint", ROW-CHANGES) | UNSURE | Owner: is the CMR summary PDF wanted. |
| R3 | `public/*/report` (public payer reports for dues and event links) | Not in ROW; not found in ROW-CHANGES | UNSURE | Check whether any ROW public page links to a payer report. |
| R4 | Theme `is_testing` pilot (`ThemeDto.IsTesting`) | Not ported; ROW has its own 7 themes | UNSURE (minor) | Owner. |

Removed on purpose (module scope sheet, ROW-CHANGES): moderators, project approval, beneficiary approval, RI Director (`ri-directors`, `mobile/weblinks/ri`, RecipientTarget / Zone / District / Subgroup ids on announcements, events, newsletters), zonal dashboard and awards, goal roles / threads / designations / oversight access, PPH camps, categories and sub-categories, system settings, directory data collection, marketplace, `public/donate`, `pan-verify`, `district-themes`, `club-profile-report`, `auth/secretary-session`, `assistant/login`, Cashfree / Razorpay, WhatsApp / SMS / OTP sign-in.

## Differences checked and classed INTENDED

1. Members: `[Authorize]`, self identity lock (D5), duplicate messages, tenant scope SQL (tenant scope rule 10 Dec).
2. Clubs: remove-member 404, RI termination reason code, export.
3. Club dues: `IsSuperAdminOrAdmin` to `IsSuperAdmin` (tenant security); delete refused with 409 when payments exist and the `isdeleted` slot rule (DEEP-MNY-CDU-44, today's fix); 500 to 400 status changes; `.svg` upload removed.
4. Dues and event links: Cashfree verify / webhook, pay URL, rupee sign, SMS / WhatsApp reminders, OTP `111111` bypass removed (Stripe; no WhatsApp / SMS; security).
5. Currency `COALESCE(p.Currency,'INR')` to district currency; `LEFT JOIN country_master` (no India default); DTO `Currency` / `Country` now nullable.
6. Event links: registration-type check on amount lookup (D4); public member search no longer returns masked mobile / email (`PublicMemberSearchDto`).
7. Projects: Category / Sub-category / other_category gone (Area of Focus only); approval status and "pending fix" rows gone; direct-beneficiaries limit from `system_settings` gone; mobile-number credit pre-check gone (WhatsApp).
8. Dashboards: no age groups (ROW-CHANGES :142); 12-month trend loops instead of 9; documents count, marketplace and camp blocks removed; attendance percent through `ClubYearFigures` / `AverageAttendancePercent` (shared helper).
9. Announcements / events / newsletters / documents / weblinks: `Scope = 'ri'` paths gone (RI Director); credit pre-check equivalent through `HasSufficientCreditsAsync(..., isDistrict)`; email resend reset kept.
10. Board of directors: non-member allowed in the current year only for the test district (OMS ROW-51); past-year rule kept.
11. Auth: lockout moved to `LoginLockout` (still 5 tries); mobile sign-in email only, family sign-in kept; temporary passwords use 10 random hex characters.
12. Club leadership: admin role granted after the revocations (club admin limit, 409).
13. Credits: delete messages reworded, rule the same; wallet GST / paise pricing replaced (Stripe, payer pays fees).
14. Super Admin: goal-setting access switch gone (goal roles removed); last Super Admin rule kept.
15. Mobile attendance QR: IST candidates removed (UTC rule). Mobile settings DTO booleans now nullable (partial update).
16. Goal Rotary sync 409 instead of `alreadyRunning` (documented). `GoalCategoryFormDto.SetByHigherLevel`, `LastEditedBy*` belong to R1.
17. Greeting image fields gone (WhatsApp greeting). `CreditHistoryDto.SentThroughRizones` renamed. Zone coordinator fields gone (zonal).

## Coverage

Method per file: "2-way" = noise-reduced diff read line by line. "A" = every upstream line added since the port base `cb3e678c` and absent from the ROW file was read (finds un-ported upstream changes). "B" = every base line still upstream but gone from ROW was read (finds ROW removals). A and B are set based: a line that also exists elsewhere in the same ROW file is not reported, so a dropped repeat can hide (the guard and inactive scans in the appendices were written to cover exactly that).

354 shared files differ (31,962 differing lines), 102 are identical, 70 exist only in RIZones.

| File pair (same path both sides) | Lines differing | Read |
|---|---|---|
| `Services/GoalSettingService.cs` | 3804 | A sampled (goal roles / threads / zones lines filtered out); B not done |
| `Controllers/DistrictModulesController.cs` | 3012 | A fully; 2-way first half fully, second half sampled; B not done |
| `Services/DatabaseInitializer.cs` | 2496 | not reached |
| `Services/RoleService.cs` | 1077 | not reached |
| `Services/DistrictPerformanceReportService.cs` | 943 | not reached |
| `Controllers/GoalSettingController.cs` | 741 | not reached |
| `Services/EmailService.cs` | 732 | A fully; B not done |
| `Services/MembershipDuesService.cs` | 707 | A + B fully |
| `Services/DatabaseInitializer.StoredProcedures.cs` | 690 | not reached |
| `Controllers/DistrictReportController.cs` | 585 | A fully; B not done |
| `Services/MobileNotificationFeedService.cs` | 488 | A fully; B not done |
| `Services/EventPaymentLinkService.cs` | 461 | A + B fully |
| `Services/MobileAuthService.cs` | 420 | A fully; B sampled (OTP / mobile lines filtered out) |
| `Controllers/ReportsController.cs` | 413 | A fully; B not done |
| `Services/DistrictAdminDashboardService.cs` | 404 | A + B fully |
| `Controllers/MobileGoalSettingController.cs` | 397 | not reached |
| `Services/ClubMassEmailService.cs` | 385 | A + B fully |
| `Services/ClubAdminDashboardService.cs` | 380 | A + B fully |
| `Services/ClubDuesService.cs` | 375 | A + B fully |
| `Controllers/ClubReportController.cs` | 372 | A fully; B not done |
| `DTOs/GoalSettingDtos.cs` | 371 | A fully + property scan (removed / re-typed) |
| `Services/AuthService.cs` | 343 | A + B fully |
| `Services/AgDashboardService.cs` | 332 | A + B fully |
| `Services/EmailScheduledSendBackgroundService.cs` | 330 | A fully; B not done |
| `Controllers/DistrictWebsitePublicDataController.cs` | 307 | A fully; B not done |
| `Services/CreditManagementService.cs` | 297 | A + B fully |
| `Controllers/DashboardResolverController.cs` | 282 | A fully; B not done |
| `Controllers/RotaryOrgManualSyncController.cs` | 261 | A fully; B not done |
| `Controllers/ClubWebsitePublicDataController.cs` | 259 | A fully; B not done |
| `Services/ProjectService.cs` | 241 | A + B fully |
| `Controllers/MembershipDuesController.cs` | 227 | fully (2-way) + A |
| `Services/MemberService.cs` | 201 | fully (2-way) + A |
| `Services/UpcomingEventService.cs` | 195 | A + B fully |
| `Controllers/ClubDuesController.cs` | 193 | fully (2-way) + A |
| `Services/PotentialMemberService.cs` | 192 | A fully; B not done |
| `Services/DailyStatsReportService.cs` | 191 | A fully; B not done |
| `Controllers/EventPaymentLinksController.cs` | 188 | A + B fully |
| `Controllers/AdminController.cs` | 180 | A + B fully |
| `Controllers/ClubsController.cs` | 179 | fully (2-way) + A |
| `Controllers/ClubWebsitesController.cs` | 164 | A fully; B not done |
| `Controllers/ProjectClassificationController.cs` | 151 | A fully; B not done |
| `Services/IGoalSettingService.cs` | 151 | A fully; B not done |
| `Controllers/DistrictDirectoryController.cs` | 143 | A fully; B not done |
| `Controllers/MobileLoginCheckController.cs` | 142 | A fully; B sampled (OTP / mobile lines filtered out) |
| `Services/AnnouncementService.cs` | 137 | A + B fully |
| `Services/ClubService.cs` | 137 | fully (2-way) + A |
| `Services/DistrictService.cs` | 137 | fully (2-way) + A |
| `Services/WalletService.cs` | 120 | A + B fully |
| `Services/NewsletterService.cs` | 119 | A + B fully |
| `Controllers/ClubWebsitePublicController.cs` | 116 | A fully; B not done |
| `Controllers/MobileClubAdminMembershipDuesController.cs` | 116 | A fully; B sampled (query and branch lines only) |
| `Controllers/ClubWebsitePublicDataV2Controller.cs` | 115 | A fully; B not done |
| `Services/AdminYearService.cs` | 112 | A fully; B not done |
| `Controllers/MembersController.cs` | 108 | fully (2-way) + A |
| `Controllers/PublicProjectStatsController.cs` | 104 | A fully; B not done |
| `Controllers/SuperAdminController.cs` | 103 | A + B fully |
| `Services/CurrencyRateService.cs` | 97 | A fully; B not done |
| `Controllers/PublicMembershipDuesController.cs` | 94 | A fully; B not done |
| `Controllers/PublicProjectShareController.cs` | 94 | A fully; B not done |
| `Controllers/GoalSettingRotaryController.cs` | 91 | A fully; B not done |
| `Services/CitationAutoPointsBackgroundService.cs` | 85 | A + B fully |
| `Services/ClubMonthlyReportPdfBuilder.cs` | 85 | A fully; B not done |
| `Services/WebsiteBillingService.cs` | 85 | A fully; B not done |
| `Services/GreetingService.cs` | 77 | A fully; B not done |
| `Controllers/GoalFlowController.cs` | 76 | A fully; B not done |
| `DTOs/ClubAdminDashboardDtos.cs` | 75 | A fully + property scan (removed / re-typed) |
| `DTOs/ProjectDtos.cs` | 75 | A fully + property scan (removed / re-typed) |
| `DTOs/RoleDtos.cs` | 73 | A fully + property scan (removed / re-typed) |
| `Controllers/MobileClubAdminReportController.cs` | 72 | A fully; B sampled (query and branch lines only) |
| `Services/AdminYearGuard.cs` | 70 | A fully; B not done |
| `Controllers/ClubLeadershipController.cs` | 69 | A + B fully |
| `Services/ProjectShareCardDesigns.cs` | 69 | A fully; B not done |
| `Controllers/ClubMassEmailsController.cs` | 68 | A fully; B not done |
| `Services/DistrictPerformanceReportBackgroundService.cs` | 68 | A fully; B not done |
| `Services/TrainingAppointmentService.cs` | 67 | A fully; B not done |
| `Services/AttendanceService.cs` | 66 | A + B fully |
| `Services/LoginAnnouncementAudience.cs` | 60 | A fully; B not done |
| `Controllers/ClubAnalyticsController.cs` | 58 | A fully; B not done |
| `Services/CurrencyHelper.cs` | 58 | A fully; B not done |
| `Controllers/DishaAwardsController.cs` | 57 | A fully; B not done |
| `Services/MemberScopesHelper.cs` | 57 | A fully; B not done |
| `Services/GoogleSheetsService.cs` | 54 | A fully; B not done |
| `Controllers/AssistantController.cs` | 53 | A fully; B not done |
| `Controllers/ClubMonthlyReportController.cs` | 53 | A + B fully |
| `Controllers/MobileClubAdminPastPresidentsController.cs` | 53 | A fully; B sampled (query and branch lines only) |
| `Controllers/MobileDistrictAdminReportController.cs` | 53 | A fully; B sampled (query and branch lines only) |
| `Controllers/AuthController.cs` | 52 | A + B fully |
| `Controllers/PublicEventPaymentController.cs` | 52 | A fully; B not done |
| `DTOs/DistrictPerformanceReportDtos.cs` | 52 | A fully + property scan (removed / re-typed) |
| `Controllers/ProjectsController.cs` | 51 | A + B fully |
| `DTOs/ClubDtos.cs` | 51 | A fully + property scan (removed / re-typed) |
| `Controllers/MobileAuthController.cs` | 49 | A + B fully |
| `Controllers/DistrictPerformanceReportController.cs` | 48 | A fully; B not done |
| `Services/ProjectShareCardBuilder.cs` | 48 | A fully; B not done |
| `DTOs/UpcomingEventDtos.cs` | 48 | A fully + property scan (removed / re-typed) |
| `Controllers/AgReportsController.cs` | 47 | A + B fully |
| `Controllers/AttendanceController.cs` | 47 | A + B fully |
| `Controllers/GlobalMemberSearchController.cs` | 47 | A fully; B not done |
| `Services/DuesReceiptPdfBuilder.cs` | 47 | A fully; B not done |
| `Controllers/MobileAttendanceQrController.cs` | 44 | A fully; B sampled (query and branch lines only) |
| `Services/DuesCurrency.cs` | 44 | A fully; B not done |
| `Services/AuditMiddleware.cs` | 43 | A fully; B not done |
| `Services/ProjectCountRules.cs` | 43 | A fully; B not done |
| `Controllers/MobileDistrictAdminDashboardController.cs` | 41 | A fully; B sampled (query and branch lines only) |
| `Controllers/PublicProjectController.cs` | 41 | A fully; B not done |
| `Services/BoardDirectorService.cs` | 41 | A + B fully |
| `DTOs/AgDashboardDtos.cs` | 41 | A fully + property scan (removed / re-typed) |
| `Controllers/MobileCalendarController.cs` | 40 | A fully; B sampled (query and branch lines only) |
| `Services/ZoneService.cs` | 40 | A fully; B not done |
| `Controllers/PotentialMembersController.cs` | 38 | A fully; B not done |
| `Services/CmrSubmissionMailer.cs` | 38 | A fully; B not done |
| `Controllers/ClubFinderController.cs` | 37 | A fully; B not done |
| `Controllers/DistrictsController.cs` | 36 | fully (2-way) + A |
| `DTOs/AnnouncementDtos.cs` | 36 | A fully + property scan (removed / re-typed) |
| `Controllers/MobileMemberSettingsController.cs` | 35 | A fully; B sampled (query and branch lines only) |
| `DTOs/GreetingDtos.cs` | 35 | A fully + property scan (removed / re-typed) |
| `DTOs/MembershipDuesDtos.cs` | 35 | A fully + property scan (removed / re-typed) |
| `Services/MemberPrivacyHelper.cs` | 34 | A fully; B not done |
| `DTOs/ClubDuesDtos.cs` | 34 | A fully + property scan (removed / re-typed) |
| `Controllers/DistrictAdminDashboardController.cs` | 33 | A + B fully |
| `Controllers/DistrictWebsitesController.cs` | 33 | A fully; B not done |
| `Controllers/ModulesController.cs` | 33 | A fully; B not done |
| `Services/ClubMonthlyReportWordBuilder.cs` | 33 | A fully; B not done |
| `DTOs/DistrictDtos.cs` | 33 | A fully + property scan (removed / re-typed) |
| `Services/AttendanceQrSwitch.cs` | 32 | A fully; B not done |
| `Services/ModuleService.cs` | 32 | A fully; B not done |
| `Controllers/ZonesController.cs` | 31 | A fully; B not done |
| `Services/GoalTargetSplitPilot.cs` | 31 | A fully; B not done |
| `Services/YearTableResolver.cs` | 31 | A fully; B not done |
| `Controllers/LiveDocumentsExportController.cs` | 30 | A fully; B not done |
| `Controllers/MobileDistrictAwardsController.cs` | 30 | A fully; B sampled (query and branch lines only) |
| `DTOs/MobileAuthDtos.cs` | 30 | A fully + property scan (removed / re-typed) |
| `Controllers/ClubAdminDashboardController.cs` | 29 | A + B fully |
| `Controllers/WalletLinksController.cs` | 29 | A fully; B not done |
| `Services/ClubMonthlyReportService.cs` | 29 | A + B fully |
| `Services/OcvGovService.cs` | 29 | A + B fully |
| `Controllers/DistrictAwardsConfigController.cs` | 28 | A fully; B not done |
| `Services/CashfreeKycService.cs` | 28 | A fully; B not done |
| `DTOs/DistrictAdminDashboardDtos.cs` | 28 | A fully + property scan (removed / re-typed) |
| `Controllers/CreditManagementController.cs` | 27 | A fully; B not done |
| `Controllers/BoardOfDirectorsController.cs` | 26 | A + B fully |
| `Services/FoundationGoalsService.cs` | 26 | A fully; B not done |
| `Services/GoalRotaryReport.cs` | 26 | A fully; B not done |
| `DTOs/PotentialMemberDtos.cs` | 26 | A fully + property scan (removed / re-typed) |
| `DTOs/UpdateMemberDto.cs` | 26 | A fully + property scan (removed / re-typed) |
| `Services/DailyStatsReportBackgroundService.cs` | 25 | A fully; B not done |
| `Controllers/MobileWeblinksController.cs` | 24 | A fully; B sampled (query and branch lines only) |
| `DTOs/CreateMemberDto.cs` | 24 | A fully + property scan (removed / re-typed) |
| `DTOs/NewsletterDtos.cs` | 24 | A fully + property scan (removed / re-typed) |
| `Controllers/ClubWebsiteThemeController.cs` | 23 | A fully; B not done |
| `Controllers/DailyStatsReportController.cs` | 23 | A fully; B not done |
| `Controllers/FindRotarianController.cs` | 23 | A fully; B not done |
| `Services/ClubWebsiteReminderBackgroundService.cs` | 23 | A fully; B not done |
| `Services/UserPermissionHelper.cs` | 23 | A fully; B not done |
| `DTOs/EventPaymentLinkDtos.cs` | 23 | A fully + property scan (removed / re-typed) |
| `Controllers/CitationMatrixController.cs` | 22 | A + B fully |
| `Controllers/GoalRotarySyncController.cs` | 22 | A fully; B not done |
| `Controllers/GreetingsController.cs` | 22 | A fully; B not done |
| `Controllers/PublicWalletController.cs` | 22 | A fully; B not done |
| `Services/ICreditManagementService.cs` | 22 | A fully; B not done |
| `Services/RazorpayRouteService.cs` | 22 | A fully; B not done |
| `DTOs/ClubMassEmailDtos.cs` | 22 | A fully + property scan (removed / re-typed) |
| `Controllers/OcvGovController.cs` | 21 | A + B fully |
| `Services/IRoleService.cs` | 21 | A fully; B not done |
| `Controllers/DistrictGovernorController.cs` | 20 | A fully; B not done |
| `Services/SubGroupService.cs` | 20 | A + B fully |
| `Services/WebsiteDomainHelper.cs` | 20 | A fully; B not done |
| `Controllers/MemberDuplicateController.cs` | 19 | A fully; B not done |
| `Services/ThemeService.cs` | 19 | A fully; B not done |
| `DTOs/BoardDirectorDtos.cs` | 19 | A fully + property scan (removed / re-typed) |
| `DTOs/ModuleDtos.cs` | 19 | A fully + property scan (removed / re-typed) |
| `Services/DatabaseInitializer.Assistant.cs` | 18 | not reached |
| `Services/RccCombinedReport.cs` | 18 | A fully; B not done |
| `Services/YearRuleMessagesHelper.cs` | 18 | A fully; B not done |
| `Controllers/EmailLogController.cs` | 17 | A fully; B not done |
| `Controllers/PublicClubDuesController.cs` | 17 | A fully; B not done |
| `Services/MobileJwtRefreshMiddleware.cs` | 17 | A fully; B not done |
| `DTOs/AuthDtos.cs` | 17 | A fully + property scan (removed / re-typed) |
| `DTOs/CreditManagementDtos.cs` | 17 | A fully + property scan (removed / re-typed) |
| `DTOs/MobileMemberSettingsDtos.cs` | 17 | A fully + property scan (removed / re-typed) |
| `Services/ClubBannerService.cs` | 16 | A fully; B not done |
| `DTOs/AttendanceDtos.cs` | 16 | A fully + property scan (removed / re-typed) |
| `Controllers/PushLogsController.cs` | 15 | A fully; B not done |
| `Controllers/SubGroupsController.cs` | 15 | A + B fully |
| `Services/DcAutoGroupService.cs` | 15 | A fully; B not done |
| `Services/IEmailService.cs` | 15 | A fully; B not done |
| `DTOs/WalletDtos.cs` | 15 | A fully + property scan (removed / re-typed) |
| `Controllers/RccGoalsReportController.cs` | 14 | A fully; B not done |
| `Services/AreaOfFocusService.cs` | 14 | A fully; B not done |
| `Services/ClubMonthlyReportWordBuilder.Avenue.cs` | 14 | A fully; B not done |
| `Services/IPotentialMemberService.cs` | 14 | A fully; B not done |
| `Services/NonSyncLoginGuardHelper.cs` | 14 | A fully; B not done |
| `Services/PhoneNumberNormalizer.cs` | 14 | A fully; B not done |
| `Controllers/ClubMenuController.cs` | 13 | A fully; B not done |
| `Controllers/GlobalSearchController.cs` | 13 | A fully; B not done |
| `Services/DuesReceiptService.cs` | 13 | A fully; B not done |
| `Services/WeblinkService.cs` | 13 | A + B fully |
| `DTOs/ClubMenuDtos.cs` | 13 | A fully + property scan (removed / re-typed) |
| `DTOs/DocumentDtos.cs` | 13 | A fully + property scan (removed / re-typed) |
| `DTOs/MemberAddressDto.cs` | 13 | A fully + property scan (removed / re-typed) |
| `DTOs/MobileNotificationDtos.cs` | 13 | A fully + property scan (removed / re-typed) |
| `Services/OcvReportExcelBuilder.cs` | 12 | A fully; B not done |
| `Services/WalletReportService.cs` | 12 | A fully; B not done |
| `DTOs/MemberDetailDto.cs` | 12 | A fully + property scan (removed / re-typed) |
| `DTOs/ProjectClassificationDtos.cs` | 12 | A fully + property scan (removed / re-typed) |
| `Controllers/MobileClubDuesController.cs` | 11 | A fully; B sampled (query and branch lines only) |
| `Controllers/MobileMemberProfileOptionsController.cs` | 11 | A fully; B sampled (query and branch lines only) |
| `Controllers/PublicClubWebsiteController.cs` | 11 | A fully; B not done |
| `Services/ImageQualityValidator.cs` | 11 | A fully; B not done |
| `Services/MobileDuesAccessToken.cs` | 11 | A fully; B not done |
| `Services/OcvReportWordBuilder.cs` | 11 | A fully; B not done |
| `Services/PublicCorsControllerConvention.cs` | 11 | A fully; B not done |
| `DTOs/FamilyMemberDto.cs` | 11 | A fully + property scan (removed / re-typed) |
| `DTOs/TrfContributionDtos.cs` | 11 | A fully + property scan (removed / re-typed) |
| `DTOs/WeblinkDtos.cs` | 11 | A fully + property scan (removed / re-typed) |
| `Controllers/ClubGalleryPublicController.cs` | 10 | A fully; B not done |
| `Controllers/MobileDistrictCmrEmailSettingsController.cs` | 10 | A fully; B sampled (query and branch lines only) |
| `Controllers/RazorpayRouteAccountsController.cs` | 10 | A fully; B not done |
| `Controllers/RotaryOrgProjectSyncController.cs` | 10 | A fully; B not done |
| `Services/CitationRecalcTrigger.cs` | 10 | A fully; B not done |
| `Services/DesignationService.cs` | 10 | A fully; B not done |
| `Services/WebsiteDefaultPricing.cs` | 10 | A fully; B not done |
| `DTOs/WebsiteBillingDtos.cs` | 10 | A fully + property scan (removed / re-typed) |
| `Controllers/YearRuleSettingsController.cs` | 9 | A fully; B not done |
| `Services/ClubAdvertisementService.cs` | 9 | A fully; B not done |
| `Services/ClubReportWordBuilder.cs` | 9 | A fully; B not done |
| `Services/GoalDirectMessages.cs` | 9 | A fully; B not done |
| `DTOs/ClubAdvertisementDtos.cs` | 9 | A fully + property scan (removed / re-typed) |
| `Controllers/AgDashboardController.cs` | 8 | A + B fully |
| `Controllers/MobileAgDashboardController.cs` | 8 | A fully; B sampled (query and branch lines only) |
| `Controllers/MobileClubAdminDashboardController.cs` | 8 | A fully; B sampled (query and branch lines only) |
| `Services/ClubMonthlyReportWordBuilder.V2.cs` | 8 | A fully; B not done |
| `Services/CreditExpiryBackgroundService.cs` | 8 | A fully; B not done |
| `Services/DistrictGovernorSql.cs` | 8 | A fully; B not done |
| `Services/DocumentService.cs` | 8 | A + B fully |
| `Services/IClubMassEmailService.cs` | 8 | A fully; B not done |
| `Services/IEventPaymentLinkService.cs` | 8 | A fully; B not done |
| `DTOs/ClubMonthlyReportDtos.cs` | 8 | A fully + property scan (removed / re-typed) |
| `DTOs/DuesReceiptDtos.cs` | 8 | A fully + property scan (removed / re-typed) |
| `DTOs/ThemeDtos.cs` | 8 | A fully + property scan (removed / re-typed) |
| `Controllers/AttendanceQrSettingsController.cs` | 7 | A fully; B not done |
| `Controllers/RiAdminCleanupController.cs` | 7 | A fully; B not done |
| `Controllers/RotaryOrgSyncController.cs` | 7 | A fully; B not done |
| `Controllers/TrfContributionsController.cs` | 7 | A + B fully |
| `Controllers/UpcomingEventsController.cs` | 7 | A + B fully |
| `Services/GoalGroupMessages.cs` | 7 | A fully; B not done |
| `Services/IClubDuesService.cs` | 7 | A fully; B not done |
| `Services/IClubService.cs` | 7 | A fully; B not done |
| `DTOs/AreaOfFocusDtos.cs` | 7 | A fully + property scan (removed / re-typed) |
| `DTOs/ClubBannerDtos.cs` | 7 | A fully + property scan (removed / re-typed) |
| `DTOs/WebsiteDataModuleDtos.cs` | 7 | A fully + property scan (removed / re-typed) |
| `Controllers/ClubAdvertisementController.cs` | 6 | A fully; B not done |
| `Controllers/ClubMemberHonoraryController.cs` | 6 | A fully; B not done |
| `Controllers/RotaryOrgProjectSyncLogController.cs` | 6 | A fully; B not done |
| `Controllers/WalletController.cs` | 6 | A fully; B not done |
| `Services/ClubWebsiteActivationService.cs` | 6 | A fully; B not done |
| `Services/IAuthService.cs` | 6 | A fully; B not done |
| `Services/IMembershipDuesService.cs` | 6 | A fully; B not done |
| `Services/KillSwitchHelper.cs` | 6 | A fully; B not done |
| `Services/MembershipDuesReconciliationBackgroundService.cs` | 6 | A fully; B not done |
| `Services/OcvReportWordBuilder.V2.cs` | 6 | A fully; B not done |
| `Services/PastPresidentService.cs` | 6 | A + B fully |
| `Services/RazorpaySettlementService.cs` | 6 | A fully; B not done |
| `Services/WalletPayLinkToken.cs` | 6 | A fully; B not done |
| `Services/WordKit.cs` | 6 | A fully; B not done |
| `DTOs/PublicWalletDtos.cs` | 6 | A fully + property scan (removed / re-typed) |
| `DTOs/ZoneDtos.cs` | 6 | A fully + property scan (removed / re-typed) |
| `Controllers/InternationalPresidentController.cs` | 5 | A fully; B not done |
| `Controllers/MobileVersionController.cs` | 5 | A fully; B sampled (query and branch lines only) |
| `Controllers/WeblinksController.cs` | 5 | A + B fully |
| `Services/AuditLogService.cs` | 5 | A fully; B not done |
| `Services/AvenueWordReport.cs` | 5 | A fully; B not done |
| `Services/ClubAdminAccessHelper.cs` | 5 | A fully; B not done |
| `Services/CommsLimits.cs` | 5 | A fully; B not done |
| `Services/IDistrictService.cs` | 5 | A fully; B not done |
| `DTOs/ClubContactDetailDtos.cs` | 5 | A fully + property scan (removed / re-typed) |
| `DTOs/ClubSocialLinkDtos.cs` | 5 | A fully + property scan (removed / re-typed) |
| `Controllers/ClubBannerController.cs` | 4 | A fully; B not done |
| `Controllers/ClubContactDetailController.cs` | 4 | A fully; B not done |
| `Controllers/ClubSocialLinkController.cs` | 4 | A fully; B not done |
| `Controllers/DocumentsController.cs` | 4 | A + B fully |
| `Controllers/LoginAnnouncementController.cs` | 4 | A fully; B not done |
| `Controllers/MassEmailMediaController.cs` | 4 | A fully; B not done |
| `Controllers/MobileNotificationsController.cs` | 4 | A fully; B sampled (query and branch lines only) |
| `Controllers/PublicClubDuesApprovalController.cs` | 4 | A fully; B not done |
| `Controllers/PublicOcvLiveDocumentsController.cs` | 4 | A fully; B not done |
| `Controllers/PublicWebsiteDirectoryController.cs` | 4 | A fully; B not done |
| `Controllers/ThemesController.cs` | 4 | A fully; B not done |
| `Controllers/WebSsoController.cs` | 4 | A fully; B not done |
| `Services/BodSubGroupAutoService.cs` | 4 | A fully; B not done |
| `Services/CashfreeGatewayProxy.cs` | 4 | A fully; B not done |
| `Services/ClubDuesAccessToken.cs` | 4 | A fully; B not done |
| `Services/ClubLeadershipEmailBackgroundService.cs` | 4 | A fully; B not done |
| `Services/ClubMenuService.cs` | 4 | A fully; B not done |
| `Services/ClubSiteCachePurger.cs` | 4 | A fully; B not done |
| `Services/DistrictCmrEmailSettingsService.cs` | 4 | A fully; B not done |
| `Services/DistrictRotaryRefreshJobRunner.cs` | 4 | A fully; B not done |
| `Services/IAttendanceService.cs` | 4 | A fully; B not done |
| `Services/IMobileAuthService.cs` | 4 | A fully; B not done |
| `Services/IZoneService.cs` | 4 | A fully; B not done |
| `Services/IisAppPoolRecycler.cs` | 4 | A fully; B not done |
| `Services/ReportExcelWriter.cs` | 4 | A fully; B not done |
| `Services/RotaryYearRolloverBackgroundService.cs` | 4 | A fully; B not done |
| `Services/WebsiteReachability.cs` | 4 | A fully; B not done |
| `Services/ZoomMeetingService.cs` | 4 | A fully; B not done |
| `DTOs/TrainingAppointmentDtos.cs` | 4 | A fully + property scan (removed / re-typed) |
| `DTOs/WalletReportDtos.cs` | 4 | A fully + property scan (removed / re-typed) |
| `Models/Club.cs` | 4 | A fully; B not done |
| `Controllers/AnnouncementsController.cs` | 3 | A + B fully |
| `Controllers/MobileFcmController.cs` | 3 | A fully; B sampled (query and branch lines only) |
| `Controllers/NewslettersController.cs` | 3 | A + B fully |
| `Controllers/PastPresidentsController.cs` | 3 | A + B fully |
| `Services/ClubServiceNotification.cs` | 3 | A fully; B not done |
| `Services/IThemeService.cs` | 3 | A fully; B not done |
| `DTOs/FundingDtos.cs` | 3 | A fully + property scan (removed / re-typed) |
| `DTOs/OcvGovDtos.cs` | 3 | A fully + property scan (removed / re-typed) |
| `DTOs/SubGroupDtos.cs` | 3 | A fully + property scan (removed / re-typed) |
| `Controllers/AreaOfFocusController.cs` | 2 | A fully; B not done |
| `Controllers/CountriesController.cs` | 2 | A fully; B not done |
| `Controllers/EventMastersController.cs` | 2 | A fully; B not done |
| `Controllers/MobileMembershipDuesController.cs` | 2 | A fully; B sampled (query and branch lines only) |
| `Controllers/PublicDuesApprovalController.cs` | 2 | A fully; B not done |
| `Controllers/RotaryYearsController.cs` | 2 | A fully; B not done |
| `Controllers/RouteMaintenanceController.cs` | 2 | A fully; B not done |
| `Controllers/TrainingAppointmentController.cs` | 2 | A fully; B not done |
| `Controllers/WebsiteBillingController.cs` | 2 | A fully; B not done |
| `Services/ClubAboutService.cs` | 2 | A fully; B not done |
| `Services/ClubContactDetailService.cs` | 2 | A fully; B not done |
| `Services/ClubRotaryOrgCredentialService.cs` | 2 | A fully; B not done |
| `Services/ClubSocialLinkService.cs` | 2 | A fully; B not done |
| `Services/ClubThemeService.cs` | 2 | A fully; B not done |
| `Services/CogDesignationHelper.cs` | 2 | A fully; B not done |
| `Services/CountryService.cs` | 2 | A fully; B not done |
| `Services/EmailVerifier.cs` | 2 | A fully; B not done |
| `Services/ExcelFigure.cs` | 2 | A fully; B not done |
| `Services/FundingService.cs` | 2 | A fully; B not done |
| `Services/GoalDirectMessagesEarlier.cs` | 2 | A fully; B not done |
| `Services/HierarchyScopeSql.cs` | 2 | A fully; B not done |
| `Services/IDistrictAdminDashboardService.cs` | 2 | A fully; B not done |
| `Services/IFoundationGoalsService.cs` | 2 | A fully; B not done |
| `Services/IMemberService.cs` | 2 | A fully; B not done |
| `Services/IUpcomingEventService.cs` | 2 | A fully; B not done |
| `Services/ProjectDateValidator.cs` | 2 | A fully; B not done |
| `Services/RotaryYearHelper.cs` | 2 | A fully; B not done |
| `Services/RotaryYearService.cs` | 2 | A fully; B not done |
| `Services/RouteMaintenanceService.cs` | 2 | A fully; B not done |
| `Services/TrfContributionService.cs` | 2 | A + B fully |
| `Services/WebsiteDataModuleService.cs` | 2 | A fully; B not done |
| `DTOs/GoalGroupMessageDtos.cs` | 2 | A fully + property scan (removed / re-typed) |
| `Services/IAgDashboardService.cs` | 1 | A fully; B not done |
| `Services/IClubAdminDashboardService.cs` | 1 | A fully; B not done |
| `Services/IGreetingService.cs` | 1 | A fully; B not done |
| `Services/IWalletService.cs` | 1 | A fully; B not done |
| `Services/IWebsiteBillingService.cs` | 1 | A fully; B not done |

RIZones-only files (70), all removed modules except R1 to R3: `BeneficiaryApprovalController.cs`, `CategoriesController.cs`, `ClubProfileReportController.cs`, `DirectoryDataCollectionController.cs`, `DistrictThemesController.cs`, `DonateAdminController.cs`, `GoalSecretaryController.cs`, `InteraktWebhookController.cs`, `PphCampsController.cs`, `ProjectApprovalController.cs`, `PublicDirectoryController.cs`, `PublicDonateController.cs`, `PublicPanVerifyController.cs`, `RccGoalsController.cs`, `RiDirectorController.cs`, `RotaryThirdPartyController.cs`, `ShrigodaPartnerController.cs`, `SubCategoriesController.cs`, `SystemSettingsController.cs`, `WhatsAppInfoController.cs`, `WhatsAppLogController.cs`, `ZonalDashboardController.cs`, `AdminProxyAuth.cs`, `BeneficiaryApprovalService.cs`, `CategoryService.cs`, `ClubMonthlyReportSummaryPdfBuilder.cs`, `DirectoryDataCollectionFields.cs`, `DistrictThemes.cs`, `DonateService.cs`, `GoalActingAs.cs`, `GoalLoginHelper.cs`, `GoalRoleYears.cs`, `GoalSecretary.cs`, `GoalSettingService.Rcc.cs`, `GoalSettingService.ZonalAwards.cs`, `IBeneficiaryApprovalService.cs`, `ICategoryService.cs`, `IInteraktService.cs`, `IPphCampService.cs`, `IProjectApprovalService.cs`, `IRiDirectorService.cs`, `ISmsService.cs`, `ISubCategoryService.cs`, `ISystemSettingService.cs`, `InteraktService.cs`, `OtpWhatsAppHelper.cs`, `PanVerifyService.cs`, `PphCampService.cs`, `ProjectApprovalService.cs`, `RiDirectorService.Modules.cs`, `RiDirectorService.Modules2.cs`, `RiDirectorService.cs`, `SmsService.cs`, `SubCategoryService.cs`, `SystemSettingService.cs`, `ThemeTestingPilot.cs`, `WhatsAppCommsTemplates.cs`, `WhatsAppLogWriter.cs`, `WhatsAppPilot.cs`, `WhatsAppScheduledSendBackgroundService.cs`, `WhatsAppTemplateText.cs`, `ZonalAwardsAutoCalculationBackgroundService.cs`, `ZonalAwardsAutoCalculationService.cs`, `BeneficiaryApprovalDtos.cs`, `CategoryDtos.cs`, `PphCampDtos.cs`, `RiDirectorDtos.cs`, `ShrigodaPartnerDtos.cs`, `SubCategoryDtos.cs`, `SystemSettingDtos.cs`.

## Not reached

- Whole files: `Services/DatabaseInitializer*.cs` (schema and stored procedures), `Services/RoleService.cs`, `Services/DistrictPerformanceReportService.cs`, `Controllers/GoalSettingController.cs`, `Controllers/MobileGoalSettingController.cs`, everything under `Services/Assistant/`, `Models/`, `Program.cs`, middleware, `Helpers/`.
- Direction B (lines ROW dropped) not done for: `DistrictModulesController`, `DistrictReportController`, `ClubReportController`, `ReportsController`, `GoalSettingService` and the GoalFlow files, `EmailScheduledSendBackgroundService`, `MobileNotificationFeedService`, the RotaryOrg sync files, and every file marked "A fully; B not done" above.
- Mobile controllers: only query and branch lines of direction B were read.
- DTOs: removed and re-typed properties were scanned by script for all 77 files; renamed properties show as removed and were checked by hand only for the ones listed. JSON casing and default values were not compared.
- Nothing was executed: every finding comes from reading code, none was reproduced in the app.

## Appendix A: endpoints with a year guard upstream and none in ROW (item 2)

- ClubMassEmailsController.cs: Put Update ref:66 [ClubYearlessAsync] row:76 NONE
- ClubMassEmailsController.cs: Delete Delete ref:83 [ClubYearlessAsync] row:91 NONE
- ClubMassEmailsController.cs: Post Send ref:100 [ClubYearlessAsync] row:106 NONE
- ClubMenuController.cs: Delete DeleteMenu ref:162 [ClubYearlessAsync] row:162 NONE
- ClubMenuController.cs: Post CreateSubMenu ref:220 [ClubYearlessAsync] row:217 NONE
- ClubMenuController.cs: Put UpdateSubMenu ref:233 [ClubYearlessAsync] row:227 NONE
- ClubsController.cs: Post AddMember ref:248 [ClubYearlessAsync] row:360 NONE
- ClubsController.cs: Put SetLogos ref:359 [ClubYearlessAsync] row:478 NONE
- ClubsController.cs: Post UploadClubLogo ref:375 [ClubYearlessAsync] row:491 NONE
- ClubsController.cs: Post UploadRotaryLogo ref:391 [ClubYearlessAsync] row:504 NONE
- DistrictModulesController.cs: Post UploadDistrictAnnouncementImage ref:320 [DistrictYearlessAsync] row:317 NONE
- DistrictModulesController.cs: Post UploadDistrictDocumentFile ref:485 [DistrictYearlessAsync] row:483 NONE
- DistrictModulesController.cs: Put UpdateDistrictWeblink ref:608 [DistrictYearlessAsync] row:591 NONE
- DistrictModulesController.cs: Put UpdateDistrictMassEmail ref:804 [DistrictYearlessAsync] row:806 NONE
- DistrictModulesController.cs: Delete DeleteDistrictMassEmail ref:821 [DistrictYearlessAsync] row:821 NONE
- DistrictModulesController.cs: Post SendDistrictMassEmail ref:838 [DistrictYearlessAsync] row:836 NONE
- DistrictModulesController.cs: Delete DeleteDistrictEventItem ref:1971 [DistrictYearAsync] row:1934 NONE
- DistrictModulesController.cs: Post UploadDistrictEventPhoto ref:1986 [DistrictYearlessAsync] row:1946 NONE
- DistrictModulesController.cs: Delete DeleteDistrictBanner ref:2347 [DistrictRecordYearByTableAsync] row:2303 NONE
- DistrictModulesController.cs: Post UploadDistrictBannerImage ref:2384 [DistrictYearlessAsync] row:2335 NONE
- DistrictModulesController.cs: Post CreateDistrictAdvertisement ref:2470 [DistrictYearAsync] row:2418 NONE
- DistrictModulesController.cs: Delete DeleteDistrictAdvertisement ref:2526 [DistrictRecordYearByTableAsync] row:2470 NONE
- DistrictModulesController.cs: Post UploadDistrictAdvertisementDocument ref:2544 [DistrictYearlessAsync] row:2483 NONE
- DistrictModulesController.cs: Post UploadDistrictAdvertisementImage ref:2563 [DistrictYearlessAsync] row:2499 NONE
- DistrictModulesController.cs: Put UpdateDistrictSocialLink ref:2665 [DistrictYearlessAsync] row:2598 NONE
- DistrictModulesController.cs: Delete DeleteDistrictSocialLink ref:2700 [DistrictYearlessAsync] row:2630 NONE
- DistrictModulesController.cs: Post UploadDistrictLogo ref:2756 [DistrictYearlessAsync] row:2683 NONE
- DistrictModulesController.cs: Post CreateDistrictMenu ref:2820 [DistrictYearlessAsync] row:2744 NONE
- DistrictModulesController.cs: Put UpdateDistrictMenu ref:2856 [DistrictYearlessAsync] row:2777 NONE
- DistrictModulesController.cs: Delete DeleteDistrictMenu ref:2910 [DistrictYearlessAsync] row:2828 NONE
- DistrictModulesController.cs: Post ReorderDistrictMenus ref:2939 [DistrictYearlessAsync] row:2854 NONE
- DistrictModulesController.cs: Post CreateDistrictSubMenu ref:2986 [DistrictYearlessAsync] row:2899 NONE
- DistrictModulesController.cs: Put UpdateDistrictSubMenu ref:3002 [DistrictYearlessAsync] row:2914 NONE
- DistrictModulesController.cs: Delete DeleteDistrictSubMenu ref:3022 [DistrictYearlessAsync] row:2933 NONE
- DistrictModulesController.cs: Post ReorderDistrictSubMenus ref:3039 [DistrictYearlessAsync] row:2948 NONE
- DistrictModulesController.cs: Put ReorderDistrictMenusBulk ref:3057 [DistrictYearlessAsync] row:2963 NONE
- DistrictModulesController.cs: Put ReorderDistrictSubMenusBulk ref:3077 [DistrictYearlessAsync] row:2981 NONE
- DistrictModulesController.cs: Delete DeleteDistrictContactDetail ref:3155 [DistrictRecordYearByTableAsync] row:3056 NONE
- DistrictModulesController.cs: Post CreateDistrictAbout ref:3204 [DistrictYearlessAsync] row:3142 NONE
- DistrictModulesController.cs: Put UpdateDistrictAbout ref:3220 [DistrictYearlessAsync] row:3155 NONE
- DistrictModulesController.cs: Delete DeleteDistrictAbout ref:3236 [DistrictYearlessAsync] row:3168 NONE
- DistrictModulesController.cs: Post UploadDistrictAboutImage ref:3249 [DistrictYearlessAsync] row:3178 NONE
- DistrictModulesController.cs: Post UploadDistrictMenuDocument ref:3271 [DistrictYearlessAsync] row:3197 NONE
- DistrictModulesController.cs: Post SaveCitationDescription ref:4710 [DistrictYearAsync] row:4231 NONE
- DistrictModulesController.cs: Post CreateCitationAutoQuestion ref:4824 [DistrictYearAsync] row:4331 NONE
- DistrictModulesController.cs: Post CreateCitationManualCriteria ref:4992 [DistrictYearAsync] row:4549 NONE
- EventPaymentLinksController.cs: Post CreatePaymentLink ref:86 [ClubYearlessAsync] row:122 NONE
- EventPaymentLinksController.cs: Post CreateFullPaymentLink ref:106 [ClubYearlessAsync] row:143 NONE
- MembershipDuesController.cs: Patch UpdateBasic ref:131 [MembershipDuesYearAsync] row:154 NONE
- MembershipDuesController.cs: Delete Delete ref:155 [MembershipDuesYearAsync] row:176 NONE
- MembershipDuesController.cs: Patch ToggleActive ref:173 [MembershipDuesYearAsync] row:196 NONE
- MembershipDuesController.cs: Post AllocateDefaultFees ref:201 [MembershipDuesYearAsync] row:223 NONE
- MembershipDuesController.cs: Put UpdateMemberFee ref:219 [MembershipDuesYearAsync] row:239 NONE
- MembershipDuesController.cs: Post RecordOfflinePayment ref:240 [MembershipDuesYearAsync] row:258 NONE
- MembershipDuesController.cs: Post ApproveRejectPayment ref:448 [MembershipDuesYearAsync] row:472 NONE
- MembershipDuesController.cs: Post SendReceipt ref:486 [MembershipDuesYearAsync] row:508 NONE
- MembershipDuesController.cs: Post SendReminderEmail ref:526 [MembershipDuesYearAsync] row:546 NONE
- MembershipDuesController.cs: Post BulkSendReminderEmail ref:550 [MembershipDuesYearAsync] row:556 NONE
- MembershipDuesController.cs: Post RefreshSettlements ref:576 [MembershipDuesYearAsync] row:568 NONE
- MembershipDuesController.cs: Post CreateGoogleSheet ref:639 [MembershipDuesYearAsync] row:642 NONE
- MembershipDuesController.cs: Delete DeleteGoogleSheet ref:661 [MembershipDuesYearAsync] row:662 NONE
- MobileClubAdminMembershipDuesController.cs: Post ApproveRejectPayment ref:176 [MembershipDuesYearAsync] row:207 NONE
- OcvGovController.cs: Put UpdateDocumentType ref:327 [ClubYearlessAsync] row:328 NONE
- OcvGovController.cs: Delete DeleteDocumentType ref:340 [ClubYearlessAsync] row:338 NONE
- TrfContributionsController.cs: Put UpdateFund ref:52 [ClubYearlessAsync] row:52 NONE
- TrfContributionsController.cs: Delete DeleteFund ref:65 [ClubYearlessAsync] row:62 NONE
- WeblinksController.cs: Put UpdateWeblink ref:106 [ClubYearlessAsync] row:106 NONE

## Appendix B: inactive club / district predicates missing in ROW (items 9, 9b)

RIZones file:line, method, upstream line. Sites inside removed modules (camps, moderators, zonal) can be ignored.

- `Controllers/AttendanceController.cs:28 [GetAll] if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club`
- `Controllers/AttendanceController.cs:36 [GetById] if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club`
- `Controllers/AttendanceController.cs:89 [GetYears] if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club`
- `Controllers/AttendanceController.cs:97 [GetClubMembers] if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId)) return StatusCode(403, new { message = "This club`
- `Controllers/ClubReportController.cs:892 [DataCollectionAllMembers] if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId))`
- `Controllers/ClubReportController.cs:917 [DataCollectionBod] if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId))`
- `Controllers/ClubReportController.cs:944 [DataCollectionDc] if (!await RotaryApi.Services.KillSwitchHelper.IsClubDrillReachableAsync(_connectionString, clubId))`
- `Controllers/DashboardResolverController.cs:315 [AddRoleBasedEntriesAsync] CASE WHEN {RotaryApi.Services.HierarchyScopeSql.ClubLive("c")} THEN 1 ELSE 0 END AS isLive,`
- `Controllers/DashboardResolverController.cs:364 [AddRoleBasedEntriesAsync] CASE WHEN {RotaryApi.Services.HierarchyScopeSql.ZoneLive("z")} THEN 1 ELSE 0 END AS isLive`
- `Controllers/DistrictModulesController.cs:3804 [GetClubModerators] INNER JOIN club_master c ON c.pk_club_id = dcm.fk_club_id AND c.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")}`
- `Controllers/DistrictModulesController.cs:7713 [DownloadZonalAwardsSampleExcel] WHERE d.isdeleted = 0 AND z.isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("d")}`
- `Controllers/DistrictModulesController.cs:7827 [GetZoneAwards] "SELECT pk_zone_id AS id, ZoneName FROM zone_master WHERE pk_zone_id = @Z AND isdeleted = 0 AND " + HierarchyScopeSql.ZoneLive("zone_master"),`
- `Controllers/DistrictModulesController.cs:7853 [GetZoneAwards] WHERE fk_zone_id = @Z AND isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("district_master")}`
- `Controllers/DistrictModulesController.cs:8133 [GetZonalAwardsYearlyReport] WHERE e.fk_year_id=@Y AND e.month=0 AND e.isdeleted=0 AND d.isdeleted=0 AND {HierarchyScopeSql.DistrictLive("d")}`
- `Controllers/DistrictModulesController.cs:8147 [GetZonalAwardsYearlyReport] WHERE e.fk_year_id=@Y AND e.month=0 AND e.isdeleted=0 AND {HierarchyScopeSql.DistrictIdLive("e.fk_district_id")}`
- `Controllers/DistrictModulesController.cs:8166 [GetZonalAwardsMonthlyReport] WHERE e.fk_district_id=@DId AND e.fk_year_id=@YId AND e.month>0 AND e.isdeleted=0 AND {HierarchyScopeSql.DistrictIdLive("e.fk_district_id")}`
- `Controllers/DistrictModulesController.cs:8189 [DownloadZonalAwardsYearlyExcel] WHERE e.fk_year_id=@Y AND e.month=0 AND e.isdeleted=0 AND d.isdeleted=0 AND {HierarchyScopeSql.DistrictLive("d")}`
- `Controllers/DistrictModulesController.cs:8304 [DownloadZonalAwardsMonthlyExcel] WHERE e.fk_year_id = @Y AND e.month > 0 AND e.received_points > 0 AND e.isdeleted = 0 AND d.isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("d")}`
- `Controllers/DistrictReportController.cs:74 [ResolveAgScopeClubIdsAsync] AND {HierarchyScopeSql.ClubLive("c")}",`
- `Controllers/DistrictReportController.cs:1308 [DataCollectionDc] AND {HierarchyScopeSql.ClubLive("c2")}`
- `Controllers/DistrictReportController.cs:1355 [DataCollectionDc] AND {HierarchyScopeSql.ClubIdLive("hcm.fk_club_id")}))`
- `Controllers/DistrictReportController.cs:1391 [GetOcvGovReport] $"SELECT c.pk_club_id FROM club_master c WHERE c.pk_club_id IN @Ids AND {HierarchyScopeSql.ClubLive("c")}",`
- `Controllers/GlobalMemberSearchController.cs:223 [Search] WHERE cmod.fk_member_id IN @Ids AND cmod.isdeleted = 0 AND {HierarchyScopeSql.ClubLive("c")}`
- `Controllers/GlobalMemberSearchController.cs:270 [Search] WHERE dsl.fk_member_id IN @Ids AND {HierarchyScopeSql.DistrictLive("d")}`
- `Controllers/ReportsController.cs:96 [ZoneCoordinators] WHERE mr.fk_role_id = 4 AND mr.IsActive = 1 AND mr.isdeleted = 0 AND " + HierarchyScopeSql.ZoneLive("z") + @"`
- `Controllers/ReportsController.cs:429 [ClubProjectCount] AND z.ZoneName IN @IndiaZones AND " + HierarchyScopeSql.ClubLive("c");`
- `Controllers/ReportsController.cs:897 [PphCamps] WHERE pc.isdeleted = 0 AND " + HierarchyScopeSql.ClubLive("c");`
- `Controllers/ReportsController.cs:1037 [Moderators] WHERE mo.isdeleted = 0 AND " + HierarchyScopeSql.ClubLive("c");`
- `Controllers/ReportsController.cs:1148 [ZonalAwards] WHERE e.isdeleted = 0 AND " + HierarchyScopeSql.DistrictLive("d");`
- `Services/DailyStatsReportService.cs:254 [BuildReportAsync] AND COALESCE(c2.IsActive,1) = 1) AS MemberCount`
- `Services/DailyStatsReportService.cs:257 [BuildReportAsync] LEFT JOIN club_master c ON c.fk_district_id = d.pk_district_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DailyStatsReportService.cs:277 [BuildReportAsync] AND {HierarchyScopeSql.ClubLive("c")}`
- `Services/DistrictService.cs:89 [GetAllAsync] (SELECT COUNT(*) FROM club_master c WHERE c.fk_district_id = d.pk_district_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubTy`
- `Services/DistrictService.cs:92 [GetAllAsync] JOIN club_master c2 ON c2.pk_club_id = cm.fk_club_id AND c2.isdeleted = 0 AND COALESCE(c2.IsActive,1) = 1`
- `Services/DistrictService.cs:141 [GetByIdAsync] (SELECT COUNT(*) FROM club_master c WHERE c.fk_district_id = d.pk_district_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubTy`
- `Services/DistrictService.cs:144 [GetByIdAsync] JOIN club_master c2 ON c2.pk_club_id = cm.fk_club_id AND c2.isdeleted = 0 AND COALESCE(c2.IsActive,1) = 1`
- `Services/EmailScheduledSendBackgroundService.cs:475 [ResolveRiRecipientsAsync] AND " + HierarchyScopeSql.ClubIdLive("hcm2.fk_club_id") + @"))",`
- `Services/MemberScopesHelper.cs:338 [BuildScopesAsync] WHERE fk_zone_id = @Z AND isdeleted = 0 AND {HierarchyScopeSql.DistrictLive("district_master")}", new { Z = role.ZoneId.Value });`
- `Services/MemberScopesHelper.cs:374 [BuildScopesAsync] AND {HierarchyScopeSql.ClubLive("c")}`
- `Services/RoleService.cs:1062 [GetRIDirectorProfileAsync] AND {HierarchyScopeSql.DistrictLive("d")}`
- `Services/ZoneService.cs:44 [GetAllAsync] (SELECT COUNT(*) FROM district_master d WHERE d.fk_zone_id = z.pk_zone_id AND d.isdeleted = 0 AND COALESCE(d.IsActive,1) = 1) AS TotalDistricts,`
- `Services/ZoneService.cs:46 [GetAllAsync] JOIN district_master d2 ON d2.pk_district_id = c.fk_district_id AND d2.isdeleted = 0 AND COALESCE(d2.IsActive,1) = 1`
- `Services/ZoneService.cs:47 [GetAllAsync] WHERE d2.fk_zone_id = z.pk_zone_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/ZoneService.cs:51 [GetAllAsync] JOIN club_master c2 ON c2.pk_club_id = cm.fk_club_id AND c2.isdeleted = 0 AND COALESCE(c2.IsActive,1) = 1`
- `Services/ZoneService.cs:52 [GetAllAsync] JOIN district_master d3 ON d3.pk_district_id = c2.fk_district_id AND d3.isdeleted = 0 AND COALESCE(d3.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:168 [BuildIdentityAsync] WHERE fk_district_id = @DistrictId AND isdeleted = 0 AND COALESCE(IsActive,1) = 1 AND COALESCE(ClubType,'') <> 'Rotaract Club'",`
- `Services/DistrictAdminDashboardService.cs:186 [GetDistrictClubIdsAsync] WHERE fk_district_id = @DistrictId AND isdeleted = 0 AND COALESCE(IsActive,1) = 1 AND COALESCE(ClubType,'') <> 'Rotaract Club'",`
- `Services/DistrictAdminDashboardService.cs:216 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:228 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:234 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:242 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = a.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:257 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = p.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:272 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:289 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = a.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:294 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = n.fk_club_id AND COALESCE(c.isdeleted, 0) = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:299 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = e.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:310 [GetOverviewAsync] WHERE c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubType,'') <> 'Rotaract Club'",`
- `Services/DistrictAdminDashboardService.cs:316 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:358 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:372 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:379 [GetOverviewAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:419 [GetOverviewAsync] AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:490 [ComputeDistrictAvgAttendanceAsync] JOIN club_master c ON c.pk_club_id = a.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:523 [GetMembershipAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:538 [GetMembershipAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:544 [GetMembershipAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:555 [GetMembershipAsync] WHERE c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubType,'') <> 'Rotaract Club'`
- `Services/DistrictAdminDashboardService.cs:569 [GetMembershipAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:595 [GetMembershipAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:649 [GetFoundationAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:677 [GetFoundationAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:684 [GetFoundationAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:882 [GetEGovernanceAsync] WHERE c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubType,'') <> 'Rotaract Club'`
- `Services/DistrictAdminDashboardService.cs:914 [GetEGovernanceAsync] JOIN club_master c ON c.pk_club_id = r.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND c.fk_district_id = @DistrictId`
- `Services/DistrictAdminDashboardService.cs:1002 [GetMembershipDirectoryAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1046 [GetMembershipDirectoryAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1130 [GetRotaryNetworkAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1157 [GetRotaryNetworkAsync] JOIN club_master c ON c.ClubRotaryId = CAST(t.fk_rotary_club_id AS CHAR) AND c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActiv`
- `Services/DistrictAdminDashboardService.cs:1188 [GetRotaryNetworkAsync] JOIN club_master c ON c.pk_club_id = pm.fk_club_id AND c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1379 [GetEGovernancePerClubGridAsync] JOIN club_master c ON c.pk_club_id = t.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1496 [BuildServiceProjectsPanelAsync] JOIN club_master c ON c.pk_club_id = p.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1667 [BuildCitationPanelAsync] JOIN club_master c ON c.pk_club_id = e.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1712 [BuildCitationPanelAsync] JOIN club_master c ON c.pk_club_id = e.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1821 [BuildMembershipTabCountsAsync] JOIN club_master c ON c.pk_club_id = b.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1827 [BuildMembershipTabCountsAsync] JOIN club_master c ON c.pk_club_id = b.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1832 [BuildMembershipTabCountsAsync] SELECT COUNT(*) FROM club_master WHERE fk_district_id = @DistrictId AND isdeleted = 0 AND COALESCE(IsActive,1) = 1 AND COALESCE(ClubType,'') <> 'Rotar`
- `Services/DistrictAdminDashboardService.cs:1935 [BuildDistrictProjectTargetsAsync] JOIN club_master c ON c.pk_club_id = p.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:1997 [GetDistrictEventsAsync] JOIN club_master c ON c.pk_club_id = e.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:2030 [GetProjectCompletionFrequencyAsync] JOIN club_master c ON c.pk_club_id = p.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:2063 [GetAllDistrictProjectsAsync] JOIN club_master c ON c.pk_club_id = p.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:2109 [GetGreetingsAsync] JOIN club_master c ON c.pk_club_id = cm.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:2226 [BuildCmrMonthBreakdownAsync] JOIN club_master c ON c.pk_club_id = r.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:2259 [BuildCmrPerClubGridAsync] WHERE fk_district_id = @DistrictId AND isdeleted = 0 AND COALESCE(IsActive,1) = 1 AND COALESCE(ClubType,'') <> 'Rotaract Club'`
- `Services/DistrictAdminDashboardService.cs:2268 [BuildCmrPerClubGridAsync] JOIN club_master c ON c.pk_club_id = r.fk_club_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1`
- `Services/DistrictAdminDashboardService.cs:2323 [BuildPpsCampPerClubAsync] WHERE c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubType,'') <> 'Rotaract Club'`
- `Services/DistrictAdminDashboardService.cs:2354 [BuildCitationPerClubAsync] WHERE c.fk_district_id = @DistrictId AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1 AND COALESCE(c.ClubType,'') <> 'Rotaract Club'`

## Second pass

Started 2026-12-11 after the first report. Same method and classes. Findings are numbered from 19; the table is under "Second pass findings" below.

| # | Severity | Area | RIZones file:line | ROW file:line | What differs | User-visible effect | Class | Fix |
|---|---|---|---|---|---|---|---|---|

Progress notes (second pass):

- Direction B read, no new finding: `Controllers/DistrictModulesController.cs` second half (dropped lines are moderators, camps, zonal awards, citation categories; the "points cannot be negative" check at RIZones `:6186-6189` is replaced by server-side scoring, DEEP-MNY-CIT-43), `DistrictReportController`, `ClubReportController`, `ReportsController` (data collection, camps, moderators, RI Director credits, categories report), `RotaryOrgManualSyncController` (member add logic moved to `RiMemberImport`), `EmailScheduledSendBackgroundService` (RI recipients gone; credits deducted before sending and refunded for failures, same family as item 7), `MobileNotificationFeedService` (RI arms gone), `GoalFlowController`, `GoalFlowExcel`, `GoalSettingController`, `MobileGoalSettingController`, `GoalSettingService` (goal roles, threads, scoped views, designations), `RoleService` (zone coordinator, RI Director, goal roles), `DistrictPerformanceReportService` (all-districts KPI report and Rotaract block for RI Directors), `EmailService`, and the 140 smaller files.
- Goal report downloads `goal-setting/report/district|club/{id}`: no page of the RIZones admin calls them, so their absence in ROW changes nothing.

### Second pass findings

Worker paths: RIZones = `reference/RotaryIndia_Admin_API_Claude/<worker>`, ROW = `row/workers/<worker>`.

| # | Severity | Area | RIZones file:line | ROW file:line | What differs | User-visible effect | Class | Fix |
|---|---|---|---|---|---|---|---|---|
| 19 | Medium | Rotary.org member sync, "members synced as on" date (Goal Setting Rotary page) | `RotaryOrgSyncWorker/Services/ClubMemberSweepWorker.cs:1181` (`SaveClubSyncStatusAsync`), calls at `:283`, `:364`, `:1547`, fields `:52-53` (upstream `0e84e724`, 3 Nov) | `RotaryOrgSyncWorker/Services/ClubMemberSweepWorker.cs`: the method and its three calls do not exist. Reader: `row/api/Controllers/GoalSettingRotaryController.cs:262-270`; table created in `row/api/Services/DatabaseInitializer.cs` | RIZones writes `rotary_org_club_member_sync_status` (last good and last failed sync per club) after the daily delta, the reconcile and the sweep. ROW's worker never writes it, while ROW's API reads it. | The per-club and per-district "members synced as on" date is empty or falls back to the run date, so it does not show when a club's members were really last synced; a club whose sync fails looks the same as one that succeeded. | UNINTENDED | Port `SaveClubSyncStatusAsync`, `_confirmAllSynced`, `_confirmRids` and the three calls. Side note for the owner: the reader adds 330 minutes (India time) at `:263`, `:267`, `:274`, which is against ROW's "never IST" ruling. |
| 20 | Low | Rotary.org member sync, home address | `RotaryOrgSyncWorker/Services/ClubMemberSweepWorker.cs:2436` (Home maps to `Residence`), `:2457-2462` (Residence and Residential count as one home row, upstream `90eb039c`, 2 Nov) | `RotaryOrgSyncWorker/Services/ClubMemberSweepWorker.cs:2362` (Home maps to `Residential`), `:2385` (`AddressType = @T` only) | ROW's worker looks only for a `Residential` row. The admin member form saves the home address as `Residence` (`row/admin/src/app/members/edit-v2/[id]/page.tsx:105`), and the API reads both spellings. | A member whose home address was typed in the admin gets a second home address row from the next Rotary.org sync instead of the existing one being updated. | UNINTENDED | Port the two upstream lines (the mapping and the `IN ('Residence','Residential')` match). |

Workers read: `RotaryOrgSyncWorker` (all 21 shared files), `RccGoalsFetcher`, `RotaryOrgReportsFetcher`, `AwardsAutoCalcWorker`, `GreetingsWorker`, `AssistantIndexWorker`. Other worker differences are INTENDED: country scope instead of the India / Sri Lanka / Nepal lists, club time zone from the district instead of `Asia/Kolkata`, exempt districts from `Brand`, postal code 20 characters, greetings per district time zone with translated text and communication templates and no WhatsApp or greeting image, zonal awards calculator removed, PPH camp and category counts removed from the citation calculator, one weekly Rotary.org sync report instead of one per Indian zone (ROW-CHANGES :813), UTC times in report mails, club admin limit in BOD sync.

Schema and stored procedures (`Services/DatabaseInitializer*.cs`): 249 procedures in RIZones, 220 in ROW. The 29 missing are beneficiary approval, categories, sub-categories, system settings, zonal and `sp_role_*` credentials (removed modules). 27 shared procedures differ in body: WhatsApp columns, `ZonalCoordinator` role, RI scope paths, pin code length, category columns; ROW's greeting procedure adds `IsGreetingSendEmail`. No UNINTENDED difference. Tables RIZones creates and ROW does not: `donate_*`, `pan_verify_log`, `district_theme_master`, `district_website_theme`, `goal_rd_secretaries`, `goal_rd_secretary_audit`, `goal_role_assignment_years`, `assistant_bot_access`, two backup tables (all removed modules). Columns: only the greeting image columns and `theme_master.is_testing` (R4) are absent.

`Program.cs`: RIZones-only lines are the removed services, the two CORS policies for RIZones domains, the approval-status backfill and the Campmaster folder. Hosted services missing in ROW: WhatsApp scheduled send and zonal awards only. No finding.

### UNSURE verdicts (second pass)

| Item | Verdict | Evidence |
|---|---|---|
| 14 Settings > Reports | Project Count: no longer a gap. `GET admin/reports/club-project-count` is in ROW's working copy (`row/api/Controllers/ReportsController.cs:337`, uncommitted, every zone instead of India zones) with its card at `row/admin/src/app/settings/reports/page.tsx:338`. Server-built Excel (`POST admin/reports/excel`, RIZones `ReportsController.cs:1521-1570`): still absent, no record anywhere of leaving it out. Stays UNSURE, low. | grep of ROW-CHANGES, PENDING-WORK, STATUS, TRACKER, docs/plans; `git log -S` finds no commit. |
| R1 RccGoalsController | INTENDED by design, not by a written ruling. ROW has both pages (`row/admin/src/app/district-admin-dashboard/rcc-goals/page.tsx`, `club-admin-dashboard/rcc-goals/page.tsx`) and the menu entry, built on the Goal Setting endpoints plus `lib/rccGoals.ts` (file header line 4; ROW-CHANGES :399, :438). No text says the RIZones controller was rejected. Whether the page behaves the same (who may set district goals, lock) is a frontend comparison, not done here. | RIZones callers: only the two `rcc-goals/page.tsx` pages. |
| R2 CMR summary PDF | INTENDED. ROW-CHANGES :241: "Skipped: ... CMR summary PDF guard (ROW has no such endpoint)". ROW builds the PDF in the browser and sends it on upload, the same as RIZones' v3 preview (`reportPdfBase64` at ROW `club-monthly-report/v3/[yearId]/[month]/preview/page.tsx:232`). | ROW-CHANGES :241 |
| R3 public payer reports | INTENDED. Removed on purpose by commit `91fbb4924` (5 Nov, "lock down public dues, event and report endpoints: reports now need sign-in and a manager check"). They now live at `row/api/Controllers/MembershipDuesController.cs:624`, `ClubDuesController.cs:392`, `EventPaymentLinksController.cs:361`. | git show 91fbb4924 |

### Still not reached (after second pass)

- Direction B is set-based: a base line that occurs more than once in a file can hide one dropped copy.
- Columns or tables created outside `CREATE TABLE`, `ALTER TABLE ... ADD` and `AddColumnIfNotExists` (none seen, not proven).
- Worker `.sql` and config files, HTML mail bodies and log text (filtered out as noise); `AssistantIndexWorker` only skimmed (3 to 7 changed lines per file, all connection or naming).
- Frontend behaviour of the RCC goal pages (R1) and anything in the mobile app.
- Nothing was run: all findings are from reading code.
