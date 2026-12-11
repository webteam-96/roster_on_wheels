"""usage: python explore.py <role> <path> [path...]   Prints the visible text, fields and buttons of each admin page (no writes)."""
import sys, json
from common import *
with sync_playwright() as pw:
    s = Session(pw, sys.argv[1])
    for path in sys.argv[2:]:
        s.mark(); s.go(path); s.page.wait_for_timeout(2500)
        print("=====", path, "->", s.page.url.replace(ADMIN, ""))
        print("GET:", "; ".join(sorted(set(a for a in s.api if "/api/" in a)))[:1200])
        print("TEXT:", re.sub(r"\n+", " | ", s.page.inner_text("main") if s.page.locator("main").count() else s.text())[:1800])
        d = s.form_dump()
        print("INPUTS:", json.dumps(d["inputs"])[:1800])
        print("BUTTONS:", d["buttons"][:70])
    s.close()
