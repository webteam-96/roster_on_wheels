from common import *
import json, re, sys
import apiclient as A
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; main = p.locator("main"); bodies = []
    p.on("request", lambda r: bodies.append((r.method, r.url.split("/api/")[-1], r.post_data)) if r.method != "GET" and "/api/" in r.url else None)
    # ---- global member search: rest
    P = "/settings/global-member-search"
    case = lambda n, f, cat, st, ex, ok, act, sev="High", role="super_admin", shot=False: rec(s, f"DEEP-DST-GMS-{n:02d}", "global-member-search", f, P, role, cat, "Super Admin > Global Member Search: " + st, ex, ok, act, sev, shot=shot)
    try:
        s.go(P); p.wait_for_timeout(1500); b = main.get_by_role("button", name="Search")
        case(7, "Search with an empty box", "validation", "open the page, type nothing", "Search cannot be pressed", b.is_disabled(), f"Search button disabled={b.is_disabled()}", "Low")
        main.get_by_placeholder("Name, email, mobile, Rotary ID or club").fill("QA_TEST_ Member"); b.click(); p.wait_for_timeout(3500); s.mark()
        main.locator("tr", has_text="QA_TEST_ Member One").first.click(); p.wait_for_timeout(3500)
        d = p.locator("[role=dialog]"); t2 = d.last.inner_text() if d.count() else main.inner_text()
        if not d.count() and "history" not in t2.lower():
            ab = main.locator("tr", has_text="QA_TEST_ Member One").locator("button, a"); print("ROW ACTIONS", [x.get_attribute("aria-label") or x.inner_text() for x in ab.all()])
            if ab.count(): ab.first.click(); p.wait_for_timeout(3500); t2 = d.last.inner_text() if d.count() else main.inner_text()
        print("GMS DETAIL", p.url, "|", t2[:1000].replace("\n", " / ")); print("API", [a for a in s.api if "/api/" in a][-5:])
        case(8, "Open a member from the results", "functional", "press the row QA_TEST_ Member One", "The member's clubs, roles and history are shown", "ROW Test Club" in t2 and ("history" in t2.lower() or "role" in t2.lower()), f"url={p.url.split('/admin', 1)[-1]}; calls={[a for a in s.api if '/api/' in a][-3:]}; text={t2[:300]!r}", shot=True)
        r = {role: A.call("GET", "/api/admin/global-member-search?search=QA_TEST_+Member", role=role)[0] for role in ("district_admin", "club_admin", "QA_AG1")}
        case(9, "Other roles cannot call the global member search", "authorization", "district admin, club admin and AG call GET /api/admin/global-member-search?search=QA_TEST_+Member", "403 for all three", all(v in (401, 403) for v in r.values()), f"statuses={r}", role="district_admin")
        p.keyboard.press("Escape"); p.set_viewport_size({"width": 390, "height": 844}); s.go(P); p.wait_for_timeout(1500); main.get_by_placeholder("Name, email, mobile, Rotary ID or club").fill("QA_TEST_ Member"); main.get_by_role("button", name="Search").click(); p.wait_for_timeout(3000)
        over = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(10, "Global Member Search at phone width 390", "responsive", "search at 390 wide", "No sideways scroll of the page", over <= 4, f"page wider than screen by {over}px", "Low", shot=True); p.set_viewport_size({"width": 1440, "height": 900})
    except Exception as e: print("GMS ERR", str(e)[:400])
    # ---- year-wise admin rights on district 5657
    P = "/settings/year-wise-admin-rights"; yw = lambda: sql("select * from year_rule_scope_settings")
    case = lambda n, f, cat, st, ex, ok, act, sev="High", role="super_admin", shot=False: rec(s, f"DEEP-DST-YWR-{n:02d}", "year-wise-admin-rights", f, P, role, cat, "Super Admin > Year-wise admin rights: " + st, ex, ok, act, sev, shot=shot)
    try:
        y0 = yw(); print("YW start", y0); s.go(P); p.wait_for_timeout(2000)
        offb = main.get_by_role("button", name="Switch off for this district"); dis0 = offb.is_disabled()
        case(1, "Switch off needs a district first", "validation", "open the page, choose no district", "'Switch off for this district' cannot be pressed", dis0, f"button disabled={dis0}", "Low")
        main.get_by_text("Choose a district").first.click(); p.wait_for_timeout(800); p.keyboard.type("5657"); p.wait_for_timeout(2000); p.locator("[role=option]", has_text="District 5657").first.click(); p.wait_for_timeout(1000)
        s.mark(); bodies.clear(); offb.dblclick(); p.wait_for_timeout(3000); m = dismiss(s); y1 = yw(); new = [r for r in y1 if r not in y0]; t = main.inner_text()
        print("YW OFF", [a for a in s.api if not a.startswith("GET")], m, new, bodies[-2:]); i = t.find("Districts"); print("YW TEXT", t[i:i + 500].replace("\n", " / ")); print("YW BTN", s.form_dump()["buttons"])
        case(2, "Switch the year rule off for test district 5657 (double click)", "functional", "choose District 5657, double click 'Switch off for this district'; select year_rule_scope_settings", "One row for district 483 with the rule off; listed under Districts",
             len(new) == 1 and "5657" in t, f"calls={[a for a in s.api if not a.startswith('GET')]}; message={m!r}; new rows={new}; listed={'5657' in t}", shot=True)
        body = next((b for b in bodies if b[2]), None)
        if body:
            r = {role: A.call(body[0], "/api/" + body[1], role=role, body=json.loads(body[2]))[0] for role in ("district_admin", "club_admin")}
            case(3, "District and club admins cannot change the year rule", "authorization", f"district admin and club admin send {body[0]} /api/{body[1]}", "403 for both", all(v in (401, 403) for v in r.values()) and yw() == y1, f"statuses={r}; rows unchanged={yw() == y1}", role="district_admin")
        # switch back on: a button in the 5657 row
        s.go(P); p.wait_for_timeout(2500); rowb = main.locator("button").filter(has_text=re.compile("Switch (back )?on|Remove|Follow|Reset|Delete", re.I)); print("YW ROW BTNS", rowb.all_inner_texts(), [b.get_attribute("aria-label") for b in main.locator("button[aria-label]").all()][-8:])
        sw = main.locator("li, tr, div").filter(has_text=re.compile("5657")).locator("button, [role=switch], label:has(input[role=switch])").last
        s.mark(); (rowb.last if rowb.count() else sw).click(); p.wait_for_timeout(2500); confirm(s); dismiss(s); y2 = yw()
        print("YW ON", [a for a in s.api if not a.startswith("GET")], y2)
        left = [r for r in y2 if r not in y0]; eff = [r for r in left if any(v in ("0",) for k, v in r.items() if "enab" in k.lower() or "on" == k.lower()[-2:])]
        case(4, "Put district 5657 back on the platform rule (restore)", "functional", "remove the district's own setting; select year_rule_scope_settings", "District 5657 follows the platform default again", y2 == y0 or not eff, f"calls={[a for a in s.api if not a.startswith('GET')]}; rows now vs start: extra={left}", shot=True)
    except Exception as e: print("YW ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_yw_err.png")); print("YW now", yw())
    # ---- district governor on 5657
    P = "/settings/district-governor"; dg = lambda: sql("select * from district_governors order by 1 desc limit 5")
    case = lambda n, f, cat, st, ex, ok, act, sev="High", role="super_admin", shot=False: rec(s, f"DEEP-DST-DGV-{n:02d}", "district-governor", f, P, role, cat, "Super Admin > District Governor: " + st, ex, ok, act, sev, shot=shot)
    try:
        g0 = dg(); print("DG start", g0[:2]); s.go(P); p.wait_for_timeout(2000); main.get_by_role("button", name="Add District Governor").click(); p.wait_for_timeout(1500); dlg = p.locator("[role=dialog]").last
        sv = dlg.locator("button").filter(has_text=re.compile("^Save$")); s.mark()
        if not sv.is_disabled(): sv.click(); p.wait_for_timeout(1500)
        case(1, "Add District Governor with nothing chosen is refused", "validation", "Add District Governor, press Save with nothing chosen", "Not saved; district, year and member are required", dg() == g0 and dlg.is_visible(), f"Save disabled={sv.is_disabled()}; calls={[a for a in s.api if not a.startswith('GET')]}; dialog={dlg.inner_text()[-200:]!r}", "Medium")
        dlg.get_by_text("Select district").click(); p.wait_for_timeout(800); p.keyboard.type("5657"); p.wait_for_timeout(2000); print("DG OPTS", p.locator("[role=option]").all_inner_texts()[:5]); p.locator("[role=option]").filter(has_text="5657").first.click(); p.wait_for_timeout(800)
        dlg.locator("select").first.select_option(label="2026-27 (Current)"); p.wait_for_timeout(800)
        inp = dlg.get_by_placeholder("Search by name, mobile or email..."); inp.fill("QA_TEST"); p.wait_for_timeout(3000); print("DG MEMBERS", dlg.inner_text()[dlg.inner_text().find("Search Member"):][:400].replace("\n", " / "))
        inp.fill("a"); p.wait_for_timeout(3000); print("DG MEMBERS a", dlg.inner_text()[dlg.inner_text().find("Search Member"):][:400].replace("\n", " / "))
    except Exception as e: print("DG ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_dg_err.png"))
    print("DG end same", dg() == g0)
    s.close()
