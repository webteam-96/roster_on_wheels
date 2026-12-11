"""Look-only probe: contact dialog, district compose buttons, hub screens."""
import re, json
from common import *
def btns(p, sel="main button, [role=dialog] button"): return [(b.get_attribute("aria-label") or b.inner_text() or "").strip()[:28] for b in p.locator(sel).all()]
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    s.go("/club-admin-dashboard/contacts"); p.wait_for_timeout(3000); p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(1200)
    print("CONTACT DLG", p.locator("[role=dialog]").count(), json.dumps(s.form_dump()["inputs"])[:1500], btns(p)[-12:], flush=True)
    s.go("/club-admin-dashboard/my-club-website"); p.wait_for_timeout(3000); print("HUB", " / ".join(x.strip() for x in p.inner_text("main").split("\n") if x.strip())[:1500], "| links:", [a.get_attribute("href") for a in p.locator("main a").all()][:40], flush=True)
    s.go("/clubs/31753/website-data/pages"); p.wait_for_timeout(3000); print("PAGES", " / ".join(x.strip() for x in p.inner_text("main").split("\n") if x.strip())[:700], btns(p)[:14], flush=True)
    s.close()
    s = Session(pw, "district_admin"); p = s.page
    s.go("/district-admin-dashboard/quick-links/mass-email/compose"); p.wait_for_timeout(3500); print("D COMPOSE", btns(p), json.dumps(s.form_dump()["inputs"])[:900], flush=True)
    s.go("/district-admin-dashboard/my-district-website"); p.wait_for_timeout(3000); print("D HUB", " / ".join(x.strip() for x in p.inner_text("main").split("\n") if x.strip())[:900], "| links:", [a.get_attribute("href") for a in p.locator("main a").all()][:30], flush=True)
    for pth in ("social-media-links", "contact-details", "about", "theme", "banners", "languages"):
        s.go("/district-admin-dashboard/my-district-website/" + pth); p.wait_for_timeout(2500); print("D", pth, "->", p.url.split("/admin")[-1][:80], "|", " / ".join(x.strip() for x in p.inner_text("main").split("\n") if x.strip())[:330], "|", btns(p)[:10], flush=True)
    s.close()
