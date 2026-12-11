"""Wrong values on the v2 project form (community service) and the club-service meeting form."""
import sys
_argv = sys.argv; sys.argv = [sys.argv[0], "__none__"]
exec(open("prj2.py", encoding="utf-8").read().rsplit("with sync_playwright() as pw:", 1)[0])
with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page; hook_bodies(s); p.route("**/api/clubs/*/projects**", guard); rec = Rec("PJ3", "service-projects", "club_admin")
    try:
        for folder, T, numvals in (("community-service", f"QA_TEST_ deep CMX {STAMP}", ["-5", "-1", "99999999999", "-3", "-2", "-9"]), ("club-service", f"QA_TEST_ deep CSX {STAMP}", ["-4", "250"])):
            ADD = f"/clubs/{CLUB}/{folder}/v2/add"
            try:
                s.go(ADD); p.wait_for_timeout(1800); m = p.locator("main")
                ti = m.locator("input[maxlength='50']").first; ti.fill(T + " " + LONG); tlen = len(ti.input_value())
                ta = m.locator("textarea").first; ta.fill("QA_TEST_ " + "x" * 1400); dlen = len(ta.input_value()); ta.fill(f"QA_TEST_ description {XSS}"); ti.fill(T)
                if folder == "community-service":
                    set_blocks(p, VARIANTS["A"], T); by_label(p, "Amount Sanctioned", "-100"); by_label(p, "Global Grant Number", "abc")
                fill_form(p, T); fill_form(p, T, files=False)
                nm = m.locator("input[type=number]"); shown = []
                for i in range(nm.count()):
                    if nm.nth(i).is_visible() and not nm.nth(i).is_disabled():
                        nm.nth(i).fill(numvals[min(len(shown), len(numvals) - 1)]); shown.append(nm.nth(i).input_value())
                if folder == "community-service":
                    by_label(p, "Amount Sanctioned", "-100")
                s.mark(); m.get_by_role("button", name=re.compile("^Save")).last.click(); p.wait_for_timeout(5000); e1 = (dlgok(p) + " " + err_text(p)).strip()
                rows = sqlrows(f"select pk_project_id id, project_cost cost, direct_beneficiaries ben, man_hours mh, rotarians_involved ri, amount_sanctioned san, global_grant_number gg, attendance att, attendance_percentage pct from rotary_projects_2026_27 where fk_club_id={CLUB} and title='{T}'")
                rec.add(s, f"{folder} v2 form: over-long text is cut and negative / huge numbers are refused", "validation", f"{ADD}: 340 characters in Title, 1400 in Description; then every number field = negative or huge ({numvals}), sanctioned amount -100, grant number 'abc'; Save",
                        "Title stops at 50, description at 1000; the save is refused and says which number is wrong", tlen <= 50 and dlen <= 1000 and not rows, f"title kept {tlen} chars, description {dlen}; number fields after typing {shown}; screen said '{e1[:200]}'; rows saved {rows}", "Medium", T, route=ADD)
            except Exception as e:
                rec.add(s, f"{folder} v2 form wrong values", "validation", "see script", "driven", False, "", blocked="script error: " + str(e)[:200], route=ADD)
            sweep(folder)
    finally:
        s.close()
