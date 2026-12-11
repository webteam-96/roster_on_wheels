"""Club website manager, ROW Test Club (31753): WordPress connector key (create / use / revoke), website extras (social, analytics, QR), custom menu, social link. Every value is a QA_TEST_ value and is removed / put back."""
import re, json, ssl, urllib.request, urllib.error
from common import *
CLUB = 31753; WD = f"/clubs/{CLUB}/website-data"; SITE = "https://rcrowlivetest.test.rosteronwheels.com"
via = "Signed in as the ROW Test Club admin. "
rk = Rec("WPC", "website-data", "club_admin", via); rx = Rec("WEX", "website-data", "club_admin", via); rm = Rec("WMN", "website-data", "club_admin", via)
KAPI = f"/api/clubs/{CLUB}/website-api"


def conn(key, path="site"):
    return A.call("GET", f"/api/public/connector/v1/{path}", headers={"X-ROW-Key": key} if key else None)


def site_text(vp, path="/"):
    vp.goto(SITE + path, wait_until="domcontentloaded", timeout=90000); vp.wait_for_timeout(5000)
    return vp.inner_text("body"), vp.content()


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    # ---- WordPress connector
    P = f"{WD}/wordpress"; s.go(WD); p.get_by_text("WordPress connector").first.click(); p.wait_for_timeout(2500)
    if "wordpress" not in p.url: s.go(P); p.wait_for_timeout(2000)
    s.mark(); p.get_by_role("button", name="Create key").click(); p.wait_for_timeout(1500)
    w = [a for a in writes(s, "website-api") if ok2(a)]
    rk.add(s, "Key name required", "validation", P, "Website Data > WordPress connector; Create key with no name", "No key made; a message asks for the name", not w, f"{'CREATED ' + str(w) if w else 'refused'}; note: {alerts(p)[:150]}", "Medium")
    KN = f"QA_TEST_ deep key {STAMP} {XSS}"
    p.locator("#wp-key-label").fill("K" * 150); n = len(p.locator("#wp-key-label").input_value()); p.locator("#wp-key-label").fill(KN)
    s.mark(); p.get_by_role("button", name="Create key").dblclick(); p.wait_for_timeout(3000)
    db = rows(f"select pk_website_api_key_id id, scope_type st, scope_id sid, key_prefix kp, char_length(key_hash) hl, revoked_utc rv from website_api_keys where label like 'QA_TEST_ deep key {STAMP}%'")
    key = p.locator("code").filter(has_text=re.compile("^(?!http)\\S{20,}$")).first.inner_text() if "Copy this key now" in p.inner_text("main") else ""
    rk.add(s, "Create a key (double click)", "functional", P, "Name with script text (field limit tried with 150 characters); double-click Create key", "One key row for this club; the key is shown once; only its hash is stored", len(db) == 1 and db[0]["sid"] == str(CLUB) and bool(key) and key.startswith(db[0]["kp"]) and p.locator("main img[src=x]").count() == 0, f"db: {db}; key shown once: {bool(key)} ({len(key)} characters, starts with the stored prefix: {bool(db) and key.startswith(db[0]['kp'])}); name field holds {n} of 150; calls: {writes(s)}", "High")
    for d in db: R.created("website_api_keys", d["id"], "QA_TEST_ deep key", "website_misc.py", "revoked by the same run (keys are revoked, not deleted)")
    if key and db:
        res = {x: conn(key, x) for x in ("site", "events", "officers", "news", "projects", "directory", "documents")}
        dj = json.dumps(res["directory"][1]); leak = bool(re.search(r"[\w.+-]+@[\w-]+\.\w+", dj)) or '"phone"' in dj.lower() or '"mobile"' in dj.lower() or '"email"' in dj.lower()
        nokey = conn(None)[0], conn("QA_TEST_wrong_key_0000000000000000")[0]
        rk.add(None, "The key reads the club's public content", "functional", "/api/public/connector/v1/*", "Call site, events, officers, news, projects, directory, documents with the key; then with no key and a wrong key", "All seven answer 200 for this club; the directory carries no email or phone; no key / wrong key are refused",
               all(v[0] == 200 for v in res.values()) and "ROW Test Club" in json.dumps(res["site"][1]) and not leak and all(x in (401, 403) for x in nokey), f"statuses: { {k: v[0] for k, v in res.items()} }; site: {json.dumps(res['site'][1])[:150]}; directory has email/phone: {leak}; directory sample: {dj[:200]}; no key / wrong key: {nokey}", "Critical" if leak else "High")
        s.go(P); p.wait_for_timeout(2000); again = key in p.inner_text("main")
        rk.add(s, "The key is not shown again", "functional", P, "Reload the screen", "Only the prefix shows", not again and db[0]["kp"] in p.inner_text("main"), f"full key on screen after reload: {again}; prefix listed: {db[0]['kp'] in p.inner_text('main')}", "High")
        a = [(w_, m_, A.call(m_, pth, role=w_, body=b)[0]) for w_ in ("QA_CA2", "QA_AG1", "QA_MEM1") for m_, pth, b in (("GET", f"{KAPI}/keys", None), ("POST", f"{KAPI}/keys", {"label": "QA_TEST_ deep authz"}), ("DELETE", f"{KAPI}/keys/{db[0]['id']}", None), ("GET", f"{KAPI}/documents", None))]
        bad = [x for x in a if x[2] not in (401, 403, 404)]
        rk.add(None, "Other logins cannot list, create or revoke this club's keys", "authz", KAPI, "As another club's admin, an AG and a plain member of the club: list keys, create, revoke, list documents", "All refused", not bad, str(bad or "all refused"), "Critical")
        row = p.locator("li, div").filter(has_text=f"QA_TEST_ deep key {STAMP}").last
        s.mark(); p.get_by_role("button", name=re.compile("^Revoke")).first.click(); p.wait_for_timeout(1000)
        c = p.get_by_role("button", name=re.compile("^(Revoke|Confirm|Yes|OK)$")).last
        if c.count() and c.is_visible() and c.evaluate("e => !!e.closest('[role=dialog],[role=alertdialog]')"): c.click()
        p.wait_for_timeout(3000)
        db2 = rows(f"select revoked_utc rv from website_api_keys where pk_website_api_key_id={db[0]['id']}"); after = conn(key)[0]
        rk.add(s, "Revoke the key", "functional", P, "Revoke on the key row; confirm", "revoked_utc set; the row says Revoked; the key stops working at once", db2[0]["rv"] != "NULL" and after in (401, 403) and "Revoked" in p.inner_text("main"), f"db: {db2}; key after revoke: {after}; row says Revoked: {'Revoked' in p.inner_text('main')}; calls: {writes(s)}", "Critical" if after == 200 else "High")
    left = rows("select pk_website_api_key_id id, label from website_api_keys where label like 'QA_TEST_ deep%' and revoked_utc is null"); print("LIVE QA KEYS", left)
    # ---- extras
    E = f"{WD}/extras"; EAPI = f"/api/clubs/{CLUB}/website-extras"
    e0 = rows(f"select * from website_extras where scope like 'club%' and owner_id={CLUB}"); print("EXTRAS BEFORE", e0, flush=True)
    s.go("/club-admin-dashboard/my-club-website"); p.get_by_text("Website extras").first.click(); p.wait_for_timeout(2500)
    if "extras" not in p.url: s.go(E); p.wait_for_timeout(2000)
    ids = ("we-facebookPageUrl", "we-instagramUsername", "we-xUsername", "we-gaMeasurementId"); orig = [p.locator("#" + i).input_value() for i in ids]
    for i, v in zip(ids, ("not a link", "QA_TEST_ <b>", "x" * 400, "BAD-ID")): p.locator("#" + i).fill(v)
    xl = len(p.locator("#we-xUsername").input_value()); s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2500)
    w = [a for a in writes(s, "extras") if ok2(a)]
    rx.add(s, "Wrong formats refused", "validation", E, "Facebook 'not a link', Instagram 'QA_TEST_ <b>', X 400 characters, Analytics ID 'BAD-ID'; Save", "Not saved; messages name the wrong fields", not w, f"{'SAVED ' + str(w) if w else 'refused: ' + str(writes(s))}; X field holds {xl}; note: {alerts(p)[:250]}", "Medium")
    vals = ("https://www.facebook.com/QATESTdeep", "qatestdeep", "qatestdeep", "G-QATEST1234")
    for i, v in zip(ids, vals): p.locator("#" + i).fill(v)
    s.mark(); p.get_by_role("button", name="Save", exact=True).dblclick(); p.wait_for_timeout(3000)
    e1 = rows(f"select facebook_page_url f, instagram_username i, x_username x, ga_measurement_id g from website_extras where scope like 'club%' and owner_id={CLUB}")
    pub = A.call("GET", f"/api/public/website-extras/club/{CLUB}")
    rx.add(s, "Save social accounts and the analytics ID", "functional", E, "Fill the four fields with QA values; double-click Save", "Saved as typed; the public site's settings carry them", bool(e1) and tuple(e1[0].values()) == vals and "qatestdeep" in json.dumps(pub[1]), f"db: {e1}; public settings {pub[0]}: {json.dumps(pub[1])[:250]}; calls: {writes(s)}", "High")
    v = pw.chromium.launch(); vp = v.new_context(ignore_https_errors=True).new_page()
    soc_t, soc_h = site_text(vp, "/social")
    rx.add(None, "Social media page on the public site", "functional", SITE + "/social", "Open /social on the public site as a visitor who has not accepted cookies", "The page loads and names the club's accounts; feeds and analytics do not load before cookies are allowed", "qatestdeep" in soc_h.lower() or "cookie" in soc_t.lower(), f"mentions the account: {'qatestdeep' in soc_h.lower()}; asks about cookies: {'cookie' in soc_t.lower()}; analytics script loaded before consent: {'G-QATEST1234' in soc_h and 'googletagmanager' in soc_h}; text: {soc_t[-250:]!r}", "Medium")
    try:
        with p.expect_download(timeout=20000) as d1: p.get_by_role("button", name="PNG").first.click()
        b1 = Path(d1.value.path()).read_bytes()
        with p.expect_download(timeout=20000) as d2: p.get_by_role("button", name="SVG").first.click()
        b2 = Path(d2.value.path()).read_bytes()
        rx.add(s, "QR code downloads", "functional", E, "QR codes: PNG and SVG of the Home row", "A real PNG and a real SVG download", b1[:4] == b"\x89PNG" and b"<svg" in b2[:300], f"{d1.value.suggested_filename}: {len(b1)} bytes, PNG header {b1[:4] == bytes([137, 80, 78, 71])}; {d2.value.suggested_filename}: {len(b2)} bytes, svg {b'<svg' in b2[:300]}", "Medium")
    except Exception as ex:
        rx.add(s, "QR code downloads", "functional", E, "QR codes: PNG and SVG", "Files download", False, "stopped: " + str(ex)[:200], "Medium")
    a = [(w_, m_, A.call(m_, EAPI, role=w_, body=({"facebookPageUrl": "https://www.facebook.com/QATESTauthz"} if m_ == "PUT" else None))[0]) for w_ in ("QA_CA2", "QA_AG1", "QA_MEM1") for m_ in ("GET", "PUT")]
    rx.add(None, "Other logins cannot change the club's website extras", "authz", EAPI, "As another club's admin, an AG and a plain member: read and save", "Saves refused for all; reads refused for the outsider", all(x[2] in (401, 403, 404) for x in a if x[1] == "PUT") and a[0][2] in (401, 403, 404), str(a), "Critical")
    for i, v in zip(ids, orig): p.locator("#" + i).fill(v)
    s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(3000)
    e2 = rows(f"select facebook_page_url f, instagram_username i, x_username x, ga_measurement_id g from website_extras where scope like 'club%' and owner_id={CLUB}")
    rx.add(s, "Clear the values again (original state)", "functional", E, f"Put back the values found before the test ({orig}); Save", "Saved; fields as before", bool(e2) and all((x in ("", "NULL")) == (o == "") for x, o in zip(e2[0].values(), orig)), f"db: {e2}; calls: {writes(s)}", "High")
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
    p.get_by_placeholder("e.g. Our Initiatives").fill(f"{MN} {XSS}"); pick(p, "^Page$|Link Type", "External Link"); p.wait_for_timeout(600)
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
            nm = p.get_by_placeholder("e.g. Our Initiatives"); loaded = nm.input_value(); nm.fill(MN + " edited"); pick(p, "^Active$|Status", "Inactive")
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
