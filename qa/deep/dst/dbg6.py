from common import *
import json, re
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main")
    s.go("/districts/1/citation/v2"); p.wait_for_timeout(1500); p.get_by_role("button", name="Add category").first.click(); p.wait_for_timeout(1500)
    d = p.locator("[role=dialog]")
    print("count", d.count(), [x.evaluate("e => e.outerHTML.slice(0,200)") for x in d.all()])
    print("btn html", [b.evaluate("e => e.outerHTML.slice(0,260)") for b in p.locator("button", has_text=re.compile("^Add$")).all()])
    print("role count", d.last.get_by_role("button").count(), d.last.locator("button").count(), p.get_by_role("button", name=re.compile("^Add$")).count())
    p.keyboard.press("Escape")
    print("PAGE", main.inner_text()[:1500].replace("\n", " / "))
    print("TABLIKE", p.evaluate("() => [...document.querySelectorAll('main [role=tab], main a, main button')].filter(e=>e.offsetWidth).map(e => e.tagName+':'+(e.getAttribute('role')||'')+':'+(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,28)).slice(0,40)"))
    s.close()
