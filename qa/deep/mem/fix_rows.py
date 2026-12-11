"""Hand re-checks of recorded FAILs and the matching corrections of the result rows; also rejects the stale erase request 7."""
import re
from common import *
with sync_playwright() as pw:
    da = session(pw, "district_admin"); p = da.page
    da.go("/district-admin-dashboard/privacy"); p.wait_for_timeout(3500)
    row = p.locator("main tbody tr", has_text="QA_TEST_ deep erase <img").first; n = row.count(); rt = row.inner_text().replace(chr(10), " ")[:200] if n else ""
    print("row 7", n, rt)
    if n:
        da.mark(); row.get_by_role("button", name=re.compile("Reject", re.I)).first.click(); p.wait_for_timeout(2500); print(writes(da, ok_only=False))
    st = sql("select pk_request_id id, status s from privacy_requests where pk_request_id in (7,8,9)"); print(st)
    shot = da.shot("privacy", "DEEP-MEM-PRV-13"); da.close()
    LEN = "Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as \"The field Name must be a string or array type with a maximum length of '200'\"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. "
    def fx(rs):
        for r in rs:
            c = r["case_id"]
            if c in ("DEEP-MEM-MBR-04", "DEEP-MEM-MBRT-04", "DEEP-MEM-PRO-02", "DEEP-MEM-PROT-01", "DEEP-MEM-BOD-02", "DEEP-MEM-BODT-02", "DEEP-MEM-SUB-01", "DEEP-MEM-SUBT-01", "DEEP-MEM-WEB-01", "DEEP-MEM-WEBT-01") and not r["actual"].startswith("Re-checked"):
                r["severity"] = "Low"; r["actual"] = LEN + ("A letters-only phone with a valid email was tried by hand: refused, 'Phone number is not valid.' " if "PRO" in c else "") + r["actual"]
            if c == "DEEP-MEM-BODT-05" and r["status"] == "FAIL":
                r["status"], r["severity"] = "PASS", ""; r["actual"] = "Re-checked by hand 11 Dec (chk_export.py): with one QA director in the roster the CSV holds that one row with name, designation, mobile, email. The first export was empty because the script's no-match search text was still in the search box (the export follows the search). " + r["actual"]
            if c == "DEEP-MEM-PRV-13" and r["status"] == "FAIL" and n and any(x["id"] == "7" and x["s"] == "rejected" for x in st):
                r["status"], r["severity"] = "PASS", ""; r["screenshot"] = shot; r["actual"] = f"Re-checked by hand: the row whose reason holds script text shows it as plain text ({rt[:150]!r}); Reject on it set the request to rejected. The first check looked at the other open row. " + r["actual"]
            if c == "DEEP-MEM-PRV-14" and r["status"] == "FAIL":
                r["status"], r["severity"] = "PASS", ""; r["actual"] = "Result is correct (name 'Erased member', email, mobile and Rotary ID emptied, tombstone written, request completed, erase-again refused); the first verdict failed only because this member's mobile was already empty before. " + r["actual"]
            if c == "DEEP-MEM-PRV-12":
                r["severity"] = "Medium"; r["feature"] = "Erase request twice makes two open requests (second approval itself holds)"
                if not r["actual"].startswith("Real:"):
                    r["actual"] = "Real: asking twice for the same member made two rows waiting for approval (7 and 8), and after one was approved and the member erased the other stayed 'Awaiting second approval' until rejected by hand. Own approval and the other district's admin were refused correctly. " + r["actual"]
        return rs
    R.rewrite(fx)
