# Port-A: RIZones behaviour restored in ROW API (11 Dec)

Source: `qa/fix/rizones-compare-api.md`. Every finding was checked in both codebases before any edit. Nothing committed, nothing deployed, reference not touched. Local proof on my own API (port 5094) against `row_prod_copy` (127.0.0.1:3317), stopped after.

| Finding | Verified | Files | Test (`row/api.Tests/RizonesPortATests.cs`) | Proof | State |
|---|---|---|---|---|---|
| 10 Board of Directors: President / Secretary / Executive Secretary becomes Club Admin | yes: RIZones calls the helper after create (`:122`) and update (`:150`); ROW never called it (no call in git history either). Helper body was identical | Controllers/BoardOfDirectorsController.cs | Board_save_makes_the_office_holder_club_admin, Board_save_stays_when_the_club_admin_limit_refuses_the_grant | POST `clubs/341/board-of-directors` (member 1090, Executive Secretary, 2027-28): no admin row before -> 200 and an active Admin row after. Club 1 (already 3 admins): 200, board row saved, `adminNote` carries the limit message, no admin row. Rows I made were deleted | fixed |
| 1 Member list shows hidden members | yes (`:338` had `scopeSql` only, count at `:284` had the filter). While I was reading, the line changed on disk to `scopeSql + hiddenMemberFilter`: another fixer made the same edit | Services/MemberService.cs (not my edit) | Member_list_page_and_count_both_hide_members_of_inactive_clubs | Not replayed: the copy has no member whose only active clubs are inactive, so there is nothing to see before or after | already fixed |
| 8 District Dues receipt says "Receipt sent." when nothing was sent | yes | Services/ClubDuesService.cs, Services/IClubDuesService.cs, Controllers/ClubDuesController.cs | District_dues_receipt_reports_when_nothing_was_sent | Payment 1 (paid from the public link, no payer): before the fix the code returned early and still answered 200 "Receipt sent."; now 200 and `IsReceiptSent` 0 -> 1 (club officers used). Same payment pointed at a club with no officers: 400 "Receipt not sent: no email found for the payer or the club President / Secretary / Treasurer.", flag stays 0. Row restored | fixed |
| 3 Terminated members of an inactive club | yes | Controllers/ClubsController.cs | Terminated_members_of_an_inactive_club_are_refused | source test only | fixed |
| 11 Email log `email_type` filter per scope | yes. Type names match ROW's `EmailLogPanel.tsx` lists | Controllers/EmailLogController.cs | Club_and_district_email_logs_list_only_their_wallet_types | source test only | fixed |
| 13 Hidden club / district checks | yes | Services/ModuleService.cs (4 calls), Controllers/GlobalMemberSearchController.cs | Module_dashboard_of_a_hidden_club_or_district_is_not_found, Global_member_search_drops_roles_held_in_hidden_scopes | source test only | fixed |
| 12 FoundationGoalsService `EnsureYearRightsAsync` | yes (0 calls in ROW, 2 in RIZones). Both controllers already turn the exception into 403 | Services/FoundationGoalsService.cs | Foundation_goal_writes_check_year_rights | source test only (rule ships OFF) | fixed |
| 2 Year-rights guard calls (my 9 controllers) | yes for 28 endpoints; claim wrong for 3 (below) | Controllers/ClubMassEmailsController.cs (3), ClubMenuController.cs (3), ClubsController.cs (4), MembershipDuesController.cs (13), MobileClubAdminMembershipDuesController.cs (1), OcvGovController.cs (2), TrfContributionsController.cs (2) | Year_rights_guard_is_on_the_writes_rizones_guards (all 31 endpoints) | source test only (rule ships OFF) | fixed |
| 2 EventPaymentLinks CreatePaymentLink, CreateFullPaymentLink | claim wrong: ROW guards both through `CreateYearGuardAsync` (club or district yearless), which covers RIZones' call | none | same test | - | no change |
| 2 Weblinks UpdateWeblink | claim wrong by now: the guard is already there in the working copy | none | same test | - | already fixed |
| 15 Club leadership save creates no login row | on purpose: commit `e00c80d56` (2 Nov) removed it. The password made on save was never sent, and "Make admin / Resend" then mailed no password, locking the officer out. Make admin / Resend now creates and mails it | none | - | - | left as is |

## Notes

- Finding 2 and the DCG-16 rule: every restored guard checks either the current year (`ClubYearlessAsync`, year-less pages) or the record's own stored year (`MembershipDuesYearAsync` reads the dues row). None reads a year from the request, so a request without a year cannot be refused for that.
- Finding 2, membership dues: the guard sits first in the action, as in RIZones and as the already guarded actions in the same controller; ROW's own ownership check (`WriteDeniedAsync`) still runs after it.
- Finding 10, one ROW-only addition: ROW has a club admin limit that RIZones does not. With the plain RIZones call, a club at its limit got an error reply while the board row was already saved (seen in the first replay). The limit refusal is now caught: the board save answers 200 and `adminNote` holds the limit message. The admin screen does not show `adminNote` yet.
- Finding 8: who may press "Send receipt" stays Super Admin only in ROW (RIZones: Super Admin or Admin). Not changed.
- Finding 13: as in RIZones, the four module dashboards answer "not found" for a hidden club / district for every caller, Super Admin included.

## Checks

`dotnet test row/api.Tests --artifacts-path C:/rowfix/portA`
`Passed!  - Failed:     0, Passed:  1611, Skipped:     4, Total:  1615, Duration: 4 s - RotaryApi.Tests.dll (net10.0)`

## Owner decisions

- Board of Directors at the club admin limit: keep the board row and skip the admin role with a note (done now), or refuse the whole save.
- District Dues "Send receipt" for district admins (RIZones allows it, ROW does not).

## Unsure / not done

- Findings 3, 11, 13, 12 and 2 were not replayed over HTTP (they need an inactive club, mail rows of the listed types, or the year rule switched on).
- The board-create replays may have left sub-group or district auto-group rows for members 2214 and 1090 on the local copy; the board rows and the admin role row were removed.
- `adminNote` is not shown by the admin UI (no UI change made).
