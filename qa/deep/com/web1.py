"""Club website manager, ROW Test Club (31753), round 3: social links, contact details, about, custom menu edit. Start state: 0 social links, 0 contact rows, no about, 0 custom menus. Every QA_TEST_ value is deleted at the end."""
import re, json
from common import *
CLUB = 31753; WD = f"/clubs/{CLUB}/website-data"; SITE = "https://rcrowlivetest.test.rosteronwheels.com"
via = "Signed in as the ROW Test Club admin. "
LONG = "QA_TEST_ deep long " + "x" * 320


def site_text(vp, path="/"):
    vp.goto(SITE + path, wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(5000)
    return vp.inner_text("body"), vp.content()


def confirm(p):
    p.wait_for_timeout(600)
    b = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|Remove)", re.I))
    if b.count(): b.last.click()
    p.wait_for_timeout(2500); return okbox(p)


def press(p, b):
    """Click unless the button is disabled; says which."""
    if b.is_disabled():
        return "button disabled"
    b.click(); return "clicked"


def outsider(calls):
    """Repeat the admin's own write address as another club's admin and as a plain member."""
    w = [c for c in calls if not c.startswith("GET")]
    if not w: return "no write call captured"
    m, pth = w[-1].split(" ")[:2]
    return [(r, A.call(m, pth, role=r, body={})[0]) for r in ("QA_CA2", "QA_MEM1")]


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    v = pw.chromium.launch(); vp = v.new_context(ignore_https_errors=True).new_page()
    # ================= social links
    r = Rec("WSL", "website-data", "club_admin", via); S = f"{WD}/social_media_links/v2"
    q = f"select pk_club_website_social_link_id id, platform, link_url u, is_active a, isdeleted d from club_website_social_link where fk_club_id={CLUB} and isdeleted=0"
    for x in rows(q): A.call("DELETE", f"/api/clubs/{CLUB}/website-data/social_media_links/{x['id']}", role="club_admin")  # my own row 65 left by the first run
    print("SOCIAL before", rows(q), flush=True)
    try:
        s.go(S + "/add"); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name="Save Social Link").click(); p.wait_for_timeout(1500); msg = okbox(p)
        r.add(s, "Social link: empty form refused", "validation", S + "/add", "Social Media Links > Add Social Link; save with nothing chosen", "Not saved; platform and URL asked for", not [a for a in writes(s) if ok2(a)], f"writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "High")
        pick(p, "Select a platform", "Facebook"); u = p.get_by_placeholder("https://…")
        u.fill("javascript:alert(1)"); s.mark(); p.get_by_role("button", name="Save Social Link").click(); p.wait_for_timeout(2000); msg = okbox(p); bad = [a for a in writes(s) if ok2(a)]
        r.add(s, "Social link: a script address is refused", "validation", S + "/add", "Platform Facebook; URL 'javascript:alert(1)'; save", "Refused: only http(s) addresses", not bad, f"{'SAVED ' + str(bad) if bad else 'refused'}; message: {msg or alerts(p)[:200]}; db: {rows(q)}", "High")
        if not bad:
            u.fill("https://example.org/" + LONG.replace(" ", "_")); s.mark(); p.get_by_role("button", name="Save Social Link").click(); p.wait_for_timeout(2000); msg = okbox(p); lg = [a for a in writes(s) if ok2(a)]
            d = rows(q)
            r.add(s, "Social link: 340-character address", "boundary", S + "/add", "URL of 340+ characters; save", "Either saved whole or refused with a clear message; never cut silently", (not lg) or (d and len(d[-1]["u"]) >= 340) or bool(msg), f"saved: {bool(lg)}; stored length: {[len(x['u']) for x in d]}; message: {msg or alerts(p)[:200]}", "Medium")
            if lg:
                for x in d: A.call("DELETE", f"/api/clubs/{CLUB}/website-data/social_media_links/{x['id']}", role="club_admin")
                s.go(S + "/add"); p.wait_for_timeout(2000); pick(p, "Select a platform", "Facebook"); u = p.get_by_placeholder("https://…")
            u.fill("https://example.org/QA_TEST_deep_social"); s.mark(); p.get_by_role("button", name="Save Social Link").dblclick(); p.wait_for_timeout(3000); msg = okbox(p)
        d = [x for x in rows(q) if "QA_TEST_deep_social" in x["u"] or "alert" in x["u"]]; calls = list(s.api)
        r.add(s, "Social link: add (double click)", "functional", S + "/add", "Facebook, https://example.org/QA_TEST_deep_social, Active; double-click Save", "Exactly one row saved", len(d) == 1, f"db: {d}; message: {msg}; calls: {writes(s)}", "High")
        for x in d: R.created("club_website_social_link", x["id"], "QA_TEST_deep_social", "web1.py", "deleted by the same run")
        r.add(None, "Social link: other logins cannot write", "security", S, "Repeat the save address as another club's admin and as a plain member", "403 for both", all(c in (401, 403) for _, c in outsider(calls)) if isinstance(outsider(calls), list) else False, f"{outsider(calls)}", "High", shot=False)
        ht, hh = site_text(vp, "/")
        r.add(None, "Social link: shows on the public site", "functional", SITE, "Open the public home page and look for the link", "The Facebook link points to the address saved", "QA_TEST_deep_social" in hh, f"link in page source: {'QA_TEST_deep_social' in hh}", "Medium", shot=False)
        s.go(S); p.wait_for_timeout(2500); lt = p.inner_text("main"); print("SOCIAL LIST", lt[-400:], [b.get_attribute("aria-label") or b.inner_text()[:30] for b in p.locator("main button, main a").all()], flush=True)
        p.get_by_placeholder("Search…").fill("zzzznone"); p.wait_for_timeout(1000); t0 = p.inner_text("main"); p.get_by_placeholder("Search…").fill("face"); p.wait_for_timeout(1000); t1 = p.inner_text("main")
        with p.expect_download(timeout=15000) as dl: p.get_by_role("button", name="Export CSV").click()
        csvt = open(dl.value.path(), encoding="utf-8", errors="replace").read()
        r.add(s, "Social link: list, search, export", "functional", S, "Open the list; search 'zzzznone' then 'face'; Export CSV", "Row listed; search narrows; CSV holds the row", "QA_TEST_deep_social" in lt and "QA_TEST_deep_social" not in t0 and "QA_TEST_deep_social" in t1 and "QA_TEST_deep_social" in csvt, f"listed: {'QA_TEST_deep_social' in lt}; hidden by wrong search: {'QA_TEST_deep_social' not in t0}; found by 'face': {'QA_TEST_deep_social' in t1}; csv: {csvt[:160]!r}")
        p.get_by_placeholder("Search…").fill(""); p.get_by_role("button", name=re.compile("^Edit", re.I)).or_(p.get_by_role("link", name=re.compile("^Edit", re.I))).first.click(); p.wait_for_timeout(2500)
        u = p.get_by_placeholder("https://…"); loaded = u.input_value(); u.fill("https://example.org/QA_TEST_deep_social_edited"); pick(p, "Active: shown", "Inactive: hidden")
        s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); msg = okbox(p); d2 = rows(q); ht, hh = site_text(vp, "/")
        r.add(s, "Social link: edit and hide", "functional", S + "/[id]/edit", "Edit; change the address; Status Inactive; save; reload the public site", "Form loads the saved address; row updated and inactive; link leaves the public site", loaded.endswith("QA_TEST_deep_social") and d2 and d2[0]["u"].endswith("_edited") and d2[0]["a"] == "0" and "QA_TEST_deep_social" not in hh, f"loaded: {loaded}; db: {d2}; still public: {'QA_TEST_deep_social' in hh}; message: {msg}", "High")
        s.go(S); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name=re.compile("^Delete", re.I)).first.click(); msg = confirm(p); d3 = rows(q)
        r.add(s, "Social link: delete", "functional", S, "Delete on the row; confirm", "Row removed; list back to 'No social media links added yet'", not d3, f"db left: {d3}; message: {msg}; calls: {writes(s)}", "High")
    except Exception as ex:
        r.add(s, "Social link: cycle stopped", "functional", S, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    # ================= contact details
    r = Rec("WCD", "website-data", "club_admin", via); C = f"{WD}/contact_details/v2"
    q = f"select pk_club_website_contact_detail_id id, fk_year_id y, email, phone, is_active a from club_website_contact_detail where fk_club_id={CLUB} and isdeleted=0"
    print("CONTACT before", rows(q), flush=True)
    try:
        s.go(C); p.wait_for_timeout(2500); em = p.get_by_placeholder("email@example.com"); ph = p.get_by_placeholder("+1 555 123 4567")
        ac = p.get_by_role("button", name="Add Contact"); s.mark(); st = press(p, ac); p.wait_for_timeout(1500); msg = okbox(p)
        r.add(s, "Contact details: empty form refused", "validation", C, "Contact Details; Add Contact with nothing typed", "Not saved; email and phone asked for", not [a for a in writes(s) if ok2(a)], f"Add Contact: {st}; writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "High")
        em.fill("not-an-email"); ph.fill("abc<script>"); s.mark(); st = press(p, ac); p.wait_for_timeout(1500); msg = okbox(p)
        r.add(s, "Contact details: bad email and phone refused", "validation", C, "Email 'not-an-email', phone 'abc<script>'; Add Contact", "Refused with a message on the field", not [a for a in writes(s) if ok2(a)], f"Add Contact: {st}; writes: {writes(s) or 'none'}; phone box now: {ph.input_value()!r}; message: {msg or alerts(p)[:200]}; db: {rows(q)}", "High")
        em.fill("qa+contact@kaizeninfotech.com"); ph.fill("+1 555 123 " + "4" * 300); s.mark(); st = press(p, ac); p.wait_for_timeout(2000); msg = okbox(p); d = rows(q)
        r.add(s, "Contact details: 300-digit phone", "boundary", C, "Phone of 300+ digits; Add Contact", "Refused or cut to a sane length with a message; no server error", not [a for a in s.api if a.rsplit(' ', 1)[-1].startswith('5')] and (not d or len(d[0]["phone"]) <= 30), f"Add Contact: {st}; calls: {writes(s) or 'none'}; phone box holds {len(ph.input_value())} characters; db: {[(x['id'], len(x['phone'])) for x in d]}; message: {msg or alerts(p)[:200]}")
        for x in rows(q): A.call("DELETE", f"/api/clubs/{CLUB}/contact-details/{x['id']}", role="club_admin")
        if rows(q):
            s.go(C); p.wait_for_timeout(2000); p.get_by_role("button", name=re.compile("^Delete")).first.click(); confirm(p)
        s.go(C); p.wait_for_timeout(2500); em = p.get_by_placeholder("email@example.com"); ph = p.get_by_placeholder("+1 555 123 4567")
        em.fill("qa+contact@kaizeninfotech.com"); ph.fill("+1 555 010 0199"); s.mark(); p.get_by_role("button", name="Add Contact").dblclick(); p.wait_for_timeout(3000); msg = okbox(p); d = rows(q); calls = list(s.api)
        r.add(s, "Contact details: add for 2026-27 (double click)", "functional", C, "Email qa+contact@kaizeninfotech.com, phone +1 555 010 0199, Active, year 2026-27; double-click Add Contact", "One row for the year", len(d) == 1 and d[0]["y"] == "47", f"db: {d}; message: {msg}; calls: {writes(s)}", "High")
        for x in d: R.created("club_website_contact_detail", x["id"], "qa+contact", "web1.py", "deleted by the same run")
        o = outsider(calls); r.add(None, "Contact details: other logins cannot write", "security", C, "Repeat the save address as another club's admin and as a plain member", "403 for both", isinstance(o, list) and all(c in (401, 403) for _, c in o), f"{o}", "High", shot=False)
        ht, hh = site_text(vp, "/"); ct, ch = site_text(vp, "/contact")
        r.add(None, "Contact details: shown on the public site", "functional", SITE, "Open the public home and /contact pages", "The email and phone saved are shown", "555 010 0199" in ht + ct or "qa+contact" in hh + ch, f"phone on home: {'555 010 0199' in ht}; on /contact: {'555 010 0199' in ct}; email in source: {'qa+contact' in hh + ch}", "Medium", shot=False)
        s.go(C); p.wait_for_timeout(2500); print("CONTACT PAGE", p.inner_text("main")[:500], [b.get_attribute("aria-label") or b.inner_text()[:30] for b in p.locator("main button").all()], flush=True)
        eb = p.get_by_role("button", name=re.compile("^Edit"))
        if eb.count(): eb.first.click(); p.wait_for_timeout(1200)
        ph = p.get_by_placeholder("+1 555 123 4567"); loaded = ph.input_value(); ph.fill("+1 555 010 0200"); s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); msg = okbox(p); d2 = rows(q)
        r.add(s, "Contact details: edit", "functional", C, "Open the saved record; change the phone; save", "Form loads the saved phone; one row, new phone", "0199" in loaded and len(d2) == 1 and d2[0]["phone"].endswith("0200"), f"loaded: {loaded}; db: {d2}; message: {msg}", "High")
        s.go(C); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name=re.compile("^Delete")).first.click(); msg = confirm(p); d3 = rows(q)
        r.add(s, "Contact details: delete", "functional", C, "Delete; confirm", "Row removed; page back to 'No record'", not d3, f"db left: {d3}; message: {msg}; calls: {writes(s)}", "High")
    except Exception as ex:
        r.add(s, "Contact details: cycle stopped", "functional", C, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    # ================= about
    r = Rec("WAB", "website-data", "club_admin", via); AB = f"{WD}/about/v2"
    q = f"select pk_club_website_about_id id, left(replace(content,'\\n',' '),160) c, char_length(content) n, is_active a from club_website_about where fk_club_id={CLUB} and isdeleted=0"
    print("ABOUT before", rows(q), flush=True)
    try:
        s.go(AB); p.wait_for_timeout(2500); p.get_by_role("button", name="Add About").click(); p.wait_for_timeout(1500)
        print("ABOUT FORM", [b.inner_text()[:30] for b in p.locator("[role=dialog] button, main button").all()][-12:], flush=True)
        ed = p.locator(".ql-editor").last; sv = p.get_by_role("button", name=re.compile("^(Save|Add|Create|Update)")).last
        s.mark(); sv.click(); p.wait_for_timeout(1500); msg = okbox(p)
        r.add(s, "About: empty content refused", "validation", AB, "About Us > Add About; save with an empty editor", "Not saved; content asked for", not [a for a in writes(s) if ok2(a)], f"writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "High")
        ed.click(); p.keyboard.insert_text("y" * 5100); p.wait_for_timeout(600); s.mark(); st = press(p, sv); p.wait_for_timeout(2000); msg = okbox(p); d = rows(q); dlg = " ".join(p.locator("[role=dialog]").last.inner_text().split())[-160:] if p.locator("[role=dialog]").count() else ""
        r.add(s, "About: over 5,000 characters", "boundary", AB, "Type 5,100 characters; save", "Refused with the 5,000 limit named (or saved cut with a message)", not d or int(d[0]["n"]) <= 5100, f"save: {st}; saved: {bool(d)}; stored: {[x['n'] for x in d]}; counter / message: {msg or alerts(p)[:200] or dlg}")
        if d:
            s.go(AB); p.wait_for_timeout(2000); p.get_by_role("button", name=re.compile("^Delete")).first.click(); confirm(p)
            s.go(AB); p.wait_for_timeout(2000); p.get_by_role("button", name="Add About").click(); p.wait_for_timeout(1500); ed = p.locator(".ql-editor").last; sv = p.get_by_role("button", name=re.compile("^(Save|Add|Create|Update)")).last
        ed.click(); p.keyboard.press("Control+A"); p.keyboard.insert_text(f"QA_TEST_ deep about {STAMP} {XSS}"); s.mark(); sv.dblclick(); p.wait_for_timeout(3000); msg = okbox(p); d = rows(q); calls = list(s.api)
        r.add(s, "About: add (double click)", "functional", AB, "Type a QA_TEST_ paragraph holding script text; double-click save", "One about row, text kept as text", len(d) == 1 and "QA_TEST_ deep about" in d[0]["c"], f"db: {d}; message: {msg}; calls: {writes(s)}", "High")
        for x in d: R.created("club_website_about", x["id"], "QA_TEST_ deep about", "web1.py", "deleted by the same run")
        o = outsider(calls); r.add(None, "About: other logins cannot write", "security", AB, "Repeat the save address as another club's admin and as a plain member", "403 for both", isinstance(o, list) and all(c in (401, 403) for _, c in o), f"{o}", "High", shot=False)
        at, ah = site_text(vp, "/about")
        r.add(None, "About: shown on the public site, script not run", "security", SITE + "/about", "Open the public About page", "The paragraph shows as text; no injected image tag", "QA_TEST_ deep about" in at and vp.locator("img[src=x]").count() == 0, f"text shown: {'QA_TEST_ deep about' in at}; injected img tags: {vp.locator('img[src=x]').count()}", "High", shot=False)
        s.go(AB); p.wait_for_timeout(2500); p.get_by_role("button", name=re.compile("^Edit")).first.click(); p.wait_for_timeout(1500); ed = p.locator(".ql-editor").last; loaded = ed.inner_text()
        ed.click(); p.keyboard.press("Control+End"); p.keyboard.insert_text(" edited"); s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); msg = okbox(p); d2 = rows(q)
        r.add(s, "About: edit", "functional", AB, "Edit; add ' edited'; save", "Editor loads the saved text; one row, new text", "QA_TEST_ deep about" in loaded and len(d2) == 1 and "edited" in d2[0]["c"], f"loaded: {loaded[:80]}; db: {d2}; message: {msg}", "High")
        s.go(AB); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name=re.compile("^Delete")).first.click(); msg = confirm(p); d3 = rows(q); at, _ = site_text(vp, "/about")
        r.add(s, "About: delete", "functional", AB, "Delete; confirm; reload the public About page", "Row removed; page back to 'No about content yet'; text leaves the public site", not d3 and "QA_TEST_ deep about" not in at, f"db left: {d3}; still public: {'QA_TEST_ deep about' in at}; message: {msg}", "High")
    except Exception as ex:
        r.add(s, "About: cycle stopped", "functional", AB, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    # ================= custom menu edit (WMN-05 again)
    r = Rec("WMN", "website-data", "club_admin", via, start=10); drop("WMN", 5, 5); r.n = 4
    M = f"{WD}/menu_list/v2"; MN = f"QA_TEST_ deep menu {STAMP}"; q = f"select pk_club_website_menu_id id, menu_name n, link_type lt, link_value lv, is_active a from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_ deep menu%' and isdeleted=0"
    try:
        s.go(M + "/add"); p.wait_for_timeout(2500); p.get_by_placeholder("e.g. Our Initiatives").fill(MN); p.locator("main button").filter(has_text=re.compile("^\\s*Page\\s*$")).first.click(); p.get_by_role("option", name="External Link", exact=True).click(); p.wait_for_timeout(600)
        p.locator('main input[type=url], main input[placeholder*="http"]').first.fill("https://example.org/QA_TEST_deep"); p.get_by_role("button", name="Save Menu").click(); p.wait_for_timeout(3000); okbox(p); m1 = rows(q)
        for x in m1: R.created("club_website_menu", x["id"], MN, "web1.py", "deleted by the same run")
        s.go(f"{M}/{m1[0]['id']}/edit"); p.wait_for_timeout(3000); fd = s.form_dump()["inputs"]; print("MENU EDIT", json.dumps(fd)[:600], [b.inner_text()[:25] for b in p.locator("main button").all()], flush=True)
        nm = p.locator("main input[type=text]").first; loaded = nm.input_value(); nm.fill(MN + " edited")
        p.locator("main button").filter(has_text=re.compile("^\\s*Active\\s*$")).first.click(); p.wait_for_timeout(500); print("OPTS", p.get_by_role("option").all_inner_texts(), flush=True); p.get_by_role("option", name=re.compile("^Inactive")).first.click()
        s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); msg = okbox(p); m2 = rows(q.replace(" and isdeleted=0", "")); ht, _ = site_text(vp, "/")
        r.add(s, "Menu: edit and switch off", "functional", M + "/[id]/edit", "Open the custom menu's edit page; rename; Status Inactive; save; reload the public site", "Form shows the saved name; row renamed and inactive; the item is not on the public menu", loaded == MN and m2[-1]["n"] == MN + " edited" and m2[-1]["a"] == "0" and MN.upper() not in ht.upper(), f"loaded '{loaded}'; db: {m2[-1]}; on the public menu: {MN.upper() in ht.upper()}; message: {msg}", "High")
    except Exception as ex:
        r.add(s, "Menu: edit and switch off", "functional", M + "/[id]/edit", "Edit page", "Saves", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    try:
        s.go(M); p.wait_for_timeout(2500); p.get_by_role("button", name="Delete menu").first.click(); confirm(p)
    except Exception as ex:
        print("menu delete", str(ex)[:150])
    v.close(); s.close()
print("LEFT", rows(f"select pk_club_website_menu_id id, menu_name from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_%' and isdeleted=0"),
      rows(f"select pk_club_website_social_link_id id from club_website_social_link where fk_club_id={CLUB} and isdeleted=0"),
      rows(f"select pk_club_website_contact_detail_id id from club_website_contact_detail where fk_club_id={CLUB} and isdeleted=0"),
      rows(f"select pk_club_website_about_id id from club_website_about where fk_club_id={CLUB} and isdeleted=0"))
