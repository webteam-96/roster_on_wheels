"""After-upload check on the test site: sign in per role, open changed pages, count failed data calls."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import ui
from playwright.sync_api import sync_playwright
out = Path(__file__).resolve().parents[1] / "evidence" / "after-upload"; out.mkdir(parents=True, exist_ok=True)
PLAN = {"super_admin": ["/document?s=bugs", "/settings/reports", "/settings/district-governor", "/goal-overviews", "/members", "/settings/daily-stats-report"],
        "district_admin": ["/district-admin-dashboard", "/district-admin-dashboard/rcc-goals", "/district-admin-dashboard/wallet"],
        "club_admin": ["/club-admin-dashboard", "/club-admin-dashboard/membership", "/club-admin-dashboard/wallet"]}
with sync_playwright() as pw:
    for role, pages in PLAN.items():
        try: s = ui.Session(pw, role)
        except Exception as e: print(role, "SIGN-IN FAILED", str(e)[:120]); continue
        for path in pages:
            s.mark(); s.go(path); s.page.wait_for_timeout(2500)
            bad = [a for a in s.api if a.split()[-1][0] in "45"]
            name = role + path.replace("/", "_").replace("?", "_").replace("=", "_")
            s.page.screenshot(path=str(out / f"{name}.png"))
            print(role, path, "| calls", len(s.api), "| failed", bad[:4], "| console", len(s.console), "| width", s.page.evaluate("document.documentElement.scrollWidth"), "| chars", len(s.text()))
        s.browser.close()
