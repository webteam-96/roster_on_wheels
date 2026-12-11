"""usage: python recon.py <role> <path> [<path>...]  : dumps text + form of each page (learn a screen before scripting it)"""
import sys, json
from common import *
role = sys.argv[1]
with sync_playwright() as pw:
    s = S(pw, "super_admin" if role == "tcv" else role)
    if role == "tcv":
        open_club(s.page)
    for path in sys.argv[2:]:
        click = None
        if "::" in path:
            path, click = path.split("::", 1)
        s.mark(); s.go(path); s.page.wait_for_timeout(1500)
        if click:
            for c in click.split("::"):
                try:
                    s.page.get_by_role("button", name=re.compile(c)).first.click(timeout=5000)
                except Exception:
                    try:
                        s.page.get_by_text(re.compile(c)).first.click(timeout=5000)
                    except Exception as e:
                        print("CLICK FAIL", c, str(e)[:80])
                s.page.wait_for_timeout(1500)
        print("\n=====", path, click or "", "->", s.page.url.replace(ADMIN, ""))
        print("GET:", "; ".join(sorted(set(a for a in s.api if a.startswith("GET") and not any(x in a for x in ("/Auth/", "notifications", "localization", "modules", "subscription"))))[:25]))
        m = s.page.locator("main")
        print("TEXT:", re.sub(r"\n\s*\n+", "\n", (m.inner_text() if m.count() else s.text()))[:int(__import__("os").environ.get("RTXT","700"))])
        fd = s.form_dump()
        dlg = s.page.locator("[role=dialog]")
        if dlg.count():
            print("DIALOG:", dlg.first.inner_text()[:1200])
            print("DIALOG INPUTS:", s.page.evaluate("""() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] select, [role=dialog] textarea, [role=dialog] button')].map(e => e.tagName.toLowerCase()+':'+(e.type||'')+':'+(e.name||e.id||'')+':'+(e.placeholder||e.innerText||e.getAttribute('aria-label')||'').slice(0,30))"""))
        print("INPUTS:", json.dumps(fd["inputs"])[:1500])
        print("BUTTONS:", fd["buttons"][:70])
    s.close()
