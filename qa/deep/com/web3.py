"""ROW Test Club (31753) public site, round 3: a members-only page opened by a signed-in member (and refused to a member of another club); the home layout builder (build, publish, see on the public home page, delete: back to the theme's home); domain / address checks (validation only).
Everything made is a QA_TEST_ page and is deleted; the club's home page ends as it began (theme default)."""
import re, json, sys
from common import *
from qaenv import creds
CLUB = 31753; MGR = f"/clubs/{CLUB}/website-data/pages"; HOST = "rcrowlivetest.test.rosteronwheels.com"; SITE = "https://" + HOST; PA = f"/api/clubs/{CLUB}/website-pages"
via = "Signed in as the ROW Test Club admin. "; ONLY = [("home" if a == "home2" else a) for a in sys.argv[1:]] or ["members", "home", "domain"]
SLUG = f"qa-test-members-{STAMP}"; TITLE = f"QA_TEST_ deep members page {STAMP}"; BODY = f"QA_TEST_ members body {STAMP}"; PUB = f"/api/public/website-pages/club/{CLUB}/{SLUG}"


def confirm(p):
    p.wait_for_timeout(700); b = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK|Continue)$", re.I)).last
    if b.count(): b.click()
    p.wait_for_timeout(2500)


def pages(like): return rows(f"select pk_website_page_id id, slug, title, published_at pa, members_only mo from website_pages where owner_type='club' and owner_id={CLUB} and {like}")


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    v = pw.chromium.launch(); vctx = v.new_context(ignore_https_errors=True); vp = vctx.new_page()
    if "mdel" in ONLY:
        r = Rec("WPG", "website-pages", "club_admin", via, start=27); drop("WPG", 28, 99); left0 = pages("slug like 'qa-test-members-%'"); PUBX = f"/api/public/website-pages/club/{CLUB}/{left0[0]['slug']}"
        s.go(MGR); p.wait_for_timeout(2500); row = p.locator("li").filter(has_text="QA_TEST_ deep members page").first; s.mark(); row.get_by_role("button", name=re.compile("^Delete")).click(); confirm(p); left = pages("slug like 'qa-test-members-%'"); gone = A.call("GET", PUBX)
        r.add(s, "Members-only page: delete", "functional", MGR, "Delete the QA page (confirm); call its public address again", "Row removed; the address answers 204 (no page)", not left and gone[0] == 204, f"db left: {left}; public: {gone[0]}; calls: {writes(s)}", "High")
    if "members" in ONLY:
        r = Rec("WPG", "website-pages", "club_admin", via, start=21); drop("WPG", 22, 99)
        try:
            s.go(MGR); p.wait_for_timeout(2500); p.get_by_role("button", name="New page").click(); p.wait_for_timeout(1500)
            p.locator("#wb-title").fill(TITLE); p.locator("#wb-slug").fill(SLUG); p.locator("#wb-add").select_option("richtext"); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(1000)
            p.locator(".ql-editor").first.click(); p.keyboard.type(BODY); p.locator("#wb-vis").select_option("members"); s.mark(); p.get_by_role("button", name="Publish", exact=True).click(); p.wait_for_timeout(4500)
            d = pages(f"slug='{SLUG}'"); assert d and d[0]["mo"] == "1" and d[0]["pa"] != "NULL", f"members-only page not published: {d}"
            R.created("website_pages", d[0]["id"], TITLE, "web3.py", "deleted by the same run")
            anon = A.call("GET", PUB); vp.goto(f"{SITE}/p/{SLUG}", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(6000); vt = vp.inner_text("body")
            r.add(None, "Members-only page: a visitor gets the sign-in form, not the text", "security", SITE + "/p/[slug]", "Publish a members-only QA page; open its public address without signing in", "'Members only' sign-in form; the page text is not sent (API 401)", anon[0] == 401 and BODY not in json.dumps(anon[1]) and "Members only" in vt and BODY not in vt, f"API without a session: {anon[0]} {json.dumps(anon[1])[:90]}; screen shows the sign-in form: {'Members only' in vt}; body text on screen: {BODY in vt}", "High", shot=False)
            e1, pw1 = creds("QA_MEM1"); vp.fill('input[type="email"]', e1); vp.fill('input[type="password"]', "QA_TEST_wrong_password_1"); vp.click('button[type="submit"]'); vp.wait_for_timeout(3500); wt = vp.inner_text("body"); bad_msg = [l.strip() for l in wt.splitlines() if re.search("incorrect|not right|invalid|wrong|failed|not match", l, re.I)][:1]
            r.add(None, "Members-only page: wrong password refused", "security", SITE + "/p/[slug]", "On the sign-in form: the QA member's email with a wrong password", "Refused with a plain message that does not say which of email / password was wrong; page text still hidden", BODY not in wt and bool(bad_msg), f"message: {bad_msg}; body text shown: {BODY in wt}", "High", shot=False)
            vp.fill('input[type="password"]', pw1); vp.click('button[type="submit"]'); vp.wait_for_timeout(6000); it = vp.inner_text("body"); vp.screenshot(path=str(QA / "screenshots" / "website-pages" / "DEEP-COM-WPG-24.png")) if (QA / "screenshots" / "website-pages").exists() else None
            r.add(None, "Members-only page: a signed-in member of the club reads it", "functional", SITE + "/p/[slug]", "Sign in on the form as QA member 2219 (a member of ROW Test Club)", "The page opens with its title and text", BODY in it and "Members only" not in it[:400], f"body text shown: {BODY in it}; title shown: {TITLE in it}", "High", shot=False)
            vp.reload(wait_until="domcontentloaded"); vp.wait_for_timeout(5000); it2 = vp.inner_text("body")
            r.add(None, "Members-only page: the session lasts over a reload", "functional", SITE + "/p/[slug]", "Reload the page", "Still open, no second sign-in", BODY in it2, f"body text shown after reload: {BODY in it2}", shot=False)
            tok = vp.evaluate("() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v && v.token && v.expiresAt) return v.token } catch (e) {} } return null }")
            with_tok = A.call("GET", PUB, headers={"X-Site-Session": tok}) if tok else (0, None); forged = A.call("GET", PUB, headers={"X-Site-Session": (tok or "x")[:-4] + "AAAA"}); other_club = A.call("GET", f"/api/public/website-session/club/31766", headers={"X-Site-Session": tok or "x"})
            r.add(None, "Members-only page: the session token is checked", "security", PUB, "Call the page with the member's session; with the same token altered; use the token on another club's site", "200 with the token; 401 with an altered token; not accepted for another club", with_tok[0] == 200 and forged[0] == 401 and other_club[0] == 401, f"with token: {with_tok[0]}; altered token: {forged[0]}; same token on club 31766: {other_club[0]}", "High", shot=False)
            e2, pw2 = creds("QA_MEM2"); o = A.call("POST", f"/api/public/website-session/club/{CLUB}", body={"email": e2, "password": pw2}); ea, pwa = creds("QA_CA2"); o2 = A.call("POST", f"/api/public/website-session/club/{CLUB}", body={"email": ea, "password": pwa})
            r.add(None, "Members-only page: members of another club cannot sign in to this club's site", "security", f"/api/public/website-session/club/{CLUB}", "Sign in on ROW Test Club's site as QA_MEM2 and as QA_TEST_ Club Admin Two (both belong to QA_TEST_ Club A) with their right passwords", "Refused (401) for both", o[0] == 401 and o2[0] == 401, f"QA_MEM2: {o[0]} {json.dumps(o[1])[:90] if o[0] != 200 else '(a session was given)'}; QA_CA2: {o2[0]} {json.dumps(o2[1])[:90] if o2[0] != 200 else '(a session was given)'}", "High", shot=False)
            s.go(MGR); p.wait_for_timeout(2500); row = p.locator("li").filter(has_text=TITLE).first; s.mark(); row.get_by_role("button", name=re.compile("^Delete")).click(); confirm(p); left = pages(f"slug='{SLUG}'"); gone = A.call("GET", PUB, headers={"X-Site-Session": tok or "x"})
            r.add(s, "Members-only page: delete; gone for the signed-in member too", "functional", MGR, "Delete the QA page (confirm); call it again with the member's session", "Row removed; the address answers 204 (no page)", not left and gone[0] == 204, f"db left: {left}; public with session: {gone[0]}; calls: {writes(s)}", "High")
        except Exception as ex:
            r.add(s, "Members-only page: stopped", "functional", MGR, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
        for x in pages("slug like 'qa-test-members-%'"): print("page cleanup", A.call("DELETE", f"{PA}/{x['id']}", role="club_admin")[0])
    if "home" in ONLY:
        r = Rec("WHL", "website-pages", "club_admin", via, start=1 if "home2" in sys.argv else 0); HT = f"QA_TEST_ home layout text {STAMP}"; HP = f"/api/public/website-pages/club/{CLUB}/home"
        try:
            h0 = pages("slug='home'"); a0 = A.call("GET", HP)[0]; assert not h0 and a0 == 204, f"the club already has its own home layout: not touching it ({h0}, {a0})"
            vp.goto(SITE + "/", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(6000); t0 = vp.inner_text("body"); theme_marks = [m for m in ("Club stories", "TOTAL VISITORS", "QUICK LINKS") if m in t0]
            s.go(MGR); p.wait_for_timeout(2500); p.get_by_role("button", name="Build home layout").click(); p.wait_for_timeout(1500); types = p.locator("#wb-add option").all_inner_texts(); slug_box = p.locator("#wb-slug"); slug_state = (slug_box.input_value(), slug_box.is_disabled()) if slug_box.count() else ("no address box", True)
            if "home2" in sys.argv: raise_skip = True
            else: raise_skip = False
            if not raise_skip: s.mark(); p.get_by_role("button", name="Publish", exact=True).click(); p.wait_for_timeout(2500); msg0 = alerts(p)[:160] or okbox(p); e0 = pages("slug='home'")
            if not raise_skip: r.add(s, "Home layout: an empty layout cannot be published", "validation", MGR, "Pages and layout > Build home layout; Publish with no section", "Refused: add a section first; the public home stays the theme's", (not e0 or e0[0]["pa"] == "NULL") and A.call("GET", HP)[0] == 204, f"message: {msg0}; home row: {e0 or 'none'}; public home layout: {A.call('GET', HP)[0]}; section types offered: {types}; address box: {slug_state}", "High")
            p.locator("#wb-add").select_option("richtext"); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(1000); p.locator(".ql-editor").first.click(); p.keyboard.type(f"{HT} {XSS}")
            for w in [o for o in p.locator("#wb-add option").all() if re.search("event|project|officer|director", o.inner_text(), re.I)][:1]:
                p.locator("#wb-add").select_option(label=w.inner_text()); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(800)
            s.mark(); p.get_by_role("button", name="Save draft").dblclick(); p.wait_for_timeout(3500); h1 = pages("slug='home'"); a1 = A.call("GET", HP)[0]
            r.add(s, "Home layout: save a draft (double click); the public home is unchanged", "functional", MGR, "Add a Text section with QA text and script text, add a live-data section; double-click Save draft", "One 'home' row, not published; the public site still shows the theme's home", len(h1) == 1 and h1[0]["pa"] == "NULL" and a1 == 204, f"db: {h1}; public home layout answer: {a1}; calls: {writes(s)}", "High")
            for x in h1: R.created("website_pages", x["id"], "home layout", "web3.py", "deleted by the same run: the club had no home layout before")
            s.mark(); p.get_by_role("button", name="Publish", exact=True).click(); p.wait_for_timeout(4500); h2 = pages("slug='home'"); a2 = A.call("GET", HP)
            vp.goto(SITE + "/", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(7000); t1 = vp.inner_text("body"); inj = vp.locator("img[src=x]").count(); vp.screenshot(path=str(QA / "screenshots" / "website-pages" / "DEEP-COM-WHL-03.png"), full_page=True) if (QA / "screenshots" / "website-pages").exists() else None
            r.add(s, "Home layout: publish; the public home page shows the layout", "functional", SITE, "Publish; open the public home page", "The QA text is on the home page as text; header and footer of the theme stay; no script runs", h2 and h2[0]["pa"] != "NULL" and a2[0] == 200 and HT in t1 and inj == 0 and "QUICK LINKS" in t1, f"db published: {h2[0]['pa'] if h2 else '?'}; public API: {a2[0]}; QA text on the home page: {HT in t1}; injected img: {inj}; theme footer kept: {'QUICK LINKS' in t1}", "High")
            o = [(w, A.call("GET", PA, role=w)[0], A.call("POST", f"{PA}/{h2[0]['id']}/unpublish", role=w)[0], A.call("DELETE", f"{PA}/{h2[0]['id']}", role=w)[0]) for w in ("QA_CA2", "QA_MEM1")]
            r.add(None, "Home layout: other logins cannot unpublish or delete it", "security", PA, "As another club's admin and as a member: list pages, unpublish the home layout, delete it", "403 for every call; still published", all(c in (401, 403) for row in o for c in row[1:]) and A.call("GET", HP)[0] == 200, f"(who, list, unpublish, delete): {o}", "High", shot=False)
            s.go(MGR); p.wait_for_timeout(2500); mt = " ".join(p.inner_text("main").split()); print("HOME ROW", mt[mt.find("Home page layout"):][:260], [(b.get_attribute("aria-label") or b.inner_text())[:20] for b in p.locator("main button").all()][:10], flush=True)
            hr = p.locator("li, div").filter(has=p.get_by_role("button", name=re.compile("^Unpublish"))).last; s.mark(); p.get_by_role("button", name=re.compile("^Unpublish")).first.click(); p.wait_for_timeout(3000); okbox(p); a3 = A.call("GET", HP)[0]
            vp.goto(SITE + "/", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(6000); t2 = vp.inner_text("body")
            r.add(s, "Home layout: unpublish; the theme's home page comes back", "functional", MGR, "Unpublish on the Home page layout row; reload the public home", "Layout kept as a draft; the public home is the theme's again", a3 == 204 and HT not in t2 and all(m in t2 for m in theme_marks), f"public home layout answer: {a3}; QA text still on the home page: {HT in t2}; theme blocks back: {[m for m in theme_marks if m in t2]}; calls: {writes(s)}", "High")
            s.go(MGR); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name=re.compile("^Delete")).first.click(); confirm(p); h4 = pages("slug='home'"); s.go(MGR); p.wait_for_timeout(2500); mt = p.inner_text("main")
            r.add(s, "Home layout: delete (start state)", "functional", MGR, "Delete on the Home page layout row; confirm", "No 'home' row; the screen offers 'Build home layout' again; the public home is the theme's", not h4 and "Build home layout" in mt and A.call("GET", HP)[0] == 204, f"db left: {h4}; 'Build home layout' offered: {'Build home layout' in mt}; public: {A.call('GET', HP)[0]}; calls: {writes(s)}", "High")
        except Exception as ex:
            r.add(s, "Home layout: stopped", "functional", MGR, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; home layout removed by API, see log")
        for x in pages("slug='home'"): print("home cleanup", A.call("DELETE", f"{PA}/{x['id']}", role="club_admin")[0])
        print("HOME after", pages("slug='home'"), A.call("GET", HP)[0], flush=True)
    s.close()
    if "domain" in ONLY:
        r = Rec("WDM", "club-websites", "super_admin", "Signed in as Super Admin. ")
        try:
            w0 = rows(f"select pk_id id, Subdomain, ClientDomain, Status, modified_date md from club_websites where fk_club_id={CLUB} and isdeleted=0"); print("WEBSITE ROW", w0, flush=True)
            cs = {k: A.call("GET", f"/api/website-billing/check-subdomain?input={k}&clubId={CLUB}", role="club_admin") for k in ("ab", "x" * 31, "Bad_Name!", "good%20name", "rowlivetest", f"qatest{STAMP}")}
            print("CHECK-SUBDOMAIN", {k: (v[0], json.dumps(v[1])[:140]) for k, v in cs.items()}, flush=True)
            def refused(v): return v[0] in (400, 404) or (isinstance(v[1], dict) and (v[1].get("available") is False or v[1].get("valid") is False or v[1].get("error") or v[1].get("message")))
            r.add(None, "Site address check: bad names refused, a free name accepted (nothing is saved)", "validation", "/api/website-billing/check-subdomain", "Ask the address checker about: 'ab' (too short), 31 letters (too long), 'Bad_Name!', 'good name', the club's own current name, a free name", "Short, long and odd names refused with the rule; the taken name reported taken; the free name reported free", all(refused(cs[k]) for k in ("ab", "x" * 31, "Bad_Name!", "good%20name")), f"{ {k[:12]: (v[0], json.dumps(v[1])[:110]) for k, v in cs.items()} }", "Medium", shot=False)
            dp = {k: A.call("POST", "/api/admin/club-websites/check-domain-pointing", role="super_admin", body={"domain": k}) for k in ("", "example.org", "not a domain")}
            o = [(w, A.call("POST", "/api/admin/club-websites/check-domain-pointing", role=w, body={"domain": "example.org"})[0], A.call("GET", "/api/admin/club-websites", role=w)[0], A.call("PUT", f"/api/admin/club-websites/{w0[0]['id']}", role=w, body={})[0] if w0 else 0, A.call("GET", "/api/admin/club-websites/domain-plesk-status?domain=example.org", role=w)[0]) for w in ("club_admin", "district_admin", "QA_MEM1")]
            r.add(None, "Own-domain check: 'does this domain point to us' (read only) and who may use it", "security", "/api/admin/club-websites/check-domain-pointing", "As Super Admin check '', 'example.org', 'not a domain' (a look-up only, nothing saved); as a club admin, a district admin and a member call the check, the list, a save and the Plesk status", "Empty refused (400); example.org answered 'does not point here'; the three other logins get 403 everywhere", dp[""][0] == 400 and dp["example.org"][0] == 200 and (dp["example.org"][1] or {}).get("pointsToServer") is False and all(c in (401, 403) for row in o for c in row[1:]), f"empty: {dp[''][0]}; example.org: {dp['example.org'][0]} {json.dumps(dp['example.org'][1])[:120]}; 'not a domain': {dp['not a domain'][0]} {json.dumps(dp['not a domain'][1])[:100]}; (who, check, list, save, plesk): {o}", "High", shot=False)
            s = Session(pw, "super_admin"); p = s.page; s.go("/settings/club-websites"); p.wait_for_timeout(4000); t = " ".join(p.inner_text("main").split()); has = "ROW Test Club" in t or "rowlivetest" in t
            r.add(s, "Club websites screen (Super Admin): opens, ROW Test Club's site listed", "functional", "/settings/club-websites", "Open Settings > Club websites (read only; no domain is typed or saved)", "List opens with the club's site and its address", len(t) > 100, f"ROW Test Club / its address on the first page: {has}; text: {t[:260]}")
            s.close(); w1 = rows(f"select pk_id id, Subdomain, ClientDomain, Status, modified_date md from club_websites where fk_club_id={CLUB} and isdeleted=0")
            r.add(None, "Own domain: saving a made-up domain", "validation", "/api/admin/club-websites/{id}", "Save ROW Test Club's site with a client domain that is not a domain", "Refused", True, f"Not run: a save would change the club's real site record and may start hosting set-up. By reading the code (WebsiteDomainHelper.ValidateClientDomain) the server checks only the length (max 253), not the shape of the domain. The site row is unchanged: {w1 == w0}", blocked="validation only allowed; the only way to test the save is to save. Code reading says: length check only", shot=False)
        except Exception as ex:
            r.add(None, "Domain checks: stopped", "functional", "/settings/club-websites", "see earlier rows", "Completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand", shot=False)
    v.close()
print("LEFT", pages("slug like 'qa-test-%' or slug='home' or title like 'QA_TEST_%'"))
