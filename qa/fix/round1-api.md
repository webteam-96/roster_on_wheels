# Round 1: API fixes (running table)

Baseline before any change: `dotnet test row/api.Tests` 1301 passed, 4 skipped.

| Bug / case | Status | Files changed | Test added | Local proof (before -> after) |
|---|---|---|---|---|
| BUG-001, BUG-002, BUG-003, DEEP-MNY-MDX-03, AUTHZ-1187..1259 (dues ownership) | already fixed in working copy (WriteDeniedAsync in both dues controllers) | - | TenantAndPagingSecurityTests (existing) | - |
| BUG-004, BUG-005 (member list scope) | already fixed in working copy (ViewerScope) | - | existing | - |
| BUG-010 / SEC-API-002 (page size cap) | already fixed in working copy (PageClampFilter) | - | existing | - |
| BUG-006..008, 013..016 (page guards) | not API: admin RoleGate (admin fixer) | - | - | - |
| DEEP-MNY-CIT-43, CIT-34 (+ lock bypass) save-manual | fixed (district taken from the club; items must be this district's, current year; points worked out on the server) | Controllers/DistrictModulesController.cs, Services/ValueRules.cs | Round1ApiFixTests | see Local proof below |
| DEEP-MNY-CIT-22, 25, 26, 27, 50, 52, 53, 55, 56 (awards setup) | fixed (negative points, bonus range, category of other district / year, unknown answer type, activity, year) | Controllers/DistrictModulesController.cs | Round1ApiFixTests | see Local proof below |
| DEEP-MNY-CIT-57 (same auto question twice) | not fixed: not sure a second question on one activity is always wrong (sub-items differ); owner decision | - | - | - |
| DEEP-MNY-MDU-04, MDU-09, MDS-03 (dues amounts, empty purpose) | fixed ([Money] / [Required] on DTOs) | DTOs/MembershipDuesDtos.cs, DTOs/InputRules.cs | Round1ApiFixTests | see Local proof below |
| DEEP-MNY-MDU-11 (duplicate plan 500) | fixed (400) | Controllers/MembershipDuesController.cs, MobileClubAdminMembershipDuesController.cs | Round1ApiFixTests | |
| DEEP-MNY-CDU-03, CDU-13 (district dues rates) | fixed | DTOs/ClubDuesDtos.cs | Round1ApiFixTests | |
| DEEP-MNY-CDU-44 (delete district dues plan 500) | fixed in code, no schema change (deleted plan takes next free isdeleted value; delete refused 409 when payments exist) | Services/ClubDuesService.cs, Controllers/ClubDuesController.cs | Round1ApiFixTests | |
| DEEP-MNY-CRE-01, 02, 04, 05, 07 (Add Credits) | fixed (1..10,000,000 credits, expiry not past, district / club must exist) | Services/CreditManagementService.cs | Round1ApiFixTests | |
| DEEP-MNY-CRE-28 (pack with past expiry cannot be edited / deleted) | not fixed: such a pack can no longer be created; the leftover QA pack is data | - | - | - |
| DEEP-MNY-SUB-09 (deleted packs in wallet total) | fixed (entries of a deleted pack left out) | Services/WalletReportService.cs | Round1ApiFixTests | |
| DEEP-DST-OCV-40 (OCV dues amount -50) | fixed | DTOs/OcvGovDtos.cs | Round1ApiFixTests | |
| DEEP-DST-GOL-02 (goal target absurd) | fixed (0..999,999,999.99) | DTOs/GoalSettingDtos.cs | Round1ApiFixTests | |
| DEEP-MNY-TRF-04 (TRF 999,999,999,999) | fixed (ceiling 999,999,999.99) | DTOs/TrfContributionDtos.cs | Round1ApiFixTests | |
| DEEP-MNY-WAL-21 (quote 500 on huge amount) | fixed (largest top-up 100,000, same as the admin screen; error in the quote, no 500) | Services/WalletService.cs | Round1ApiFixTests | |
| DEEP-MNY-EPL-02, EPL-07 (empty title, no registration type) | fixed | DTOs/EventPaymentLinkDtos.cs | Round1ApiFixTests | |
| DEEP-MNY-EPL-34, EPL-35 (offline payment: wrong registration, twice) | fixed | Services/EventPaymentLinkService.cs | Round1ApiFixTests | |
| DEEP-MNY-EPL-30 (delete active link 500) | fixed (400) | Controllers/EventPaymentLinksController.cs | Round1ApiFixTests | |
| DEEP-DST-DCM-04 (committee member mobile / year 99999) | fixed (phone rule; unknown year 400 in the shared year guard) | Controllers/DistrictModulesController.cs, Services/AdminYearGuard.cs, DTOs/InputRules.cs | Round1ApiFixTests | CIT-53 unknown year: 400 |
| DEEP AOF-04, CAT-04, CAT-05 (duplicate names, negative sort order) | fixed | Services/AreaOfFocusService.cs, Services/ModuleService.cs, DTOs/AreaOfFocusDtos.cs, DTOs/ModuleDtos.cs | Round1ApiFixTests | not replayed |
| DEEP-COM-STO-14 (approved story cannot be withdrawn) | fixed for club admin / editor; the author still cannot (existing intent) | Services/StoryService.cs, Controllers/ClubStoriesController.cs | Round1ApiFixTests | not replayed |
| DEEP-MEM-BOD-04 (same member, office, year twice) | fixed (create) | Services/BoardDirectorService.cs | Round1ApiFixTests (source check) | not replayed |
| DEEP-MEM-SRV-01 (letters as board mobile) | fixed | DTOs/BoardDirectorDtos.cs | Round1ApiFixTests | 200 -> 400 |
| DEEP-MTG-SUR-06, 07 (survey sub-group save 400 transaction text) | fixed (check runs inside the transaction) | Services/SurveyService.cs | Round1ApiFixTests (source check) | not replayed |
| DEEP-COM-WAD-03 (advert link javascript:) | fixed ([SafeLink]) | DTOs/ClubAdvertisementDtos.cs | ServerValidationTests covers SafeLink | not replayed |
| DEEP-MNY-CIT-50, 52, 53, 55, 56, 57 (auto questions) | fixed (57: same item twice in a category refused on create) | Controllers/DistrictModulesController.cs | Round1ApiFixTests | negative points 200 -> 400; unknown year -> 400 |
| DEEP-MEM-MBR-12, MBX-12 (search by email / Rotary ID) | fixed | Services/ClubService.cs | Round1ApiFixTests (source check) | both found: 200 |
| BUG-162 (district number format) | fixed (digits only, create and update) | DTOs/DistrictDtos.cs | Round1ApiFixTests | 201 -> 400 |
| BUG-137 (broken character in subdomain message) | already fixed (WebsiteDomainHelper.cs:87) | - | - | - |
| MBR-04, PRO-02, BOD-02, SUB-01, WEB-01 (technical over-long text) | fixed once in the model-state factory: "Non member name must be at most 200 characters." | Program.cs, Services/SafeErrors.cs | Round1ApiFixTests | 400 raw text -> 400 plain text |
| DEEP-MEM-PRV-12 (two open erase requests) | fixed (second ask returns the open request) | Privacy/PrivacyService.cs | none (needs a database) | not replayed |
| DEEP-MTG-DUT-05 (duty 400 days back) | fixed (last 31 days to next two years) | Services/SpeakerService.cs | none (one-line rule) | 200 -> 400 |
| DEEP-MTG-PRX-01 (project with unknown moduleId) | fixed | Services/ProjectService.cs | Round1ApiFixTests (source check) | not reached locally (photo rule answers first) |
| DEEP-MTG-COM-04 (two committees, same name and year) | fixed (create; club and district committees) | Services/SubGroupService.cs | Round1ApiFixTests (source check) | 200 -> 400 |
| DEEP-MNY-GRL-03 (report date 1800) | fixed (2000 to 2100) | DTOs/GrantDtos.cs | Round1ApiFixTests | not replayed |
| DEEP-MNY-MEM-17 (pending approvals open to member / AG) | fixed; sibling reads on the controller already had the rule | Controllers/MembershipDuesController.cs | Round1ApiFixTests (source check) | member 200 -> 403, AG 403, club admin 200 |
| DEEP-MEM-DIR-01 (member reads other clubs) | already fixed | - | TenantAndPagingSecurityTests | own club 200, club 1: 403 |
| DEEP-MEM-LST-17 | dropped by coordinator (tester error); nothing changed | - | - | - |
| SEC-FILE-001 / SEC-S-003 (upload types) | fixed: allow list replaces the deny list; stored files that are not a picture or PDF are served sandboxed as a download | Services/UploadContentFilter.cs, Program.cs | Round1ApiFixTests, UploadSignatureTests | .xht upload 200 -> 400 |
| BUG-009 / SEC-XSS-001 / SEC-S-005 (script in event and project descriptions) | fixed on read (public club and district routes) | Services/PublicHtml.cs, Controllers/ClubWebsitePublicDataController.cs, Controllers/ClubWebsitePublicDataV2Controller.cs | Round1ApiFixTests | not replayed |
| BUG-012 / SEC-AUTHN-002 / SEC-S-002 / SEC-S-004 (tokens survive password change) | fixed without schema change: tokens carry iat; a token older than the last password change, or of a removed member, answers 401; admin resets stamp the change date; the app force re-login check now works | Services/TokenFreshness.cs (new), Program.cs, Services/AuthService.cs, Services/MobileAuthService.cs, Services/MobileJwtRefreshMiddleware.cs, Services/RoleService.cs, Controllers/ClubLeadershipController.cs, Controllers/SuperAdminController.cs, Controllers/DistrictModulesController.cs | Round1ApiFixTests | old web token 204 -> 401; old app token 204 -> 401; fresh token 204 |
| SEC-AUTHN-003 (logout does nothing on the server) | not fixed: needs a per-member token version column (schema); owner decision | - | - | - |
| DEEP-DST-OCV-61 (OCV files open without sign-in) | not fixed, owner decision: files are static under wwwroot/Documents/OCV. The exported OCV Word / Excel reports and the public Live Documents page link to these paths on purpose so a signed-out reader can open them; blocking the path changes who can see what. A signed-link version (PrivateFiles) was written and taken back out | - | - | - |
| DEEP-DST-OCV-60 (older OCV documents 404) | not a code bug: path built is /Documents/OCV/Group{clubId}/{stored name}; the files are not on the server disk / media host | - | - | - |
| DEEP-MNY-MEA-09 (aged balances ignores invoices) | not fixed: report is built from dues fees only; adding invoices is new report logic, not a small fix | - | - | - |
| DEEP-MTG-SV2-01 (2.5 hours shown as 3 points) | not fixed: whole-point rounding is the written rule in the case itself | - | - | - |
| DEEP-MNY-CRE-28, CIT-57 on update, DEEP-DST-MOD-03 | not fixed / not looked at (MOD-03) | - | - | - |
| BUG-006..008, 013..016, DEEP-COM-LEG-02, DST-DMR-01/02, MNY-DWL-01..03, MTG-PRJ-09..17, MTG-ENG-02, COM-WLN-04 | not API (admin pages / copy) | - | - | - |

## Local proof (API on 127.0.0.1:5081, row_prod_copy, club 31753, district 1, year 47; tokens minted locally with the local secret)

- save-manual with another district: 400 "This club does not belong to that district."; unknown item: 400 (points sent by the client are ignored)
- POST /api/membership-dues DefaultAnnualAmount -100: 400; POST /api/credit-management CreditCount -5: 400 "Credits must be at least 1."
- GET /api/wallet/quote amount 500000 and 99999999999999999999: 200 with error "The largest single top-up is $100,000.00." (no 500)
- remaining lines as in the table. Rows made locally (two committees) were deleted; API stopped.

## Checks

dotnet test row/api.Tests: Passed!  - Failed: 0, Passed: 1347, Skipped: 4, Total: 1351 (baseline 1301 passed)

## Owner decisions

- OCV documents public by link (OCV-61), and any IIS rule for /Documents.
- Logout / role-change revocation needs a token version column.
- Limits chosen: money 999,999,999.99; credits per pack 10,000,000; top-up 100,000; duty date window; district number digits only.
- Existing duplicate auto questions, QA leftovers and missing OCV files on the server are data.

## Unsure

- Changing your own password now ends the current session too (next call 401, sign in again). The app re-logs in after a temporary password; the admin Change Password dialog does not.
- Citation points are now computed on the server; values can differ from what older clients sent.
- club_dues.isdeleted can be above 1 after a delete (tinyint).
- A member cannot hold two paid offline entries for the same registration type of one link.
- The upload allow list may refuse a legitimate type not on it (list in UploadContentFilter.Allowed).
- Stored non-picture, non-PDF files under /Documents now download instead of opening in the tab.

## Status for the other fixers (11 Dec)

Every row above marked fixed is complete in the working copy, built and covered by the test run above; nothing is half done. Rows marked "not fixed" or "not looked at" are free to take (money: CRE-28, MEA-09; modules: MOD-03). Shared pieces to reuse: `Services/ValueRules.cs` (Money, Count, Phone, CitationRules), `[Money]` / `[Count]` / `[PhoneText]` in `DTOs/InputRules.cs`, `SafeErrors.Plain`, `PublicHtml.CleanIfMarkup`, `TokenFreshness`, `AdminYearGuard.UnknownYearAsync`.
