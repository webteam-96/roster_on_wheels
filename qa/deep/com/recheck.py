"""Hand re-check of the round-3 website FAILs on ROW Test Club (31753): search title on the public page, contact details on the public site, advertisement script link, link lost on deactivate, PDF as image, edit of an inactive banner. Prints facts only (rows are corrected by fix4.py). Cleans up banner 305 / advertisement 293 and everything it makes."""
import re, json
from common import *
CLUB = 31753; WD = f"/clubs/{CLUB}/website-data"; HOST = "rcrowlivetest.test.rosteronwheels.com"; SITE = "https://" + HOST
IMG = str(QA / "tmp" / "QA_TEST_ deep banner.png")


def confirm(p):
    p.wait_for_timeout(600)
    b = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|Remove|Deactivate)", re.I))
    if b.count(): b.last.click()
    p.wait_for_timeout(2500); return okbox(p)


def P(*a): print(*a, flush=True)


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    v = pw.chromium.launch(); vp = v.new_context(ignore_https_errors=True).new_page()
    # --- inactive rows left by web2: can they be edited / deleted from the list?
    for kind, table, did in (("banners", "club_website_banner", 305), ("advertisements", "club_website_advertisement", 293)):
        try:
            s.go(f"{WD}/{kind}/v2"); p.wait_for_timeout(3000); t = p.inner_text("main")
            row = p.locator("main tr").filter(has_text="QA_TEST_ deep")
            P(kind, "LIST rows with QA text:", row.count(), "| row buttons:", [(b.get_attribute("aria-label") or b.inner_text())[:30] for b in row.first.locator("button, a").all()] if row.count() else "-", "| tail:", " ".join(t.split())[-200:])
            if row.count():
                eb = row.first.locator("button, a").filter(has_text=re.compile("Edit")).or_(row.first.get_by_role("button", name=re.compile("Edit", re.I))).or_(row.first.get_by_role("link", name=re.compile("Edit", re.I)))
                P(kind, "edit control count", eb.count())
                if eb.count():
                    eb.first.click(); p.wait_for_timeout(3500); ta = p.locator("main textarea").first; P(kind, "EDIT url", p.url[-60:], "loaded desc:", ta.input_value()[:60], "| link box:", p.locator("main input[type=url]").first.input_value())
                    ta.fill(ta.input_value() + " edited"); s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(4000); P(kind, "edit save:", okbox(p), writes(s), rows(f"select description d, is_active a, link_url l from {table} where pk_{table}_id={did}"))
                s.go(f"{WD}/{kind}/v2"); p.wait_for_timeout(3000); s.mark(); p.locator("main tr").filter(has_text="QA_TEST_ deep").first.get_by_role("button", name=re.compile("^Delete")).first.click(); P(kind, "delete:", confirm(p), writes(s))
        except Exception as ex: P(kind, "ERR", str(ex)[:300])
        P(kind, "left:", rows(f"select pk_{table}_id id, isdeleted d from {table} where pk_{table}_id={did}"))
    # --- advertisement: script link, link lost on deactivate, PDF as image
    try:
        A_ = f"{WD}/advertisements/v2"; s.go(A_ + "/add"); p.wait_for_timeout(2500)
        p.locator("input[type=file]").first.set_input_files(PDF); p.wait_for_timeout(2000); dl = p.locator("[role=dialog]")
        P("PDF as ad image -> dialog:", dl.count(), " ".join(dl.last.inner_text().split())[:200] if dl.count() else "", "| toast:", alerts(p)[:150]); s.shot("website-data", "recheck-pdf-as-image")
        if dl.count():
            sv = dl.get_by_role("button", name="Save"); P("crop Save disabled:", sv.last.is_disabled() if sv.count() else "?")
            p.keyboard.press("Escape"); p.wait_for_timeout(500)
            if p.locator("[role=dialog]").count(): p.locator("[role=dialog]").get_by_role("button", name=re.compile("Cancel|Close")).first.click()
        s.go(A_ + "/add"); p.wait_for_timeout(2500); p.locator("input[type=file]").first.set_input_files(IMG); p.wait_for_timeout(2500); p.locator("[role=dialog]").get_by_role("button", name=re.compile("^(Save|Apply|Crop|Done)")).last.click(); p.wait_for_timeout(2000)
        D = f"QA_TEST_ deep advertisements {STAMP} recheck"; p.locator("main textarea").first.fill(D); p.locator("main input[type=url]").first.fill("javascript:alert(document.domain)")
        s.mark(); p.get_by_role("button", name="Save Advertisement").click(); p.wait_for_timeout(4000); P("AD save with javascript: link ->", okbox(p), writes(s))
        q = f"select pk_club_website_advertisement_id id, link_url l, is_active a from club_website_advertisement where fk_club_id={CLUB} and description like '{D}%' and isdeleted=0"; d = rows(q); P("AD db:", d)
        if d:
            R.created("club_website_advertisement", d[0]["id"], D, "recheck.py", "deleted by the same run")
            pa = A.call("GET", f"/api/public/club/{CLUB}/v2/advertisements"); P("PUBLIC ads api:", pa[0], json.dumps(pa[1])[:500])
            vp.goto(SITE + "/", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(6000); P("PUBLIC page has javascript: href:", vp.locator('a[href^="javascript:"]').count(), "| 'javascript:alert' in html:", "javascript:alert" in vp.content())
            if d[0]["l"].startswith("javascript"):
                P("fix link to a real one:", A.call("PUT", f"/api/clubs/{CLUB}/website-data/advertisements/{d[0]['id']}", role="club_admin", body={"description": D, "linkUrl": "https://example.org/QA_TEST_deep_ad", "isActive": True, "yearId": 47})[:2], rows(q))
            s.go(A_); p.wait_for_timeout(3000); before = rows(q); s.mark(); p.locator("main tr").filter(has_text=D).first.get_by_role("button", name=re.compile("^Deactivate")).first.click(); m = confirm(p); P("AD deactivate:", m, writes(s), "| link before:", before, "| after:", rows(q))
            s.go(A_); p.wait_for_timeout(3000); p.locator("main tr").filter(has_text=D).first.get_by_role("button", name=re.compile("^Delete")).first.click(); P("AD delete:", confirm(p), rows(q))
    except Exception as ex: P("AD ERR", str(ex)[:300])
    # --- contact details + search title on the public site
    try:
        C = f"{WD}/contact_details/v2"; s.go(C); p.wait_for_timeout(2500); p.get_by_placeholder("email@example.com").fill("qa+contact@kaizeninfotech.com"); p.get_by_placeholder("+1 555 123 4567").fill("+1 555 010 0199"); p.get_by_role("button", name="Add Contact").click(); p.wait_for_timeout(3000); okbox(p)
        ab = A.call("GET", f"/api/public/club/{CLUB}/v2/about"); P("PUBLIC about api:", ab[0], "contacts:", json.dumps((ab[1] or {}).get("contacts") if isinstance(ab[1], dict) else ab[1])[:300])
        ab47 = A.call("GET", f"/api/public/club/{CLUB}/v2/about?yearId=47"); P("PUBLIC about api yearId=47:", ab47[0], json.dumps((ab47[1] or {}).get("contacts") if isinstance(ab47[1], dict) else ab47[1])[:300])
        L = WD + "/languages"; s.go(L); p.wait_for_timeout(2500); p.get_by_role("button", name="Edit").first.click(); p.wait_for_timeout(800); T = f"QA_TEST_ deep seo {STAMP}"
        p.locator('[id="seo-title-site:0"]').fill(T + " " + XSS); p.locator('[id="seo-desc-site:0"]').fill(T + " description " + XSS); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2500); okbox(p)
        calls = []
        vp.on("response", lambda rs: calls.append(f"{rs.status} {rs.url.split('/api/')[-1][:70]}") if "/api/" in rs.url else None)
        for wait_s in (0, 330):
            vp.wait_for_timeout(wait_s * 1000); calls.clear()
            for pth in ("/", "/about"):
                vp.goto(SITE + pth, wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(7000); t = vp.inner_text("body")
                P(f"PUBLIC {pth} after {wait_s}s: phone shown:", "555 010 0199" in t, "| email shown:", "qa+contact" in t or "qa+contact" in vp.content(), "| <title>:", vp.title()[:80], "| footer tail:", " ".join(t.split())[-260:])
            P("site api calls:", sorted(set(calls))[:25]); vp.screenshot(path=str(QA / "screenshots" / "website-data" / f"recheck-public-{wait_s}.png"), full_page=True) if (QA / "screenshots" / "website-data").exists() else None
        import urllib.request, ssl
        pv = A.call("GET", f"/api/public/club-website/preview?host={HOST}&path=%2F%3Fqa%3D{STAMP}", raw=True)
        body = pv[1] if isinstance(pv[1], str) else (pv[1].decode("utf-8", "replace") if isinstance(pv[1], (bytes, bytearray)) else json.dumps(pv[1])); P("PREVIEW page:", pv[0], "| has QA title:", T in body, "| raw <img src=x:", "<img src=x" in body, "|", " ".join(body.split())[:500])
        try:
            rq = urllib.request.Request(SITE + f"/?qa={STAMP}", headers={"User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)"}); h = urllib.request.urlopen(rq, context=ssl._create_unverified_context(), timeout=40).read().decode("utf-8", "replace")
            P("AS GOOGLEBOT: has QA title:", T in h, "| <title>:", re.search(r"<title>(.*?)</title>", h, re.S).group(1)[:80] if "<title>" in h else "?")
        except Exception as ex: P("googlebot fetch", str(ex)[:150])
    except Exception as ex: P("PUBLIC ERR", str(ex)[:300])
    # --- put back
    try:
        s.go(WD + "/languages"); p.wait_for_timeout(2500); p.get_by_role("button", name="Edit").first.click(); p.wait_for_timeout(800); p.locator('[id="seo-title-site:0"]').fill(""); p.locator('[id="seo-desc-site:0"]').fill(""); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2500); okbox(p)
    except Exception as ex: P("seo clear", str(ex)[:150])
    for x in rows(f"select language lg, item_type t, item_id i from website_translations where owner_id={CLUB}"): P("seo cleanup", A.call("DELETE", f"/api/clubs/{CLUB}/website-languages/{x['lg']}/{x['t']}/{x['i']}", role="club_admin")[0])
    for x in rows(f"select pk_club_website_contact_detail_id id from club_website_contact_detail where fk_club_id={CLUB} and isdeleted=0"): P("contact cleanup", A.call("DELETE", f"/api/clubs/{CLUB}/website-data/contact_details/{x['id']}", role="club_admin")[0])
    for x in rows(f"select pk_club_website_advertisement_id id from club_website_advertisement where fk_club_id={CLUB} and description like 'QA_TEST_%' and isdeleted=0"): P("ad cleanup", A.call("DELETE", f"/api/clubs/{CLUB}/website-data/advertisements/{x['id']}", role="club_admin")[0])
    for x in rows(f"select pk_club_website_banner_id id from club_website_banner where fk_club_id={CLUB} and description like 'QA_TEST_%' and isdeleted=0"): P("banner cleanup", A.call("DELETE", f"/api/clubs/{CLUB}/website-data/banners/{x['id']}", role="club_admin")[0])
    v.close(); s.close()
P("LEFT", rows(f"select * from website_translations where owner_id={CLUB}"), rows(f"select pk_club_website_contact_detail_id id from club_website_contact_detail where fk_club_id={CLUB} and isdeleted=0"),
  rows("select pk_club_website_advertisement_id id from club_website_advertisement where description like 'QA_TEST_%' and isdeleted=0"), rows("select pk_club_website_banner_id id from club_website_banner where description like 'QA_TEST_%' and isdeleted=0"), rows(f"select default_language, languages from website_languages where owner_id={CLUB}"))
