"""Greetings leftovers (state check, phone) + a look at the login announcement form."""
import json
from common import *
CLUB = 31753; G = f"/clubs/{CLUB}/greetings"; API = f"/api/clubs/{CLUB}/greetings"
drop("GRE", 8, 99)
rec = Rec("GRE", "greetings", "club_admin", "Signed in as the ROW Test Club admin. ", start=7)
orig = json.loads((QA / "tmp" / "greetings_orig_31753.json").read_text(encoding="utf-8")); now = A.call("GET", API, role="club_admin")[1]
same = all(orig.get(k) == now.get(k) for k in orig if k.startswith(("birthday", "anniversary", "isEnable")))
lg = rows("select count(*) n from greeting_send_log where created_at > utc_timestamp() - interval 90 minute or created_at > now() - interval 90 minute")
rec.add(None, "Original settings are back; no greeting went out during the test", "functional", G, "Compare the settings with the copy taken before the test; SQL on greeting_send_log for the last 90 minutes", "Equal to the original; no send rows", same and lg[0]["n"] == "0", f"equal to original: {same} (put back through the API after the screen step could not switch 'Anniversary email' on again by script); send log rows: {lg}", "High")
ctx = A.call("GET", "/api/auth/my-context", role="QA_AG1"); print("AG1 CTX", json.dumps(ctx[1])[:1200])
with sync_playwright() as pw:
    s = Session(pw, "club_admin", mobile=True); s.go(G); s.page.wait_for_timeout(2500); over = s.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    rec.add(s, "Greetings at phone width", "responsive", G, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low")
    s.close()
    s = Session(pw, "super_admin"); p = s.page; s.go("/settings/login-announcement"); p.wait_for_timeout(2000)
    p.get_by_role("button", name="Add Announcement").click(); p.wait_for_timeout(2500)
    print("LA URL", p.url); print("LA TEXT", " / ".join(l.strip() for l in p.inner_text("body").splitlines() if l.strip())[-1300:]); print("LA FORM", json.dumps(s.form_dump(), ensure_ascii=False)[:1500])
    print("LA DIALOG", p.locator("[role=dialog]").count(), [(b.evaluate("e=>e.tagName+'|'+(e.getAttribute('aria-label')||'')+'|'+(e.placeholder||'')") + "|" + b.inner_text()[:30]) for b in p.locator("[role=dialog] button, [role=dialog] input, [role=dialog] textarea, [role=dialog] .ql-editor").all()][:40])
    s.close()
