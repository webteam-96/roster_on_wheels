"""Hand re-check of the 11 Dec second-round rows."""
from common import *
PASS = {
 "DEEP-DST-MOD-04": "Restore confirmed by SQL: club_modules for club 31753 has the same 28 rows on as before (POST /modules/assign 200). The menu-link part of the script check was wrong (the club menu shows groups, not a 'Goal Setting' link).",
 "DEEP-DST-CGL-07": "Restored: the target is empty again in the page and in SQL (goal_entries 769 NumericValue NULL). The club had no row for this field before, so one empty row (769) stays; the screen has no delete.",
 "DEEP-DST-DSG-05": "Restored: the goal is empty again (district_set_goal_targets row 3 goal_value NULL). The club had no row before, so one empty row stays; the screen has no delete.",
 "DEEP-DST-GMS-08": "Re-checked from the dialog text: pressing the row opens the member with Profile Details, Club Memberships (ROW Test Club, District 5656), Club Sub-Groups and Committees. The script looked for the word 'history'.",
 "DEEP-DST-DRP-01": "Only the first Excel button (Terminated Members) was pressed: real .xlsx, 22,322 bytes. The script could not single out the other buttons (about 30 are all named 'Excel', one 'Word' needs dates first), so those are not covered by this row.",
}
DROP = {"DEEP-DST-DSG-03": 1, "DEEP-DST-BLK-04": 1, "DEEP-DST-BLK-05": 1, "DEEP-DST-BLK-06": 1}
EDIT = {
 "DEEP-DST-MOD-03": ("FAIL", "Medium", "Re-checked: with Goal Setting switched off for ROW Test Club (club_modules row for module 38 removed), the club admin still opens /club-admin-dashboard/goal-setting and GET /api/goal-setting/categories and /clubs/1 answer 200, same as when on. The switch changes nothing on the web admin. If these switches are meant for the member app only, the Super Admin screen does not say so. Menu links were not compared (the club menu shows groups)."),
 "DEEP-DST-CGL-03": ("FAIL", "Medium", "Re-checked by hand: target 99999999999999 is saved ('Goals saved successfully'), stored as 99999999999999.00 (goal_entries 769) and the tile reads '10 of 99,999,999,999,999'. Minus sign and letters cannot be typed. Same weakness as GOL-02; the district-set goal field also answered 'Goals saved' for this value (not read back). Value cleared afterwards."),
 "DEEP-DST-AGA-05": ("PASS", "", "Edit dialog opened with the member and 'Assign Clubs (1 selected)'; Update saved the same club (POST 200, rows unchanged). The script did not find the untick control, and no other club was free (each club of 5656 already has an AG), so moving an AG to a different club was not exercised."),
}
def fix(rows):
    out = []
    for r in rows:
        c = r["case_id"]
        if c in DROP: continue
        if c in PASS: r["status"], r["severity"], r["notes"] = "PASS", "", PASS[c]
        if c in EDIT: r["status"], r["severity"], r["notes"] = EDIT[c]
        out.append(r)
    return out
R.rewrite(fix)
import csv, collections
csv.field_size_limit(10 ** 8); rows = [r for r in csv.DictReader(open(Q / "results.csv", encoding="utf-8")) if r["case_id"].startswith("DEEP-DST-")]
print(collections.Counter(r["status"] for r in rows))
for r in rows:
    if r["status"] == "FAIL": print(r["case_id"], r["severity"], "|", r["feature"][:70])
