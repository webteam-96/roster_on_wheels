import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import ui
from playwright.sync_api import sync_playwright
ui.ADMIN = "http://localhost:3016"
out = Path(__file__).resolve().parents[1] / "evidence" / "rizones-port"
with sync_playwright() as pw:
    s = ui.Session(pw, "super_admin")
    s.page.goto(ui.ADMIN + "/goal-overviews", wait_until="domcontentloaded", timeout=180000); s.settle(30000)
    s.page.get_by_text("Select zone").first.click(); s.page.wait_for_timeout(1500)
    opts = s.page.locator('[role="option"]').all_inner_texts(); print("zones:", opts[:12])
    # pick the zone that holds district 5656 by trying each until a 5656 row shows
    for i in range(len(opts)):
        if i: s.page.locator('button[aria-label="Zone"], [aria-label="Zone"] button').first.click(); s.page.wait_for_timeout(800)
        s.page.locator('[role="option"]').nth(i).click(); s.settle(20000); s.page.wait_for_timeout(1500)
        row = s.page.locator("tr", has_text="5656")
        if row.count():
            print("zone", opts[i], "has 5656"); row.first.click(); s.settle(20000); s.page.wait_for_timeout(4000)
            dlg = s.page.locator('[role="dialog"]')
            print("dialog open:", dlg.count(), "| text:", dlg.first.inner_text()[:700].replace("\n", " | ") if dlg.count() else "")
            s.page.screenshot(path=str(out / "goal-monthwise.png")); break
    else: print("5656 not found in any zone")
    print("console:", s.console[:3])
    s.browser.close()
