"""Help centre (Super Admin): article create / validate / edit / publish / public read and search / unpublish / delete, access. One QA_TEST_ article."""
import re, json
from common import *
H = "/settings/help-centre"; API = "/api/help/admin/articles"
rec = Rec("HLP", "help-centre", "super_admin", "Signed in as Super Admin. ")
T = f"QA_TEST_ deep help {STAMP}"; SLUG = f"qa-test-deep-help-{STAMP}"; KW = f"qatestdeepword{STAMP}"
row_ = lambda: rows(f"select pk_article_id id, slug, title, summary, keywords, context_path cp, status, sort_order so, body like '%<img src=x%' rawimg, body like '%<script%' script, body like '%QA_TEST_ deep help body%' has_body, published_at pa from help_articles where slug like 'qa-test-deep-help-%'")
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; s.go(H); p.wait_for_timeout(2500)
    n0 = rows("select count(*) n, sum(status='published') pubn from help_articles")[0]
    p.get_by_role("link", name="New article").or_(p.get_by_role("button", name="New article")).first.click(); p.wait_for_timeout(2500)
    newurl = p.url.replace(ADMIN, "")
    s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(1500); msg = okbox(p) or alerts(p)[:150]
    rec.add(s, "Title required", "validation", newurl, "Help centre > New article; Save draft with nothing filled", "Not saved; a message asks for the title", not [a for a in writes(s, "help") if ok2(a)], f"writes: {writes(s) or 'none'}; message: {msg}", "High")
    p.locator("#title").fill("T" * 260); tl = len(p.locator("#title").input_value())
    p.locator("#title").fill(f"{T} {XSS}"); p.locator("#summary").fill(f"QA_TEST_ deep help summary {XSS}")
    ed = p.locator(".ql-editor").first; ed.click(); p.keyboard.type(f"QA_TEST_ deep help body {STAMP} {XSS}")
    p.locator("#slug").fill(SLUG); p.locator("#keywords").fill(KW); p.locator("#context").fill("/qa-test-deep-nowhere"); p.locator("#order").fill("999")
    s.mark(); p.get_by_role("button", name="Save draft").dblclick(); p.wait_for_timeout(3500); msg = okbox(p)
    d = row_(); posts = [a for a in s.api if a.startswith("POST") and "admin/articles" in a]
    rec.add(s, "Create a draft article with every field (double click)", "functional", newurl, "Title and summary with script text, body, web address, keywords, help-link page, order 999; double-click Save draft", "One draft row with the values typed; the body is cleaned (script text stays text)", len(d) == 1 and d[0]["status"] == "draft" and d[0]["keywords"] == KW and d[0]["so"] == "999" and d[0]["rawimg"] == "0" and d[0]["has_body"] == "1" and len(posts) == 1, f"db: {d}; create calls: {posts}; title field holds {tl} of 260; message: {msg}", "High", T)
    if not d: raise SystemExit("not saved")
    aid = d[0]["id"]; R.created("help_articles", aid, T, "help_centre.py", "deleted by the same run")
    pub0 = A.call("GET", f"/api/public/help/articles/{SLUG}"); sr0 = json.dumps(A.call("GET", f"/api/public/help?q={KW}")[1])
    rec.add(None, "A draft is not shown to anyone", "functional", f"/api/public/help/articles/{SLUG}", "Read the article and search its keyword on the public help API", "Not found; not in the search results", pub0[0] == 404 and T not in sr0, f"article {pub0[0]}; in search: {T in sr0}", "High")
    s.go(H); p.wait_for_timeout(2500)
    sb = p.get_by_placeholder("Search by title, address or keyword"); sb.fill(KW); p.wait_for_timeout(2000); t1 = p.inner_text("main")
    p.locator("main button").filter(has_text=re.compile("^\\s*All\\s*$")).first.click(); p.get_by_role("option", name="Published", exact=True).click(); p.wait_for_timeout(2000); t2 = p.inner_text("main")
    rec.add(s, "List: search by keyword and status filter", "functional", H, "Search the article's keyword; then Status = Published", "Search finds the draft; the Published filter hides it; script text inert", T in t1 and T not in t2 and p.locator("main img[src=x]").count() == 0, f"found by keyword: {T in t1}; hidden under Published: {T not in t2}; injected img: {p.locator('main img[src=x]').count()}", "Medium")
    s.go(f"{H}/{aid}"); p.wait_for_timeout(3000)
    loaded = (p.locator("#title").input_value(), p.locator("#slug").input_value(), p.locator("#keywords").input_value(), p.locator("#order").input_value(), p.locator(".ql-editor").first.inner_text()[:50])
    p.locator("#title").fill(T + " edited"); p.locator("#summary").fill("QA_TEST_ deep help summary edited")
    s.mark(); p.get_by_role("button", name="Publish", exact=True).click(); p.wait_for_timeout(3500); msg = okbox(p)
    d = row_(); pub = A.call("GET", f"/api/public/help/articles/{SLUG}"); sr = json.dumps(A.call("GET", f"/api/public/help?q={KW}")[1]); ctx = json.dumps(A.call("GET", "/api/public/help/context?path=/qa-test-deep-nowhere")[1])
    rec.add(s, "Edit and publish", "functional", H + "/[id]", "Open the draft (values as saved); change title and summary; Publish", "Saved and published; the public API serves it; keyword search finds it; the help link for its page points to it", loaded[0].startswith(T) and loaded[1] == SLUG and d[0]["status"] == "published" and d[0]["title"] == T + " edited" and pub[0] == 200 and (T in sr) and SLUG in ctx, f"loaded: {loaded}; db: {d}; public {pub[0]}; in search: {T in sr}; help link for the page: {ctx[:150]}; message: {msg}", "High")
    v = pw.chromium.launch(); vp = v.new_page(); dlg = []; vp.on("dialog", lambda x: (dlg.append(x.message), x.dismiss()))
    for cand in (f"{BASE}/admin/help/{SLUG}", f"{BASE}/help/{SLUG}"):
        r_ = vp.goto(cand, wait_until="domcontentloaded", timeout=60000); vp.wait_for_timeout(4000); vt = vp.inner_text("body")
        if "QA_TEST_ deep help body" in vt: break
    (QA / "evidence" / "help-centre").mkdir(parents=True, exist_ok=True); vp.screenshot(path=str(QA / "evidence" / "help-centre" / "DEEP-COM-HLP-public.png"))
    rec.add(None, "Published article on the public help pages", "functional", cand.replace(BASE, ""), "Open the article's address without signing in", "Title, summary and body show as text; no script runs", "QA_TEST_ deep help body" in vt and not dlg and vp.locator("img[src=x]").count() == 0, f"{cand.replace(BASE, '')} http {r_.status if r_ else '?'}; body shown: {'QA_TEST_ deep help body' in vt}; script dialogs: {dlg or 'none'}; injected img: {vp.locator('img[src=x]').count()}; screenshot qa/evidence/help-centre/DEEP-COM-HLP-public.png", "High")
    try:
        vp.get_by_role("button", name=re.compile("^(Yes|Helpful)", re.I)).first.click(); vp.wait_for_timeout(2000)
        hy = rows(f"select helpful_yes y, helpful_no n from help_articles where pk_article_id={aid}")
        rec.add(None, "Was this helpful: Yes", "functional", cand.replace(BASE, ""), "Click Yes under the article", "The article's helpful count goes to 1", hy[0]["y"] == "1", f"db: {hy}", "Low")
    except Exception as ex:
        rec.add(None, "Was this helpful", "functional", cand.replace(BASE, ""), "Click Yes under the article", "Counted", False, "no Yes button found: " + str(ex)[:150], "Low")
    hub = None
    for c2 in (f"{BASE}/admin/help", f"{BASE}/help"):
        vp.goto(c2 + f"?q={KW}", wait_until="domcontentloaded", timeout=60000); vp.wait_for_timeout(4000)
        if "help" in vp.inner_text("body").lower(): hub = c2; break
    box = vp.locator('input[type=search], input[placeholder*="earch" i]').first
    if box.count(): box.fill(KW); vp.keyboard.press("Enter"); vp.wait_for_timeout(3000)
    ht = vp.inner_text("body")
    rec.add(None, "Help centre search on the public page", "functional", (hub or "/help").replace(BASE, ""), "Open the help centre; search the article's keyword", "The article is listed", T in ht, f"hub {hub}; search box found: {bool(box.count())}; article listed: {T in ht}", "Medium")
    v.close()
    a = [(w_, m_, A.call(m_, pth, role=w_, body=b)[0]) for w_ in ("district_admin", "club_admin", "QA_CA2") for m_, pth, b in (("GET", API, None), ("POST", API, {"title": "QA_TEST_ deep authz", "categoryId": 1, "body": "x", "status": "draft"}), ("PUT", f"{API}/{aid}", {"title": "QA_TEST_ deep authz", "categoryId": 1, "body": "x", "status": "draft"}), ("DELETE", f"{API}/{aid}", None), ("POST", "/api/help/admin/categories", {"name": "QA_TEST_ deep authz"}))]
    bad = [x for x in a if x[2] not in (401, 403)]
    rec.add(None, "Only Super Admin edits the help centre", "authz", API, "As district admin, club admin and another club's admin: list, create, edit, delete an article, add a category", "All refused", not bad, str(bad or "all refused"), "Critical")
    s.go(f"{H}/{aid}"); p.wait_for_timeout(3000); s.mark(); p.get_by_role("button", name="Unpublish and save as draft").click(); p.wait_for_timeout(3500); okbox(p)
    d = row_(); pub = A.call("GET", f"/api/public/help/articles/{SLUG}")
    rec.add(s, "Unpublish", "functional", H + "/[id]", "Unpublish and save as draft", "Draft again; the public address answers not found", d[0]["status"] == "draft" and pub[0] == 404, f"db status: {d[0]['status']}; public {pub[0]}", "High")
    s.go(H); p.wait_for_timeout(2500); p.get_by_placeholder("Search by title, address or keyword").fill(KW); p.wait_for_timeout(2000)
    btn = p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep help")).first
    btn.click(); p.wait_for_timeout(800); p.get_by_role("button", name=re.compile("^(Cancel|No)$")).last.click(); p.wait_for_timeout(800); keep = len(row_())
    btn.click(); p.wait_for_timeout(800); s.mark(); p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)$", re.I)).last.click(); p.wait_for_timeout(3000); okbox(p)
    gone = row_(); n1 = rows("select count(*) n, sum(status='published') pubn from help_articles")[0]
    rec.add(s, "Delete the article (cancel, then confirm)", "functional", H, "Delete on the row > Cancel; again > confirm", "Cancel keeps it; confirm removes it; the other 22 articles are untouched", keep == 1 and not gone and n1 == n0, f"after cancel: {keep}; after confirm: {gone or 'row gone'}; articles before/after: {n0} / {n1}; calls: {writes(s)}", "High")
    s.close()
    s, over = phone(pw, "super_admin", H); rec.add(s, "Help centre list at phone width", "responsive", H, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low"); s.close()
print("LEFT", row_())
