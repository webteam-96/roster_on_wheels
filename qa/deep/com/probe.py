"""Look-only probe of website manager controls (nothing saved except one QA_TEST_ menu that is deleted again)."""
import re, json, glob
from common import *
CLUB = 31753; WD = f"/clubs/{CLUB}/website-data"
PNG = glob.glob(str(QA / "tmp" / "QA_TEST_ deep ocv*1 (x).png"))[0]


def btns(p, sel="main button, [role=dialog] button"):
    return [(b.get_attribute("aria-label") or b.inner_text() or "").strip()[:30] for b in p.locator(sel).all()]


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    try:
        s.go(WD + "/theme/v2"); p.wait_for_timeout(2500)
        print("THEME html", p.locator("main").get_by_text("Classic Blue", exact=True).first.evaluate("e => { let n = e; for (let i = 0; i < 4; i++) n = n.parentElement; return n.outerHTML.slice(0, 900) }"), flush=True)
        print("THEME roles", p.locator("main [role=radio], main [role=button], main [tabindex]").count(), flush=True)
    except Exception as ex: print("theme", str(ex)[:200])
    try:
        s.go(WD + "/languages"); p.wait_for_timeout(2500); p.get_by_role("button", name="Edit").first.click(); p.wait_for_timeout(1200)
        print("LANG EDIT", " / ".join(p.locator("[role=dialog]").last.inner_text().split("\n"))[:500] if p.locator("[role=dialog]").count() else p.inner_text("main")[-700:], json.dumps(s.form_dump()["inputs"])[:900], btns(p)[-8:], flush=True)
    except Exception as ex: print("lang", str(ex)[:200])
    try:
        s.go(WD + "/wordpress"); p.wait_for_timeout(2500)
        print("WP switches", p.locator("main [role=switch], main input[type=checkbox]").count(), p.locator("main").get_by_text("Public on website").first.evaluate("e => e.parentElement.parentElement.outerHTML.slice(0, 700)"), flush=True)
    except Exception as ex: print("wp", str(ex)[:200])
    try:
        s.go(WD + "/logos"); p.wait_for_timeout(2500); print("LOGO inputs", p.locator("input[type=file]").count(), s.api[-6:], flush=True)
    except Exception as ex: print("logo", str(ex)[:200])
    try:
        s.go(WD + "/banners/v2/add"); p.wait_for_timeout(2500); print("BANNER file inputs", [(i.get_attribute("accept")) for i in p.locator("input[type=file]").all()], flush=True)
        p.locator("input[type=file]").first.set_input_files(PNG); p.wait_for_timeout(2500)
        print("BANNER after file", btns(p)[-10:], " / ".join(p.locator("[role=dialog]").last.inner_text().split("\n"))[:300] if p.locator("[role=dialog]").count() else "no dialog", s.api[-3:], flush=True)
        s.shot("website-data", "probe-banner")
    except Exception as ex: print("banner", str(ex)[:200])
    try:
        M = WD + "/menu_list/v2"; MN = f"QA_TEST_ deep menu {STAMP}"
        s.go(M + "/add"); p.wait_for_timeout(2500); p.get_by_placeholder("e.g. Our Initiatives").fill(MN); p.locator("main button").filter(has_text=re.compile("^\\s*Page\\s*$")).first.click(); p.get_by_role("option", name="External Link", exact=True).click(); p.wait_for_timeout(600)
        p.locator('main input[type=url], main input[placeholder*="http"]').first.fill("https://example.org/QA_TEST_deep"); p.get_by_role("button", name="Save Menu").click(); p.wait_for_timeout(3000); okbox(p)
        m1 = rows(f"select pk_club_website_menu_id id from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_ deep menu%' and isdeleted=0")
        s.go(f"{M}/{m1[0]['id']}/edit"); p.wait_for_timeout(3000)
        b = p.locator("main button").filter(has_text=re.compile("^\\s*Active\\s*$")).first
        print("MENU Active btn", b.evaluate("e => e.parentElement.parentElement.outerHTML.slice(0, 900)"), flush=True)
        b.click(); p.wait_for_timeout(800); print("MENU after click", btns(p), p.get_by_role("option").all_inner_texts(), p.locator("[role=listbox], [role=menu]").count(), flush=True)
        p.keyboard.press("Escape")
        s.go(M); p.wait_for_timeout(2500); p.get_by_role("button", name="Delete menu").first.click(); p.wait_for_timeout(800)
        d = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I))
        if d.count(): d.last.click()
        p.wait_for_timeout(2500); okbox(p)
    except Exception as ex: print("menu", str(ex)[:300])
    s.close()
print("LEFT", rows(f"select pk_club_website_menu_id id, menu_name from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_%' and isdeleted=0"))
