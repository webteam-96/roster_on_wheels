from common import *
with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page
    s.go("/club-admin-dashboard/speakers")
    f = p.locator("form").filter(has=p.get_by_role("button", name="Add speaker"))
    f.get_by_role("button", name=re.compile(r"Select date")).first.click(); p.wait_for_timeout(800)
    print("dialogs", p.locator("[role=dialog]").count(), [" ".join(x.split())[:60] for x in p.locator("[role=dialog]").all_inner_texts()])
    d = p.locator("[role=dialog]").filter(has_text="Apply").last
    print(d.evaluate("e => [...e.querySelectorAll('button')].slice(0,6).map(b => b.outerHTML.slice(0,220))"))
    print(d.evaluate("e => [...e.querySelectorAll('td')].slice(8,10).map(b => b.outerHTML.slice(0,300))"))
    p.keyboard.press("Escape")
    f2 = p.locator("form").filter(has=p.get_by_role("button", name="Assign duty"))
    print(f2.evaluate("e => [...e.querySelectorAll('input,select,textarea,button')].map(b => b.tagName+':'+(b.getAttribute('type')||'')+':'+(b.getAttribute('role')||'')+':'+(b.placeholder||'')+':'+(b.getAttribute('aria-label')||b.innerText||'').slice(0,30)+':'+(b.disabled?'DIS':''))"))
    s.go("/club-admin-dashboard/participation-points"); tabc(p, "Awards")
    print("tabs", p.get_by_role("tab").count(), p.locator("#pa-member").count())
    s.close()
