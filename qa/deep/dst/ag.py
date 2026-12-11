from common import *
import json, re
import apiclient as A
ag = lambda: sql("select id, fk_member_id, fk_club_id from district_ag where fk_district_id=1 and fk_year_id=47 and isdeleted=0 and is_active=1 order by fk_member_id, fk_club_id")
key = lambda rows: sorted((r["fk_member_id"], r["fk_club_id"]) for r in rows)
P = "/district-admin-dashboard/ag"
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); dlg = p.locator("[role=dialog]").last
    bodies = []; p.on("request", lambda r: bodies.append((r.method, r.url.split("/api/")[-1], r.post_data)) if r.method != "GET" and "/api/" in r.url else None)
    start = ag(); print("START", key(start))
    def case(cid, feature, cat, steps, exp, ok, actual, sev="High", role="district_admin"): rec(s, f"DEEP-DST-AGA-{cid:02d}", "ag", feature, P, role, cat, "District admin > Assistant Governors: " + steps, exp, ok, actual, sev)
    def remove(name):
        s.go(P); p.wait_for_timeout(2000); s.mark(); main.get_by_role("button", name="Remove " + name).click(); p.wait_for_timeout(1200)
        print("REMOVE DLG", [d[:200] for d in p.locator("[role=dialog], [role=alertdialog]").all_inner_texts()])
        b = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Remove|Delete|Yes|Confirm|OK)", re.I))
        if b.count(): b.last.click()
        p.wait_for_timeout(2500); dismiss(s); return [a for a in s.api if not a.startswith("GET")]
    def add(search, pick, dbl=False):
        s.go(P); p.wait_for_timeout(2000); main.get_by_role("button", name="Add AG").click(); p.wait_for_timeout(1500)
        dlg.get_by_placeholder("Search by name, mobile, email...").fill(search); p.wait_for_timeout(3000)
        dlg.get_by_text(pick, exact=True).last.click(); p.wait_for_timeout(1500)
        opts = dlg.inner_text().split("Assign Clubs")[-1][:300].replace("\n", " / "); print("CLUB OPTIONS", opts)
        dlg.get_by_placeholder("Search clubs...").fill("QA_TEST_ Club"); p.wait_for_timeout(1500)
        dlg.get_by_text("QA_TEST_ Club C").last.click(); p.wait_for_timeout(1000)
        s.mark(); b = dlg.locator("button").filter(has_text=re.compile("^Add$"))
        (b.dblclick if dbl else b.click)(timeout=6000); p.wait_for_timeout(3500); dismiss(s)
        return opts, [a for a in s.api if not a.startswith("GET")]
    try:
        calls = remove("QA_TEST_ AG One"); a1 = ag()
        case(3, "Remove an AG (QA_TEST_ AG One)", "functional", "press Remove on QA_TEST_ AG One and confirm; select district_ag", "Row for member 2218 gone, other AGs untouched",
             ("2218", "31768") not in key(a1) and len(a1) == len(start) - 1 and "QA_TEST_ AG One" not in main.inner_text(), f"calls={calls}; live rows now={key(a1)}; still in list={'QA_TEST_ AG One' in main.inner_text()}")
        opts, calls = add("QA_TEST_ Member", "QA_TEST_ Member One", dbl=True); a2 = ag(); new = [r for r in a2 if r["fk_member_id"] not in ("2210", "2218")]
        print("ADD BODY", [b for b in bodies if b[0] == "POST"][-2:])
        case(4, "Add an AG with one club (double click on Add)", "functional", "Add AG, search 'QA_TEST_ Member', pick QA_TEST_ Member One, tick QA_TEST_ Club C, double click Add; select district_ag", "Exactly one new row (member, club 31768), shown in the list; only free clubs offered",
             len(new) == 1 and new[0]["fk_club_id"] == "31768" and "QA_TEST_ Member One" in main.inner_text(), f"calls={calls}; new rows={new}; clubs offered={opts[:160]!r}; in list={'QA_TEST_ Member One' in main.inner_text()}")
        # edit: change clubs
        s.go(P); p.wait_for_timeout(2000); main.get_by_role("button", name="Edit QA_TEST_ Member One").click(); p.wait_for_timeout(2000)
        et = dlg.inner_text()[:500].replace("\n", " / "); print("EDIT DLG", et)
        print("EDIT CTRL", p.evaluate("() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] button, [role=dialog] [role=checkbox], [role=dialog] label')].filter(e=>e.offsetWidth).slice(0,30).map(e => e.tagName+':'+(e.type||'')+':'+(e.placeholder||e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,40))"))
        # untick the only club and try to save
        tgt = dlg.locator("button, label, [role=checkbox]").filter(has_text="QA_TEST_ Club C")
        if tgt.count(): tgt.last.click(); p.wait_for_timeout(800)
        upd = dlg.locator("button").filter(has_text=re.compile("^(Update|Save)")); dis = upd.last.is_disabled(); msg = dlg.inner_text()[-140:].replace("\n", " / ")
        s.mark()
        if not dis: upd.last.click(); p.wait_for_timeout(2500); dismiss(s)
        a3 = ag(); kept = key(a3) == key(a2) or not [r for r in a3 if r["fk_member_id"] == new[0]["fk_member_id"]] == False
        case(5, "Edit AG: change clubs (remove the only club)", "validation", "Edit QA_TEST_ Member One, untick QA_TEST_ Club C, press Update", "Refused: an AG needs at least one club; no other club offered because each club has one AG",
             dis or key(a3) == key(a2), f"Update disabled after untick={dis}; calls={[a for a in s.api if not a.startswith('GET')]}; rows same={key(a3) == key(a2)}; dialog={msg!r}; edit dialog={et[:200]!r}", "Medium")
        p.keyboard.press("Escape")
        # access
        st1, b1, _ = A.call("GET", "/api/districts/1/ag", role="QA_DA2"); st2, b2, _ = A.call("GET", "/api/districts/1/ag", role="club_admin")
        body = next((b[2] for b in reversed(bodies) if b[0] == "POST" and b[1].startswith("districts/1/ag")), None)
        st3 = A.call("POST", "/api/districts/1/ag", role="QA_DA2", body=json.loads(body))[0] if body else None
        case(6, "Another district's admin cannot read or add AGs of district 5656", "authorization", "QA_DA2 (district QA_TEST_9901): GET and POST /api/districts/1/ag; club admin GET", "403 for the other district admin", st1 in (401, 403, 404) and st3 in (400, 401, 403, 404, None) and key(ag()) == key(a3),
             f"QA_DA2 GET={st1}; QA_DA2 POST (same body as my add)={st3}; club admin of ROW Test Club GET={st2}; rows unchanged={key(ag()) == key(a3)}", "High", role="QA_DA2")
        # phone
        p.set_viewport_size({"width": 390, "height": 844}); s.go(P); p.wait_for_timeout(2000); over = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(7, "AG screen at phone width 390", "responsive", "open at 390 wide", "No sideways scroll; Add / Edit / Remove reachable", over <= 4, f"page wider than screen by {over}px", "Low"); p.set_viewport_size({"width": 1440, "height": 900})
    except Exception as e:
        print("AG ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_ag_err.png"))
    # restore, whatever happened
    try:
        cur = ag()
        if any(r["fk_member_id"] not in ("2210", "2218") for r in cur):
            calls = remove("QA_TEST_ Member One"); print("removed test AG", calls)
        if ("2218", "31768") not in key(ag()):
            opts, calls = add("QA_TEST_ AG", "QA_TEST_ AG One"); print("re-add", calls)
    except Exception as e: print("RESTORE ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_ag_err2.png"))
    end = ag(); print("END", key(end), "same as start:", key(end) == key(start))
    case(8, "Remove the test AG and put QA_TEST_ AG One back", "functional", "Remove QA_TEST_ Member One; Add AG QA_TEST_ AG One with QA_TEST_ Club C; select district_ag", "Same member and club pairs as before the test", key(end) == key(start), f"live pairs now={key(end)}; at start={key(start)}")
    print("BODIES", bodies[-6:])
    s.close()
