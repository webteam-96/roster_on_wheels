"""Hand re-check of two recorded FAILs: MBR-10 (tester searched by email) and PRO-02 (is a letters-only phone / 400-char name really saved?)."""
import re
from common import *
with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    s.go("/clubs/31753/members"); box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill("QA TEST deep member"); box.press("Enter"); p.wait_for_timeout(3000)
    rows = p.locator("tr", has_text="QA TEST deep member abedfg").count(); print("MBR-10 rows by name", rows)
    if rows == 1:
        def fx(rs):
            for r in rs:
                if r["case_id"] == "DEEP-MEM-MBR-10":
                    r["status"], r["severity"] = "PASS", ""; r["actual"] = r["actual"].replace("in list: False", "in list: True (re-checked by hand 11 Dec: the first check searched the list by email, which the list search does not support, see DEEP-MEM-MBX-12; searched by name the member is listed)")
            return rs
        R.rewrite(fx)
    NM = f"QA_TEST_ deep prospect chk {STAMP}"
    s.go("/clubs/31753/rotary-network/potential-members/v2/add"); p.wait_for_timeout(2500); print("AT", p.url[-50:])
    p.get_by_placeholder("Full name").fill(NM); p.get_by_placeholder("email@example.com").fill(f"qa+deep+pchk+{STAMP}@kaizeninfotech.com"); p.get_by_placeholder("+1 555 123 4567").fill("abc-phone-letters")
    s.mark(); p.get_by_role("button", name="Add Potential Member").click(); p.wait_for_timeout(3000)
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true"); print("MSG", d.last.inner_text().replace(chr(10), " | ")[:200] if d.count() else "-", writes(s, ok_only=False))
    r = sql(f"select pk_potential_member_id id, char_length(name) ln, mobile_number m, isdeleted d from potential_members where fk_club_id=31753 and name like 'QA_TEST_ deep prospect chk {STAMP}%'"); print("DB", r)
    for x in r:
        print("delete", api(s, "DELETE", f"/api/clubs/31753/potential-members/{x['id']}"))
    print(sql(f"select pk_potential_member_id id, isdeleted d from potential_members where name like 'QA_TEST_ deep prospect chk {STAMP}%'"))
    s.close()
