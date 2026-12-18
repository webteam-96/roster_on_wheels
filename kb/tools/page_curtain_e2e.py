"""Page curtain (owner 18 Dec 2026: no click shows a "page load"; a curtain transition like motion.dev's "curtains, mixed").

    python -I kb/tools/page_curtain_e2e.py <api_base> <mysql_port> <database>

In a real browser on the throwaway copy (admin behind the proxy on 127.0.0.1:5180), signed in through the form as the
club admin smoke_all.py gives a known password (ROW_E2E_ADMIN_EMAIL / ROW_E2E_PASSWORD):
  - a menu link to another page closes the curtain while the old address is still open, then the address changes and
    the curtain lifts; the page is not loaded again (a value kept on window survives);
  - a section tab (a link inside data-curtain="off") changes the page without the curtain;
  - the old white "Loading" overlay is gone.
router.push / replace through the curtain is covered by admin/src/lib/curtainRouter.test.ts. Writes nothing.
"""
import os, sys
from playwright.sync_api import sync_playwright

ORIGIN = "http://127.0.0.1:5180"
EMAIL, PASSWORD = os.environ["ROW_E2E_ADMIN_EMAIL"], os.environ["ROW_E2E_PASSWORD"]
fails = 0


def check(name, ok, detail=""):
    global fails
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {detail}"), flush=True)
    fails += 0 if ok else 1


def curtain_up(pg):
    return pg.evaluate("() => getComputedStyle(document.querySelector('[data-page-curtain]')).visibility === 'visible'")


with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={"width": 1440, "height": 900}).new_page()
    pg.goto(ORIGIN + "/admin/login", wait_until="networkidle")
    pg.get_by_placeholder("Enter your email").first.fill(EMAIL)
    pg.get_by_placeholder("Enter your password").fill(PASSWORD)
    pg.locator('button[type="submit"]').first.click()
    pg.wait_for_url(lambda u: "/login" not in u, timeout=45000)
    pg.wait_for_timeout(2000)
    check("the curtain is on the page and down at rest", pg.locator("[data-page-curtain]").count() == 1 and not curtain_up(pg))

    # A menu link to another page (not a tab, not the open page).
    links = pg.locator("nav a[href]:not([data-curtain=off] a)")
    here = pg.evaluate("() => location.pathname")
    target = None
    for i in range(links.count()):
        a = links.nth(i)
        href = a.get_attribute("href") or ""
        if href.startswith("/") and href.split("?")[0] != here and a.is_visible():
            target = a
            break
    check("a menu link to another page is there", target is not None)
    if target is not None:
        pg.evaluate("() => { window.__curtainMarker = 1 }")
        target.click()
        pg.wait_for_timeout(120)
        check("the curtain closes over the old page first", curtain_up(pg) and pg.evaluate("() => location.pathname") == here)
        pg.wait_for_function("() => location.pathname !== %r" % here, timeout=15000)
        pg.wait_for_function("() => getComputedStyle(document.querySelector('[data-page-curtain]')).visibility === 'hidden'", timeout=15000)
        check("the address changed and the curtain lifted", True)
        check("no full page load", pg.evaluate("() => window.__curtainMarker === 1"))
        check("no white Loading overlay", pg.locator("div.fixed.inset-0.bg-card[role=status]").count() == 0)

    # A section tab: in place, no curtain.
    pg.wait_for_timeout(800)
    tabs = pg.locator('[data-curtain="off"] a[href]:not([aria-current="page"])')
    if tabs.count() == 0:
        for i in range(links.count()):  # open a menu page that has tabs
            pg.locator("nav a[href]:not([data-curtain=off] a)").nth(i).click()
            pg.wait_for_timeout(1500)
            if pg.locator('[data-curtain="off"] a[href]:not([aria-current="page"])').count():
                break
        tabs = pg.locator('[data-curtain="off"] a[href]:not([aria-current="page"])')
    check("a page with tabs is there", tabs.count() > 0)
    if tabs.count():
        before = pg.evaluate("() => location.pathname + location.search")
        tabs.first.click()
        seen = False
        for _ in range(10):
            pg.wait_for_timeout(60)
            seen = seen or curtain_up(pg)
        pg.wait_for_function("() => location.pathname + location.search !== %r" % before, timeout=15000)
        check("a tab changes the page without the curtain", not seen)
    b.close()

print("ALL PASS" if fails == 0 else f"{fails} FAILED")
sys.exit(1 if fails else 0)
