"""Club website manager, ROW Test Club (31753): WordPress connector key (create / use / revoke), website extras (social, analytics, QR), custom menu, social link. Every value is a QA_TEST_ value and is removed / put back."""
import re, json, ssl, urllib.request, urllib.error
from common import *
CLUB = 31753; WD = f"/clubs/{CLUB}/website-data"; SITE = "https://rcrowlivetest.test.rosteronwheels.com"
via = "Signed in as the ROW Test Club admin. "
rm = Rec("WMN", "website-data", "club_admin", via)
KAPI = f"/api/clubs/{CLUB}/website-api"


def conn(key, path="site"):
    return A.call("GET", f"/api/public/connector/v1/{path}", headers={"X-ROW-Key": key} if key else None)


def site_text(vp, path="/"):
    vp.goto(SITE + path, wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(5000)
    return vp.inner_text("body"), vp.content()


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    v = pw.chromium.launch(); vp = v.new_context(ignore_https_errors=True).new_page()
    # ---- custom menu
    M = f"{WD}/menu_list/v2"; MN = f"QA_TEST_ deep menu {STAMP}"
    m0 = rows(f"select pk_club_website_menu_id id, menu_name, link_type, is_default d, is_active a from club_website_menu where fk_club_id={CLUB} and isdeleted=0 order by sort_order"); print("MENUS", m0, flush=True)
    s.go(M); p.wait_for_timeout(2500); lt = p.inner_text("main")
    try:
        p.get_by_role("button", name=re.compile("Add (Custom )?Menu", re.I)).or_(p.get_by_role("link", name=re.compile("Add (Custom )?Menu", re.I))).first.click(); p.wait_for_timeout(2500)
    except Exception:
        s.go(M + "/add"); p.wait_for_timeout(2500)
    s.mark(); p.get_by_role("button", name="Save Menu").click(); p.wait_for_timeout(1500); msg = okbox(p)
    rm.add(s, "Menu: empty form refused", "validation", M + "/add", "Menu List > Add; Save Menu with nothing filled", "Not saved; name and target required", not [a for a in writes(s, "menu") if ok2(a)], f"writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "High")
    p.get_by_placeholder("e.g. Our Initiatives").fill(f"{MN} {XSS}"); p.locator("main button").filter(has_text=re.compile("^\\s*Page\\s*$")).first.click(); p.get_by_role("option", name="External Link", exact=True).click(); p.wait_for_timeout(600)
    fd = s.form_dump()["inputs"]; print("MENU FORM", json.dumps(fd)[:700], flush=True)
    url_in = p.locator('main input[type=url], main input[placeholder*="http"]').first
    url_in.fill("javascript:alert(1)"); s.mark(); p.get_by_role("button", name="Save Menu").click(); p.wait_for_timeout(2500); msg = okbox(p)
    wj = [a for a in writes(s, "menu") if ok2(a)]
    rm.add(s, "Menu: a script link is refused", "validation", M + "/add", "Link type External Link; URL 'javascript:alert(1)'; Save Menu", "Refused: only http(s) links", not wj, f"{'SAVED ' + str(wj) if wj else 'refused: ' + str(writes(s))}; message: {msg or alerts(p)[:200]}", "High")
    if wj:
        for x in rows(f"select pk_club_website_menu_id id from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_ deep menu%' and isdeleted=0"): R.created("club_website_menu", x["id"], MN, "website_misc.py", "deleted by the same run")
    else:
        url_in.fill("https://example.org/QA_TEST_deep"); p.locator("main input[type=number]").first.fill("99")
        s.mark(); p.get_by_role("button", name="Save Menu").dblclick(); p.wait_for_timeout(3500); msg = okbox(p)
    m1 = rows(f"select pk_club_website_menu_id id, menu_name, link_type lt, link_value lv, sort_order so, is_active a from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_ deep menu%' and isdeleted=0")
    rm.add(s, "Menu: add a custom menu with an outside link (double click)", "functional", M + "/add", "Name with script text, External Link https://example.org/QA_TEST_deep, sort 99, Active; double-click Save Menu", "One menu row with the values typed", len(m1) == 1 and "example.org" in m1[0]["lv"], f"db: {m1}; message: {msg}; calls: {writes(s)}", "High")
    for x in m1: R.created("club_website_menu", x["id"], MN, "website_misc.py", "deleted by the same run")
    if m1:
        ht, hh = site_text(vp, "/")
        rm.add(None, "Menu: the new item shows on the public site", "functional", SITE, "Open the public home page", "The menu shows the new item as text, linking to the address typed; no script runs", MN.upper() in ht.upper() and vp.locator("img[src=x]").count() == 0 and "example.org/QA_TEST_deep" in hh, f"in the menu: {MN.upper() in ht.upper()}; link present: {'example.org/QA_TEST_deep' in hh}; injected img: {vp.locator('img[src=x]').count()}", "High")
        s.go(M); p.wait_for_timeout(2500); print("MENU LIST BTN", [(b.get_attribute("aria-label") or b.inner_text())[:40] for b in p.locator("main button, main a").all()][-14:], flush=True)
        try:
            s.go(f"{M}/{m1[0]['id']}/edit"); p.wait_for_timeout(2500)
            nm = p.get_by_placeholder("e.g. Our Initiatives"); loaded = nm.input_value(); nm.fill(MN + " edited"); p.locator("main button").filter(has_text=re.compile("^\\s*Active\\s*$")).first.click(); p.get_by_role("option", name="Inactive", exact=True).click()
            s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); msg = okbox(p)
            m2 = rows(f"select menu_name, is_active a from club_website_menu where pk_club_website_menu_id={m1[0]['id']}"); ht, _ = site_text(vp, "/")
            rm.add(s, "Menu: edit and switch off", "functional", M + "/[id]/edit", "Open the menu's edit page; rename; Status Inactive; save", "Form shows saved values; row renamed and inactive; the item leaves the public menu", loaded.startswith(MN) and m2[0]["menu_name"] == MN + " edited" and m2[0]["a"] == "0" and MN.upper() not in ht.upper(), f"loaded '{loaded[:50]}'; db: {m2}; still on the public menu: {MN.upper() in ht.upper()}; message: {msg}", "High")
        except Exception as ex:
            rm.add(s, "Menu: edit", "functional", M + "/[id]/edit", "Edit page", "Saves", False, "stopped: " + str(ex)[:250], "High")
        a = [(w_, m_, A.call(m_, pth, role=w_, body=b)[0]) for w_ in ("QA_CA2", "QA_AG1") for m_, pth, b in (("DELETE", f"/api/clubs/{CLUB}/website-data/menu_list/{m1[0]['id']}", None), ("DELETE", f"/api/clubs/{CLUB}/website-menus/{m1[0]['id']}", None))]
        try:
            s.go(M); p.wait_for_timeout(2500); row = p.locator("main tr, main li").filter(has_text=MN).first
            row.get_by_role("button", name=re.compile("Row actions|Delete|More", re.I)).last.click(); p.wait_for_timeout(700)
            dl = p.locator("[role=menu], [role=dialog]").get_by_text("Delete", exact=True)
            if dl.count(): dl.first.click(); p.wait_for_timeout(700)
            s.mark(); p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last.click(); p.wait_for_timeout(3000); okbox(p)
        except Exception as ex:
            print("menu delete ui:", str(ex)[:200])
        m3 = rows(f"select isdeleted from club_website_menu where pk_club_website_menu_id={m1[0]['id']}")
        rm.add(s, "Menu: delete the custom menu", "functional", M, "Row actions > Delete; confirm", "Soft deleted; gone from the list", (not m3) or m3[0]["isdeleted"] == "1", f"db: {m3 or 'row gone'}; calls: {writes(s)}; delete calls seen by outsiders' guesses: {a}", "High")
    v.close(); s.close()
print("LEFT", rows(f"select pk_club_website_menu_id id, menu_name, isdeleted from club_website_menu where menu_name like 'QA_TEST_ deep%' and isdeleted=0"), rows(f"select * from website_extras where owner_id={CLUB}"))
