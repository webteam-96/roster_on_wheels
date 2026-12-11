"""Screen check of pages changed by the RIZones parity round, on the local stack (admin localhost:3016, API 127.0.0.1:5090)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import ui
from playwright.sync_api import sync_playwright
ui.ADMIN = "http://localhost:3016"
out = Path(__file__).resolve().parents[1] / "evidence" / "rizones-port"
PAGES = [("goal-overviews", "/goal-overviews"), ("gov-settings", "/settings/district-governor"), ("reports", "/settings/reports"), ("members", "/members")]
with sync_playwright() as pw:
    s = ui.Session(pw, "super_admin")
    for name, path in PAGES:
        s.mark()
        s.page.goto(ui.ADMIN + path, wait_until="domcontentloaded", timeout=180000)
        s.settle(30000); s.page.wait_for_timeout(3000)
        bad = [a for a in s.api if a.split()[-1][0] in "45"]
        print(name, "| url", s.page.url.split("3016")[1], "| failed calls", bad[:5], "| console", len(s.console), "| scrollWidth", s.page.evaluate("document.documentElement.scrollWidth"))
        s.page.screenshot(path=str(out / f"{name}.png"), full_page=True)
    s.page.goto(ui.ADMIN + "/goal-overviews", wait_until="domcontentloaded"); s.settle(30000)
    for label in ("Month wise", "Month-wise", "Monthwise"):
        loc = s.page.get_by_text(label, exact=False)
        if loc.count():
            print("month control:", label, loc.count()); loc.first.click(); s.settle(20000); s.page.wait_for_timeout(3000)
            s.page.screenshot(path=str(out / "goal-monthwise.png"), full_page=True); break
    else:
        print("no month-wise control found; buttons:", [b for b in s.page.locator("button").all_inner_texts() if b.strip()][:40])
    s.browser.close()
