# Scope audit: authenticated GET actions outside `api/clubs/{id}` and `api/districts/{id}`

Date: 2026-12-10. Local test bed only (row_prod_copy). Before = API on 127.0.0.1:5066, after = this working tree on 127.0.0.1:5067.

Owner rule: a club admin sees the data of their own club, a district admin their own district(s) and the clubs in them, a member only the members of their own club. Super Admin sees everything.

## How to read the table

- Class 1: already scoped to the caller. Class 2: Super Admin only (or refused to both admin roles). Class 3: reference data. Class 4: leaks tenant data ("4 fixed" = fixed in this change, "4 open" = left for the owner).
- "1?" = not exercised by the probe (the action needs a real id or parameter and answered 400 / 404). These rows are a heuristic from the code flags, NOT read by hand. Treat them as unverified.
- The class of every row other than "4 fixed" / "4 open" comes from a black-box probe (club admin and district admin tokens, plain call and a call with another district's clubId / districtId) and was not read line by line. Columns CA / DA show HTTP status and row count.
- Counts per class: {"2": 266, "4 fixed": 12, "1": 137, "1?": 95, "3": 20, "4 open": 7}
- Anonymous GET actions (121) were not changed: owner decision.

## Before / after row counts (SA = Super Admin, DA = District Admin 5656, CA = ROW Test Club admin, MEM = plain member of club 31753, token minted for the local instance)

| Read | Role | Before (5066) | After (5067) |
|---|---|---|---|
| Member list `/api/Members?page=1&pageSize=10` | SA | 200 total 2089 | 200 total 2089 |
| Member list `/api/Members?page=1&pageSize=10` | DA | 200 total 31 | 200 total 31 |
| Member list `/api/Members?page=1&pageSize=10` | CA | 200 total 30 | 200 total 30 |
| Member list `/api/Members?page=1&pageSize=10` | MEM | n/a | 200 total 7 |
| Club list `/api/Clubs?page=1&pageSize=10` | SA | 200 total 31755 | 200 total 31755 |
| Club list `/api/Clubs?page=1&pageSize=10` | DA | 200 total 31755 | 200 total 4 |
| Club list `/api/Clubs?page=1&pageSize=10` | CA | 200 total 31755 | 200 total 4 |
| Club list `/api/Clubs?page=1&pageSize=10` | MEM | n/a | 200 total 4 |
| Club list, other district `/api/Clubs?page=1&pageSize=10&districtId=2` | SA | 200 total 140 | 200 total 140 |
| Club list, other district `/api/Clubs?page=1&pageSize=10&districtId=2` | DA | 200 total 140 | 200 total 0 |
| Club list, other district `/api/Clubs?page=1&pageSize=10&districtId=2` | CA | 200 total 140 | 200 total 0 |
| Club list, other district `/api/Clubs?page=1&pageSize=10&districtId=2` | MEM | n/a | 200 total 0 |
| District list `/api/Districts?page=1&pageSize=10` | SA | 200 total 483 | 200 total 483 |
| District list `/api/Districts?page=1&pageSize=10` | DA | 200 total 483 | 200 total 2 |
| District list `/api/Districts?page=1&pageSize=10` | CA | 200 total 483 | 200 total 1 |
| District list `/api/Districts?page=1&pageSize=10` | MEM | n/a | 200 total 1 |
| Zone list `/api/Zones?page=1&pageSize=10` | SA | 200 total 2 | 200 total 2 |
| Zone list `/api/Zones?page=1&pageSize=10` | DA | 200 total 2 | 200 total 2 |
| Zone list `/api/Zones?page=1&pageSize=10` | CA | 200 total 2 | 200 total 1 |
| Zone list `/api/Zones?page=1&pageSize=10` | MEM | n/a | 200 total 1 |
| Zone 1 `/api/Zones/1` | SA | 200 | 200 |
| Zone 1 `/api/Zones/1` | DA | 200 | 200 |
| Zone 1 `/api/Zones/1` | CA | 200 | 200 |
| Zone 1 `/api/Zones/1` | MEM | n/a | 200 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | SA | 200 total 7 | 200 total 7 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | DA | 200 total 7 | 200 total 7 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | CA | 200 total 7 | 200 total 7 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | MEM | n/a | 200 total 7 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | SA | 200 total 27 | 200 total 27 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | DA | 200 total 27 | 200 total 27 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | CA | 200 total 27 | 200 total 27 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | MEM | n/a | 403 |
| Sister club 1 board `/api/clubs/1/board-of-directors` | SA | 200 rows 0 | 200 rows 0 |
| Sister club 1 board `/api/clubs/1/board-of-directors` | DA | 200 rows 0 | 200 rows 0 |
| Sister club 1 board `/api/clubs/1/board-of-directors` | CA | 200 rows 0 | 200 rows 0 |
| Sister club 1 board `/api/clubs/1/board-of-directors` | MEM | n/a | 200 rows 0 |
| Other-district club 2 members `/api/clubs/2/members?page=1&pageSize=10` | SA | 200 total 0 | 200 total 0 |
| Other-district club 2 members `/api/clubs/2/members?page=1&pageSize=10` | DA | 403 | 403 |
| Other-district club 2 members `/api/clubs/2/members?page=1&pageSize=10` | CA | 403 | 403 |
| Other-district club 2 members `/api/clubs/2/members?page=1&pageSize=10` | MEM | n/a | 403 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | SA | 200 total 31 | 200 total 31 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | DA | 200 total 31 | 200 total 31 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | CA | 200 total 31 | 403 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | MEM | n/a | 403 |
| District 2 members `/api/districts/2/members?page=1&pageSize=10` | SA | 200 total 31 | 200 total 31 |
| District 2 members `/api/districts/2/members?page=1&pageSize=10` | DA | 403 | 403 |
| District 2 members `/api/districts/2/members?page=1&pageSize=10` | CA | 403 | 403 |
| District 2 members `/api/districts/2/members?page=1&pageSize=10` | MEM | n/a | 403 |
| Find Rotarian search `/api/mobile/find-rotarian?page=1&pageSize=10` | SA | 200 total 0 | 200 total 0 |
| Find Rotarian search `/api/mobile/find-rotarian?page=1&pageSize=10` | DA | 200 total 0 | 200 total 0 |
| Find Rotarian search `/api/mobile/find-rotarian?page=1&pageSize=10` | CA | 200 total 0 | 200 total 0 |
| Find Rotarian search `/api/mobile/find-rotarian?page=1&pageSize=10` | MEM | n/a | 200 total 0 |
| Club finder: own club members `/api/mobile/club-finder/31753/members?page=1&pageSize=10` | SA | 200 total 7 | 200 total 7 |
| Club finder: own club members `/api/mobile/club-finder/31753/members?page=1&pageSize=10` | DA | 200 total 7 | 200 total 7 |
| Club finder: own club members `/api/mobile/club-finder/31753/members?page=1&pageSize=10` | CA | 200 total 7 | 200 total 7 |
| Club finder: own club members `/api/mobile/club-finder/31753/members?page=1&pageSize=10` | MEM | n/a | 200 total 7 |
| Club finder: club 2 members `/api/mobile/club-finder/2/members?page=1&pageSize=10` | SA | 200 total 0 | 200 total 0 |
| Club finder: club 2 members `/api/mobile/club-finder/2/members?page=1&pageSize=10` | DA | 200 total 0 | 403 |
| Club finder: club 2 members `/api/mobile/club-finder/2/members?page=1&pageSize=10` | CA | 200 total 0 | 403 |
| Club finder: club 2 members `/api/mobile/club-finder/2/members?page=1&pageSize=10` | MEM | n/a | 403 |
| Subscription own club `/api/subscriptions/club/31753` | SA | 200 | 200 |
| Subscription own club `/api/subscriptions/club/31753` | DA | 200 | 200 |
| Subscription own club `/api/subscriptions/club/31753` | CA | 200 | 200 |
| Subscription own club `/api/subscriptions/club/31753` | MEM | n/a | 200 |
| Subscription club 2 `/api/subscriptions/club/2` | SA | 200 | 200 |
| Subscription club 2 `/api/subscriptions/club/2` | DA | 200 | 403 |
| Subscription club 2 `/api/subscriptions/club/2` | CA | 200 | 403 |
| Subscription club 2 `/api/subscriptions/club/2` | MEM | n/a | 403 |
| Subscription district 2 `/api/subscriptions/district/2` | SA | 200 | 200 |
| Subscription district 2 `/api/subscriptions/district/2` | DA | 200 | 403 |
| Subscription district 2 `/api/subscriptions/district/2` | CA | 200 | 403 |
| Subscription district 2 `/api/subscriptions/district/2` | MEM | n/a | 403 |
| Tenant state district 2 `/api/tenants/2/state` | SA | 200 | 200 |
| Tenant state district 2 `/api/tenants/2/state` | DA | 200 | 403 |
| Tenant state district 2 `/api/tenants/2/state` | CA | 200 | 403 |
| Tenant state district 2 `/api/tenants/2/state` | MEM | n/a | 403 |
| Find Rotarian name=a `/api/mobile/find-rotarian?name=a&page=1&pageSize=10` | SA | 200 total 2045 | 200 total 2045 |
| Find Rotarian name=a `/api/mobile/find-rotarian?name=a&page=1&pageSize=10` | DA | 200 total 2045 | 200 total 28 |
| Find Rotarian name=a `/api/mobile/find-rotarian?name=a&page=1&pageSize=10` | CA | 200 total 2045 | 200 total 24 |
| Find Rotarian name=a `/api/mobile/find-rotarian?name=a&page=1&pageSize=10` | MEM | n/a | 200 total 5 |
| Find Rotarian detail, club-1 member 1 `/api/mobile/find-rotarian/1` | SA | 200 | 200 |
| Find Rotarian detail, club-1 member 1 `/api/mobile/find-rotarian/1` | DA | 200 | 200 |
| Find Rotarian detail, club-1 member 1 `/api/mobile/find-rotarian/1` | CA | 200 | 200 |
| Find Rotarian detail, club-1 member 1 `/api/mobile/find-rotarian/1` | MEM | n/a | 403 |
| Find Rotarian detail, other-district member 2 `/api/mobile/find-rotarian/2` | SA | 200 | 200 |
| Find Rotarian detail, other-district member 2 `/api/mobile/find-rotarian/2` | DA | 200 | 403 |
| Find Rotarian detail, other-district member 2 `/api/mobile/find-rotarian/2` | CA | 200 | 403 |
| Find Rotarian detail, other-district member 2 `/api/mobile/find-rotarian/2` | MEM | n/a | 403 |
| Club finder member detail, member 2 `/api/mobile/club-finder/members/2` | SA | 200 | 200 |
| Club finder member detail, member 2 `/api/mobile/club-finder/members/2` | DA | 200 | 403 |
| Club finder member detail, member 2 `/api/mobile/club-finder/members/2` | CA | 200 | 403 |
| Club finder member detail, member 2 `/api/mobile/club-finder/members/2` | MEM | n/a | 403 |
| Club finder: club 1 members `/api/mobile/club-finder/1/members?page=1&pageSize=10` | SA | 200 total 27 | 200 total 27 |
| Club finder: club 1 members `/api/mobile/club-finder/1/members?page=1&pageSize=10` | DA | 200 total 27 | 200 total 27 |
| Club finder: club 1 members `/api/mobile/club-finder/1/members?page=1&pageSize=10` | CA | 200 total 27 | 200 total 27 |
| Club finder: club 1 members `/api/mobile/club-finder/1/members?page=1&pageSize=10` | MEM | n/a | 403 |
| District 1 member map `/api/districts/1/member-map` | SA | 200 | 200 |
| District 1 member map `/api/districts/1/member-map` | DA | 200 | 200 |
| District 1 member map `/api/districts/1/member-map` | CA | 200 | 403 |
| District 1 member map `/api/districts/1/member-map` | MEM | n/a | 403 |
| District 1 business directory `/api/districts/1/business-directory` | SA | 200 rows 0 | 200 rows 0 |
| District 1 business directory `/api/districts/1/business-directory` | DA | 200 rows 0 | 200 rows 0 |
| District 1 business directory `/api/districts/1/business-directory` | CA | 200 rows 0 | 403 |
| District 1 business directory `/api/districts/1/business-directory` | MEM | n/a | 403 |
| District 1 member map `/api/districts/1/member-map` | SA | 200 | 200 |
| District 1 member map `/api/districts/1/member-map` | DA | 200 | 200 |
| District 1 member map `/api/districts/1/member-map` | CA | 200 | 403 |
| District 1 member map `/api/districts/1/member-map` | MEM | n/a | 403 |
| District 1 business directory `/api/districts/1/business-directory` | SA | 200 rows 0 | 200 rows 0 |
| District 1 business directory `/api/districts/1/business-directory` | DA | 200 rows 0 | 200 rows 0 |
| District 1 business directory `/api/districts/1/business-directory` | CA | 200 rows 0 | 403 |
| District 1 business directory `/api/districts/1/business-directory` | MEM | n/a | 403 |
| Own club member map `/api/clubs/31753/member-map` | SA | 200 | 200 |
| Own club member map `/api/clubs/31753/member-map` | DA | 200 | 200 |
| Own club member map `/api/clubs/31753/member-map` | CA | 200 | 200 |
| Own club member map `/api/clubs/31753/member-map` | MEM | n/a | 200 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | SA | 200 total 31 | 200 total 31 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | DA | 200 total 31 | 200 total 31 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | CA | 200 total 31 | 403 |
| District 1 members `/api/districts/1/members?page=1&pageSize=10` | MEM | n/a | 403 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | SA | 200 total 7 | 200 total 7 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | DA | 200 total 7 | 200 total 7 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | CA | 200 total 7 | 200 total 7 |
| Own club members `/api/clubs/31753/members?page=1&pageSize=10` | MEM | n/a | 200 total 7 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | SA | 200 total 27 | 200 total 27 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | DA | 200 total 27 | 200 total 27 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | CA | 200 total 27 | 200 total 27 |
| Sister club 1 members `/api/clubs/1/members?page=1&pageSize=10` | MEM | n/a | 403 |

Note: the club admin login also holds a role in club 1 on this data copy, so club 1 is inside that login's scope.

## Full table

| Action | Route | File:line | Class | CA before | DA before | CA after | DA after | Basis | What leaks / note |
|---|---|---|---|---|---|---|---|---|---|
| GetAuditLog | `/api/Admin/audit-log` | AdminController.cs:421 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubAdminYears | `/api/Admin/club-admin-years` | AdminController.cs:35 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictAdminYears | `/api/Admin/district-admin-years` | AdminController.cs:71 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetMembersWithRoles | `/api/Admin/members-with-roles` | AdminController.cs:397 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAll | `/api/Clubs` | ClubsController.cs:48 | 4 fixed | 200/50 | 200/50 | 200/4 | 200/4 | read + probe | Every club of every district (name, district, counts) to any signed-in user. Now: clubs of the viewer's own district(s). |
| GetAll | `/api/Districts` | DistrictsController.cs:43 | 4 fixed | 200/50 | 200/50 | 200/1 | 200/2 | read + probe | All 483 districts to any signed-in user. Now: own district(s). |
| CurrencyRates | `/api/Districts/currency-rates` | DistrictsController.cs:178 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAll | `/api/Members` | MembersController.cs:97 | 4 fixed | 200/30 | 200/31 | 200/30 | 200/31 | read + probe | Fixed in round 1/2 (SEC-IDOR-001/002): global member list. Now own / managed clubs. |
| GetById | `/api/Members/{id}` | MembersController.cs:130 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetAll | `/api/Zones` | ZonesController.cs:22 | 4 fixed | 200/2 | 200/2 | 200/1 | 200/2 | read + probe | All zones. Now: zones of own district(s). |
| GetById | `/api/Zones/{id}` | ZonesController.cs:36 | 4 fixed | 200 | 200 | 200 | 200 | read + probe | Any zone by id. Now 404 outside own district(s). |
| Get | `/api/admin/club-admin-limit` | ClubAdminLimitController.cs:49 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Report | `/api/admin/club-admin-limit/report` | ClubAdminLimitController.cs:79 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetLeadership | `/api/admin/club-leadership` | ClubLeadershipController.cs:44 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAllSchedules | `/api/admin/club-leadership/all-schedules` | ClubLeadershipController.cs:486 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubMembers | `/api/admin/club-leadership/club-members` | ClubLeadershipController.cs:106 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DebugMemberRoles | `/api/admin/club-leadership/debug/member-roles` | ClubLeadershipController.cs:453 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetEmailStatus | `/api/admin/club-leadership/email-status` | ClubLeadershipController.cs:531 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetScheduleLog | `/api/admin/club-leadership/schedule-log` | ClubLeadershipController.cs:509 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| List | `/api/admin/club-websites` | ClubWebsitesController.cs:111 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAvailableClubs | `/api/admin/club-websites/available-clubs` | ClubWebsitesController.cs:239 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubHistory | `/api/admin/club-websites/club-history` | ClubWebsitesController.cs:260 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetDefaultPricing | `/api/admin/club-websites/default-pricing` | ClubWebsitesController.cs:1364 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DomainPleskStatus | `/api/admin/club-websites/domain-plesk-status` | ClubWebsitesController.cs:309 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [SA] |  |
| PleskDiagnostic | `/api/admin/club-websites/plesk/diagnostic` | ClubWebsitesController.cs:878 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| PleskDiagnosticSubdomain | `/api/admin/club-websites/plesk/diagnostic-subdomain` | ClubWebsitesController.cs:857 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [SA] |  |
| ListPleskSubdomains | `/api/admin/club-websites/plesk/list-subdomains` | ClubWebsitesController.cs:894 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| TestPleskConnection | `/api/admin/club-websites/plesk/test-connection` | ClubWebsitesController.cs:941 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetPricing | `/api/admin/club-websites/pricing` | ClubWebsitesController.cs:1578 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubWebsiteRouteAccount | `/api/admin/club-websites/pricing/route-account` | ClubWebsitesController.cs:1296 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [SA] |  |
| GetPricingYears | `/api/admin/club-websites/pricing/years` | ClubWebsitesController.cs:1563 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetSettings | `/api/admin/club-websites/settings` | ClubWebsitesController.cs:276 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetLogs | `/api/admin/club-websites/{id}/logs` | ClubWebsitesController.cs:220 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| List | `/api/admin/district-websites` | DistrictWebsitesController.cs:79 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAvailableDistricts | `/api/admin/district-websites/available-districts` | DistrictWebsitesController.cs:132 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ListPleskSubdomains | `/api/admin/district-websites/plesk/list-subdomains` | DistrictWebsitesController.cs:524 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| TestPleskConnection | `/api/admin/district-websites/plesk/test-connection` | DistrictWebsitesController.cs:515 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetLogs | `/api/admin/district-websites/{id}/logs` | DistrictWebsitesController.cs:113 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Search | `/api/admin/global-member-search` | GlobalMemberSearchController.cs:32 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetCard | `/api/admin/global-member-search/{memberId:int}/card` | GlobalMemberSearchController.cs:289 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Search | `/api/admin/global-search` | GlobalSearchController.cs:38 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [none] |  |
| NoZoneDistricts | `/api/admin/global-search/no-zone-districts` | GlobalSearchController.cs:180 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetByYear | `/api/admin/international-president` | InternationalPresidentController.cs:57 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAll | `/api/admin/international-president/all` | InternationalPresidentController.cs:33 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Clubs | `/api/admin/member-duplicates/clubs` | MemberDuplicateController.cs:928 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Count | `/api/admin/member-duplicates/count` | MemberDuplicateController.cs:137 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Districts | `/api/admin/member-duplicates/districts` | MemberDuplicateController.cs:916 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| List | `/api/admin/member-duplicates/list` | MemberDuplicateController.cs:168 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MergeHistory | `/api/admin/member-duplicates/merge-history` | MemberDuplicateController.cs:895 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Pair | `/api/admin/member-duplicates/pair` | MemberDuplicateController.cs:245 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Check | `/api/admin/mobile-login-check` | MobileLoginCheckController.cs:27 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| List | `/api/admin/mobile-versions` | MobileVersionController.cs:97 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetRecent | `/api/admin/push-logs/recent` | PushLogsController.cs:30 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetRecipients | `/api/admin/push-logs/recipients` | PushLogsController.cs:127 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [SA] |  |
| GetStuck | `/api/admin/push-logs/stuck` | PushLogsController.cs:168 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| List | `/api/admin/razorpay-route-accounts` | RazorpayRouteAccountsController.cs:60 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [SA] |  |
| AreasOfFocus | `/api/admin/reports/areas-of-focus` | ReportsController.cs:428 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| AssistantGovernors | `/api/admin/reports/assistant-governors` | ReportsController.cs:810 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| BoardOfDirectors | `/api/admin/reports/board-of-directors` | ReportsController.cs:491 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubAnnouncements | `/api/admin/reports/club-announcements` | ReportsController.cs:520 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubAttendance | `/api/admin/reports/club-attendance` | ReportsController.cs:574 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubDocuments | `/api/admin/reports/club-documents` | ReportsController.cs:601 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubLeadership | `/api/admin/reports/club-leadership` | ReportsController.cs:269 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubMassEmails | `/api/admin/reports/club-mass-emails` | ReportsController.cs:1161 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubMembers | `/api/admin/reports/club-members` | ReportsController.cs:239 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubMonthlyReports | `/api/admin/reports/club-monthly-reports` | ReportsController.cs:634 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubSocialLinks | `/api/admin/reports/club-social-links` | ReportsController.cs:1229 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubUpcomingEvents | `/api/admin/reports/club-upcoming-events` | ReportsController.cs:547 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubWeblinks | `/api/admin/reports/club-weblinks` | ReportsController.cs:1102 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubWebsites | `/api/admin/reports/club-websites` | ReportsController.cs:300 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Clubs | `/api/admin/reports/clubs` | ReportsController.cs:206 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Designations | `/api/admin/reports/designations` | ReportsController.cs:369 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DistrictCitation | `/api/admin/reports/district-citation` | ReportsController.cs:926 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DistrictCommittee | `/api/admin/reports/district-committee` | ReportsController.cs:776 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DistrictGovernors | `/api/admin/reports/district-governors` | ReportsController.cs:175 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DistrictUpcomingEvents | `/api/admin/reports/district-upcoming-events` | ReportsController.cs:838 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DistrictWebsites | `/api/admin/reports/district-websites` | ReportsController.cs:328 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Districts | `/api/admin/reports/districts` | ReportsController.cs:153 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| DistrictsList | `/api/admin/reports/districts-list` | ReportsController.cs:28 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| EventPaymentLinks | `/api/admin/reports/event-payment-links` | ReportsController.cs:896 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Funding | `/api/admin/reports/funding` | ReportsController.cs:447 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| InternationalPresident | `/api/admin/reports/international-president` | ReportsController.cs:464 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MembersAddresses | `/api/admin/reports/members-addresses` | ReportsController.cs:1058 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MembersByRole | `/api/admin/reports/members-by-role` | ReportsController.cs:74 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MembersContactSummary | `/api/admin/reports/members-contact-summary` | ReportsController.cs:997 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MembersFullDetails | `/api/admin/reports/members-full-details` | ReportsController.cs:956 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MembershipDues | `/api/admin/reports/membership-dues` | ReportsController.cs:862 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MobileAppUsers | `/api/admin/reports/mobile-app-users` | ReportsController.cs:1024 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ModuleMaster | `/api/admin/reports/module-master` | ReportsController.cs:406 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Newsletters | `/api/admin/reports/newsletters` | ReportsController.cs:740 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| OcvDocuments | `/api/admin/reports/ocv-documents` | ReportsController.cs:1191 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| PotentialMembers | `/api/admin/reports/potential-members` | ReportsController.cs:1136 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| RotaryProjects | `/api/admin/reports/rotary-projects` | ReportsController.cs:663 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| RotaryYears | `/api/admin/reports/rotary-years` | ReportsController.cs:351 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Themes | `/api/admin/reports/themes` | ReportsController.cs:385 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| TrfContributions | `/api/admin/reports/trf-contributions` | ReportsController.cs:712 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Zones | `/api/admin/reports/zones` | ReportsController.cs:44 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Preview | `/api/admin/ri-admin-cleanup/preview` | RiAdminCleanupController.cs:116 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| List | `/api/admin/super-admins` | SuperAdminController.cs:54 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| SearchMembers | `/api/admin/super-admins/search-members` | SuperAdminController.cs:91 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| All | `/api/admin/training-appointments` | TrainingAppointmentController.cs:82 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| AvailabilitySettings | `/api/admin/training-availability` | TrainingAppointmentController.cs:91 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubBalances | `/api/admin/wallet/club-balances` | WalletLinksController.cs:86 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| CreditEntries | `/api/admin/wallet/credit-entries` | WalletLinksController.cs:124 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetDistricts | `/api/admin/wallet/districts` | WalletLinksController.cs:48 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ReportClubWebsite | `/api/admin/wallet/reports/club-website` | WalletLinksController.cs:140 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ReportDistrictEmail | `/api/admin/wallet/reports/district-email` | WalletLinksController.cs:150 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ReportClubEmail | `/api/admin/wallet/reports/email` | WalletLinksController.cs:145 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| AvailableYears | `/api/ag-dashboard/available-years` | AgDashboardController.cs:43 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Clubs | `/api/ag-dashboard/clubs` | AgDashboardController.cs:51 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubDetail | `/api/ag-dashboard/clubs/{clubId:int}` | AgDashboardController.cs:59 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| District | `/api/ag-dashboard/district` | AgDashboardController.cs:129 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| EGovernance | `/api/ag-dashboard/egovernance` | AgDashboardController.cs:121 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Excellence | `/api/ag-dashboard/excellence` | AgDashboardController.cs:84 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Membership | `/api/ag-dashboard/membership` | AgDashboardController.cs:68 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Projects | `/api/ag-dashboard/projects` | AgDashboardController.cs:113 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ProjectDetail | `/api/ag-dashboard/projects/{projectId:int}` | AgDashboardController.cs:101 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Trf | `/api/ag-dashboard/trf` | AgDashboardController.cs:76 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Youth | `/api/ag-dashboard/youth` | AgDashboardController.cs:92 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| BoardOfDirectors | `/api/ag/reports/board-of-directors` | AgReportsController.cs:202 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubAnnouncements | `/api/ag/reports/club-announcements` | AgReportsController.cs:254 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubAttendance | `/api/ag/reports/club-attendance` | AgReportsController.cs:320 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubDocuments | `/api/ag/reports/club-documents` | AgReportsController.cs:349 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubLeadership | `/api/ag/reports/club-leadership` | AgReportsController.cs:169 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubMembers | `/api/ag/reports/club-members` | AgReportsController.cs:141 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubMonthlyReports | `/api/ag/reports/club-monthly-reports` | AgReportsController.cs:478 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubUpcomingEvents | `/api/ag/reports/club-upcoming-events` | AgReportsController.cs:287 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubWebsites | `/api/ag/reports/club-websites` | AgReportsController.cs:233 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Clubs | `/api/ag/reports/clubs` | AgReportsController.cs:111 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| FamilyDetails | `/api/ag/reports/family-details` | AgReportsController.cs:648 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MembersAddresses | `/api/ag/reports/members-addresses` | AgReportsController.cs:563 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MembersContactSummary | `/api/ag/reports/members-contact-summary` | AgReportsController.cs:538 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MembersFullDetails | `/api/ag/reports/members-full-details` | AgReportsController.cs:508 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MobileAppUsers | `/api/ag/reports/mobile-app-users` | AgReportsController.cs:593 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MyClubs | `/api/ag/reports/my-clubs` | AgReportsController.cs:67 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MyYears | `/api/ag/reports/my-years` | AgReportsController.cs:91 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Newsletters | `/api/ag/reports/newsletters` | AgReportsController.cs:452 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| PotentialMembers | `/api/ag/reports/potential-members` | AgReportsController.cs:622 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| RotaryProjects | `/api/ag/reports/rotary-projects` | AgReportsController.cs:383 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| TrfContributions | `/api/ag/reports/trf-contributions` | AgReportsController.cs:420 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetActive | `/api/app/route-maintenance` | RouteMaintenanceController.cs:31 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetAll | `/api/app/route-maintenance/all` | RouteMaintenanceController.cs:41 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Conversations | `/api/assistant/conversations` | AssistantController.cs:69 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Conversation | `/api/assistant/conversations/{id:long}` | AssistantController.cs:77 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Me | `/api/assistant/me` | AssistantController.cs:47 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetMyContext | `/api/auth/my-context` | MobileAuthController.cs:86 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| List | `/api/booth/signups` | BoothSignupController.cs:96 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MyListing | `/api/business-directory/me` | MemberMapController.cs:57 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetAll | `/api/cashfree-kyc` | CashfreeKycController.cs:23 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [SA] |  |
| GetVendorDetail | `/api/cashfree-kyc/{kycId}/detail` | CashfreeKycController.cs:82 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [SA] |  |
| List | `/api/chat/conversations` | ChatController.cs:40 | 1 | 200/1 | 200/0 | 200/1 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Members | `/api/chat/conversations/{id:int}/members` | ChatController.cs:46 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| Messages | `/api/chat/conversations/{id:int}/messages` | ChatController.cs:55 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| Reports | `/api/chat/reports` | ChatController.cs:98 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetMatrix | `/api/citation-matrix` | CitationMatrixController.cs:31 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [SA,guard,me] |  |
| AvailableYears | `/api/club-admin-dashboard/available-years` | ClubAdminDashboardController.cs:56 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Avenue | `/api/club-admin-dashboard/avenue` | ClubAdminDashboardController.cs:104 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Communication | `/api/club-admin-dashboard/communication` | ClubAdminDashboardController.cs:128 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| DashboardBod | `/api/club-admin-dashboard/dashboard-bod` | ClubAdminDashboardController.cs:178 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| DashboardDirectory | `/api/club-admin-dashboard/dashboard-directory` | ClubAdminDashboardController.cs:166 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| DashboardRotaryNetwork | `/api/club-admin-dashboard/dashboard-rotary-network` | ClubAdminDashboardController.cs:190 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| EGovernance | `/api/club-admin-dashboard/egovernance` | ClubAdminDashboardController.cs:116 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Foundation | `/api/club-admin-dashboard/foundation` | ClubAdminDashboardController.cs:80 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Membership | `/api/club-admin-dashboard/membership` | ClubAdminDashboardController.cs:92 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Overview | `/api/club-admin-dashboard/overview` | ClubAdminDashboardController.cs:68 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Payments | `/api/club-admin-dashboard/payments` | ClubAdminDashboardController.cs:152 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| RotaryOrgTerminatedMembers | `/api/club-admin-dashboard/rotary-org-terminated-members` | ClubAdminDashboardController.cs:234 | 1 | 200 | 404 | 200 | 404 | probe: 200, no club or district id outside the caller's scope |  |
| ServiceProjectsAvenue | `/api/club-admin-dashboard/service-projects-avenue` | ClubAdminDashboardController.cs:216 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [me] |  |
| ServiceProjectsOverview | `/api/club-admin-dashboard/service-projects-overview` | ClubAdminDashboardController.cs:204 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Website | `/api/club-admin-dashboard/website` | ClubAdminDashboardController.cs:140 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Excel | `/api/club-analytics/excel` | ClubAnalyticsController.cs:40 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetList | `/api/club-dues` | ClubDuesController.cs:119 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| MyDistrict | `/api/club-dues/my-district` | ClubDuesController.cs:556 | 1 | 200/0 | 200/1 | 200/0 | 200/1 | probe: 200, no club or district id outside the caller's scope |  |
| OfficerMyClubs | `/api/club-dues/officer/my-clubs` | ClubDuesController.cs:467 | 1 | 200/1 | 200/0 | 200/1 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| OfficerGet | `/api/club-dues/officer/{duesId}` | ClubDuesController.cs:491 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| OfficerGetOfflineAccounts | `/api/club-dues/officer/{duesId}/offline-accounts` | ClubDuesController.cs:328 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| OfficerPayLink | `/api/club-dues/officer/{duesId}/pay-link` | ClubDuesController.cs:524 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetOfflineDetails | `/api/club-dues/payments/{paymentId}/offline-details` | ClubDuesController.cs:271 | 1 | 403 | 404 | 403 | 404 | probe: one admin role refused, the other got only own data |  |
| GetDetail | `/api/club-dues/{id}` | ClubDuesController.cs:126 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAllClubVendors | `/api/club-dues/{id}/all-club-vendors` | ClubDuesController.cs:299 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubs | `/api/club-dues/{id}/clubs` | ClubDuesController.cs:200 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubMembers | `/api/club-dues/{id}/clubs/{clubId}/members` | ClubDuesController.cs:208 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetOfflineAccounts | `/api/club-dues/{id}/clubs/{clubId}/offline-accounts` | ClubDuesController.cs:319 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetPayLink | `/api/club-dues/{id}/clubs/{clubId}/pay-link` | ClubDuesController.cs:404 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubVendors | `/api/club-dues/{id}/clubs/{clubId}/vendors` | ClubDuesController.cs:292 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetContent | `/api/club-dues/{id}/content` | ClubDuesController.cs:610 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Report | `/api/club-dues/{id}/report` | ClubDuesController.cs:387 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| List | `/api/club-foundation-goals/list` | ClubFoundationGoalsController.cs:32 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| List | `/api/club-stories/{clubId:int}` | ClubStoriesController.cs:37 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Mine | `/api/committees/mine` | CommitteesController.cs:28 | 1 | 200/9 | 200/8 | 200/9 | 200/8 | probe: 200, no club or district id outside the caller's scope |  |
| Tree | `/api/committees/tree` | CommitteesController.cs:32 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| Detail | `/api/committees/{kind}/{id:int}` | CommitteesController.cs:42 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| Documents | `/api/committees/{kind}/{id:int}/documents` | CommitteesController.cs:66 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| Messages | `/api/committees/{kind}/{id:int}/messages` | CommitteesController.cs:113 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| MyCode | `/api/contact-exchange/my-code` | MobileExtrasController.cs:102 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetCredits | `/api/credit-management` | CreditManagementController.cs:84 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClubBalance | `/api/credit-management/club/{clubId}/balance` | CreditManagementController.cs:169 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictBalance | `/api/credit-management/district/{districtId}/balance` | CreditManagementController.cs:179 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetNotifications | `/api/credit-management/notifications` | CreditManagementController.cs:189 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetUsageHistory | `/api/credit-management/usage-history` | CreditManagementController.cs:201 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| CreditHistory | `/api/credit-management/{id}/history` | CreditManagementController.cs:161 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Preview | `/api/daily-stats-report/preview` | DailyStatsReportController.cs:50 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Resolve | `/api/dashboard/resolve-landing` | DashboardResolverController.cs:77 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDesignations | `/api/designations` | BoardOfDirectorsController.cs:32 | 3 | 200/17 | 200/17 | 200/17 | 200/17 | probe: same body for every role, no tenant ids |  |
| GetAuto | `/api/disha-awards/auto-questions` | DishaAwardsController.cs:205 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetCategories | `/api/disha-awards/categories` | DishaAwardsController.cs:130 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetDistrict | `/api/disha-awards/district/{districtId:int}` | DishaAwardsController.cs:759 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| DistrictGoalState | `/api/disha-awards/district/{districtId:int}/goal-state` | DishaAwardsController.cs:642 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetDistrictMonthly | `/api/disha-awards/district/{districtId:int}/monthly` | DishaAwardsController.cs:894 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| DistrictOverview | `/api/disha-awards/district/{districtId:int}/overview` | DishaAwardsController.cs:997 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| DistrictReport | `/api/disha-awards/district/{districtId:int}/report` | DishaAwardsController.cs:1206 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetDistricts | `/api/disha-awards/districts` | DishaAwardsController.cs:508 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GoalState | `/api/disha-awards/goal-state` | DishaAwardsController.cs:622 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetGoals | `/api/disha-awards/goals` | DishaAwardsController.cs:542 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetManual | `/api/disha-awards/manual-criteria` | DishaAwardsController.cs:299 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| Overview | `/api/disha-awards/overview` | DishaAwardsController.cs:987 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| Report | `/api/disha-awards/report` | DishaAwardsController.cs:956 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| List | `/api/district-access-grants` | DistrictAccessGrantsController.cs:112 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Districts | `/api/district-access-grants/districts` | DistrictAccessGrantsController.cs:131 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Members | `/api/district-access-grants/members` | DistrictAccessGrantsController.cs:145 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Mine | `/api/district-access-grants/mine` | DistrictAccessGrantsController.cs:228 | 1 | 200/1 | 200/0 | 200/1 | 200/0 | probe: ids outside the test scope are the caller's own (second district / own grant / own context), read by hand |  |
| GetClubAwardStatus | `/api/district-admin-dashboard/club-award-status` | DistrictAdminDashboardController.cs:285 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [me] |  |
| GetClubMyRotary | `/api/district-admin-dashboard/club-myrotary` | DistrictAdminDashboardController.cs:302 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [me] |  |
| Communication | `/api/district-admin-dashboard/communication` | DistrictAdminDashboardController.cs:63 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| EGovernance | `/api/district-admin-dashboard/egovernance` | DistrictAdminDashboardController.cs:71 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| EGovernancePerClub | `/api/district-admin-dashboard/egovernance/per-club` | DistrictAdminDashboardController.cs:162 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Foundation | `/api/district-admin-dashboard/foundation` | DistrictAdminDashboardController.cs:55 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetFoundationGoal | `/api/district-admin-dashboard/foundation-goal` | DistrictAdminDashboardController.cs:198 | 1? | 204 | 204 | 204 | 204 | not exercised (HTTP 204: needs a real id or parameter); heuristic from code flags [me] |  |
| Members | `/api/district-admin-dashboard/members` | DistrictAdminDashboardController.cs:82 | 1 | 404 | 200/0 | 404 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Membership | `/api/district-admin-dashboard/membership` | DistrictAdminDashboardController.cs:47 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetMembershipGoal | `/api/district-admin-dashboard/membership-goal` | DistrictAdminDashboardController.cs:180 | 1? | 204 | 204 | 204 | 204 | not exercised (HTTP 204: needs a real id or parameter); heuristic from code flags [me] |  |
| Overview | `/api/district-admin-dashboard/overview` | DistrictAdminDashboardController.cs:39 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetProjectTargets | `/api/district-admin-dashboard/project-targets` | DistrictAdminDashboardController.cs:242 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| RotaryNetwork | `/api/district-admin-dashboard/rotary-network` | DistrictAdminDashboardController.cs:100 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| RotaryNetworkLiveTerminated | `/api/district-admin-dashboard/rotary-network/live-terminated` | DistrictAdminDashboardController.cs:118 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetRotaryNetworkTerminatedCacheRefreshStatus | `/api/district-admin-dashboard/rotary-network/refresh-terminated-cache/status` | DistrictAdminDashboardController.cs:150 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictDirectory | `/api/district-directory/{districtNumber}` | DistrictDirectoryController.cs:41 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard,me] |  |
| GetAll | `/api/district-governors` | DistrictGovernorController.cs:27 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetFilterDistricts | `/api/district-governors/filter-districts` | DistrictGovernorController.cs:250 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetFilterYears | `/api/district-governors/filter-years` | DistrictGovernorController.cs:266 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| SearchMembers | `/api/district-governors/search-members` | DistrictGovernorController.cs:306 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [SA] |  |
| GetById | `/api/district-governors/{id}` | DistrictGovernorController.cs:68 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Districts | `/api/district-performance-report/districts` | DistrictPerformanceReportController.cs:34 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Excel | `/api/district-performance-report/excel` | DistrictPerformanceReportController.cs:61 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Settings | `/api/district-performance-report/settings` | DistrictPerformanceReportController.cs:27 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ViewReport | `/api/district-performance-report/view` | DistrictPerformanceReportController.cs:42 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetEditions | `/api/editions` | TenantsController.cs:46 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| List | `/api/email-log` | EmailLogController.cs:26 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| ClubList | `/api/email-log/club/{clubId:int}` | EmailLogController.cs:320 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubSummary | `/api/email-log/club/{clubId:int}/summary` | EmailLogController.cs:331 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| DistrictList | `/api/email-log/district/{districtId:int}` | EmailLogController.cs:348 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| DistrictSummary | `/api/email-log/district/{districtId:int}/summary` | EmailLogController.cs:359 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Summary | `/api/email-log/summary` | EmailLogController.cs:175 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Detail | `/api/email-log/{id:long}` | EmailLogController.cs:155 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| CardImage | `/api/engagement/spotlight-cards/{id:int}/image` | EngagementController.cs:160 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetFoodPreferences | `/api/event-masters/food-preferences` | EventMastersController.cs:63 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetTshirtSizes | `/api/event-masters/tshirt-sizes` | EventMastersController.cs:30 | 3 | 200/9 | 200/9 | 200/9 | 200/9 | probe: same body for every role, no tenant ids |  |
| GetPaymentLinks | `/api/event-payment-links` | EventPaymentLinksController.cs:94 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetMemberPaymentDetail | `/api/event-payment-links/member-payment/{memberPaymentId}` | EventPaymentLinksController.cs:411 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetSubGroupYears | `/api/event-payment-links/subgroup-years` | EventPaymentLinksController.cs:244 | 3 | 200/13 | 200/13 | 200/13 | 200/13 | probe: same body for every role, no tenant ids |  |
| GetPaymentLinkDetail | `/api/event-payment-links/{linkId}` | EventPaymentLinksController.cs:107 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetDesignations | `/api/event-payment-links/{linkId}/designations` | EventPaymentLinksController.cs:324 | 3 | 200/0 | 200/0 | 200/0 | 200/0 | probe: same body for every role, no tenant ids |  |
| GetMembers | `/api/event-payment-links/{linkId}/members` | EventPaymentLinksController.cs:369 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetRegistrations | `/api/event-payment-links/{linkId}/registrations` | EventPaymentLinksController.cs:254 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetReport | `/api/event-payment-links/{linkId}/report` | EventPaymentLinksController.cs:360 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetSettlementReport | `/api/event-payment-links/{linkId}/settlement-report` | EventPaymentLinksController.cs:573 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetVendorSplits | `/api/event-payment-links/{linkId}/vendor-splits` | EventPaymentLinksController.cs:302 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| List | `/api/events-links` | EventsLinksController.cs:22 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Status | `/api/events-links/{scopeType}/{scopeId:int}` | EventsLinksController.cs:30 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetAll | `/api/features` | FeaturesController.cs:33 | 3 | 200/29 | 200/29 | 200/29 | 200/29 | probe: same body for every role, no tenant ids |  |
| GetAll | `/api/funding` | FundingController.cs:21 | 3 | 200/5 | 200/5 | 200/5 | 200/5 | probe: same body for every role, no tenant ids |  |
| GetById | `/api/funding/{id}` | FundingController.cs:28 | 3 | 404 | 404 | 404 | 404 | probe: same body for every role, no tenant ids |  |
| GetDishaBoard | `/api/goal-flow/disha/board` | GoalFlowController.cs:1444 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetDishaDistricts | `/api/goal-flow/disha/districts` | GoalFlowController.cs:1281 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetDishaRanking | `/api/goal-flow/disha/ranking` | GoalFlowController.cs:1289 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetDisha | `/api/goal-flow/disha/{districtId:int}` | GoalFlowController.cs:1363 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetClubSetGoals | `/api/goal-flow/district-set-goals/club/{clubId:int}` | GoalFlowController.cs:913 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetClubSetGoalsMonthly | `/api/goal-flow/district-set-goals/club/{clubId:int}/monthly` | GoalFlowController.cs:947 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubSetGoalsReport | `/api/goal-flow/district-set-goals/club/{clubId:int}/report` | GoalFlowController.cs:1126 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictSetGoals | `/api/goal-flow/district-set-goals/district/{districtId:int}` | GoalFlowController.cs:653 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictSetGoalClubs | `/api/goal-flow/district-set-goals/district/{districtId:int}/clubs` | GoalFlowController.cs:696 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDsgLocks | `/api/goal-flow/district-set-goals/district/{districtId:int}/locks` | GoalFlowController.cs:838 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictSetGoalsMonthly | `/api/goal-flow/district-set-goals/district/{districtId:int}/monthly` | GoalFlowController.cs:973 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetRccPoints | `/api/goal-flow/district-set-goals/district/{districtId:int}/rcc-points` | GoalFlowController.cs:381 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| DistrictSetGoalsReport | `/api/goal-flow/district-set-goals/district/{districtId:int}/report` | GoalFlowController.cs:1088 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetRisaoSources | `/api/goal-flow/risao-sources` | GoalFlowController.cs:133 | 3 | 200/7 | 200/7 | 200/7 | 200/7 | probe: same body for every role, no tenant ids |  |
| RagBands | `/api/goal-setting-rotary/rag-bands` | GoalSettingRotaryController.cs:41 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| RagClubs | `/api/goal-setting-rotary/rag-clubs` | GoalSettingRotaryController.cs:218 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| AllClubsReport | `/api/goal-setting-rotary/report/clubs-all` | GoalSettingRotaryController.cs:176 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| ClubReport | `/api/goal-setting-rotary/report/clubs/{clubId:int}` | GoalSettingRotaryController.cs:188 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| DistrictReport | `/api/goal-setting-rotary/report/districts` | GoalSettingRotaryController.cs:160 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [me] |  |
| RotaryOrgValues | `/api/goal-setting-rotary/rotary-org-values` | GoalSettingRotaryController.cs:81 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard,me] |  |
| SourceDates | `/api/goal-setting-rotary/source-dates` | GoalSettingRotaryController.cs:238 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Years | `/api/goal-setting-rotary/years` | GoalSettingRotaryController.cs:329 | 1 | 200/2 | 200/2 | 200/2 | 200/2 | probe: 200, no club or district id outside the caller's scope |  |
| GetCategories | `/api/goal-setting/categories` | GoalSettingController.cs:39 | 1 | 200/4 | 200/4 | 200/4 | 200/4 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubGoalForm | `/api/goal-setting/clubs/{categoryId:int}` | GoalSettingController.cs:66 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetComments | `/api/goal-setting/comments/{categoryId:int}/{districtId:int}` | GoalSettingController.cs:466 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDirectContacts | `/api/goal-setting/direct/contacts` | GoalSettingController.cs:270 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetDirectHasUnread | `/api/goal-setting/direct/has-unread` | GoalSettingController.cs:276 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDirectConversation | `/api/goal-setting/direct/{otherMemberId:int}` | GoalSettingController.cs:281 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictMessageInbox | `/api/goal-setting/district-messages/inbox` | GoalSettingController.cs:508 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictMessages | `/api/goal-setting/district-messages/{categoryId:int}/{districtId:int}` | GoalSettingController.cs:491 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetGoalDistrictReport | `/api/goal-setting/district-report` | GoalSettingController.cs:438 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [me] |  |
| GetGoalDistrictSettingReport | `/api/goal-setting/district-report/{districtId:int}` | GoalSettingController.cs:452 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictSummaryMatrix | `/api/goal-setting/district-summary-matrix` | GoalSettingController.cs:419 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictGoalForm | `/api/goal-setting/districts/{categoryId:int}` | GoalSettingController.cs:205 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictClubsGoalList | `/api/goal-setting/districts/{categoryId:int}/clubs` | GoalSettingController.cs:332 | 1 | 200/0 | 200/4 | 200/0 | 200/4 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictClubsGoalMatrix | `/api/goal-setting/districts/{categoryId:int}/clubs-matrix` | GoalSettingController.cs:345 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetScopedDistrictClubsGoalMatrix | `/api/goal-setting/districts/{categoryId:int}/clubs-matrix/oversight` | GoalSettingController.cs:386 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictClubsMonthlyMatrix | `/api/goal-setting/districts/{categoryId:int}/clubs-monthly-matrix` | GoalSettingController.cs:358 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetScopedDistrictClubsMonthlyMatrix | `/api/goal-setting/districts/{categoryId:int}/clubs-monthly-matrix/oversight` | GoalSettingController.cs:397 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetClubGoalsExcel | `/api/goal-setting/goals-excel/clubs` | GoalSettingController.cs:128 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetAllClubsGoalsExcel | `/api/goal-setting/goals-excel/clubs-all` | GoalSettingController.cs:139 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetScopedAllClubsGoalsExcel | `/api/goal-setting/goals-excel/clubs-all/oversight` | GoalSettingController.cs:373 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictGoalsExcel | `/api/goal-setting/goals-excel/districts` | GoalSettingController.cs:119 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetGoalGroups | `/api/goal-setting/groups` | GoalSettingController.cs:302 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetGoalGroupConversation | `/api/goal-setting/groups/conversation` | GoalSettingController.cs:312 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [me] |  |
| GetGoalGroupsHasUnread | `/api/goal-setting/groups/has-unread` | GoalSettingController.cs:307 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetHasUnreadMessages | `/api/goal-setting/messages/has-unread` | GoalSettingController.cs:484 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetGoalMessagesReport | `/api/goal-setting/messages/report` | GoalSettingController.cs:515 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [me] |  |
| GetClubMonthly | `/api/goal-setting/monthly/clubs/{categoryId:int}` | GoalSettingController.cs:93 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubMonthlyExcel | `/api/goal-setting/monthly/clubs/{categoryId:int}/excel` | GoalSettingController.cs:158 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictMonthly | `/api/goal-setting/monthly/districts/{categoryId:int}` | GoalSettingController.cs:168 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictMonthlyExcel | `/api/goal-setting/monthly/districts/{categoryId:int}/excel` | GoalSettingController.cs:148 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictMonthlyOversight | `/api/goal-setting/monthly/districts/{categoryId:int}/oversight` | GoalSettingController.cs:182 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard,me] |  |
| GetOverview | `/api/goal-setting/overview` | GoalSettingController.cs:409 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetScopedDistricts | `/api/goal-setting/scoped/districts/{categoryId:int}` | GoalSettingController.cs:428 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Articles | `/api/help/admin/articles` | HelpCentreController.cs:115 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetArticle | `/api/help/admin/articles/{id:int}` | HelpCentreController.cs:124 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Categories | `/api/help/admin/categories` | HelpCentreController.cs:76 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Memory | `/api/i18n/memory` | I18nController.cs:70 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetAll | `/api/login-announcements` | LoginAnnouncementController.cs:26 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetActive | `/api/login-announcements/active` | LoginAnnouncementController.cs:206 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetActive | `/api/login-announcements/active` | LoginAnnouncementController.cs:257 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetById | `/api/login-announcements/{id}` | LoginAnnouncementController.cs:55 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetSignature | `/api/mass-email/signature` | MassEmailComposeController.cs:147 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| MyPin | `/api/member-map/me` | MemberMapController.cs:40 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| List | `/api/members/{memberId:int}/foundation-designations` | FoundationDesignationsController.cs:94 | 3 | 403 | 200/0 | 403 | 200/0 | probe: same body for every role, no tenant ids |  |
| GetList | `/api/membership-dues` | MembershipDuesController.cs:87 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetOfflineDetails | `/api/membership-dues/payments/{paymentId}/offline-details` | MembershipDuesController.cs:287 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetDetail | `/api/membership-dues/{id}` | MembershipDuesController.cs:100 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetMemberFees | `/api/membership-dues/{id}/members` | MembershipDuesController.cs:213 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetReport | `/api/membership-dues/{id}/report` | MembershipDuesController.cs:600 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetSettlementReport | `/api/membership-dues/{id}/settlement-report` | MembershipDuesController.cs:581 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetAll | `/api/menu-switches` | MenuSwitchesController.cs:52 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| AvailableYears | `/api/mobile/ag-dashboard/available-years` | MobileAgDashboardController.cs:38 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Clubs | `/api/mobile/ag-dashboard/clubs` | MobileAgDashboardController.cs:46 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ClubDetail | `/api/mobile/ag-dashboard/clubs/{clubId:int}` | MobileAgDashboardController.cs:54 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| District | `/api/mobile/ag-dashboard/district` | MobileAgDashboardController.cs:124 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| EGovernance | `/api/mobile/ag-dashboard/egovernance` | MobileAgDashboardController.cs:116 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Excellence | `/api/mobile/ag-dashboard/excellence` | MobileAgDashboardController.cs:79 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Membership | `/api/mobile/ag-dashboard/membership` | MobileAgDashboardController.cs:63 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Projects | `/api/mobile/ag-dashboard/projects` | MobileAgDashboardController.cs:108 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ProjectDetail | `/api/mobile/ag-dashboard/projects/{projectId:int}` | MobileAgDashboardController.cs:96 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Trf | `/api/mobile/ag-dashboard/trf` | MobileAgDashboardController.cs:71 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Youth | `/api/mobile/ag-dashboard/youth` | MobileAgDashboardController.cs:87 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetMyFeed | `/api/mobile/calendar-feed` | MeetingsController.cs:57 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| AvailableYears | `/api/mobile/club-admin-dashboard/available-years` | MobileClubAdminDashboardController.cs:37 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Avenue | `/api/mobile/club-admin-dashboard/avenue` | MobileClubAdminDashboardController.cs:69 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Communication | `/api/mobile/club-admin-dashboard/communication` | MobileClubAdminDashboardController.cs:85 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| DashboardBod | `/api/mobile/club-admin-dashboard/dashboard-bod` | MobileClubAdminDashboardController.cs:119 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| DashboardDirectory | `/api/mobile/club-admin-dashboard/dashboard-directory` | MobileClubAdminDashboardController.cs:111 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| DashboardRotaryNetwork | `/api/mobile/club-admin-dashboard/dashboard-rotary-network` | MobileClubAdminDashboardController.cs:127 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| EGovernance | `/api/mobile/club-admin-dashboard/egovernance` | MobileClubAdminDashboardController.cs:77 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Foundation | `/api/mobile/club-admin-dashboard/foundation` | MobileClubAdminDashboardController.cs:53 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Membership | `/api/mobile/club-admin-dashboard/membership` | MobileClubAdminDashboardController.cs:61 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Overview | `/api/mobile/club-admin-dashboard/overview` | MobileClubAdminDashboardController.cs:45 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Payments | `/api/mobile/club-admin-dashboard/payments` | MobileClubAdminDashboardController.cs:101 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| ServiceProjectsAvenue | `/api/mobile/club-admin-dashboard/service-projects-avenue` | MobileClubAdminDashboardController.cs:145 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [me] |  |
| ServiceProjectsOverview | `/api/mobile/club-admin-dashboard/service-projects-overview` | MobileClubAdminDashboardController.cs:137 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Website | `/api/mobile/club-admin-dashboard/website` | MobileClubAdminDashboardController.cs:93 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetReport | `/api/mobile/club-admin/club-report` | MobileClubAdminReportController.cs:48 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| AnnualClubServiceRawData | `/api/mobile/club-admin/club-report/annual-club-service-raw-data` | MobileClubAdminReportController.cs:68 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| AnnualReport | `/api/mobile/club-admin/club-report/annual-report` | MobileClubAdminReportController.cs:78 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetAvailableYears | `/api/mobile/club-admin/club-report/available-years` | MobileClubAdminReportController.cs:88 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| AvenueOfServiceRawData | `/api/mobile/club-admin/club-report/avenue-of-service-raw-data` | MobileClubAdminReportController.cs:58 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetList | `/api/mobile/club-admin/membership-dues` | MobileClubAdminMembershipDuesController.cs:78 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetOfflineDetails | `/api/mobile/club-admin/membership-dues/payments/{paymentId}/offline-details` | MobileClubAdminMembershipDuesController.cs:138 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetPendingOfflineApprovals | `/api/mobile/club-admin/membership-dues/pending-offline-approvals` | MobileClubAdminMembershipDuesController.cs:228 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetDetail | `/api/mobile/club-admin/membership-dues/{id}` | MobileClubAdminMembershipDuesController.cs:90 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetMembers | `/api/mobile/club-admin/membership-dues/{id}/members` | MobileClubAdminMembershipDuesController.cs:102 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetByClub | `/api/mobile/club-admin/past-presidents` | MobileClubAdminPastPresidentsController.cs:63 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| SearchMembers | `/api/mobile/club-admin/past-presidents/search-members` | MobileClubAdminPastPresidentsController.cs:165 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetPastYears | `/api/mobile/club-admin/past-presidents/years` | MobileClubAdminPastPresidentsController.cs:183 | 3 | 200/46 | 200/46 | 200/46 | 200/46 | probe: same body for every role, no tenant ids |  |
| GetById | `/api/mobile/club-admin/past-presidents/{id}` | MobileClubAdminPastPresidentsController.cs:77 | 1 | 403 | 200 | 403 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetMyClubs | `/api/mobile/club-calendar/my-clubs` | MobileCalendarController.cs:31 | 1 | 200/2 | 200/4 | 200/2 | 200/4 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubCalendar | `/api/mobile/club-calendar/{clubId}` | MobileCalendarController.cs:58 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MyClubs | `/api/mobile/club-dues/my-clubs` | MobileClubDuesController.cs:57 | 1 | 200/1 | 200/0 | 200/1 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Get | `/api/mobile/club-dues/{duesId}` | MobileClubDuesController.cs:80 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Search | `/api/mobile/club-finder` | ClubFinderController.cs:26 | 4 open | 200/0 | 200/0 | 200/0 | 200/0 | read + probe | Club finder search: club names, meeting place of every club (cross-district by design). |
| GetEventDetail | `/api/mobile/club-finder/events/{eventId}` | ClubFinderController.cs:589 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetMemberDetail | `/api/mobile/club-finder/members/{memberId}` | ClubFinderController.cs:419 | 4 fixed | 200 | 200 | 200 | 200 | read + probe | Any member card by id. Now 403 as above. |
| NearMe | `/api/mobile/club-finder/near-me` | ClubFinderController.cs:97 | 4 open | 400 | 400 | 400 | 400 | read + probe | Club finder near me (cross-district by design). |
| GetProjectDetail | `/api/mobile/club-finder/projects/{projectId}` | ClubFinderController.cs:721 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetDetail | `/api/mobile/club-finder/{clubId}` | ClubFinderController.cs:184 | 4 open | 200 | 200 | 200 | 200 | read + probe | Any club's public card incl. officer contacts (cross-district by design). |
| GetEvents | `/api/mobile/club-finder/{clubId}/events` | ClubFinderController.cs:549 | 4 open | 200/0 | 200/0 | 200/0 | 200/0 | read + probe | Any club's events (club finder). |
| GetMembers | `/api/mobile/club-finder/{clubId}/members` | ClubFinderController.cs:315 | 4 fixed | 200/0 | 200/0 | 403 | 403 | read + probe | Any club's member list. Now 403 outside own / managed clubs. |
| GetProjectYears | `/api/mobile/club-finder/{clubId}/project-years` | ClubFinderController.cs:633 | 4 open | 200/0 | 200/0 | 200/0 | 200/0 | read + probe | Any club's project years (club finder). |
| GetProjects | `/api/mobile/club-finder/{clubId}/projects` | ClubFinderController.cs:659 | 4 open | 200/0 | 200/0 | 200/0 | 200/0 | read + probe | Any club's projects (club finder). |
| List | `/api/mobile/club-foundation-goals/list` | MobileClubFoundationGoalsController.cs:34 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetTodaysMeetings | `/api/mobile/clubs/{clubId}/attendance/today` | MobileAttendanceQrController.cs:110 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetClubWeblinks | `/api/mobile/clubs/{clubId}/weblinks` | MobileWeblinksController.cs:49 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetPreferences | `/api/mobile/comms/preferences` | CommsController.cs:179 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| ResolveMobile | `/api/mobile/dashboard/resolve-landing` | DashboardResolverController.cs:82 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubAwardStatus | `/api/mobile/district-admin-dashboard/club-award-status` | MobileDistrictAdminDashboardController.cs:218 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard,me] |  |
| GetClubMyRotary | `/api/mobile/district-admin-dashboard/club-myrotary` | MobileDistrictAdminDashboardController.cs:236 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard,me] |  |
| Communication | `/api/mobile/district-admin-dashboard/communication` | MobileDistrictAdminDashboardController.cs:56 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| EGovernance | `/api/mobile/district-admin-dashboard/egovernance` | MobileDistrictAdminDashboardController.cs:64 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| EGovernancePerClub | `/api/mobile/district-admin-dashboard/egovernance/per-club` | MobileDistrictAdminDashboardController.cs:91 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Foundation | `/api/mobile/district-admin-dashboard/foundation` | MobileDistrictAdminDashboardController.cs:48 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetFoundationGoal | `/api/mobile/district-admin-dashboard/foundation-goal` | MobileDistrictAdminDashboardController.cs:124 | 1? | 204 | 204 | 204 | 204 | not exercised (HTTP 204: needs a real id or parameter); heuristic from code flags [me] |  |
| Members | `/api/mobile/district-admin-dashboard/members` | MobileDistrictAdminDashboardController.cs:74 | 1 | 404 | 200/0 | 404 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Membership | `/api/mobile/district-admin-dashboard/membership` | MobileDistrictAdminDashboardController.cs:40 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetMembershipGoal | `/api/mobile/district-admin-dashboard/membership-goal` | MobileDistrictAdminDashboardController.cs:107 | 1? | 204 | 204 | 204 | 204 | not exercised (HTTP 204: needs a real id or parameter); heuristic from code flags [me] |  |
| Overview | `/api/mobile/district-admin-dashboard/overview` | MobileDistrictAdminDashboardController.cs:32 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetProjectTargets | `/api/mobile/district-admin-dashboard/project-targets` | MobileDistrictAdminDashboardController.cs:167 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetReport | `/api/mobile/district-admin/district-report` | MobileDistrictAdminReportController.cs:76 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetAvailableYears | `/api/mobile/district-admin/district-report/available-years` | MobileDistrictAdminReportController.cs:100 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| AvenueOfServiceAllClubs | `/api/mobile/district-admin/district-report/avenue-of-service-all-clubs` | MobileDistrictAdminReportController.cs:108 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| AvenueOfServiceClubCount | `/api/mobile/district-admin/district-report/avenue-of-service-club-count` | MobileDistrictAdminReportController.cs:116 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetClubOfficersFromRi | `/api/mobile/district-admin/district-report/club-officers-ri` | MobileDistrictAdminReportController.cs:92 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetOcvGovReport | `/api/mobile/district-admin/district-report/ocv-gov` | MobileDistrictAdminReportController.cs:84 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard] |  |
| GetMyDistricts | `/api/mobile/district-calendar/my-districts` | MobileCalendarController.cs:236 | 1 | 200/1 | 200/1 | 200/1 | 200/1 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictCalendar | `/api/mobile/district-calendar/{districtId}` | MobileCalendarController.cs:259 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Get | `/api/mobile/districts/{districtId:int}/cmr-email-settings` | MobileDistrictCmrEmailSettingsController.cs:44 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [guard,me] |  |
| GetAutoQuestions | `/api/mobile/districts/{districtId}/awards/auto-questions` | MobileDistrictAwardsController.cs:79 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetCategories | `/api/mobile/districts/{districtId}/awards/categories` | MobileDistrictAwardsController.cs:41 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetClubPoints | `/api/mobile/districts/{districtId}/awards/club-points` | MobileDistrictAwardsController.cs:187 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDescription | `/api/mobile/districts/{districtId}/awards/description` | MobileDistrictAwardsController.cs:62 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetManualQuestions | `/api/mobile/districts/{districtId}/awards/manual-questions` | MobileDistrictAwardsController.cs:132 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictWeblinks | `/api/mobile/districts/{districtId}/weblinks` | MobileWeblinksController.cs:37 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MemberCampaigns | `/api/mobile/donations` | DonationsController.cs:170 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Search | `/api/mobile/find-rotarian` | FindRotarianController.cs:26 | 4 fixed | 200/0 | 200/0 | 200/0 | 200/0 | read + probe | Global member search (name, club, contact per privacy flags) across all districts. Now: own / managed clubs. |
| GetDetail | `/api/mobile/find-rotarian/{memberId}` | FindRotarianController.cs:187 | 4 fixed | 200 | 200 | 200 | 200 | read + probe | Any member card by id. Now 403 unless self or seen through an own / managed club. |
| GetCategories | `/api/mobile/goal-setting/categories` | MobileGoalSettingController.cs:47 | 1 | 200/4 | 200/4 | 200/4 | 200/4 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubGoalForm | `/api/mobile/goal-setting/clubs/{categoryId:int}` | MobileGoalSettingController.cs:84 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetComments | `/api/mobile/goal-setting/comments/{categoryId:int}/{districtId:int}` | MobileGoalSettingController.cs:299 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictMessageInbox | `/api/mobile/goal-setting/district-messages/inbox` | MobileGoalSettingController.cs:337 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictMessages | `/api/mobile/goal-setting/district-messages/{categoryId:int}/{districtId:int}` | MobileGoalSettingController.cs:319 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetDistrictGoalForm | `/api/mobile/goal-setting/districts/{categoryId:int}` | MobileGoalSettingController.cs:111 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictClubsGoalList | `/api/mobile/goal-setting/districts/{categoryId:int}/clubs` | MobileGoalSettingController.cs:258 | 1 | 200/0 | 200/4 | 200/0 | 200/4 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubGoalsExcel | `/api/mobile/goal-setting/goals-excel/clubs` | MobileGoalSettingController.cs:202 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetAllClubsGoalsExcel | `/api/mobile/goal-setting/goals-excel/clubs-all` | MobileGoalSettingController.cs:216 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictGoalsExcel | `/api/mobile/goal-setting/goals-excel/districts` | MobileGoalSettingController.cs:189 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetMonthWiseCategories | `/api/mobile/goal-setting/monthly/categories` | MobileGoalSettingController.cs:56 | 1 | 200/2 | 200/2 | 200/2 | 200/2 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubMonthly | `/api/mobile/goal-setting/monthly/clubs/{categoryId:int}` | MobileGoalSettingController.cs:139 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetClubMonthlyExcel | `/api/mobile/goal-setting/monthly/clubs/{categoryId:int}/excel` | MobileGoalSettingController.cs:243 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictMonthly | `/api/mobile/goal-setting/monthly/districts/{categoryId:int}` | MobileGoalSettingController.cs:162 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetDistrictMonthlyExcel | `/api/mobile/goal-setting/monthly/districts/{categoryId:int}/excel` | MobileGoalSettingController.cs:229 | 1 | 404 | 200 | 404 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetOverview | `/api/mobile/goal-setting/overview` | MobileGoalSettingController.cs:271 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| MyDuties | `/api/mobile/meeting-duties` | SpeakersController.cs:80 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Get | `/api/mobile/member-profile-options` | MobileMemberProfileOptionsController.cs:26 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Get | `/api/mobile/member-settings` | MobileMemberSettingsController.cs:36 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| GetMyDues | `/api/mobile/my-membership-dues` | MobileMembershipDuesController.cs:43 | 1 | 200/1 | 200/1 | 200/1 | 200/1 | probe: 200, no club or district id outside the caller's scope |  |
| GetMyDuesDetail | `/api/mobile/my-membership-dues/{duesId}` | MobileMembershipDuesController.cs:197 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [me] |  |
| GetNotifications | `/api/mobile/notifications` | MobileNotificationsController.cs:43 | 1 | 200/45 | 200/45 | 200/45 | 200/45 | probe: 200, no club or district id outside the caller's scope |  |
| Mine | `/api/mobile/participation-points` | ParticipationPointsController.cs:33 | 1 | 200/2 | 200/4 | 200/2 | 200/4 | probe: 200, no club or district id outside the caller's scope |  |
| Mine | `/api/mobile/prospect-tasks` | ProspectFollowUpController.cs:86 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| MemberList | `/api/mobile/surveys` | SurveysController.cs:114 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| MemberGet | `/api/mobile/surveys/{id:int}` | SurveysController.cs:117 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| MemberResults | `/api/mobile/surveys/{id:int}/results` | SurveysController.cs:128 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| MemberSheets | `/api/mobile/volunteers` | VolunteersController.cs:90 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| MySignups | `/api/mobile/volunteers/my-signups` | VolunteerExtrasController.cs:71 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetCategories | `/api/module-categories` | ModulesController.cs:52 | 3 | 200/7 | 200/7 | 200/7 | 200/7 | probe: same body for every role, no tenant ids |  |
| GetModules | `/api/modules` | ModulesController.cs:85 | 3 | 200/35 | 200/35 | 200/35 | 200/35 | probe: same body for every role, no tenant ids |  |
| GetModulesComingSoon | `/api/modules/coming-soon` | ModulesController.cs:136 | 3 | 200/35 | 200/35 | 200/35 | 200/35 | probe: same body for every role, no tenant ids |  |
| GetModule | `/api/modules/{id}` | ModulesController.cs:92 | 3 | 200 | 200 | 200 | 200 | probe: same body for every role, no tenant ids |  |
| GetModuleUsage | `/api/modules/{id}/usage` | ModulesController.cs:124 | 3 | 200 | 200 | 200 | 200 | probe: same body for every role, no tenant ids |  |
| List | `/api/officer-progression` | OfficerProgressionController.cs:66 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [none] |  |
| Candidates | `/api/officer-progression/candidates` | OfficerProgressionController.cs:86 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [none] |  |
| Pending | `/api/officer-progression/pending` | OfficerProgressionController.cs:75 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| List | `/api/payments/accounts` | PaymentAccountsController.cs:105 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetCollection | `/api/payments/collection` | PaymentAccountsController.cs:74 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Coverage | `/api/payments/coverage` | PaymentAccountsController.cs:115 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Overview | `/api/planning/districts/{districtId:int}` | PlanningController.cs:51 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Me | `/api/planning/me` | PlanningController.cs:48 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| State | `/api/planning/state` | PlanningController.cs:39 | 4 open | 400 | 400 | 400 | 400 | read + probe | Planning state (live / planning) of any district or club by id. Low sensitivity, no shared connection in the controller: left, owner decision. |
| Search | `/api/project-classification/search` | ProjectClassificationController.cs:34 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| PublicSearch | `/api/public/club/{clubId:int}/business-directory` | MemberMapController.cs:94 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| ClubCampaigns | `/api/public/club/{clubId:int}/donation-campaigns` | DonationsController.cs:188 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Upcoming | `/api/public/club/{clubId:int}/speakers` | SpeakersController.cs:84 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| Public | `/api/public/club/{clubId:int}/stories` | ClubStoriesController.cs:86 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetPublic | `/api/public/clubs/{clubId}/projects` | ProjectsController.cs:296 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| PublicCampaign | `/api/public/donations/{id:int}` | DonationsController.cs:178 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| Order | `/api/public/donations/{id:int}/order/{orderId}` | DonationsController.cs:206 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetEvidence | `/api/qa-docs/evidence/{**path}` | QaDocsController.cs:35 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetDoc | `/api/qa-docs/{name}` | QaDocsController.cs:23 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Club | `/api/rcc-goals/report/club/{clubId:int}` | RccGoalsReportController.cs:33 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| District | `/api/rcc-goals/report/district/{districtId:int}` | RccGoalsReportController.cs:25 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| RotaryGoals | `/api/rcc-goals/report/~/api/rcc-goals/rotary-goals` | RccGoalsReportController.cs:42 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [guard,me] |  |
| GetForClub | `/api/recipient-info/club/{clubId}` | RecipientInfoController.cs:31 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetForDistrict | `/api/recipient-info/district/{districtId}` | RecipientInfoController.cs:50 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| List | `/api/ri-codes` | RiCodesController.cs:29 | 1 | 200/2 | 200/2 | 200/2 | 200/2 | probe: 200, no club or district id outside the caller's scope |  |
| Preview | `/api/rollover/{scope}/{scopeId:int}` | YearRolloverController.cs:44 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| GetAllYears | `/api/rotary-years` | RotaryYearsController.cs:26 | 3 | 200/48 | 200/48 | 200/48 | 200/48 | probe: same body for every role, no tenant ids |  |
| GetCurrentYear | `/api/rotary-years/current` | RotaryYearsController.cs:33 | 3 | 200 | 200 | 200 | 200 | probe: same body for every role, no tenant ids |  |
| Get | `/api/settings/year-rule` | YearRuleSettingsController.cs:87 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Effective | `/api/settings/year-rule/effective` | YearRuleSettingsController.cs:130 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetMessages | `/api/settings/year-rule/messages` | YearRuleSettingsController.cs:259 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| Preflight | `/api/settings/year-rule/preflight` | YearRuleSettingsController.cs:371 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetClub | `/api/subscriptions/club/{clubId:int}` | SubscriptionsController.cs:30 | 4 fixed | 200 | 200 | 403 | 403 | read + probe | Any club's subscription state. Now 403 outside scope. |
| Executives | `/api/subscriptions/club/{clubId:int}/executives` | SubscriptionsController.cs:128 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetDistrict | `/api/subscriptions/district/{districtId:int}` | SubscriptionsController.cs:53 | 4 fixed | 200 | 200 | 403 | 403 | read + probe | Any district's subscription state. Now 403 outside own district(s). |
| GetOrder | `/api/subscriptions/orders/{orderId:long}` | SubscriptionsController.cs:95 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [SA,me] |  |
| Prices | `/api/subscriptions/prices` | SubscriptionsController.cs:102 | 1 | 200/0 | 200/0 | 200/0 | 200/0 | probe: 200, no club or district id outside the caller's scope |  |
| GetTenants | `/api/tenants` | TenantsController.cs:106 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetTenant | `/api/tenants/{districtId:int}` | TenantsController.cs:114 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin, code has Super Admin check |  |
| GetState | `/api/tenants/{districtId:int}/state` | TenantsController.cs:272 | 4 fixed | 200 | 200 | 403 | 403 | read + probe | Any district's planning state. Now 403 outside own district(s). |
| GetAll | `/api/themes` | ThemesController.cs:26 | 3 | 200/12 | 200/12 | 200/12 | 200/12 | probe: same body for every role, no tenant ids |  |
| Get | `/api/time-zone` | TimeZoneController.cs:23 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [none] |  |
| Availability | `/api/training-appointments/availability` | TrainingAppointmentController.cs:45 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Mine | `/api/training-appointments/mine` | TrainingAppointmentController.cs:63 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Quote | `/api/wallet/quote` | WalletController.cs:67 | 1? | 400 | 400 | 400 | 400 | not exercised (HTTP 400: needs a real id or parameter); heuristic from code flags [none] |  |
| CheckSubdomain | `/api/website-billing/check-subdomain` | WebsiteBillingController.cs:56 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| LatestOrder | `/api/website-billing/latest-order` | WebsiteBillingController.cs:96 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| OrderStatus | `/api/website-billing/order-status/{orderId:long}` | WebsiteBillingController.cs:86 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| Quote | `/api/website-billing/quote` | WebsiteBillingController.cs:48 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetAll | `/api/website-data-modules` | WebsiteDataModulesController.cs:21 | 3 | 200/9 | 200/9 | 200/9 | 200/9 | probe: same body for every role, no tenant ids |  |
| Me | `/api/youth/me` | YouthController.cs:46 | 1 | 200 | 200 | 200 | 200 | probe: 200, no club or district id outside the caller's scope |  |
| Years | `/api/youth/years` | YouthController.cs:42 | 3 | 200/6 | 200/6 | 200/6 | 200/6 | probe: same body for every role, no tenant ids |  |
| GetTemplates | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-email-templates` | MassEmailComposeController.cs:61 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ListAttachments | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-emails/{emailId:int}/attachments` | MassEmailComposeController.cs:104 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Get | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras` | WebsiteExtrasController.cs:26 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Search | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras/club/{clubId:int}/search` | WebsiteExtrasController.cs:69 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Sitemap | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras/club/{clubId:int}/sitemap` | WebsiteExtrasController.cs:73 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| RobotsTxt | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras/robots-txt` | WebsiteExtrasController.cs:91 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| SitemapXml | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras/sitemap-xml` | WebsiteExtrasController.cs:81 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Get | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras/{scope:regex(^(club|district)$)}/{ownerId:int}` | WebsiteExtrasController.cs:65 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetSettings | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages` | WebsiteLanguagesController.cs:26 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| GetItems | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages/{language}` | WebsiteLanguagesController.cs:37 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Get | `/api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages/{scope:regex(^(club|district)$)}/{ownerId:int}` | WebsiteLanguagesController.cs:73 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| ListGroups | `/api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contact-groups` | ContactsController.cs:105 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| List | `/api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts` | ContactsController.cs:50 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Duplicates | `/api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/duplicates` | ContactToolsController.cs:49 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| History | `/api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/{id:int}/merge-history` | ContactToolsController.cs:63 | 2 | 403 | 403 | 403 | 403 | probe: 403 for club and district admin |  |
| Documents | `/api/{scopes:regex(^(clubs|districts)$)}/{scopeId:int}/website-api/documents` | WebsiteApiKeysController.cs:64 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
| List | `/api/{scopes:regex(^(clubs|districts)$)}/{scopeId:int}/website-api/keys` | WebsiteApiKeysController.cs:34 | 1? | 404 | 404 | 404 | 404 | not exercised (HTTP 404: needs a real id or parameter); heuristic from code flags [none] |  |
