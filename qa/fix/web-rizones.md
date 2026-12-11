# Web: RIZones parity fixes (11 Dec 2026)

Nothing committed, nothing deployed, nothing run against a live server. Local proof on the MySQL copy (127.0.0.1:3317), API on 5093, admin on 3018; both stopped, ports free.

| Item | What differed | Files | Test | Proof | State |
|---|---|---|---|---|---|
| WEB-1 Project Count report | Report missing in ROW (page entry and API route). | `row/api/Controllers/ReportsController.cs` (`GET api/admin/reports/club-project-count`, `ClubProjectCountSql`), `row/admin/src/app/settings/reports/page.tsx` | `row/api.Tests/ClubProjectCountReportTests.cs` (4), `WebRizonesParityTests.Project_count_report_is_a_super_admin_get_route` | API: Super Admin 200, 31,755 rows (every zone), district 5656 gives 4 rows, year 2025-26 works; District Admin 403, Club Admin 403. Browser: "Project Count" listed under Clubs, download gives `Project_Count_202627_<time>.xlsx`, 17 columns in the RIZones order and headings, ProjectCount a real number. `qa/evidence/web-rizones/WEB-1-list.png`, `WEB-1-after.png` | fixed |
| WEB-2 District Governor filters | District and year dropdowns used the full lists. | `row/admin/src/services/api.ts` (`getDistrictGovernorFilterDistricts`, `getDistrictGovernorFilterYears`), `row/admin/src/app/settings/district-governor/page.tsx` | none (two fetch wrappers and wiring; tsc + browser) | Browser: page calls `filter-districts` and `filter-years` (200); district list shows only 5656, year list only 2026-27, 2025-26, 2023-24. `WEB-2-filter-0.png`, `WEB-2-filter-1.png` | fixed |
| WEB-3 report file, layout | Same in both: title, portal line, subtitle, "Generated ... Total Records", blank row, header, rows, blank row, "Total: n record(s)"; link columns the same. | - | - | read of `ReportExcelWriter.cs` against `utils/csvExport.ts` | same |
| WEB-3 report file, numbers | RIZones writes counts and amounts as Excel numbers; ROW wrote every value as text (Sum did not work). | `row/admin/src/lib/reportNumeric.ts` (new, same key rule as RIZones), reports page | `row/admin/src/lib/reportNumeric.test.ts` (3) | downloaded Project Count file: ProjectCount cell type is number | fixed |
| WEB-3 Members: Addresses report | RIZones (2 Nov) gives one row per member with 33 columns (contact, profile, residence and business side by side, members with no address included). ROW had the older file: one row per address, 16 columns, no email / mobile / gender / dates / language / honorary / youth / joined, members without an address missing. | `ReportsController.cs` (`members-addresses`), reports page columns | covered by build + local run | API 200, 33 columns; browser download has the RIZones columns in order ("Pincode" reads "Postal code", ROW wording; Blood Group hidden by the instance switch) | fixed |
| WEB-3 other columns | All 47 reports compared by script. Only intended differences left: WhatsApp column (announcements), Category / Sub-Category (projects), "Pincode" label, reports of removed modules (zonal, moderators, PPH, categories, RI Director credits). | - | - | script diff of both report lists | different-intended |
| WEB-3 dates | RIZones prints "dd MMM yyyy, hh:mm am" in India time for every date; ROW prints date only for a plain date and uses the viewer's locale. | - | - | - | different-intended (users outside India) |
| 4. Members list | Rows query had lost the "hide members whose only clubs are inactive" filter that the total still used (count and rows could disagree). Sort (newest first), page size and search same. Viewer scope is the owner ruling. | `row/api/Services/MemberService.cs` | `WebRizonesParityTests.Members_list_rows_hide_the_same_members_as_its_total` | API 200, total 2,089, 20 rows | different-fixed |
| 4. Club members list (club page) | Same default order and page size 20. ROW adds an optional sort and search by email / Rotary ID. | - | - | - | different-intended |
| 4. Clubs list | Same order, page size 20, same filters. ROW: search also matches district number, list limited to the viewer's district(s), page cap. RIZones has an extra in-page "Filter results" box; ROW's redesigned page has none. | - | - | - | different-intended |
| 4. Districts list | Club total on each district counted inactive clubs; RIZones (21 Oct) leaves them out. Order, page size 20, filters same. In-page "Filter results" box as above. | `row/api/Services/DistrictService.cs` (list and detail) | `WebRizonesParityTests.District_club_total_leaves_out_inactive_clubs` | API: 5656 shows 4 clubs, database has 4 active | different-fixed |
| 4. Board of directors | List order and year condition same. See "Owner decisions" for a write-side gap. | - | - | - | same |
| 4. Past presidents | Same. | - | - | - | same |
| 4. Upcoming events | List, status (Published / Unpublished / Expired), paging same. ROW adds event type and series. | - | - | - | same |
| 4. Announcements | Same; WhatsApp parts removed. | - | - | - | same (different-intended for WhatsApp) |
| 4. Documents | Same; "ri" scope removed with the RI Director module. | - | - | - | same |
| 4. Membership dues list | RIZones hides dues of an inactive club / district (list, member list, reminders, public page and its member search, report, export). ROW had the helper `DuesLiveSql` but never called it. Order (newest first) same. | `row/api/Services/MembershipDuesService.cs` (8 places, same as RIZones less the 2 WhatsApp ones) | `WebRizonesParityTests.Membership_dues_lists_and_reports_skip_an_inactive_club_or_district` | API: list 200, 3 campaigns = 3 in the database (the copy has no inactive club) | different-fixed |
| 4. Club dues list | Same order and live-district conditions. | - | - | - | same |
| 4. Event payment links list | Same order (newest first). ROW also hides links of an inactive club. | - | - | - | same |
| 4. OCV list | Same. Year list comes from all Rotary years when the Club Monthly Report module is off. | - | - | - | same |
| 4. Club monthly report list | Same. Old server PDF route not in ROW (WEB-12, unused). | - | - | - | same |
| 4. Sub-groups | Same list. ROW adds duplicate-name and own-club checks. | - | - | - | same |
| 4. Weblinks | List same. Edit lacked the year-rights check that create, delete and the active switch have (RIZones has it on edit). | `row/api/Controllers/WeblinksController.cs` | `WebRizonesParityTests.Weblink_edit_checks_year_rights_like_create_and_delete` | build + test | different-fixed |

## Notes on WEB-1
- RIZones limits the report to "Zone 4" to "Zone 8". ROW's report has no zone filter: every live club of every zone, or of the picked district. Still Super Admin only, like the neighbouring reports.
- RIZones finds President / Secretary / Public Image Chair by designation ids 1 / 2 / 34. In ROW those ids are 1 / 4 / 11 (id 2 is Immediate Past President), so ROW finds them by name: "Club President", "Club Secretary", "Club Public Image Chair".
- All districts = 31,755 rows in one browser-built file; it took a few seconds locally.

## Owner decisions (not changed)
- Board of Directors: in RIZones, saving a President, Secretary or Executive Secretary on the board also gives that member the Club Admin role. ROW has the method (`EnsureOfficeHolderIsClubAdminAsync`) but never calls it on create / edit, so in ROW only the Club Leadership screen grants the role. Adding the two calls grants access rights, so it is left for the owner.
- `amountPaid` (Club Websites report) stays text in the Excel file in both products: the shared "ends with id" rule catches "Paid".

## Not covered
- AG reports page has its own "Members: Addresses" report (`AgReportsController`); not compared.
- Club Dues service: RIZones has one more live-club condition (line 1689, a WhatsApp bulk reminder); not in ROW, WhatsApp is removed.
- OCV document-type edit / delete: RIZones runs the year-rights check before the Super Admin check; ROW only the Super Admin check. No effect.
- Item 4 was compared by diffing the API list actions / services and the page calls (sort, page size, role / year / status conditions); pages were not clicked through in a browser.

## Checks
- `dotnet test row/api.Tests --artifacts-path C:/rowfix/web2`: Passed 1547, Failed 0, Skipped 4.
- `npx tsc --noEmit`: exit 0. `npx vitest run`: 69 files, 326 tests passed. `npx eslint` on changed files: 0 errors (existing warnings only).
