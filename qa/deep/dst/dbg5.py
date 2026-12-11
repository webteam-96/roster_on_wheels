from common import *
import json
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; main = p.locator("main")
    s.go("/admin/modules?for=club"); p.wait_for_timeout(1500)
    main.get_by_placeholder("Type at least 2 letters of the club name").fill("ROW Test"); p.wait_for_timeout(2500)
    p.get_by_text("ROW Test Club").last.click(); p.wait_for_timeout(2500)
    print("SWITCH HTML", main.locator("[role=switch], input[type=checkbox]").last.evaluate("e => e.parentElement.parentElement.outerHTML.slice(0, 900)"))
    print("LAST ROWS", main.inner_text()[-500:].replace("\n", " / "))
    for path in ("/settings/global-search", "/settings/global-member-search", "/settings/district-governor", "/planning", "/settings/year-wise-admin-rights"):
        s.go(path); p.wait_for_timeout(2000); f = s.form_dump()
        print("=====", path); print(main.inner_text()[:900].replace("\n", " / ")); print("INPUTS", json.dumps(f["inputs"])[:900]); print("BUTTONS", f["buttons"][:40])
    s.close()
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main")
    s.go("/districts/1/citation/v2"); p.wait_for_timeout(1500); main.get_by_role("button", name="Add category").click(); p.wait_for_timeout(1500)
    print("===== CITATION DIALOGS", p.locator("[role=dialog]").count(), p.locator("[role=dialog]").all_inner_texts()[:2])
    print(p.evaluate("() => [...document.querySelectorAll('input:not([type=hidden]), button')].filter(e => e.offsetWidth && (e.closest('[role=dialog]') || !e.closest('aside,header,nav'))).slice(-14).map(e => e.tagName + ':' + (e.type||'') + ':' + (e.placeholder || e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30) + ':' + (e.closest('[role=dialog]') ? 'dlg' : 'page'))"))
    for tab in ("Description", "Auto Questions", "Manual Questions", "Club Points"):
        s.go("/districts/1/citation/v2"); p.wait_for_timeout(1200); main.get_by_role("button", name=tab, exact=True).first.click(); p.wait_for_timeout(1500); f = s.form_dump()
        print("== TAB", tab, "|", main.inner_text()[330:800].replace("\n", " / ")); print("INPUTS", json.dumps(f["inputs"])[:400]); print("BUTTONS", f["buttons"][6:30])
    s.close()
