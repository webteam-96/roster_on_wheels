import re, json
from common import *
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    for path in ("/clubs/31753/website-data/pages", "/clubs/31753/gallery", "/clubs/31753/website-data/gallery", "/club-admin-dashboard/contacts"):
        s.mark(); s.go(path); p.wait_for_timeout(3500); t = " ".join(p.inner_text("main").split()) if p.locator("main").count() else p.inner_text("body")[:300]
        print("==", path, "->", p.url.split("/admin")[-1][:80]); print(t[:700]); print([(b.get_attribute("aria-label") or b.inner_text() or "").strip()[:25] for b in p.locator("main button").all()][:30]); print([a for a in s.api if "/api/" in a][:12]); print(p.locator("input[type=file]").count(), flush=True)
    b = p.get_by_role("button", name=re.compile("^(Add contact|New contact|Add)")).first; b.click(); p.wait_for_timeout(1500); d = p.locator("[role=dialog]").last
    print("DIALOG", d.inner_text()[:500].replace("\n", " | ")); print(d.evaluate("e => [...e.querySelectorAll('input,textarea,select,button')].map(x => [x.tagName, x.type||'', x.id||'', x.name||'', x.placeholder||'', x.getAttribute('aria-label')||'', (x.labels&&x.labels[0]?x.labels[0].innerText:''), x.innerText.slice(0,20)])"))
    s.close()
