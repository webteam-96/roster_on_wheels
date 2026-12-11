from common import *
import re
P = "/district-admin-dashboard/district-set-goals"; row = lambda: sql("select pk_id, goal_value from district_set_goal_targets where fk_club_id=31753 and fk_year_id=47")
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); ins = lambda: main.locator("input[type=text], input[type=number], input:not([type])")
    def open_club():
        s.go(P); p.wait_for_timeout(3000); main.get_by_text("Set Goals", exact=True).first.click(); p.wait_for_timeout(2000)
        main.get_by_placeholder("Type a club name").fill("ROW Test"); p.wait_for_timeout(2000); main.locator("li").filter(has_text="ROW Test Club").last.click(); p.wait_for_timeout(2500)
        return [n for n, i in enumerate(ins().all()) if i.is_editable() and i.get_attribute("placeholder") != "Type a club name"][0]
    r0 = row(); k = open_club(); t = ins().nth(k); orig = t.input_value(); t.fill("99999999999999"); typed = t.input_value(); s.mark(); main.get_by_role("button", name="Save goals").click(); p.wait_for_timeout(3500); m = dismiss(s)
    calls = [a for a in s.api if not a.startswith("GET")]; r1 = row(); k = open_club(); shown = ins().nth(k).input_value(); s.shot("district-set-goals", "DEEP-DST-DSG-03")
    bad = any(x["goal_value"].startswith("99999999999999") for x in r1)
    rec(s, "DEEP-DST-DSG-03", "district-set-goals", "District set goal: 14-digit value", P, "district_admin", "validation", "District admin > District Set Goals > Set Goals > ROW Test Club: type 99999999999999 in the first goal (Members), Save goals; select district_set_goal_targets; reopen",
        "Refused, or limited to a sensible number", not bad, f"typed={typed!r}; calls={calls}; message={m!r}; SQL={r1}; shown on reopen={shown!r}", "Medium")
    t = ins().nth(k); t.fill(orig); main.get_by_role("button", name="Save goals").click(); p.wait_for_timeout(3500); dismiss(s); print("START", r0, "AFTER", r1, "RESTORED", row(), "orig", repr(orig))
    s.close()
