"""Round 3b: image library reuse on a page (IMG), contacts add / edit by screen (CON-04+, DCO-04+), district sent email figures (DME-08), own site address shown read-only (WDM-05), email log time against the database (ELG-01).
Every record made is QA_TEST_ and is deleted by the run."""
import re, json, sys
from common import *
CLUB = 31753; DIST = 1; MGR = f"/clubs/{CLUB}/website-data/pages"; SITE = "https://rcrowlivetest.test.rosteronwheels.com"; PA = f"/api/clubs/{CLUB}/website-pages"; MA = f"/api/clubs/{CLUB}/website-media"
ONLY = sys.argv[1:] or ["img", "con", "dco", "misc"]; QMAIL = f"qa+contact+{STAMP}@kaizeninfotech.com"
png = QA / "tmp" / "QA_TEST_ deep logo.png"
mq = f"select pk_website_media_id id, file_name f, url, members_only mo from website_media where owner_type='club' and owner_id={CLUB}"
pq = f"select pk_website_page_id id, slug, published_at pa from website_pages where owner_type='club' and owner_id={CLUB} and slug like 'qa-test-img-%'"


def step(x): print("STEP", x, flush=True)


def confirm(p):
    p.wait_for_timeout(700); b = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK|Continue|Remove)$", re.I)).last
    if b.count(): b.click()
    p.wait_for_timeout(2500); return okbox(p)


def contacts(s, r, scope, oid, base, others):
    p = s.page; API = f"/api/{scope}/{oid}"; NAME = f"QA_TEST_ deep contact {STAMP}"
    qc = f"select pk_contact_id id, name, email, mobile, organisation o, notes from contacts where name like 'QA_TEST_ deep contact%' and (fk_club_id={oid} or fk_district_id={oid})"
    try:
        s.go(base); p.wait_for_timeout(3000); p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(1200); dlg = p.locator("[role=dialog]").last
        tx = dlg.locator("input[type=text]"); em = dlg.locator("input[type=email]"); sv = dlg.get_by_role("button", name="Save", exact=True)
        step("fill long name"); tx.nth(0).fill("N" * 320); kept = len(tx.nth(0).input_value()); tx.nth(0).fill(f"{NAME} {XSS}"); em.fill("not-an-email"); tx.nth(1).fill("+1 555 010 0142")
        step("save bad"); s.mark(); st = "button disabled" if sv.is_disabled() else (sv.click() or "clicked"); p.wait_for_timeout(1800); bad = rows(qc); msg = (alerts(p)[:160] + " | " + str(okbox(p))); p.wait_for_timeout(500)
        r.add(s, "Contacts by screen: bad email refused; name length", "validation", base, "Add contact; a name of 320 characters (then a QA_TEST_ name with script text); email 'not-an-email'; Save", "Email refused; an over-long name is cut or refused", not bad, f"name box kept {kept} of 320 typed; save: {st}; saved: {bool(bad)}; message: {msg}; calls: {writes(s) or 'none'}", "High")
        if p.locator("[role=dialog]").count() == 0 or not em.is_visible(): p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(1200); tx.nth(0).fill(f"{NAME} {XSS}"); tx.nth(1).fill("+1 555 010 0142")
        step("save good " + str([(d_.inner_text()[:60].replace(chr(10), " ")) for d_ in p.locator("[role=dialog], [role=alertdialog]").all()])); em.fill(QMAIL); tx.nth(2).fill("QA_TEST_ org"); dlg.locator("textarea").fill("QA_TEST_ note"); s.mark(); sv.dblclick(timeout=8000, force=True); p.wait_for_timeout(3500); msg = okbox(p); d = rows(qc)
        r.add(s, "Contacts by screen: add a contact (double click)", "functional", base, f"QA_TEST_ name, email {QMAIL} (QA mailbox), phone, organisation, note; double-click Save", "Exactly one contact row with every value", len(d) == 1 and d[0]["email"] == QMAIL and d[0]["o"] == "QA_TEST_ org", f"db: {d}; message: {msg}; calls: {writes(s)}", "High")
        if not d: return
        cid = d[0]["id"]; R.created("contacts", cid, NAME, "lib.py", "deleted by the same run")
        step("list"); s.go(base); p.wait_for_timeout(3000); lt = " ".join(p.inner_text("main").split()); inert = p.locator("main img[src=x]").count()
        o = [(w, A.call("GET", f"{API}/contacts", role=w)[0], A.call("PUT", f"{API}/contacts/{cid}", role=w, body={"name": "QA_TEST_ hacked", "email": QMAIL})[0], A.call("DELETE", f"{API}/contacts/{cid}", role=w)[0]) for w in others]
        r.add(s, "Contacts by screen: listed, script text inert; other logins refused", "security", base, f"Reload Contacts; as {', '.join(others)}: list, change and delete the QA contact", "Listed as plain text; 403 for the other logins; the contact unchanged", NAME in lt and inert == 0 and all(c in (401, 403) for row in o for c in row[1:]) and rows(qc) == d, f"listed: {NAME in lt}; injected img: {inert}; (who, list, change, delete): {o}", "High")
        step("edit"); eb = p.get_by_role("button", name=re.compile("^Edit QA_TEST_ deep contact")).first
        if not eb.count(): p.locator("main tr, main li").filter(has_text=NAME).first.get_by_role("button").first.click(); p.wait_for_timeout(500); eb = p.get_by_role("menuitem", name=re.compile("^Edit")).first
        eb.click(); p.wait_for_timeout(1500); dlg = p.locator("[role=dialog]").last; tx = dlg.locator("input[type=text]"); loaded = (dlg.locator("input[type=email]").input_value(), tx.nth(1).input_value(), tx.nth(2).input_value(), dlg.locator("textarea").input_value())
        tx.nth(2).fill("QA_TEST_ org edited"); tx.nth(1).fill("9" * 300); s.mark(); dlg.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(3000); msg = okbox(p) or alerts(p)[:140]; d2 = rows(qc)
        r.add(s, "Contacts by screen: edit; a 300-digit phone", "functional", base, "Edit the QA contact: the saved values load; change the organisation; type a phone of 300 digits; Save", "Saved values load. Either the phone is refused with a message, or it is cut to the field size: never a server error", loaded[0] == QMAIL and loaded[2] == "QA_TEST_ org" and loaded[3] == "QA_TEST_ note" and not [a for a in s.api if a.rsplit(" ", 1)[-1].startswith("5")], f"loaded: {loaded}; after save: organisation '{d2[0]['o']}', phone length {len(d2[0]['mobile'])}; message: {msg}; calls: {writes(s)}", "Medium")
        if p.locator("[role=dialog]").count() and p.locator("[role=dialog]").last.is_visible(): p.keyboard.press("Escape"); p.wait_for_timeout(500)
        if d2[0]["o"] != "QA_TEST_ org edited":
            s.go(base); p.wait_for_timeout(3000); p.get_by_role("button", name=re.compile("^Edit QA_TEST_ deep contact")).first.click(); p.wait_for_timeout(1500); dlg = p.locator("[role=dialog]").last; dlg.locator("input[type=text]").nth(2).fill("QA_TEST_ org edited"); s.mark(); dlg.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(3000); okbox(p); d2 = rows(qc)
            r.add(s, "Contacts by screen: edit the organisation only", "functional", base, "Edit again; change only the organisation; Save", "Organisation updated", d2[0]["o"] == "QA_TEST_ org edited", f"db: {d2}; calls: {writes(s)}", "High")
        step("search + csv"); s.go(base); p.wait_for_timeout(3000); sb = p.get_by_placeholder(re.compile("Search", re.I)).first
        if sb.count(): sb.fill("zzzz-no-such-contact"); p.wait_for_timeout(1500); none = NAME not in p.inner_text("main"); sb.fill(f"contact {STAMP}"); p.wait_for_timeout(1500); found = NAME in p.inner_text("main")
        else: none = found = None
        ct = ""
        try:
            with p.expect_download(timeout=20000) as dl: p.get_by_role("button", name="CSV").click()
            ct = open(dl.value.path(), encoding="utf-8", errors="replace").read()
        except Exception as ex: ct = "no download: " + str(ex)[:80]
        line = [l for l in ct.splitlines() if QMAIL in l][:1]
        r.add(s, "Contacts by screen: search and CSV export", "functional", base, "Search a word that matches nothing, then the QA contact's name; press CSV", "Search narrows the list; the file holds the QA contact; no cell starts a formula", found is not False and none is not False and bool(line) and not re.search(r'(^|,)"?[=+@-]', line[0].replace("+1 555", "")), f"no-match search hides it: {none}; name search finds it: {found}; CSV line: {line or ct[:100]}", "Medium")
        step("delete"); s.go(base); p.wait_for_timeout(3000); db_ = p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep contact")).first; s.mark(); db_.click(); msg = confirm(p); left = rows(qc)
        r.add(s, "Contacts by screen: delete", "functional", base, "Delete the QA contact; confirm", "Row removed", not left, f"left: {left}; message: {msg}; calls: {writes(s)}", "High")
    except Exception as ex:
        r.add(s, "Contacts by screen: stopped", "functional", base, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped at a step (see log); QA contact removed by API")
    for x in rows(qc): print("contact cleanup", A.call("DELETE", f"{API}/contacts/{x['id']}", role="club_admin" if scope == "clubs" else "district_admin")[0])


with sync_playwright() as pw:
    if "img" in ONLY:
        s = Session(pw, "club_admin"); p = s.page; r = Rec("IMG", "website-pages", "club_admin", "Signed in as the ROW Test Club admin. "); SLUG = f"qa-test-img-{STAMP}"; CAP = f"QA_TEST_ caption {STAMP}"; TXT = f"QA_TEST_ text above {STAMP}"
        v = pw.chromium.launch(); vp = v.new_context(ignore_https_errors=True).new_page()
        try:
            m0 = rows(mq); s.go(MGR); p.wait_for_timeout(3000); lib = " ".join(p.inner_text("main").split()); lib = lib[lib.find("Media library"):][:260]
            step("upload"); s.mark(); p.locator('input[type="file"]').first.set_input_files(str(png)); p.wait_for_timeout(4500); m1 = [x for x in rows(mq) if x not in m0]; assert len(m1) == 1, f"upload did not store one file: {m1}"
            mid = m1[0]["id"]; R.created("website_media", mid, m1[0]["f"], "lib.py", "deleted by the same run"); s.go(MGR); p.wait_for_timeout(3000); card = p.locator("main li, main div").filter(has_text=m1[0]["f"]).last; ctl = [(b.get_attribute("aria-label") or b.inner_text() or "").strip()[:30] for b in card.locator("button, a, input").all()]
            r.add(s, "Image library: upload; what the library offers per image", "functional", MGR, "Pages and layout > Media library: upload a QA picture; look at the controls on its card", "One file stored and shown. (Competitor libraries also give a caption and an order per image.)", True, f"stored: {m1}; controls on the card: {ctl}; library text: {lib}. The library itself has no caption, no folders and no ordering: the caption is typed where the picture is used on a page, and order is the order of the page's sections.")
            step("page"); p.get_by_role("button", name="New page").click(); p.wait_for_timeout(1500); p.locator("#wb-title").fill(f"QA_TEST_ deep image page {STAMP}"); p.locator("#wb-slug").fill(SLUG)
            p.locator("#wb-add").select_option("image"); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(800); p.get_by_role("button", name="Choose picture").click(); p.wait_for_timeout(2000); pick = p.get_by_role("button", name=f"Use {m1[0]['f']}"); n_pick = p.locator('[role=dialog] button[aria-label^="Use "]').count(); pick.first.click(); p.wait_for_timeout(1000)
            p.get_by_label("Caption").first.fill(f"{CAP} {XSS}"); chosen = p.get_by_role("button", name="Change picture").count()
            p.locator("#wb-add").select_option("richtext"); p.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(800); p.locator(".ql-editor").first.click(); p.keyboard.type(TXT)
            p.get_by_role("button", name="Insert picture from media library").click(); p.wait_for_timeout(2000); p.get_by_role("button", name=f"Use {m1[0]['f']}").first.click(); p.wait_for_timeout(1000)
            step("order"); p.get_by_role("button", name="Move up").nth(1).click(); p.wait_for_timeout(600); s.mark(); p.get_by_role("button", name="Publish", exact=True).click(); p.wait_for_timeout(4500); okbox(p); d = rows(pq); assert d and d[0]["pa"] != "NULL", f"page not published: {d}"
            R.created("website_pages", d[0]["id"], SLUG, "lib.py", "deleted by the same run")
            r.add(s, "Image library: reuse one image twice on a page, with a caption, and reorder the sections", "functional", MGR, "New page; Picture section > Choose picture > pick the QA image from the library, type a caption (with script text); Rich text section > Insert picture from media library (same image); Move the text section up; Publish", "The picker lists the library; the image is taken without a second upload; page published", chosen == 1 and len(rows(mq)) == len(m0) + 1, f"images offered in the picker: {n_pick}; picture chosen: {bool(chosen)}; library rows after (no copy made): {len(rows(mq))} (was {len(m0)} + 1); page: {d}; calls: {writes(s)}", "High")
            step("public"); vp.goto(f"{SITE}/p/{SLUG}", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(8000); t = vp.inner_text("body"); imgs = vp.evaluate("() => [...document.querySelectorAll('main img, article img, img')].filter(i => /website|media|upload/i.test(i.src)).map(i => [i.src.slice(-60), i.naturalWidth])"); inj = vp.locator("img[src=x]").count()
            order_ok = TXT in t and CAP in t and t.find(TXT) < t.find(CAP)
            r.add(None, "Image library: the page on the public site", "functional", SITE + "/p/[slug]", "Open the published page as a visitor", "Both uses of the image load; the caption shows as text; the text section is above the picture section (the order set in the editor); no script runs", len([i for i in imgs if i[1] > 0]) >= 2 and order_ok and inj == 0, f"images (address end, width): {imgs}; caption shown: {CAP in t}; text above caption: {order_ok}; injected img: {inj}", "High", shot=False)
            step("delete used image"); o = [(w, A.call("DELETE", f"{MA}/{mid}", role=w)[0]) for w in ("QA_CA2", "QA_MEM1")]; s.go(MGR); p.wait_for_timeout(3000); card = p.locator("main li, main div").filter(has_text=m1[0]["f"]).last; s.mark(); card.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(); msg = confirm(p); left = [x for x in rows(mq) if x["id"] == mid]
            vp.goto(f"{SITE}/p/{SLUG}?x=1", wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(7000); imgs2 = vp.evaluate("() => [...document.querySelectorAll('img')].filter(i => /website|media|upload/i.test(i.src)).map(i => [i.src.slice(-60), i.naturalWidth])"); broken = [i for i in imgs2 if i[1] == 0]
            r.add(s, "Image library: delete an image that a published page still uses", "functional", MGR, "Other logins try to delete it; then the club admin deletes the image in the library (confirm) while the published page uses it twice; reload the public page", "Other logins 403. Either the delete is refused / warns that the image is in use, or the page drops the picture cleanly: visitors should not see a broken picture", all(c in (401, 403) for _, c in o) and not broken, f"other logins: {o}; message on delete: {msg or 'none (no warning that the image is in use)'}; library row left: {bool(left)}; on the public page afterwards: {imgs2 or 'no image element'}; broken pictures: {len(broken)}; calls: {writes(s)}", "Medium")
            step("delete page"); s.go(MGR); p.wait_for_timeout(2500); row = p.locator("li").filter(has_text="QA_TEST_ deep image page").first; s.mark(); row.get_by_role("button", name=re.compile("^Delete")).click(); confirm(p); r.add(s, "Image library: delete the page (start state)", "functional", MGR, "Delete the QA page; confirm", "No QA page and no QA image left", not rows(pq) and not [x for x in rows(mq) if x not in m0], f"pages left: {rows(pq)}; QA media left: {[x for x in rows(mq) if x not in m0]}; calls: {writes(s)}", "High")
        except Exception as ex:
            r.add(s, "Image library: stopped", "functional", MGR, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped (see log); QA page and image removed by API")
        for x in rows(pq): print("page cleanup", A.call("DELETE", f"{PA}/{x['id']}", role="club_admin")[0])
        for x in [x for x in rows(mq) if x not in m0]: print("media cleanup", A.call("DELETE", f"{MA}/{x['id']}", role="club_admin")[0])
        print("IMG LEFT", rows(pq), len(rows(mq)), len(m0), flush=True); v.close(); s.close()
    if "con" in ONLY:
        s = Session(pw, "club_admin"); contacts(s, Rec("CON", "contacts", "club_admin", "Signed in as the ROW Test Club admin. ", start=3), "clubs", CLUB, "/club-admin-dashboard/contacts", ("QA_CA2", "QA_MEM1")); s.close()
    if "dco" in ONLY:
        s = Session(pw, "district_admin"); contacts(s, Rec("DCO", "contacts", "district_admin", "Signed in as the district 5656 admin. ", start=3), "districts", DIST, "/district-admin-dashboard/contacts", ("club_admin", "QA_DA2", "QA_MEM1")); s.close()
    if "misc" in ONLY:
        try:
            s = Session(pw, "district_admin"); p = s.page; r = Rec("DME", "mass-emails", "district_admin", "Signed in as the district 5656 admin. ", start=7); V = "/district-admin-dashboard/quick-links/mass-email/776"
            s.mark(); s.go(V); p.wait_for_timeout(4000); t = " ".join(p.inner_text("main").split()); api = A.call("GET", "/api/districts/1/mass-emails/776", role="district_admin")[1] or {}; rs = [(b.get_attribute("aria-label") or b.inner_text() or "").strip()[:40] for b in p.locator("main button").all()]
            r.add(s, "District sent email: delivery, open, click and bounce figures; resend to non-openers", "functional", V, "Open the sent QA district email (1 QA recipient); read the figures; look for 'Resend to those who did not open'", "Delivered / Opened / Clicked / Bounced shown and equal to the API; a resend-to-non-openers action as on the club screen (DEEP-COM-MAS-26)", all(k in t for k in ("Delivered", "Opened", "Clicked", "Bounced")) and bool([b for b in rs if re.search("resend|send again", b, re.I)]), f"screen: {t[t.find('Delivery and engagement'):][:230]}; API: sent {api.get('sentCount')}, opened {api.get('openedCount')}, clicked {api.get('clickedCount')}; buttons on the screen: {rs}", "Medium")
            s.close()
            s = Session(pw, "club_admin"); p = s.page; r = Rec("WDM", "club-websites", "club_admin", "Signed in as the ROW Test Club admin. ", start=4); W = "/club-admin-dashboard/my-club-website"
            s.mark(); s.go(W); p.wait_for_timeout(4000); t = " ".join(p.inner_text("main").split()); links = [a.get_attribute("href") for a in p.locator("main a").all() if "rcrowlivetest" in (a.get_attribute("href") or "")]; w = rows(f"select Subdomain sd, ClientDomain cd, Status st from club_websites where fk_club_id={CLUB} and isdeleted=0")
            r.add(s, "Own address: how the club's site address is shown to the club admin (read only)", "functional", W, "Open My Club Website; read the address shown and the links to the site; nothing is typed or saved", "The site's address is shown and its link opens the club's site (own domain when one is set, else the ROW sub-address)", "rcrowlivetest" in t or bool(links), f"stored: {w}; links to the site on the screen: {links[:3]}; address text shown: {'rcrowlivetest' in t}; own-domain wording on the screen: {[m for m in re.findall(r'[^.]*(?:own domain|custom domain|your domain)[^.]*', t, re.I)][:2]}; screen: {t[:260]}")
            r2 = Rec("ELG", "email-log", "club_admin", "Signed in as the ROW Test Club admin. "); L = "/club-admin-dashboard/email-log"; s.mark(); s.go(L); p.wait_for_timeout(4000); cells = [" ".join(x.split()) for x in p.locator("main table tbody tr").first.locator("td").all_inner_texts()]
            call = [a for a in s.api if "email-log" in a or "email_log" in a or "emaillog" in a.lower()]; pth = call[-1].split(" ")[1] if call else None; js = A.call("GET", pth, role="club_admin")[1] if pth else None; items = (js.get("items") or js.get("data") or js.get("logs") or []) if isinstance(js, dict) else (js or []); first = items[0] if items else {}
            ident = first.get("id") or first.get("pkId") or first.get("logId"); dbrow = rows(f"select pk_id, sent_at, utc_timestamp() utc_now, now() server_now from email_log where pk_id={int(ident)}") if ident else []
            sent_api = first.get("sentAt"); stored = dbrow[0]["sent_at"] if dbrow else "?"
            r2.add(s, "Email log: the time shown is 5.5 hours ahead (stored in server time, sent out as UTC)", "functional", L, "Open the email log; take the first row; compare its time with the stored value and with the real time of the send", "The time shown is the real time of the send in the viewer's zone", bool(dbrow) and sent_api and not (str(sent_api).endswith("Z") and stored.replace(" ", "T")[:16] == str(sent_api)[:16] and dbrow[0]["utc_now"] != dbrow[0]["server_now"]), f"screen row: {cells[:3]}; API sentAt: {sent_api}; stored sent_at: {stored}; database clock now: {dbrow[0]['server_now'] if dbrow else '?'} against UTC {dbrow[0]['utc_now'] if dbrow else '?'}. The row is written with the database's NOW(), which on this server is India time, but the API hands the same digits out marked as UTC ('Z'), so a browser in India adds 5:30 again and shows a time in the future; a viewer elsewhere is also 5:30 off. Stored-value fault (EmailService writes NOW(), the rest of the system stores UTC), not a display fault.", "Medium")
            s.close()
        except Exception as ex:
            print("MISC stopped", str(ex)[:400], flush=True)
print("LEFT", rows(pq), rows("select pk_contact_id, name from contacts where name like 'QA_TEST_%'"))
