"""Page builder + media library cycle on a club or district website with a QA_TEST_ page: create, validate, publish, view on the public site, edit, members only, unpublish, delete, access, phone.
usage: python website_pages.py club | district"""
import re, json, sys, urllib.request, urllib.error
from common import *
W = sys.argv[1]
if W == "club":
    SCOPE, OID, ROLE, MGR, SITE, G3, MOD, OWNER = "clubs", 31753, "club_admin", "/clubs/31753/website-data/pages", "https://rcrowlivetest.test.rosteronwheels.com", "WPG", "website-data", "club"
    via = "Signed in as the ROW Test Club admin. "; OUT = ("QA_CA2", "QA_AG1", "QA_MEM1")
else:
    SCOPE, OID, ROLE, MGR, SITE, G3, MOD, OWNER = "districts", 1, "district_admin", "/district-admin-dashboard/my-district-website/pages", "https://d5656.test.rosteronwheels.com", "DWP", "my-district-website", "district"
    via = "Signed in as District Admin of 5656. "; OUT = ("QA_DA2", "club_admin", "QA_AG1")
API = f"/api/{SCOPE}/{OID}/website-pages"; MAPI = f"/api/{SCOPE}/{OID}/website-media"
rec = Rec(G3, MOD, ROLE, via)
for old in rows(f"select pk_website_page_id id from website_pages where owner_type='{OWNER}' and owner_id={OID} and title like 'QA_TEST_ deep page%'"):
    print("removing a page left by a stopped run", A.call("DELETE", f"{API}/{old['id']}", role=ROLE)[0])
TITLE = f"QA_TEST_ deep page {STAMP}"; SLUG = f"qa-test-deep-page-{STAMP}"; BODY = f"QA_TEST_ deep page body {STAMP}"
PUB = f"/api/public/website-pages/{OWNER}/{OID}/{SLUG}"


def http(url):
    try:
        import ssl
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 qa"}), timeout=60, context=ssl._create_unverified_context()) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:300]
    except Exception as e:
        return 0, str(e)[:200]


def dbrow():
    return rows(f"select pk_website_page_id id, slug, title, published_title pt, published_at pa, members_only mo, sections_json like '%{BODY}%' has_body, sections_json like '%edited%' edited, published_sections_json like '%edited%' pub_edited from website_pages where owner_type='{OWNER}' and owner_id={OID} and slug='{SLUG}'")


def confirm(p, yes=True):
    p.wait_for_timeout(700)
    b = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK|Continue)$" if yes else "^(Cancel|No)$", re.I)).last
    b.click(); p.wait_for_timeout(2500)


with sync_playwright() as pw:
    s = Session(pw, ROLE); p = s.page; s.go(MGR); p.wait_for_timeout(2500)
    rec.add(s, "Pages and layout opens", "functional", MGR, "Website manager > Pages and layout", "Tiles, home layout, custom pages and the media library show", "Custom pages" in p.inner_text("main") and "Media library" in p.inner_text("main"), p.inner_text("main")[:200].replace("\n", " / "))
    p.get_by_role("button", name="New page").click(); p.wait_for_timeout(1500)
    s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(1200)
    rec.add(s, "Title required", "validation", MGR, "New page; Save draft with nothing filled", "Not saved; 'Give the page a title.'", not writes(s, "website-pages") and "Give the page a title" in p.inner_text("main"), f"writes: {writes(s) or 'none'}; message shown: {'Give the page a title' in p.inner_text('main')}", "High")
    p.locator("#wb-title").fill("T" * 260); tl = len(p.locator("#wb-title").input_value())
    p.locator("#wb-title").fill(f"{TITLE} {XSS}"); auto = p.locator("#wb-slug").input_value()
    p.locator("#wb-slug").fill("Bad Slug!"); s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(1200)
    rec.add(s, "Page address format and title length", "validation", MGR, "Title of 260 characters; then address 'Bad Slug!'; Save draft", "Title stops at 200; the address is refused with a message", tl == 200 and not writes(s, "website-pages") and "lower-case" in p.inner_text("main"), f"title holds {tl}; address made from the title: '{auto}'; writes: {writes(s) or 'none'}; message shown: {'lower-case' in p.inner_text('main')}", "Medium")
    p.locator("#wb-slug").fill(SLUG)
    p.locator("#wb-add").select_option("richtext"); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(1000)
    ed = p.locator(".ql-editor").first; ed.click(); p.keyboard.type(f"{BODY} {XSS}")
    types = p.locator("#wb-add option").all_inner_texts()
    s.mark(); p.get_by_role("button", name="Save draft").dblclick(); p.wait_for_timeout(3500)
    d = dbrow(); posts = [a for a in s.api if a.startswith("POST") and a.split()[1].endswith("/website-pages")]
    rec.add(s, "Create a draft page with a text section (double click on Save draft)", "functional", MGR, "Title with script text, address, add a Text section and type; double-click Save draft", "One row, draft (not published), body saved", len(d) == 1 and d[0]["has_body"] == "1" and d[0]["pa"] == "NULL" and len(posts) == 1, f"db: {d}; create calls: {posts}; all calls: {writes(s)}; section types offered: {[t.split(':')[0] for t in types]}", "High", TITLE)
    if not d: raise SystemExit("page not saved")
    pid = d[0]["id"]; R.created("website_pages", pid, TITLE, f"website_pages.py {W}", "deleted by the same run")
    anon = A.call("GET", PUB)
    rec.add(None, "A draft is not on the public site", "functional", PUB, "Read the page on the public API before publishing", "No content (404 or an empty 204)", anon[0] in (404, 204) and not anon[1], f"{anon[0]}", "High")
    p.get_by_role("button", name="Back to pages").click(); p.wait_for_timeout(2000); t = p.inner_text("main")
    rec.add(s, "Draft listed; script text inert", "functional", MGR, "Back to pages", "Page listed as Draft with its /p/ address; Drafts tile 1", TITLE in t and "Draft" in t and p.locator("main img[src=x]").count() == 0, " / ".join(l.strip() for l in t.splitlines() if l.strip())[:330], "High")
    row = p.locator("li").filter(has_text=TITLE).first
    s.mark(); row.get_by_role("button", name="Publish", exact=True).click(); p.wait_for_timeout(3500)
    d = dbrow(); anon = A.call("GET", PUB); js = json.dumps(anon[1])
    rec.add(s, "Publish", "functional", MGR, "Publish on the row", "published_at set; the public API serves the page with the text", d[0]["pa"] != "NULL" and anon[0] == 200 and BODY in js, f"db: {d}; public api {anon[0]}, has body: {BODY in js}; payload: {js[:400]}; calls: {writes(s)}", "High")
    # public site in a browser
    v = pw.chromium.launch(); vp = v.new_context(ignore_https_errors=True).new_page(); dl = []; vp.on("dialog", lambda x: (dl.append(x.message), x.dismiss()))
    r_ = vp.goto(f"{SITE}/p/{SLUG}", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(5000)
    vt = vp.inner_text("body"); (EVID := QA / "evidence" / MOD).mkdir(parents=True, exist_ok=True); vp.screenshot(path=str(EVID / f"DEEP-COM-{G3}-public.png"))
    cert = None
    try:
        urllib.request.urlopen(f"{SITE}/", timeout=30)
    except Exception as e:
        cert = str(e)[:160]
    rec.add(None, "Public site certificate", "functional", SITE, "Open the public site address over https with certificate checking on", "A valid certificate for the site's own address", cert is None or "CERT" not in cert.upper(), f"{cert or 'valid'} (the page checks below were made with the certificate warning ignored)", "Medium")
    rec.add(None, "Published page renders on the public site", "functional", f"{SITE}/p/{SLUG}", "Open the page address on the public website (not signed in)", "The page shows its title and text inside the site's header and footer; no script runs", (r_.status if r_ else 0) == 200 and BODY in vt and not dl and vp.locator("img[src=x]").count() == 0, f"http {r_.status if r_ else '?'}; title shown: {TITLE in vt}; body shown: {BODY in vt}; script dialogs: {dl or 'none'}; injected img: {vp.locator('img[src=x]').count()}; page text: {vt[:200]!r}; screenshot qa/evidence/{MOD}/DEEP-COM-{G3}-public.png", "High")
    sm = http(f"{SITE}/sitemap.xml"); se = http(f"{SITE}/search?q=QA_TEST_"); rb_ = http(f"{SITE}/robots.txt")
    rec.add(None, "Sitemap, robots file and site search", "functional", f"{SITE}/sitemap.xml", "Open /sitemap.xml, /robots.txt and /search?q=QA_TEST_ on the public site", "Sitemap is XML and lists the published page; robots points at the sitemap; search page loads", sm[0] == 200 and "<urlset" in sm[1] and SLUG in sm[1] and rb_[0] == 200 and "itemap" in rb_[1] and se[0] == 200, f"sitemap {sm[0]}, {sm[1].count('<url>')} urls, lists the QA page: {SLUG in sm[1]}; robots {rb_[0]}: {rb_[1][:120]!r}; search {se[0]}", "Medium")
    if W == "club":
        vp.goto(f"{SITE}/search?q=QA_TEST_+deep+page", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(5000); st = vp.inner_text("body")
        sa = A.call("GET", f"/api/public/website-extras/club/{OID}/search?q=QA_TEST_%20deep%20page")
        rec.add(None, "Site search finds the published page", "functional", f"{SITE}/search", "Search 'QA_TEST_ deep page' on the public site", "The published custom page is among the results", TITLE in st or TITLE in json.dumps(sa[1]), f"on the page: {TITLE in st}; search api {sa[0]}: {json.dumps(sa[1])[:300]}", "Medium")
    # edit: unpublished changes
    row.get_by_role("button", name="Edit", exact=True).click(); p.wait_for_timeout(2500)
    loaded = (p.locator("#wb-title").input_value(), p.locator("#wb-slug").input_value(), p.locator(".ql-editor").first.inner_text()[:60])
    p.locator("#wb-title").fill(TITLE + " edited"); p.locator(".ql-editor").first.click(); p.keyboard.press("Control+End"); p.keyboard.type(" edited")
    p.locator("#wb-add").select_option(index=1); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(600)
    nsec = p.get_by_role("button", name="Remove section").count()
    p.get_by_role("button", name="Move up").last.click(); p.wait_for_timeout(400); p.get_by_role("button", name="Remove section").first.click(); p.wait_for_timeout(400)
    s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(3000)
    d = dbrow(); js = json.dumps(A.call("GET", PUB)[1])
    p.get_by_role("button", name="Back to pages").click(); p.wait_for_timeout(2000); t = p.inner_text("main")
    rec.add(s, "Edit a published page: changes wait until published", "functional", MGR, "Edit; change the title and text; add a second section, move it up, remove it; Save draft", "Form opens with saved values; draft holds the change; the public page still shows the old text; the row says 'Published, with unpublished changes'",
            loaded[0].startswith(TITLE) and loaded[1] == SLUG and d[0]["edited"] == "1" and d[0]["pub_edited"] == "0" and "edited" not in js and "unpublished changes" in t, f"loaded: {loaded}; sections after add: {nsec}; db: {d}; public has the edit: {'edited' in js}; row status ok: {'unpublished changes' in t}", "High")
    row = p.locator("li").filter(has_text=TITLE).first; row.get_by_role("button", name="Edit", exact=True).click(); p.wait_for_timeout(2500)
    p.locator("#wb-vis").select_option("members"); s.mark(); p.get_by_role("button", name="Publish", exact=True).click(); p.wait_for_timeout(4000)
    d = dbrow(); anon = A.call("GET", PUB); mem = A.call("GET", PUB, role=ROLE)
    vp.goto(f"{SITE}/p/{SLUG}", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(5000); vt = vp.inner_text("body")
    rec.add(s, "Members-only page", "functional", MGR, "Edit; Who can see it = Members only; Publish; open the public address without signing in", "Saved members only and published with the edit; a visitor does not get the text and is asked to sign in", d[0]["mo"] == "1" and d[0]["pub_edited"] == "1" and BODY not in json.dumps(anon[1]) and BODY not in vt, f"db: {d}; public api for a visitor: {anon[0]} {json.dumps(anon[1])[:200]}; same api with the admin's sign-in: {mem[0]}; visitor sees the text on the site: {BODY in vt}; site says: {vt[:160]!r}", "Critical" if BODY in vt or BODY in json.dumps(anon[1]) else "High")
    v.close()
    # unpublish
    row = p.locator("li").filter(has_text=TITLE).first
    s.mark(); row.get_by_role("button", name="Unpublish", exact=True).click(); p.wait_for_timeout(1000)
    c = p.get_by_role("button", name=re.compile("^(Unpublish|Confirm|Yes|OK)$")).last
    if c.count() and c.is_visible() and c.evaluate("e => !!e.closest('[role=dialog],[role=alertdialog]')"): c.click()
    p.wait_for_timeout(3000); d = dbrow(); anon = A.call("GET", PUB)
    rec.add(s, "Unpublish", "functional", MGR, "Unpublish on the row", "published_at cleared; the public API has no content again (404 / 204)", d[0]["pa"] == "NULL" and anon[0] in (404, 204), f"db: {d}; public api {anon[0]}; calls: {writes(s)}", "High")
    # media library
    try:
        png = QA / "tmp" / "QA_TEST_deep.png"
        if not png.exists():
            import base64; png.write_bytes(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="))
        s.mark(); p.locator('input[type="file"]').first.set_input_files(str(png)); p.wait_for_timeout(4000)
        m1 = rows(f"select pk_website_media_id id, file_name, url, members_only mo, content_type ct from website_media where owner_type='{OWNER}' and owner_id={OID} and file_name like 'QA_TEST_%'")
        lib = p.inner_text("main")
        got = http(BASE + (m1[0]["url"] if m1 and m1[0]["url"].startswith("/") else "/" + m1[0]["url"]))[0] if m1 else "no row"
        rec.add(s, "Media library: upload a picture", "functional", MGR, "Upload file: a PNG", "One media row; the file is listed and opens", len(m1) == 1 and "QA_TEST_deep.png" in lib, f"db: {m1}; listed: {'QA_TEST_deep.png' in lib}; file url answers {got}; calls: {writes(s)}", "High")
        for m in m1: R.created("website_media", m["id"], m["file_name"], f"website_pages.py {W}", "deleted by the same run")
        p.get_by_label(re.compile("Members only")).check(); s.mark(); p.locator('input[type="file"]').first.set_input_files(PDF); p.wait_for_timeout(4000)
        m2 = rows(f"select pk_website_media_id id, file_name, url, members_only mo from website_media where owner_type='{OWNER}' and owner_id={OID} and file_name like 'QA_TEST_doc%'")
        f_anon = A.call("GET", f"/api/public/website-files/{m2[0]['id']}", raw=True)[0] if m2 else "no row"; direct = http(BASE + "/" + m2[0]["url"].lstrip("/"))[0] if m2 and not m2[0]["url"].startswith("media:") else "not a direct address"
        rec.add(s, "Media library: members-only document", "functional", MGR, "Tick 'Members only'; upload a PDF; ask for the file as a visitor", "Row saved members only; a visitor cannot download it (by its file link or its stored address)", len(m2) == 1 and m2[0]["mo"] == "1" and f_anon in (401, 403, 404) and direct in (401, 403, 404, "not a direct address"), f"db: {m2}; visitor on the file link: {f_anon}; visitor on the stored address: {direct}", "Critical" if direct == 200 or f_anon == 200 else "High")
        bad = QA / "tmp" / "QA_TEST_deep.exe"; bad.write_bytes(b"MZ QA_TEST_ not a real program")
        s.mark(); p.locator('input[type="file"]').first.set_input_files(str(bad)); p.wait_for_timeout(3000)
        m3 = rows(f"select count(*) n from website_media where owner_type='{OWNER}' and owner_id={OID} and file_name like 'QA_TEST_deep.exe%'")
        rec.add(s, "Media library refuses a program file", "validation", MGR, "Upload a .exe", "Refused with a message; nothing stored", m3[0]["n"] == "0", f"rows: {m3}; calls: {[a for a in s.api if 'website-media' in a and not a.startswith('GET')]}; note: {alerts(p)[:150]}", "High")
        for m in rows(f"select pk_website_media_id id, file_name from website_media where owner_type='{OWNER}' and owner_id={OID} and file_name like 'QA_TEST_%'"):
            p.get_by_role("button", name=re.compile(f"(Delete|Remove) {re.escape(m['file_name'])}")).first.click(); confirm(p)
        m4 = rows(f"select count(*) n from website_media where owner_type='{OWNER}' and owner_id={OID} and file_name like 'QA_TEST_%'")
        rec.add(s, "Media library: delete files", "functional", MGR, "Delete each QA file; confirm", "Rows gone", m4[0]["n"] == "0", f"left: {m4}", "High")
    except Exception as ex:
        rec.add(s, "Media library", "functional", MGR, "Upload / delete", "Works", False, "stopped: " + str(ex)[:300], "High")
    # access
    body = {"slug": "qa-test-deep-authz", "title": "QA_TEST_ deep authz", "sections": [], "membersOnly": False}
    a = [(w_, m_, pth.replace(f"/api/{SCOPE}/{OID}", ""), A.call(m_, pth, role=w_, body=b)[0]) for w_ in OUT for m_, pth, b in (("GET", API, None), ("GET", f"{API}/{pid}", None), ("POST", API, body), ("PUT", f"{API}/{pid}", body), ("POST", f"{API}/{pid}/publish", None), ("POST", f"{API}/{pid}/unpublish", None), ("DELETE", f"{API}/{pid}", None), ("GET", MAPI, None))]
    bad = [x for x in a if x[3] not in (401, 403, 404)]
    rec.add(None, "Other logins cannot manage this site's pages", "authz", API, f"As {', '.join(OUT)}: list, read, create, edit, publish, unpublish, delete the page, list media", "All refused", not bad, str(bad or "all refused: " + str(sorted({x[3] for x in a}))), "Critical")
    # delete: cancel then confirm
    s.go(MGR); p.wait_for_timeout(2500)
    p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep page")).first.click(); confirm(p, yes=False); keep = len(dbrow())
    s.mark(); p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep page")).first.click(); confirm(p); gone = dbrow()
    rec.add(s, "Delete the page (cancel, then confirm)", "functional", MGR, "Delete icon on the row > Cancel; again > confirm", "Cancel keeps it; confirm removes the row", keep == 1 and not gone and p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep page")).count() == 0, f"after cancel rows: {keep}; after confirm: {gone or 'row gone'}; row still listed: {p.get_by_role('button', name=re.compile('^Delete QA_TEST_ deep page')).count()}; note on screen: {[l for l in p.inner_text('main').splitlines() if 'QA_TEST_' in l][:2]}; calls: {writes(s)}", "High")
    s.close()
    s, over = phone(pw, ROLE, MGR); s.page.get_by_role("button", name="New page").click(); s.page.wait_for_timeout(1200); over2 = s.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    rec.add(s, "Pages and the page editor at phone width", "responsive", MGR, "Open the list and the editor at 390 px wide", "No sideways scroll", over <= 4 and over2 <= 4, f"list {over}px, editor {over2}px wider than the screen", "Low"); s.close()
print("LEFT", rows(f"select pk_website_page_id id, slug from website_pages where title like 'QA_TEST_ deep%'"), rows("select pk_website_media_id id, file_name from website_media where file_name like 'QA_TEST_%'"))
