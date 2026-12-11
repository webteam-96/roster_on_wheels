"""Browser check of /document bug list on the local stack (admin localhost:3016, API 127.0.0.1:5090)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import ui
from playwright.sync_api import sync_playwright
ui.ADMIN = "http://localhost:3016"   # local dev runs without the /admin base path
out = Path(__file__).resolve().parents[1] / "evidence" / "document"
with sync_playwright() as pw:
    for mobile in (False, True):
        s = ui.Session(pw, "super_admin", mobile=mobile)
        s.page.goto(ui.ADMIN + "/document?s=bugs", wait_until="networkidle", timeout=180000)
        s.page.wait_for_timeout(6000)
        s.page.get_by_text("Bug list (", exact=False).first.scroll_into_view_if_needed()
        txt = s.page.inner_text("body")
        w = s.page.evaluate("document.documentElement.scrollWidth")
        print("mobile" if mobile else "desktop", "| state line:", "State after the fixing round" in txt, "| fixed chip:", "Fixed" in txt, "| scrollWidth", w, "| console errors", len(s.console), s.console[:2])
        s.page.screenshot(path=str(out / f"bugs-state-{'390' if mobile else '1440'}.png"), full_page=False)
        s.browser.close()
