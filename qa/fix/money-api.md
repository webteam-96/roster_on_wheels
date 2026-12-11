# Money API fixes (fixer "money", 11 Dec)

Scope: the 56 FAIL rows `DEEP-MNY-*` in `qa/results.csv`. Items fixed by round1 (see `round1-api.md`) were checked in the code and not redone.

| Case | Status | Files changed | Test added | Local proof (before -> after) |
|---|---|---|---|---|
| MDU-06, CDU-05 (3-decimal dues amount / rate rounded) | fixed: the shared money rule `ValueRules.Money` (used by every `[Money]` field) now refuses a third decimal | Services/ValueRules.cs | MoneyApiFixTests | POST /api/membership-dues 12.345: 200 -> 400; POST /api/club-dues 1.005: 200 -> 400 |
| INV-43 (invoice unit amount 1.005 rounded) | fixed: refused, same as ledger and receipts; product price too | Services/DuesInvoiceMath.cs, Services/DuesInvoiceService.cs | DuesInvoiceMathTests (changed), MoneyApiFixTests | POST /api/clubs/31753/invoices: 200 -> 400 |
| DON-29 (campaign goal 10.005 rounded) | fixed (goal and minimum amount) | Services/DonationService.cs | MoneyApiFixTests | POST donation-campaigns: 200 -> 400 |
| MDU-08, CDU-08, EPL-09 (invalid CC / approver email saved) | fixed: new `[EmailList]` (addresses separated by comma or semicolon) on CC and approver; `[OptionalEmail]` on the Google Sheet email | Services/ValueRules.cs, DTOs/InputRules.cs, DTOs/MembershipDuesDtos.cs, DTOs/ClubDuesDtos.cs, DTOs/EventPaymentLinkDtos.cs | MoneyApiFixTests | all three: 200 -> 400 |
| CDU-07 (district dues with empty Purpose) | fixed ([Required]) | DTOs/ClubDuesDtos.cs | MoneyApiFixTests | 200 -> 400 "Purpose is required." |
| ACC-14 (two payees, same name) | fixed (create and rename; case ignored) | Services/ClubAccountsService.More.cs | MoneyApiFixTests (source check) | second POST accounts/vendors: 200 -> 400 |
| MEA-09 (aged balances ignores invoices) | fixed: open hand-made invoices (not dues invoices, those are already counted from the fee row) are added with their due date | Services/ClubAccountsService.More.cs | MoneyApiFixTests | invoice 25.00 not yet due: report empty -> member 25.00 in Not due, total 25.00 |
| CRE-28 (pack with past expiry cannot be edited or deleted) | fixed for delete: an expired pack with no used credits can be deleted. Edit stays refused (see Owner decisions) | Services/CreditManagementService.cs | MoneyApiFixTests | DELETE expired unused pack: 400 -> 200; PUT: 400 (unchanged) |
| CIT-57 on edit (round1 did create) | fixed: an edit that moves a question onto an item its category already has is refused; a question left on its own item stays editable | Controllers/DistrictModulesController.cs | MoneyApiFixTests (source check) | PUT auto-questions/61 onto a taken item: 200 -> 400 |
| Registration type amount, vendor split amount, TRF amount | hardened with the same `[Money]` rule (no negative, limit, two decimals) | DTOs/EventPaymentLinkDtos.cs, DTOs/TrfContributionDtos.cs | MoneyApiFixTests | not replayed |
| MDU-04, MDU-09, MDU-11, MDS-03, CDU-03, CDU-13, CDU-44, TRF-04, CRE-01, 02, 04, 05, 07, WAL-21, EPL-02, 07, 30, 34, 35, CIT-22, 25, 26, 27, 34, 43, 50, 52, 53, 55, 56, 57 (create), SUB-09, GRL-03, MEM-17 | already fixed by round1 (checked in code; Round1ApiFixTests pass) | - | Round1ApiFixTests | see round1-api.md |
| MDX-03 (other club's admin edits fee / records offline payment) | already fixed in the working copy (WriteDeniedAsync on every write of MembershipDuesController) | - | TenantAndPagingSecurityTests | - |
| MDX-02 (CSV button gives an Excel file) | not API: the API sends an Excel workbook with the Excel content type; the admin pages in the working copy already save it as .xlsx. Button label is the admin fixer's | - | - | - |
| DWL-02 (blank district wallet page) | API is fine: GET /api/credit-management/district/1/balance 200 with data, GET /api/wallet/quote 200 as district admin. Left to the admin fixer | - | - | 200 / 200 |
| CDU-41 (non-synced clubs not listed) | API is fine on the copy: GET /api/club-dues/5/clubs?includeNonSynced=true gives 4 clubs, false gives 0. Left to the admin fixer (not replayed on the QA district, it is not in the copy) | - | - | 200, 4 rows |
| CIT-10 (Total Auto Points count column) | not API: footer row of admin `clubs/[id]/citation/v2/view.tsx`. Admin fixer | - | - | - |
| PHN-17 to PHN-22 | not mine (admin fixer) | - | - | - |

## Local proof

API on 127.0.0.1:5082, `row_prod_copy`, real sign-in as Super Admin, ROW Test Club admin (31753) and district admin. "Before" is the status in results.csv. Rows made locally (one payee, one invoice, one expired pack) were removed; API stopped.

## Checks

`dotnet test row/api.Tests --artifacts-path C:/rowfix/money`:
Passed!  - Failed: 0, Passed: 1408, Skipped: 4, Total: 1412

## Owner decisions

- Editing an expired credit pack: an edit would need a new future expiry and so bring expired credits back to life. Left refused; only delete of an unused expired pack is allowed.
- Older years hold several Auto questions on the same item in one category (district 5656, year 46: questions 59 and 60). They are data; nothing was changed.

## Unsure

- Every `[Money]` field now refuses a third decimal, including the ones round1 tagged outside money (OCV dues amount, goal entry value). A screen that sends a computed figure with more decimals would get 400; none found.
- Amounts inside the JSON text fields of the dues forms (VendorsJson, ClubOverridesJson) are not covered by the DTO rule.
- Validation messages name the field as coded ("DefaultPerMemberRate can have at most two decimal places.").
- Payee names already duplicated in a club stay; renaming one to a free name works.

## Follow-up after the client review (11 Dec, afternoon)

| Item | Status | Files changed | Test | Local proof |
|---|---|---|---|---|
| Goal entries `NumericValue` (all numeric goal types, any decimals) | [Money] taken off. DTO now refuses only a size beyond 999,999,999 either way (same ceiling as the district-set goal, `GoalFlowController.MaxGoalValue`); decimals are kept as the column stores them. A negative on a typed field is refused in `GoalSettingService.SaveEntriesAsync` before any write (400 "A goal figure cannot be negative."); a negative Computed field sent back by a client is ignored as before | DTOs/GoalSettingDtos.cs, Services/GoalSettingService.cs | MoneyApiFixTests; one assertion of Round1ApiFixTests changed (-1 at the DTO -> absurd value) | not replayed |
| Event payment link vendor split `SplitAmount` | [Money] taken off the DTO. `ValueRules.Split`: amount = money rule (two decimals); AmountType 2 = percentage above 0 up to 100, any decimals (33.333 accepted). Checked in `SaveVendorSplitsAsync` before the old rows are dropped; 400 from the controller | DTOs/EventPaymentLinkDtos.cs, Services/ValueRules.cs, Services/EventPaymentLinkService.cs, Controllers/EventPaymentLinksController.cs | MoneyApiFixTests | not replayed |
| District dues vendor `SplitAmount` (ClubDuesVendorDto, tagged by round1) | found in the sweep: the form works it out as rate x percentage, so it is not judged on decimals any more; 0 to 999,999,999.99 | DTOs/ClubDuesDtos.cs | MoneyApiFixTests | not replayed |
| Other [Money] fields (dues amounts and member fees, per-member rates, OCV dues amount, TRF amount, registration type amount) | looked at each: plain typed money, rule kept | - | - | - |

Checks: `dotnet test row/api.Tests --artifacts-path C:/rowfix/money`: Passed! - Failed: 0, Passed: 1430, Skipped: 4, Total: 1434
