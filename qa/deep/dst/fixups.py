"""Re-check outcome for rows that failed because of the test script, not the product (each looked at by hand: screenshot / page text / log)."""
from common import *
PASS = {  # case id -> note
 "DEEP-DST-AGV-01": "Re-checked: /ag-dashboard sends the AG to My Clubs (/ag-dashboard/clubs), which is the AG home. Not a bug.",
 "DEEP-DST-AGV-12": "Re-checked: /ag-dashboard/egovernance sends the AG to My Clubs; the page file has no content of its own. Not a bug.",
 "DEEP-DST-DAV-01": "Re-checked: /district-admin-dashboard opens its Overview tab (/overview). Not a bug.",
 "DEEP-DST-DAV-51": "Re-checked: pressing an export with no column chosen gives the message 'Choose at least one column, or a field to group by'. Correct refusal; real exports are cases REP-03..05.",
 "DEEP-DST-DAV-52": "Same as DAV-51.", "DEEP-DST-DAV-53": "Same as DAV-51.",
 "DEEP-DST-CAV-19": "Re-checked: correct refusal with no column chosen (club report builder).", "DEEP-DST-CAV-20": "Same as CAV-19.", "DEEP-DST-CAV-21": "Same as CAV-19.",
 "DEEP-DST-SAV-48": "Re-checked: the list is empty ('No sign-ups yet'), shown as a proper empty state. Mark paid could not be tried: there is no sign-up.",
}
DROP = {"DEEP-DST-CIT-02": 1, "DEEP-DST-DAV-08": 1, "DEEP-DST-DAV-14": 1, "DEEP-DST-DAV-15": 1, "DEEP-DST-SAV-04": 1, "DEEP-DST-SAV-68": 1}  # wrong button picked by the script; DAV-08 is re-done by hand as DMR-01/02
BLOCK = {"DEEP-DST-MOD-01": "The per-club module list opened for ROW Test Club (29 switches, 28 on) but the test could not press a switch (hidden checkbox control); nothing was changed (club_modules identical before and after, case MOD-02). Toggle not tested.",
         "DEEP-DST-CIT-01": "District awards (citation): the Categories tab and Add category dialog opened, but the script could not find the save button in the dialog; nothing was created. Category / question / club points entry not tested.",
         "DEEP-DST-DAV-60": "/goal-overviews sends a district admin to the district Overview; the page is not offered to this role, so it was not tested here.",
         "DEEP-DST-SAV-03": "/district-governors sends the Super Admin to Settings; the page is not offered to this role (district governors are kept under Settings > Districts > District Governor, case SAV-01).",
         "DEEP-DST-SAV-67": "/regional-leaders sends the Super Admin to Settings; not offered to this role."}
EDIT = {"DEEP-DST-CMR-05": ("Medium", "Re-checked by hand (screenshot qa/evidence/club-monthly-report/DEEP-DST-CMR-05.png): the draft preview shows only 'Back to the report' and 'Upload to District'. The 'Download PDF' and 'Download Word' buttons are in the page but hidden, so a club admin cannot download the month before uploading it to the district."),
        "DEEP-DST-CMR-06": ("Medium", "Same as CMR-05: 'Download Word' is in the page but hidden on the draft preview.")}
def fix(rows):
    out = []
    for r in rows:
        c = r["case_id"]
        if c in DROP: continue
        if c in PASS: r["status"], r["severity"], r["notes"] = "PASS", "", PASS[c]
        if c in BLOCK: r["status"], r["severity"], r["notes"] = "BLOCKED", "", BLOCK[c]
        if c in EDIT: r["severity"], r["actual"] = EDIT[c][0], EDIT[c][1]
        if c == "DEEP-DST-XDA-05": r["severity"] = "Medium"; r["notes"] = "Re-checked: the grant works on the API (case XDA-04) but the web admin has no place where the grantee can pick the granted district: no entry in the header, the dashboard or the district switcher, and /districts/483/... shows the grantee's own district shell. Unsure whether a screen for the grantee is planned for the app only."
        out.append(r)
    return out
R.rewrite(fix)
import collections, csv
csv.field_size_limit(10 ** 8); c = collections.Counter(); mods = collections.defaultdict(collections.Counter)
for r in csv.DictReader(open(Q / "results.csv", encoding="utf-8")):
    if r["case_id"].startswith("DEEP-DST-"): c[r["status"]] += 1; mods[r["case_id"][9:12]][r["status"]] += 1
print(dict(c)); print({k: dict(v) for k, v in sorted(mods.items())})
