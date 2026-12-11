from common import *
import csv, collections
def fix(rows):
    for r in rows:
        c = r["case_id"]
        if c == "DEEP-DST-DRP-09": r["status"], r["severity"], r["notes"] = "PASS", "", "Re-checked: the 15 day range gives a real .docx (3,281 bytes, GET /district-report/avenue-word 200). For the 6 month range (over the 31 day limit on the card) no request is sent and no file comes; the script did not capture whether an inline message is shown."
        if c == "DEEP-DST-CGL-03": r["notes"] = r["notes"].replace("; the district-set goal field also answered 'Goals saved' for this value (not read back)", "") + " The district-set goal field refuses the same value (case DSG-03, 400)."
        if c == "DEEP-DST-DCG-16": r["severity"], r["notes"] = "High", "Re-checked twice (groups 494, 495, 498): the inline rename sends PUT /api/districts/1/committee/groups/{id} and gets 403, message 'Failed to rename group'; the name in SQL is unchanged. The API (DistrictModulesController.UpdateCommitteeGroup) runs the year guard with the year the screen sends; the inline rename sends none, so the guard refuses. A district admin cannot rename any group."
        if c == "DEEP-DST-DCG-14": r["notes"] = "Re-checked twice: mobile 'abc123' is saved and shown in the member list. Script text in the designation is stored and shown as text (nothing runs). Same weakness as DCM-04."
    return rows
R.rewrite(fix)
csv.field_size_limit(10 ** 8); rows = [r for r in csv.DictReader(open(Q / "results.csv", encoding="utf-8")) if r["case_id"].startswith("DEEP-DST-")]
print(collections.Counter(r["status"] for r in rows)); print(collections.Counter(r["case_id"][9:12] + ":" + r["status"] for r in rows if r["case_id"][9:12] in ("CMR", "DCG", "CRP", "DRP", "DSG")))
