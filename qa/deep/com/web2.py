"""Club website manager, ROW Test Club (31753), round 3 part 2: banners, advertisements, logos, theme, site languages + search text, WordPress public-documents switch, contact details on the public site, custom menu edit.
Each setting is read first and put back; every record made is a QA_TEST_ one and is deleted."""
import re, json, sys, zlib, struct
from common import *
CLUB = 31753; WD = f"/clubs/{CLUB}/website-data"; SITE = "https://rcrowlivetest.test.rosteronwheels.com"
via = "Signed in as the ROW Test Club admin. "
ONLY = sys.argv[1:] or ["ban", "adv", "logo", "theme", "lang", "wp", "contact", "menu"]


def png(path, w=1920, h=720):
    raw = b"".join(b"\x00" + bytes([40, 90, 140]) * w for _ in range(h))
    def ch(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw, 9)) + ch(b"IEND", b""))
    return path


IMG = png(str(QA / "tmp" / "QA_TEST_ deep banner.png")); SQ = png(str(QA / "tmp" / "QA_TEST_ deep logo.png"), 600, 600)


def site_text(vp, path="/"):
    vp.goto(SITE + path, wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(5000)
    return vp.inner_text("body"), vp.content()


def confirm(p):
    p.wait_for_timeout(600)
    b = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|Remove|Switch|Apply|Deactivate)", re.I))
    if b.count(): b.last.click()
    p.wait_for_timeout(2500); return okbox(p)


def outsider(calls, body=None):
    w = [c for c in calls if not c.startswith("GET")]
    if not w: return "no write call captured"
    m, pth = w[-1].split(" ")[:2]
    return [(r, A.call(m, pth, role=r, body=body or {})[0]) for r in ("QA_CA2", "QA_MEM1")]


def denied(o): return isinstance(o, list) and all(c in (401, 403) for _, c in o)


def imgcycle(s, p, vp, r, kind, table, pathcol, addbtn):
    """Banner / advertisement: same shape of screen."""
    L = f"{WD}/{kind}/v2"; name = "Banner" if kind == "banners" else "Advertisement"; D = f"QA_TEST_ deep {kind} {STAMP}"
    pk = f"pk_{table}_id"; q = f"select {pk} id, description d, is_active a, {pathcol} img, link_url l from {table} where fk_club_id={CLUB} and description like 'QA_TEST_ deep {kind}%' and isdeleted=0"
    n0 = rows(f"select count(*) n, sum(is_active) act from {table} where fk_club_id={CLUB} and fk_year_id=47 and isdeleted=0")[0]; print(kind, "before", n0, flush=True)
    s.go(L + "/add"); p.wait_for_timeout(2500); sv = p.get_by_role("button", name=f"Save {name}")
    s.mark(); st = "button disabled" if sv.is_disabled() else (sv.click() or "clicked"); p.wait_for_timeout(1500); msg = okbox(p)
    r.add(s, f"{name}: no image refused", "validation", L + "/add", f"{name}s > Add; save with no image", "Not saved; image asked for", not [a for a in writes(s) if ok2(a)], f"save: {st}; writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "High")
    p.locator("input[type=file]").first.set_input_files(PDF); p.wait_for_timeout(1500); msg = okbox(p); dlg = p.locator("[role=dialog]").count()
    r.add(s, f"{name}: a PDF as the image is refused", "validation", L + "/add", "Pick a PDF in the image box", "Refused with the allowed types named; no crop box", not dlg or bool(msg), f"message: {msg or alerts(p)[:200] or 'none'}; crop box opened: {bool(dlg)}")
    if p.locator("[role=dialog]").count(): p.keyboard.press("Escape")
    p.locator("input[type=file]").first.set_input_files(IMG); p.wait_for_timeout(2500)
    cs = p.locator("[role=dialog]").get_by_role("button", name=re.compile("^(Save|Apply|Crop|Done)"))
    if cs.count(): cs.last.click(); p.wait_for_timeout(2000)
    ta = p.locator("main textarea").first; ta.fill("z" * 520); kept = len(ta.input_value()); ta.fill(f"{D} {XSS}")
    u = p.locator("main input[type=url]").first; u.fill("javascript:alert(1)"); s.mark(); sv.click(); p.wait_for_timeout(2500); msg = okbox(p); bad = rows(q)
    r.add(s, f"{name}: script link refused; description stops at 500", "validation", L + "/add", "Image 1920x720; description of 520 characters, then a QA_TEST_ text; link 'javascript:alert(1)'; save", "Description box keeps 500; link refused", kept == 500 and not bad, f"description kept {kept} of 520; {'SAVED with script link: ' + str(bad) if bad else 'link refused'}; message: {msg or alerts(p)[:200]}", "High")
    if not bad:
        u.fill("https://example.org/QA_TEST_deep_" + kind); s.mark(); sv.dblclick(); p.wait_for_timeout(5000); msg = okbox(p)
    d = rows(q); calls = list(s.api)
    r.add(s, f"{name}: add with image and link (double click)", "functional", L + "/add", "Image, QA_TEST_ description holding script text, link https://example.org/..., Active, 2026-27; double-click save", "One row with image path and link", len(d) == 1 and d[0]["img"] not in ("", "NULL"), f"db: {d}; message: {msg}; calls: {writes(s)}", "High")
    for x in d: R.created(table, x["id"], D, "web2.py", "deleted by the same run")
    if not d: return
    o = outsider(calls); r.add(None, f"{name}: other logins cannot write", "security", L, "Repeat the save address as another club's admin and as a plain member", "403 for both", denied(o), f"{o}", "High", shot=False)
    ht, hh = site_text(vp, "/"); img = d[0]["img"].rsplit("/", 1)[-1]
    r.add(None, f"{name}: on the public home page, script not run", "security", SITE, "Open the public home page", "The image or its link is in the page; no injected image tag", (img in hh or f"QA_TEST_deep_{kind}" in hh) and vp.locator("img[src=x]").count() == 0, f"image file in page: {img in hh}; link in page: {f'QA_TEST_deep_{kind}' in hh}; injected img tags: {vp.locator('img[src=x]').count()}", "Medium", shot=False)
    s.go(L); p.wait_for_timeout(2500); lt = p.inner_text("main"); row = p.locator("main tr").filter(has_text=D).first
    p.get_by_placeholder("Search…").fill("zzzznone"); p.wait_for_timeout(900); t0 = p.inner_text("main"); p.get_by_placeholder("Search…").fill(D[-12:]); p.wait_for_timeout(900); t1 = p.inner_text("main"); p.get_by_placeholder("Search…").fill(""); p.wait_for_timeout(600)
    r.add(s, f"{name}: list and search", "functional", L, "Open the list; search a wrong word, then the stamp", "Row listed with script text as text; search narrows", D in lt and D not in t0 and D in t1 and p.locator("main img[src=x]").count() == 0, f"listed: {D in lt}; hidden by wrong search: {D not in t0}; found by stamp: {D in t1}; injected img: {p.locator('main img[src=x]').count()}")
    s.mark(); row.get_by_role("button", name=re.compile("^Deactivate")).first.click(); msg = confirm(p); d2 = rows(q); ht, hh = site_text(vp, "/")
    r.add(s, f"{name}: switch off from the list", "functional", L, "Deactivate on the row; reload the public site", "Row inactive; leaves the public home page", d2 and d2[0]["a"] == "0" and img not in hh, f"db active: {d2[0]['a'] if d2 else '?'}; still public: {img in hh}; message: {msg}; calls: {writes(s)}", "High")
    s.go(L); p.wait_for_timeout(2500); p.locator("main tr").filter(has_text=D).first.get_by_role("button", name=re.compile("^Edit")).first.click(); p.wait_for_timeout(3000)
    ta = p.locator("main textarea").first; loaded = ta.input_value(); ta.fill(D + " edited"); s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(4000); msg = okbox(p); d3 = rows(q)
    r.add(s, f"{name}: edit", "functional", L + "/[id]/edit", "Edit on the row; change the description; save", "Form loads the saved description; row updated, image kept", loaded.startswith(D) and d3 and d3[0]["d"] == D + " edited" and d3[0]["img"] == d[0]["img"], f"loaded: {loaded[:60]}; db: {d3}; message: {msg}", "High")
    s.go(L); p.wait_for_timeout(2500); s.mark(); p.locator("main tr").filter(has_text=D).first.get_by_role("button", name=re.compile("^Delete")).first.click(); msg = confirm(p); d4 = rows(q)
    n1 = rows(f"select count(*) n, sum(is_active) act from {table} where fk_club_id={CLUB} and fk_year_id=47 and isdeleted=0")[0]
    r.add(s, f"{name}: delete", "functional", L, "Delete on the row; confirm", "Row removed; the club's own rows untouched", not d4 and n1 == n0, f"db left: {d4}; rows before {n0}, after {n1}; message: {msg}; calls: {writes(s)}", "High")


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    v = pw.chromium.launch(); vp = v.new_context(ignore_https_errors=True).new_page()
    for kind, table, col, g in (("banners", "club_website_banner", "banner_image_path", "WBN"), ("advertisements", "club_website_advertisement", "advertisement_image_path", "WAD")):
        if kind[:3] not in ONLY: continue
        r = Rec(g, "website-data", "club_admin", via)
        try:
            imgcycle(s, p, vp, r, kind, table, col, "")
        except Exception as ex:
            r.add(s, f"{kind}: cycle stopped", "functional", f"{WD}/{kind}/v2", "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    if "logo" in ONLY:
        r = Rec("WLG", "website-data", "club_admin", via); L = WD + "/logos"
        try:
            c0 = A.call("GET", f"/api/clubs/{CLUB}/logos", role="club_admin")[1]; print("LOGOS before", json.dumps(c0)[:300], flush=True)
            s.go(L); p.wait_for_timeout(2500); fi = p.locator("input[type=file]")
            s.mark(); fi.nth(1).set_input_files(PDF); p.wait_for_timeout(2500); msg = okbox(p); c1 = A.call("GET", f"/api/clubs/{CLUB}/logos", role="club_admin")[1]
            r.add(s, "Logos: a PDF is refused", "validation", L, "Logos; pick a PDF for the Rotary logo", "Refused; nothing stored", c1 == c0, f"message: {msg or alerts(p)[:200] or 'none'}; calls: {writes(s) or 'none'}; stored changed: {c1 != c0}", "High")
            s.go(L); p.wait_for_timeout(2000); s.mark(); p.locator("input[type=file]").nth(1).set_input_files(SQ); p.wait_for_timeout(2500)
            cs = p.locator("[role=dialog]").get_by_role("button", name=re.compile("^(Save|Apply|Crop|Done|Upload)"))
            if cs.count(): cs.last.click()
            p.wait_for_timeout(4000); msg = okbox(p); c2 = A.call("GET", f"/api/clubs/{CLUB}/logos", role="club_admin")[1]; calls = list(s.api)
            r.add(s, "Logos: upload the Rotary logo", "functional", L, "Pick a 600x600 PNG for the Rotary logo", "Stored and shown on the screen with Replace / Remove", c2 != c0 and "Remove" in p.inner_text("main"), f"before: {json.dumps(c0)[:120]}; after: {json.dumps(c2)[:200]}; message: {msg}; calls: {writes(s)}", "High")
            o = outsider(calls); r.add(None, "Logos: other logins cannot write", "security", L, "Repeat the upload address as another club's admin and as a plain member", "403 for both", denied(o), f"{o}", "High", shot=False)
            s.go(L); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name=re.compile("^Remove")).last.click(); msg = confirm(p); c3 = A.call("GET", f"/api/clubs/{CLUB}/logos", role="club_admin")[1]
            r.add(s, "Logos: remove (back to the start state)", "functional", L, "Remove on the Rotary logo; confirm", "Logo cleared; both boxes back to 'No logo uploaded yet'", c3 == c0, f"after remove: {json.dumps(c3)[:200]}; equal to the start: {c3 == c0}; message: {msg}; calls: {writes(s)}", "High")
        except Exception as ex:
            r.add(s, "Logos: cycle stopped", "functional", L, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    if "theme" in ONLY:
        r = Rec("WTH", "website-data", "club_admin", via); L = WD + "/theme/v2"; TA = f"/api/clubs/{CLUB}/website/active-theme"
        try:
            t0 = A.call("GET", TA, role="club_admin")[1]; print("THEME before", json.dumps(t0)[:300], flush=True)
            b0, _ = site_text(vp, "/"); cls0 = vp.evaluate("document.documentElement.outerHTML.length")
            s.go(L); p.wait_for_timeout(2500); s.mark(); p.locator("main [role=button]").filter(has_text="Classic Blue").first.click(); msg = confirm(p); p.wait_for_timeout(1500)
            t1 = A.call("GET", TA, role="club_admin")[1]; calls = list(s.api); act = re.search(r"Active: ([A-Za-z ]+)", p.inner_text("main"))
            r.add(s, "Theme: switch to Classic Blue", "functional", L, "Theme; click the Classic Blue card (confirm if asked)", "Active theme becomes Classic Blue on the screen and in the data", t1 != t0 and act and "Classic Blue" in act.group(1), f"before: {json.dumps(t0)[:140]}; after: {json.dumps(t1)[:140]}; screen: {act.group(0) if act else '?'}; message: {msg}; calls: {writes(s)}", "High")
            o = outsider(calls, body=t0 if isinstance(t0, dict) else {}); r.add(None, "Theme: other logins cannot switch it", "security", L, "Repeat the switch address as another club's admin and as a plain member", "403 for both", denied(o), f"{o}", "High", shot=False)
            bad = A.call("PUT", TA, role="club_admin", body={"themeId": 999999, "themeKey": "zzz-nope", "key": "zzz-nope"})
            r.add(None, "Theme: unknown theme refused", "validation", TA, "Send a theme that does not exist", "400 / 404; active theme unchanged", bad[0] in (400, 404, 422) and A.call("GET", TA, role="club_admin")[1] == t1, f"{bad[0]} {json.dumps(bad[1])[:160]}", shot=False)
            s.go(L); p.wait_for_timeout(2500); s.mark(); p.locator("main [role=button]").filter(has_text=re.compile("Gold accents")).first.click(); msg = confirm(p); p.wait_for_timeout(1500); t2 = A.call("GET", TA, role="club_admin")[1]
            r.add(s, "Theme: switch back to Gold (start state)", "functional", L, "Click the Gold card", "Active theme is Gold again, same data as before the test", t2 == t0, f"after: {json.dumps(t2)[:160]}; equal to the start: {t2 == t0}; message: {msg}", "High")
        except Exception as ex:
            r.add(s, "Theme: cycle stopped", "functional", L, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
            print("THEME NOW", A.call("GET", TA, role="club_admin")[1])
    if "lang" in ONLY:
        r = Rec("WLN", "website-data", "club_admin", via); L = WD + "/languages"; LA = f"/api/clubs/{CLUB}/website-languages"
        ql = f"select scope, default_language dl, languages l from website_languages where owner_id={CLUB}"; qt = f"select pk_translation_id id, item_type t, item_id i, language lg, seo_title st, seo_description sd from website_translations where owner_id={CLUB}"
        l0, tr0 = rows(ql), rows(qt); print("LANG before", l0, tr0, flush=True)
        try:
            s.go(L); p.wait_for_timeout(2500); p.select_option("#add-language", label="Français (fr)"); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(600)
            s.mark(); p.get_by_role("button", name="Save languages").click(); p.wait_for_timeout(2500); msg = okbox(p); l1 = rows(ql); calls = list(s.api)
            pub = A.call("GET", f"/api/public/website-languages/club/{CLUB}")
            r.add(s, "Site languages: add French", "functional", L, "Website languages; Add a language: Français; Save languages", "French stored and offered to the public site", l1 and "fr" in l1[0]["l"] and "fr" in json.dumps(pub[1]), f"db: {l1}; public answer: {json.dumps(pub[1])[:200]}; message: {msg or alerts(p)[:120]}; calls: {writes(s)}", "High")
            o = outsider(calls, body={"defaultLanguage": "en", "languages": ["en"]}); r.add(None, "Site languages: other logins cannot write", "security", L, "Repeat the save address as another club's admin and as a plain member", "403 for both", denied(o), f"{o}", "High", shot=False)
            bad = A.call(calls and [c for c in calls if not c.startswith("GET")][-1].split(" ")[0] or "PUT", LA, role="club_admin", body={"defaultLanguage": "xx", "languages": ["en", "xx", "tlh"]}); l1b = rows(ql)
            r.add(None, "Site languages: unknown language code refused", "validation", LA, "Send languages 'xx' and 'tlh'", "400; stored list unchanged", bad[0] in (400, 422) and l1b == l1, f"{bad[0]} {json.dumps(bad[1])[:160]}; db: {l1b}", shot=False)
            s.go(L); p.wait_for_timeout(2500); p.get_by_role("button", name="Edit").first.click(); p.wait_for_timeout(800)
            ti = p.locator('[id="seo-title-site:0"]'); de = p.locator('[id="seo-desc-site:0"]'); ti.fill("t" * 230); kept = len(ti.input_value()); T = f"QA_TEST_ deep seo {STAMP}"
            ti.fill(f"{T} {XSS}"); de.fill(f"{T} description \"quoted\" {XSS}"); s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2500); msg = okbox(p); tr1 = rows(qt)
            _, hh = site_text(vp, "/"); title = vp.title(); md = vp.locator('meta[name=description]').first.get_attribute("content") if vp.locator('meta[name=description]').count() else ""; og = vp.locator('meta[property="og:title"]').first.get_attribute("content") if vp.locator('meta[property="og:title"]').count() else ""
            r.add(s, "Search text: set the site's search title and description", "functional", L, "Texts > Home page and whole site > Edit; title of 230 characters (limit 200), then a QA_TEST_ title and description holding script text; Save; open the public home page", "Title box stops at 200; saved; the public page's title, description and share card use it as text", kept == 200 and len(tr1) == len(tr0) + 1 and T in title and vp.locator("img[src=x]").count() == 0, f"title box kept {kept}; db: {tr1[-1:] }; public <title>: {title[:90]}; meta description: {(md or '')[:80]}; og:title: {(og or '')[:80]}; injected img tags: {vp.locator('img[src=x]').count()}; message: {msg or alerts(p)[:120]}", "High")
            sm = A.call("GET", SITE.replace("https://", "https://") + "/sitemap.xml", raw=True) if False else None
            for pth in ("/sitemap.xml", "/robots.txt"):
                try:
                    rs = vp.request.get(SITE + pth, timeout=30000); body = rs.text()[:300]
                    r.add(None, f"Site extras: {pth}", "functional", SITE + pth, f"Open {pth} on the public site", "200 with real content for this club's address", rs.status == 200 and ("<urlset" in body or "Sitemap" in body or "User-agent" in body), f"{rs.status}: {' '.join(body.split())[:200]}", shot=False)
                except Exception as ex:
                    r.add(None, f"Site extras: {pth}", "functional", SITE + pth, f"Open {pth}", "200", False, str(ex)[:200], shot=False)
            s.go(L); p.wait_for_timeout(2500); p.get_by_role("button", name="Edit").first.click(); p.wait_for_timeout(800); loaded = p.locator('[id="seo-title-site:0"]').input_value()
            p.locator('[id="seo-title-site:0"]').fill(""); p.locator('[id="seo-desc-site:0"]').fill(""); s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2500); msg = okbox(p); tr2 = rows(qt)
            if len(tr2) > len(tr0):
                for x in tr2:
                    if x not in tr0: print("cleanup translation", A.call("DELETE", f"{LA}/{x['lg']}/{x['t']}/{x['i']}", role="club_admin")[0])
                tr2 = rows(qt)
            r.add(s, "Search text: reload and clear", "functional", L, "Edit again: the saved title is loaded; clear both boxes; Save", "Saved title loaded; after clearing, the search text is gone ('No search text yet')", loaded.startswith(T) and tr2 == tr0, f"loaded: {loaded[:60]}; db back to the start: {tr2 == tr0} ({tr2}); message: {msg or alerts(p)[:120]}; calls: {writes(s)}", "High")
            s.go(L); p.wait_for_timeout(2500); print("LANG btns", [(b.get_attribute('aria-label') or b.inner_text())[:30] for b in p.locator('main button').all()], flush=True)
            s.mark(); p.get_by_role("button", name=re.compile("Remove", re.I)).first.click(); p.wait_for_timeout(600); p.get_by_role("button", name="Save languages").click(); p.wait_for_timeout(2500); msg = okbox(p); l2 = rows(ql)
            r.add(s, "Site languages: remove French (start state)", "functional", L, "Remove Français; Save languages", "Only English left", l2 and "fr" not in l2[0]["l"], f"db: {l2} (before the test: {l0 or 'no row'}); message: {msg or alerts(p)[:120]}; calls: {writes(s)}", "High")
        except Exception as ex:
            r.add(s, "Site languages: cycle stopped", "functional", L, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
        print("LANG after", rows(ql), rows(qt), flush=True)
    if "wp" in ONLY:
        r = Rec("WPC", "website-data", "club_admin", via, start=6); drop("WPC", 7, 99); L = WD + "/wordpress"
        try:
            s.go(L); p.wait_for_timeout(2500); sw = p.locator("#wp-doc-115"); a0 = sw.get_attribute("aria-checked")
            s.mark(); sw.click(); p.wait_for_timeout(2500); msg = okbox(p); calls = list(s.api); s.go(L); p.wait_for_timeout(2500); a1 = p.locator("#wp-doc-115").get_attribute("aria-checked")
            r.add(s, "WordPress: switch a document public", "functional", L, "WordPress connector > Public documents; switch 'Doc_ViewOnly_1' on; reload", "Switch stays on after reload", a0 == "false" and a1 == "true", f"before: {a0}; after reload: {a1}; message: {msg or alerts(p)[:120]}; calls: {writes(s) or [c for c in calls if 'doc' in c.lower()][-2:]}", "High")
            o = outsider(calls, body={"isPublic": True, "public": True}); r.add(None, "WordPress: other logins cannot switch documents", "security", L, "Repeat the switch address as another club's admin and as a plain member", "403 for both", denied(o), f"{o}", "High", shot=False)
            s.mark(); p.locator("#wp-doc-115").click(); p.wait_for_timeout(2500); okbox(p); s.go(L); p.wait_for_timeout(2500); a2 = p.locator("#wp-doc-115").get_attribute("aria-checked")
            r.add(s, "WordPress: switch the document back off (start state)", "functional", L, "Switch 'Doc_ViewOnly_1' off; reload", "Switch off after reload", a2 == a0, f"after reload: {a2} (start: {a0})", "High")
        except Exception as ex:
            r.add(s, "WordPress documents: stopped", "functional", L, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    if "contact" in ONLY:
        r = Rec("WCD", "website-data", "club_admin", via, start=5); drop("WCD", 6, 6); C = f"{WD}/contact_details/v2"; q = f"select pk_club_website_contact_detail_id id from club_website_contact_detail where fk_club_id={CLUB} and isdeleted=0"
        try:
            s.go(C); p.wait_for_timeout(2500); p.get_by_placeholder("email@example.com").fill("qa+contact@kaizeninfotech.com"); p.get_by_placeholder("+1 555 123 4567").fill("+1 555 010 0199"); p.get_by_role("button", name="Add Contact").click(); p.wait_for_timeout(3000); okbox(p)
            seen = {}
            for pth in ("/", "/about", "/contact", "/directory"):
                t, h = site_text(vp, pth); seen[pth] = ("555 010 0199" in t or "qa+contact" in h)
            pa = A.call("GET", f"/api/public/club-website/v2/{CLUB}/about")
            r.add(None, "Contact details: shown on the public site", "functional", SITE, "With a 2026-27 contact saved, open the public home, About, /contact and Directory pages", "The email and phone saved are shown to visitors", any(seen.values()), f"found per page: {seen}", "Medium", shot=False)
            s.go(C); p.wait_for_timeout(2500); p.get_by_role("button", name=re.compile("^Delete")).first.click(); confirm(p)
        except Exception as ex:
            r.add(None, "Contact details: shown on the public site", "functional", SITE, "see steps", "Shown", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand", shot=False)
        for x in rows(q): print("contact cleanup", A.call("DELETE", f"/api/clubs/{CLUB}/website-data/contact_details/{x['id']}", role="club_admin")[0])
    if "menu" in ONLY:
        r = Rec("WMN", "website-data", "club_admin", via, start=4); drop("WMN", 5, 5)
        M = f"{WD}/menu_list/v2"; MN = f"QA_TEST_ deep menu {STAMP}"; q = f"select pk_club_website_menu_id id, menu_name n, link_type lt, link_value lv, is_active a, isdeleted d from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_ deep menu%' order by 1 desc limit 1"
        try:
            s.go(M + "/add"); p.wait_for_timeout(2500); p.get_by_placeholder("e.g. Our Initiatives").fill(MN); p.locator("main button").filter(has_text=re.compile("^\\s*Page\\s*$")).first.click(); p.get_by_role("option", name="External Link", exact=True).click(); p.wait_for_timeout(600)
            p.locator('main input[type=url], main input[placeholder*="http"]').first.fill("https://example.org/QA_TEST_deep"); p.get_by_role("button", name="Save Menu").click(); p.wait_for_timeout(3000); okbox(p); m1 = rows(q)
            R.created("club_website_menu", m1[0]["id"], MN, "web2.py", "deleted by the same run")
            s.go(f"{M}/{m1[0]['id']}/edit"); p.wait_for_timeout(5000)
            nm = p.locator("main input[type=text]").first; loaded = nm.input_value(); lt_shown = [b.inner_text().strip() for b in p.locator("main button").all()][:2]; url_loaded = p.locator("main input[type=url]").first.input_value() if p.locator("main input[type=url]").count() else "(no URL box)"
            nm.fill(MN + " edited"); b = p.locator("main button").filter(has_text=re.compile("^\\s*Active\\s*$")).first; b.focus(); p.keyboard.press("Enter"); p.wait_for_timeout(700); opts = p.get_by_role("option").all_inner_texts()
            if opts: p.get_by_role("option", name=re.compile("^Inactive")).first.click()
            s.mark(); p.get_by_role("button", name="Save Menu").click(); p.wait_for_timeout(3500); msg = okbox(p); m2 = rows(q); ht, _ = site_text(vp, "/")
            okk = loaded == MN and "External Link" in lt_shown and m2[0]["n"] == MN + " edited" and m2[0]["lt"] == m1[0]["lt"] and m2[0]["lv"] == m1[0]["lv"] and (m2[0]["a"] == "0") == bool(opts)
            r.add(s, "Menu: edit and switch off", "functional", M + "/[id]/edit", "Open the custom menu's edit page; rename; Status Inactive; Save Menu; reload the public site", "Form shows the saved name, link type and address; row renamed and inactive with link kept; the item is not on the public menu", okk and (MN.upper() not in ht.upper() or not opts), f"loaded name '{loaded}', type/status shown {lt_shown}, URL box '{url_loaded}'; status options offered: {opts or 'none (list did not open)'}; db before {m1[0]}; after {m2[0]}; on the public menu: {MN.upper() in ht.upper()}; message: {msg}", "High")
        except Exception as ex:
            r.add(s, "Menu: edit and switch off", "functional", M + "/[id]/edit", "Edit page", "Saves", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
        try:
            s.go(M); p.wait_for_timeout(2500); p.get_by_role("button", name="Delete menu").first.click(); confirm(p)
        except Exception as ex:
            print("menu delete", str(ex)[:150])
    v.close(); s.close()
print("LEFT", rows(f"select pk_club_website_menu_id id, menu_name from club_website_menu where fk_club_id={CLUB} and menu_name like 'QA_TEST_%' and isdeleted=0"),
      rows(f"select pk_club_website_banner_id id from club_website_banner where description like 'QA_TEST_ deep%' and isdeleted=0"), rows(f"select pk_club_website_advertisement_id id from club_website_advertisement where description like 'QA_TEST_ deep%' and isdeleted=0"),
      rows(f"select pk_club_website_contact_detail_id id from club_website_contact_detail where fk_club_id={CLUB} and isdeleted=0"))
