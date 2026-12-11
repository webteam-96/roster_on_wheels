import re, json
from common import *
def dump(p, sel="main"): return p.locator(sel).last.evaluate("e => [...e.querySelectorAll('input,textarea,select,button')].filter(x => x.offsetParent).map(x => [x.tagName, x.type||'', x.id||'', x.placeholder||'', x.getAttribute('aria-label')||'', (x.labels&&x.labels[0]?x.labels[0].innerText:'').slice(0,25), (x.innerText||'').slice(0,22), x.tagName=='SELECT'?[...x.options].map(o=>o.value).join(','):''])")
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    s.go("/clubs/31753/website-data"); p.wait_for_timeout(3500); print("HUB", " ".join(p.inner_text("main").split())[:1500]); print([ (a.inner_text()[:25], (a.get_attribute("href") or "")[-45:]) for a in p.locator("main a").all()][:40], flush=True)
    s.go("/clubs/31753/website-data/pages"); p.wait_for_timeout(3000); p.get_by_role("button", name="New page").click(); p.wait_for_timeout(1500)
    print("ADD OPTS", p.locator("#wb-add option").evaluate_all("o => o.map(x => x.value + '=' + x.innerText)"))
    for v in ("image", "gallery", "photos", "images"):
        try: p.locator("#wb-add").select_option(v, timeout=1500); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(1200); print("ADDED", v)
        except Exception as ex: pass
    print("EDITOR", json.dumps(dump(p))[:2500]); print(" ".join(p.inner_text("main").split())[:900], flush=True)
    s.close()
    s = Session(pw, "district_admin"); p = s.page; s.go("/district-admin-dashboard/quick-links/mass-email"); p.wait_for_timeout(3500)
    row = p.locator("main tr").filter(has_text="QA_TEST_ deep district email 130332").first; print("ROW", row.inner_text()[:200].replace("\n", " | "), [(b.get_attribute("aria-label") or b.inner_text())[:20] for b in row.locator("button, a").all()])
    s.mark(); (row.locator("a").first if row.locator("a").count() else row.locator("button").first).click(); p.wait_for_timeout(3500); print("VIEW", p.url.split("/admin")[-1][:90], " ".join(p.inner_text("main").split())[:900]); print([(b.get_attribute("aria-label") or b.inner_text())[:28] for b in p.locator("main button, [role=menuitem]").all()][:25], [a for a in s.api if "mass" in a])
    s.close()
