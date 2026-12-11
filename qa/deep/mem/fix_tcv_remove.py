"""One-off: re-check in the screen that the removed Thane City View QA member is off the list, and correct DEEP-MEM-MBDT-01 (its first check read the 'Nobody matches <name>' message as the member still being listed)."""
import re
from common import *
with sync_playwright() as pw:
    s = session(pw, "super_admin"); p = s.page
    s.go("/clubs/1/members"); box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill("QA TEST deep member abfcbh"); box.press("Enter"); p.wait_for_timeout(3000)
    rows = p.locator("tr", has_text="QA TEST deep member abfcbh").count(); txt = p.locator("main").inner_text()[-160:]
    st, body = api(s, "GET", "/api/clubs/1/members?page=1&pageSize=20&search=QA%20TEST%20deep%20member%20abfcbh")
    print(rows, txt, st, body[:120])
    shot = s.shot("members", "DEEP-MEM-MBDT-01")
    if rows == 0 and '"totalCount":0' in body:
        def fx(rs):
            for r in rs:
                if r["case_id"] == "DEEP-MEM-MBDT-01":
                    r["status"], r["severity"] = "PASS", ""; r["actual"] = r["actual"].replace("gone from list: False", f"gone from list: True (re-checked: no row, list API totalCount 0; screen says {txt[-90:]!r})"); r["screenshot"] = shot
            return rs
        R.rewrite(fx)
    s.close()
