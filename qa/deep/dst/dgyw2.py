from common import *
import json, re, sys
import apiclient as A
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; main = p.locator("main"); bodies = []
    p.on("request", lambda r: bodies.append((r.method, r.url.split("/api/")[-1], r.post_data)) if r.method != "GET" and "/api/" in r.url else None)
    P = "/settings/year-wise-admin-rights"; yw = lambda: sql("select pk_year_rule_setting_id id, fk_district_id, fk_club_id, IsEnabled, isdeleted from year_rule_scope_settings")
    case = lambda n, f, cat, st, ex, ok, act, sev="High", role="super_admin", shot=False: rec(s, f"DEEP-DST-YWR-{n:02d}", "year-wise-admin-rights", f, P, role, cat, "Super Admin > Year-wise admin rights: " + st, ex, ok, act, sev, shot=shot)
    live = lambda rows: [r for r in rows if r["isdeleted"] == "0" and r["fk_district_id"] == "483"]
    try:
        y0 = yw(); s.go(P); p.wait_for_timeout(2000); offb = main.get_by_role("button", name="Switch off for this district")
        main.get_by_text("Choose a district").first.click(); p.wait_for_timeout(800); p.keyboard.type("5657"); p.wait_for_timeout(2000); p.locator("[role=option]", has_text="District 5657").first.click(); p.wait_for_timeout(1000)
        s.mark(); bodies.clear(); offb.click(); p.wait_for_timeout(2500)
        print("YW after click dialogs", [d[:300] for d in p.locator("[role=dialog], [role=alertdialog]").all_inner_texts()], [a for a in s.api if not a.startswith("GET")])
        cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^Switch OFF$")); c1 = cb.last.inner_text(); cb.last.dblclick(); p.wait_for_timeout(2500); m = dismiss(s); y1 = yw(); t = main.inner_text(); i = t.find("Districts")
        print("YW OFF", c1, m, [a for a in s.api if not a.startswith("GET")], live(y1), bodies[-2:]); print("YW TEXT", t[i:i + 420].replace("\n", " / ")); print("YW BTN", [b.get_attribute("aria-label") or b.inner_text()[:30] for b in main.locator("button").all()][8:20])
        case(2, "Switch the year rule off for test district 5657", "functional", "choose District 5657, press 'Switch off for this district' (and confirm); select year_rule_scope_settings", "One row for district 483 with the rule off; listed under Districts",
             len(live(y1)) == 1 and live(y1)[0]["IsEnabled"] == "0", f"calls={[a for a in s.api if not a.startswith('GET')]}; confirm={c1!r}; message={m!r}; row={live(y1)}; list text={t[i:i + 160]!r}", shot=True)
        body = next((b for b in bodies if b[2]), None)
        if body:
            r = {role: A.call(body[0], "/api/" + body[1], role=role, body=json.loads(body[2]))[0] for role in ("district_admin", "club_admin")}
            case(3, "District and club admins cannot change the year rule", "authorization", f"district admin and club admin send {body[0]} /api/{body[1]}", "403 for both", all(v in (401, 403) for v in r.values()) and yw() == y1, f"statuses={r}; rows unchanged={yw() == y1}", role="district_admin")
        if live(y1):
            s.go(P); p.wait_for_timeout(2500); row = main.locator("li, tr").filter(has_text="5657"); print("YW ROW", row.count(), [x.inner_text()[:120] for x in row.all()[:3]], [b.get_attribute("aria-label") or b.inner_text()[:30] for b in row.locator("button, [role=switch]").all()])
            s.mark(); tgt = row.locator("button, label:has(input[role=switch])").last; tgt.click(); p.wait_for_timeout(2000); print("YW ON DLG", [d[:200] for d in p.locator("[role=dialog], [role=alertdialog]").all_inner_texts()]); cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Switch ON|Switch back|Remove|Yes|Confirm|Delete|Follow)", re.I)); c2 = cb.last.inner_text() if cb.count() else ""; cb.count() and cb.last.click(); p.wait_for_timeout(2500); dismiss(s); y2 = yw()
            print("YW ON", c2, [a for a in s.api if not a.startswith("GET")], live(y2))
            case(4, "Put district 5657 back on the platform rule (restore)", "functional", "press the control on the District 5657 row; select year_rule_scope_settings", "District 5657 has no live 'off' setting any more", not [r for r in live(y2) if r["IsEnabled"] == "0"], f"calls={[a for a in s.api if not a.startswith('GET')]}; district 483 rows now={live(y2)}", shot=True)
    except Exception as e: print("YW ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_yw_err.png"))
    print("YW now", yw())
    P = "/settings/district-governor"; dg = lambda: sql("select pk_id, fk_district_id, fk_year_id, fk_member_id, member_name, left(description, 80) d, isdeleted from district_governors order by 1 desc limit 4")
    case = lambda n, f, cat, st, ex, ok, act, sev="High", role="super_admin", shot=False: rec(s, f"DEEP-DST-DGV-{n:02d}", "district-governor", f, P, role, cat, "Super Admin > District Governor: " + st, ex, ok, act, sev, shot=shot)
    try:
        g0 = dg(); s.go(P); p.wait_for_timeout(2000); main.get_by_role("button", name="Add District Governor").click(); p.wait_for_timeout(1500); dlg = p.locator("[role=dialog]").last
        dlg.get_by_role("button", name=re.compile("Select district")).click(); p.wait_for_timeout(800); p.keyboard.type("5657"); p.wait_for_timeout(2000); print("DG OPTS", p.locator("[role=option]").all_inner_texts()[:5]); p.locator("[role=option]").filter(has_text="5657").first.click(); p.wait_for_timeout(800)
        dlg.locator("select").first.select_option(label="2026-27 (Current)"); p.wait_for_timeout(800)
        inp = dlg.get_by_placeholder("Search by name, mobile or email..."); inp.fill("QA_TEST_ Member Two"); p.wait_for_timeout(3000); dlg.get_by_text("QA_TEST_ Member Two").last.click(); p.wait_for_timeout(1000)
        ed = dlg.locator("[contenteditable=true]").first; ed.click(); p.keyboard.type("QA_TEST_ deep governor " + STAMP)
        s.mark(); bodies.clear(); dlg.locator("button").filter(has_text=re.compile("^Save$")).dblclick(); p.wait_for_timeout(3500); m = dismiss(s); g1 = dg(); new = [r for r in g1 if r["fk_district_id"] == "483" and r["isdeleted"] == "0"]
        print("DG ADD", [a for a in s.api if not a.startswith("GET")], m, new, str(bodies[-1:])[:300])
        for r in new: R.created("district_governors", r["pk_id"], "QA_TEST_ deep governor", "UI add", "delete on the same screen")
        s.go(P); p.wait_for_timeout(2500); lt = main.inner_text()
        case(2, "Add a governor for test district 5657 (double click Save)", "functional", "district 5657, year 2026-27, member QA_TEST_ Member Two, description, double click Save; select district_governors", "Exactly one row for district 483, shown in the list", len(new) == 1 and "5657" in lt,
             f"calls={[a for a in s.api if not a.startswith('GET')]}; message={m!r}; rows={new}; listed={'5657' in lt}; member picker offers members of every district", shot=True)
        body = next((b for b in bodies if b[2]), None)
        if body:
            r = {role: A.call(body[0], "/api/" + body[1], role=role, body=json.loads(body[2]))[0] for role in ("district_admin", "club_admin")}
            case(3, "District and club admins cannot add a governor", "authorization", f"district admin and club admin send {body[0]} /api/{body[1]} with my body", "403 for both", all(v in (401, 403) for v in r.values()) and len([x for x in dg() if x['fk_district_id'] == '483' and x['isdeleted'] == '0']) == len(new), f"statuses={r}", role="district_admin")
        # duplicate for the same district and year
        main.get_by_role("button", name="Add District Governor").click(); p.wait_for_timeout(1500)
        dlg.get_by_role("button", name=re.compile("Select district")).click(); p.wait_for_timeout(800); p.keyboard.type("5657"); p.wait_for_timeout(2000); p.locator("[role=option]").filter(has_text="5657").first.click(); p.wait_for_timeout(800)
        dlg.locator("select").first.select_option(label="2026-27 (Current)"); inp.fill("QA_TEST_ Member Two"); p.wait_for_timeout(3000); dlg.get_by_text("QA_TEST_ Member Two").last.click(); p.wait_for_timeout(800)
        s.mark(); dlg.locator("button").filter(has_text=re.compile("^Save$")).click(); p.wait_for_timeout(3000); m2 = dismiss(s); n2 = [r for r in dg() if r["fk_district_id"] == "483" and r["isdeleted"] == "0"]
        case(4, "A second governor for the same district and year is refused", "validation", "add again for 5657, 2026-27", "Refused with a message; still one row", len(n2) == 1, f"calls={[a for a in s.api if not a.startswith('GET')]}; message={m2!r}; live rows for district 483={len(n2)}", "Medium")
        for r in n2[1:] if len(n2) > 1 else []: R.created("district_governors", r["pk_id"], "QA_TEST_ deep governor dup", "UI add", "delete on the same screen")
        p.keyboard.press("Escape"); s.go(P); p.wait_for_timeout(2500); row = main.locator("tr", has_text="5657").first
        row.get_by_role("button", name="Edit district governor").click(); p.wait_for_timeout(2000); ed = dlg.locator("[contenteditable=true]").first; ed.click(); p.keyboard.press("Control+A"); p.keyboard.type("QA_TEST_ deep governor edited " + XSS)
        s.mark(); dlg.locator("button").filter(has_text=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3500); m3 = dismiss(s); g3 = [r for r in dg() if r["fk_district_id"] == "483" and r["isdeleted"] == "0"]; inj = p.locator("img[src='x']").count()
        case(5, "Edit the governor's description (with script text)", "functional", "Edit, replace the description with text holding " + XSS + ", save; select district_governors", "Saved; the script text is stored as text and nothing runs", bool(g3) and "edited" in g3[0]["d"] and inj == 0,
             f"calls={[a for a in s.api if not a.startswith('GET')]}; message={m3!r}; stored={g3[0]['d'] if g3 else None!r}; injected elements={inj}")
        for _ in range(len(g3)):
            s.go(P); p.wait_for_timeout(2500); row = main.locator("tr", has_text="5657").first; s.mark(); row.get_by_role("button", name="Delete district governor").click(); p.wait_for_timeout(1500)
            cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Delete|Remove|Yes|Confirm)", re.I)); cb.count() and cb.last.click(); p.wait_for_timeout(2500); dismiss(s)
        g4 = [r for r in dg() if r["fk_district_id"] == "483" and r["isdeleted"] == "0"]; s.go(P); p.wait_for_timeout(2000)
        case(6, "Delete the test governor", "functional", "Delete on the District 5657 row, confirm; select district_governors", "No live row for district 483; gone from the list; District 5656 governor untouched", not g4 and "5657" not in main.inner_text() and "Poonam" in main.inner_text(),
             f"calls={[a for a in s.api if not a.startswith('GET')]}; live rows for 483={g4}; 5656 row still listed={'Poonam' in main.inner_text()}")
    except Exception as e: print("DG ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_dg_err.png"))
    print("DG end", dg())
    s.close()
