# port-D: Rotary.org sync worker parity (11 Dec)

Nothing committed, deployed or run against any server, database or Rotary.org. The sync worker was built only, never started.

| Finding | Verified | Files | Test | State |
|---|---|---|---|---|
| 19 (Medium): "members synced as on" date never written | True. RIZones `ClubMemberSweepWorker.cs` has `_confirmAllSynced` / `_confirmRids` (:52-53), `SaveClubSyncStatusAsync` (:1181) and calls at :283, :364, :1547. ROW had none of them, while `GoalSettingRotaryController.cs` reads the table. The table `rotary_org_club_member_sync_status` already exists in ROW (`row/api/Services/DatabaseInitializer.cs:3849`, `row/database/maintenance/2026-11-13-schema-catchup.sql` with its `-down.sql`), same columns: no schema change needed. | `row/workers/RotaryOrgSyncWorker/Services/ClubMemberSweepWorker.cs` (two fields, the method, three calls, `checkedRids`, resets in both `finally` blocks) | `row/api.Tests/PortDTests.cs` `Sweep_writes_the_per_club_member_sync_date_in_utc` | Fixed. Times written with `UTC_TIMESTAMP()`. The method keeps upstream's `CREATE TABLE IF NOT EXISTS` (identical definition) and never fails the sync (errors are logged). |
| 20 (Low): a sync can add a second home address row | True. RIZones :2436 maps Home to `Residence` and :2457-2462 treats `Residence` / `Residential` as one row. ROW mapped to `Residential` and matched `AddressType = @T` only, while ROW's API stores home rows as `Residence` (`row/api/Services/MemberService.cs:1118-1129`). | same worker file (the mapping line and the lookup query) | `PortDTests.Sweep_keeps_one_home_address_row` | Fixed. Existing `Residential` rows are found and updated in place (their type text is not rewritten, as upstream). |
| "Never IST" on goal source dates | True, and 4 places, not 3: `GoalSettingRotaryController.cs` :253, :263, :267, :274 added 330 minutes. The API's `UtcDateTimeConverter` then wrote the shifted value with "Z", so every viewer saw a time 5 h 30 min ahead. The admin readers (`row/admin/src/lib/goalRotaryLayout.ts` `dayLabel`, used by `cardSourceNote` and `components/cmr/CmrGoalPanels.tsx`) already do `new Date(v)` and print the viewer's local day. | `row/api/Controllers/GoalSettingRotaryController.cs` (the four `DATE_ADD(..., INTERVAL 330 MINUTE)` removed, nothing else) | `PortDTests.Goal_source_dates_are_not_shifted_to_ist` | Fixed in the API only. No admin file changed. |

## Checks

- `dotnet build row/workers/RotaryOrgSyncWorker --artifacts-path C:/rowfix/portD`: Build succeeded, 0 Warning(s), 0 Error(s).
- `dotnet test row/api.Tests --artifacts-path C:/rowfix/portD`: Passed! Failed 0, Passed 1614, Skipped 4, Total 1618.
- `npx tsc --noEmit`: not run, no admin file changed.

## Not checked (needs a real sync)

- That a daily delta, a reconcile and a full sweep each write the rows (the SQL was not executed anywhere).
- That a member with an existing `Residential` row gets it updated instead of a second row.
- The date shown on the Goal Setting cards and CMR goal panels in a browser.

## Notes

- Until the first sync after deploy, a club has no row in the status table, so its member cards read "Updated from Rotary.org" without a date (the API returns null for that club, as upstream).
- A sync time that falls exactly on 00:00:00 UTC is sent without a zone by `UtcDateTimeConverter` (its documented shortcut); the card shows only the day, so the effect is at most one day for that one second.
- `dgSync` in the same response reads `rotary_org_sync_requests.FinishedAt`, written with `NOW()` in `GoalRotarySyncController.cs`. Not touched: it is UTC only if the DB session is UTC (RowDb sessions are, per the converter's comment).
