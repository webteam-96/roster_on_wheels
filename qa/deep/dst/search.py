from common import *
import json, re, sys
import apiclient as A
what = sys.argv[1:] or ["gs", "gms", "scan"]
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; main = p.locator("main"); urls = []
    p.on("request", lambda r: urls.append(r.url.split("/api/")[-1]) if "/api/" in r.url and "search" in r.url else None)
    if "gs" in what:
        P = "/settings/global-search"
        case = lambda n, f, cat, st, ex, ok, act, sev="High", role="super_admin", shot=False: rec(s, f"DEEP-DST-GSR-{n:02d}", "global-search", f, P, role, cat, "Super Admin > Global Search: " + st, ex, ok, act, sev, shot=shot)
        def q(v):
            s.go(P); p.wait_for_timeout(1200); s.mark(); urls.clear(); main.locator("input[type=search]").fill(v); p.wait_for_timeout(3000); return main.inner_text(), [a for a in s.api if "search" in a]
        try:
            t, c = q("Thane"); n = sql("select count(*) n from club_master where club_name like '%Thane%'") if False else None
            case(1, "Search a club by part of its name", "functional", "type 'Thane'", "Clubs whose name contains Thane are listed, with district, members and Open", "Rotary Club of Thane City View" in t and "5656" in t, f"calls={c}; text={t[:220]!r}", shot=True)
            t, c = q("T"); case(2, "One letter does not search", "validation", "type 'T'", "Hint to type at least 2 characters, no search call", not c and "results" not in t.lower()[:60], f"calls={c}; text={t[:160]!r}", "Low")
            t, c = q("5656"); case(3, "Search a district by number", "functional", "type '5656'", "District 5656 is listed", "5656" in t and "District" in t, f"calls={c}; text={t[:260]!r}")
            t, c = q("zzqqxx"); case(4, "Search with no match", "functional", "type 'zzqqxx'", "A clear 'nothing found' message", "0 results" in t or "No " in t or "no " in t, f"calls={c}; text={t[:200]!r}", "Medium")
            t, c = q(XSS); inj = p.locator("img[src='x']").count(); case(5, "Script text in the search box", "validation", "type " + XSS, "Shown as text, no result, no error", inj == 0 and not any(x.endswith(" 500") for x in c), f"injected elements={inj}; calls={c}; text={t[:160]!r}", "High")
            t, c = q("x" * 320); case(6, "320 characters in the search box", "validation", "type 320 x", "No server error", not any(x.endswith((" 500", " 414")) for x in c), f"calls={c}; text={t[:120]!r}", "Low")
            t, c = q("Thane City View"); surl = urls[-1] if urls else ""; main.get_by_role("button", name="Open").last.click(); p.wait_for_timeout(5000)
            case(7, "Open a club from the results", "functional", "search 'Thane City View', press Open", "Club admin dashboard of Rotary Club of Thane City View opens", "club-admin-dashboard" in p.url and "Thane City View" in s.text(), f"url={p.url.split('/admin', 1)[-1]}; header={s.text()[:120]!r}", shot=True)
            t, c = q("5656"); main.get_by_role("button", name="Open").first.click(); p.wait_for_timeout(5000)
            case(8, "Open a district from the results", "functional", "search '5656', press Open on the district", "District admin dashboard of District 5656 opens", "district-admin-dashboard" in p.url, f"url={p.url.split('/admin', 1)[-1]}; header={s.text()[:120]!r}")
            r = {role: A.call("GET", "/api/" + surl, role=role)[0] for role in ("district_admin", "club_admin", "QA_AG1")} if surl else {}
            case(9, "Other roles cannot call the global search", "authorization", f"district admin, club admin and AG call GET /api/{surl[:60]}", "403 for all three", bool(r) and all(v in (401, 403) for v in r.values()), f"statuses={r}", role="district_admin")
            da = Session(pw, "district_admin"); da.go(P); da.page.wait_for_timeout(3000); dt = da.text()
            case(10, "District admin cannot open the Global Search page by address", "authorization", "as district admin open /settings/global-search", "Refused or sent to own dashboard", "Zone name, district number or club name" not in da.page.content(), f"url={da.page.url.split('/admin', 1)[-1]}; text={dt[:140]!r}", role="district_admin"); da.close()
            p.set_viewport_size({"width": 390, "height": 844}); t, c = q("Thane"); over = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
            case(11, "Global Search at phone width 390", "responsive", "search 'Thane' at 390 wide", "Results readable, no sideways scroll of the page", over <= 4, f"page wider than screen by {over}px", "Low", shot=True); p.set_viewport_size({"width": 1440, "height": 900})
        except Exception as e: print("GS ERR", str(e)[:400])
    if "gms" in what:
        P = "/settings/global-member-search"
        case = lambda n, f, cat, st, ex, ok, act, sev="High", role="super_admin", shot=False: rec(s, f"DEEP-DST-GMS-{n:02d}", "global-member-search", f, P, role, cat, "Super Admin > Global Member Search: " + st, ex, ok, act, sev, shot=shot)
        def q(v):
            s.go(P); p.wait_for_timeout(1200); s.mark(); urls.clear(); main.get_by_placeholder("Name, email, mobile, Rotary ID or club").fill(v); main.get_by_role("button", name="Search").click(); p.wait_for_timeout(3500); return main.inner_text(), [a for a in s.api if "search" in a or "member" in a]
        try:
            t, c = q("QA_TEST_ Member"); print("GMS", t[:700].replace("\n", " / "), c, urls[-2:]); surl = urls[-1] if urls else ""
            case(1, "Search a member by name", "functional", "type 'QA_TEST_ Member', press Search", "QA_TEST_ Member One and Two are listed with their club", "QA_TEST_ Member One" in t, f"calls={c}; text={t[100:330]!r}", shot=True)
            t, c = q("qa+member+1@"); case(2, "Search by part of an email", "functional", "type 'qa+member+1@'", "QA_TEST_ Member One is found", "QA_TEST_ Member One" in t, f"calls={c}; text={t[100:300]!r}", "Medium")
            t, c = q("5550100006"); case(3, "Search by mobile", "functional", "type '5550100006'", "QA_TEST_ Member One is found", "QA_TEST_ Member One" in t, f"calls={c}; text={t[100:300]!r}", "Medium")
            t, c = q("ROW Test Club"); case(4, "Search by club name", "functional", "type 'ROW Test Club'", "Members of ROW Test Club are listed", "ROW Test Club" in t[150:] and ("Club Tester" in t or "QA_TEST_" in t), f"calls={c}; text={t[100:330]!r}", "Medium")
            t, c = q("zzqqxx"); case(5, "Search with no match", "functional", "type 'zzqqxx'", "A clear 'no members found' message", "No " in t or "no " in t or "0 " in t, f"calls={c}; text={t[100:300]!r}", "Medium")
            t, c = q(XSS); inj = p.locator("img[src='x']").count(); case(6, "Script text in the search box", "validation", "type " + XSS, "Shown as text; no error", inj == 0 and not any(x.endswith(" 500") for x in c), f"injected elements={inj}; calls={c}; text={t[100:260]!r}")
            s.go(P); p.wait_for_timeout(1200); s.mark(); main.get_by_role("button", name="Search").click(); p.wait_for_timeout(2000); t = main.inner_text()
            case(7, "Search with an empty box", "validation", "press Search with nothing typed", "No search of every member; a hint instead", not [a for a in s.api if "search" in a and a.endswith(" 200")] or "Enter" in t, f"calls={[a for a in s.api if 'search' in a]}; text={t[:200]!r}", "Low")
            t, c = q("QA_TEST_ Member"); s.mark(); main.get_by_text("QA_TEST_ Member One").first.click(); p.wait_for_timeout(3500); t2 = s.text(); f = s.form_dump()
            print("GMS DETAIL", p.url, "|", (p.locator("[role=dialog]").last.inner_text() if p.locator("[role=dialog]").count() else main.inner_text())[:900].replace("\n", " / ")); print("GMS DETAIL BTN", f["buttons"][:30], [a for a in s.api if "/api/" in a][-5:])
            case(8, "Open a member from the results", "functional", "press the row QA_TEST_ Member One", "The member's clubs, roles and history are shown", "ROW Test Club" in t2 and ("history" in t2.lower() or "role" in t2.lower()), f"url={p.url.split('/admin', 1)[-1]}; calls={[a for a in s.api if '/api/' in a][-3:]}; text={(p.locator('[role=dialog]').last.inner_text() if p.locator('[role=dialog]').count() else t2)[:260]!r}", shot=True)
            r = {role: A.call("GET", "/api/" + surl, role=role)[0] for role in ("district_admin", "club_admin", "QA_AG1")} if surl else {}
            case(9, "Other roles cannot call the global member search", "authorization", f"district admin, club admin and AG call GET /api/{surl[:70]}", "403 for all three", bool(r) and all(v in (401, 403) for v in r.values()), f"statuses={r}", role="district_admin")
            p.set_viewport_size({"width": 390, "height": 844}); t, c = q("QA_TEST_ Member"); over = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
            case(10, "Global Member Search at phone width 390", "responsive", "search at 390 wide", "No sideways scroll of the page", over <= 4, f"page wider than screen by {over}px", "Low"); p.set_viewport_size({"width": 1440, "height": 900})
        except Exception as e: print("GMS ERR", str(e)[:400])
    if "scan" in what:
        try:
            s.go("/settings/district-governor"); p.wait_for_timeout(2000); main.get_by_role("button", name="Add District Governor").click(); p.wait_for_timeout(1500)
            print("DG DLG", p.locator("[role=dialog]").last.inner_text()[:600].replace("\n", " / "))
            print("DG CTRL", p.evaluate("() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] button, [role=dialog] select, [role=dialog] textarea')].filter(e=>e.offsetWidth||e.type=='file').map(e => e.tagName+':'+(e.type||'')+':'+(e.getAttribute('role')||'')+':'+(e.placeholder||e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,40))"))
            print("DG tables", sql("select TABLE_NAME from information_schema.tables where table_schema=database() and (TABLE_NAME like '%governor%' or TABLE_NAME like '%year_rule%' or TABLE_NAME like '%admin_year%' or TABLE_NAME like '%year_wise%')"))
            p.keyboard.press("Escape"); s.go("/settings/year-wise-admin-rights"); p.wait_for_timeout(2000); main.get_by_text("Choose a district").first.click(); p.wait_for_timeout(800); p.keyboard.type("5657"); p.wait_for_timeout(2000)
            print("YW OPTIONS", p.locator("[role=option]").all_inner_texts()[:6])
        except Exception as e: print("SCAN ERR", str(e)[:300])
    s.close()
