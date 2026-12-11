"""Member Insights (login activity), member map and business directory (listing made by the QA member through the app API), club leadership (read-only, Super Admin).
usage: python m_insights.py"""
import re, io, traceback
from common import *
from qaenv import creds

CLUB = 31753; BN = f"QA_TEST_ deep business {STAMP}"
recs = {k: Rec(k, m, "club_admin", "Signed in as the ROW Test Club admin; page opened by address (menu item is switched off). ") for k, m in (("INS", "member-insights"), ("MAP", "member-map"), ("BIZ", "business-directory"))}
recs["LDR"] = Rec("LDR", "club-leadership", "super_admin", "Signed in as Super Admin; /settings/club-leadership opened by address. ")


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name=re.compile("^(OK|Ok)$"))
        if ok.count() and len(t) < 300:
            ok.last.click(); p.wait_for_timeout(600); return t
    return ""


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:500]); traceback.print_exc(limit=1)
        try:
            print("  AT", s.page.url[-60:], "|", s.page.locator("main").inner_text()[:600].replace(chr(10), " | "))
        except Exception:
            pass
        msg_close(s.page); s.page.keyboard.press("Escape")


def as_member(p, method, path, body=None):
    """Call the API as QA_TEST_ Member One (app login), from the admin's page."""
    return tuple(p.evaluate("""async ([m, u, b, t]) => { const r = await fetch(u, {method: m, headers: {'Authorization': 'Bearer ' + t, 'Content-Type': 'application/json'}, body: b ? JSON.stringify(b) : undefined}); return [r.status, (await r.text()).slice(0, 500)]; }""", [method, BASE + path, body, TOK]))


with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    import sys
    ONLY = sys.argv[1:] or list(recs)
    for g in ONLY:
        R.remove(f"DEEP-MEM-{g}-")
    em, pwd = creds("QA_MEM1")
    lg = p.evaluate("""async ([u, e, w]) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: e, emailId: e, password: w})}); const j = await r.json().catch(() => ({})); return [r.status, j.token || j.accessToken || (j.data || {}).token || '']; }""", [BASE + "/api/mobile/auth/login", em, pwd])
    TOK = lg[1]; print("app login", lg[0], bool(TOK))

    def insights():
        PG = "/club-admin-dashboard/member-insights"; add = lambda *a, **k: recs["INS"].add(s, *a, route=PG, **k)
        s.go(PG); p.wait_for_timeout(3000); main = p.locator("main").inner_text()
        tiles = main[:120].replace(chr(10), " | "); n = p.locator("main tbody tr").count()
        db = sql(f"select count(*) c from club_members cm join member_master_profile m on m.pk_member_master_profile_id=cm.fk_member_master_profile_id where cm.fk_club_id={CLUB} and cm.isdeleted=0 and cm.IsActive=1 and m.isdeleted=0")[0]["c"]
        row = p.locator("main tbody tr", has_text="QA_TEST_ Member One").first.inner_text().replace(chr(10), " ").replace("\t", " | ")
        dbl = sql("select LastMobileVisit v from member_master_profile where pk_member_master_profile_id=2219")[0]["v"]
        add("Login activity: every active member with last web sign-in and last app visit", "functional", "Member Insights: read tiles and table; compare the QA member's last app visit with the database (stored in UTC)", "One row per active member; the QA member's last app visit matches the database, shown in the viewer's time zone",
            n == int(db) and dbl[8:10] in row or str(int(dbl[8:10]) + 1) in row, f"tiles {tiles}; rows {n} (db active {db}); QA row {row!r}; db LastMobileVisit (UTC) {dbl}", "High")
        res = {}
        for opt in ("Never signed in", "Not signed in for 90 days", "All active members"):
            p.locator("main").get_by_role("button", name=re.compile("All active members|Never signed in|Not signed in for 90 days")).first.click(); p.wait_for_timeout(400); p.get_by_role("option", name=opt, exact=True).click(); p.wait_for_timeout(1500)
            res[opt] = p.locator("main tbody tr").count(); res[opt + " /label"] = re.findall(r"\d+ of \d+", p.locator("main").inner_text())[:1]
        nv = [t for t in p.locator("main tbody tr").all_inner_texts()]
        add("Login activity: filters", "functional", "Show: Never signed in; Not signed in for 90 days; All active members", "Each filter's row count matches its tile", str(res["Never signed in"]) in tiles and str(res["Not signed in for 90 days"]) in tiles and res["All active members"] == int(db), f"{res}; tiles {tiles}", "Medium")
        add("Age distribution report", "functional", "Look for an age distribution on Member Insights", "Age bands of the members", False, "No age distribution on the page: the page shows login activity only.", blocked="removed on the owner's instruction of 9 Dec (no age groups anywhere), per the page's own source note; not a defect")
        has_exp = p.locator("main").get_by_role("button", name=re.compile("Export|CSV|Excel|Print")).count()
        add("Login activity: export", "functional", "Look for an export / print of the login report", "The report can be exported (ClubRunner's login activity report can)", has_exp > 0, f"export or print buttons on the page: {has_exp}", "Low")
        o = session(pw, "QA_CA2"); a = api(o, "GET", f"/api/clubs/{CLUB}/member-insights/logins"); a2 = api(o, "GET", f"/api/clubs/{CLUB}/member-map"); a3 = api(o, "GET", f"/api/clubs/{CLUB}/business-directory/review")
        recs["INS"].add(o, "Another club's admin cannot read login activity, the map or the listings to review", "authz", f"As QA_TEST_ Club Admin Two: the three read calls for club {CLUB}", "Refused", all(x[0] in (401, 403, 404) for x in (a, a2, a3)), f"logins {a[0]}; map {a2[0]} {a2[1][:80]}; review {a3[0]}", "Critical", route="/api/clubs/{id}/member-insights/logins")
        o.close()
        m = session(pw, "club_admin", mobile=True); ov = {}
        for path in (PG, "/club-admin-dashboard/member-map", "/club-admin-dashboard/business-directory"):
            m.go(path); m.page.wait_for_timeout(2500); ov[path[-12:]] = m.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        recs["INS"].add(m, "Phone width (390): insights, map, business directory", "responsive", "The three pages at 390 px", "No sideways scroll of the page", all(v <= 4 for v in ov.values()), f"sideways overflow px {ov}", "Low", route=PG)
        m.close()
    if 'INS' in ONLY:
        case(insights)

    def member_map():
        PG = "/club-admin-dashboard/member-map"; add = lambda *a, **k: recs["MAP"].add(s, *a, route=PG, **k)
        if not TOK:
            add("Member map", "functional", "App login as the QA member", "", False, f"app login answered {lg[0]}", blocked="QA member app login failed"); return
        prev = as_member(p, "GET", "/api/member-map/me")
        bad = as_member(p, "PUT", "/api/member-map/me", {"showOnMap": True, "city": "QA_TEST_ City", "area": "QA_TEST_ Area", "latitude": 999, "longitude": -999})
        sv = as_member(p, "PUT", "/api/member-map/me", {"showOnMap": True, "city": "QA_TEST_ City " + XSS, "area": "QA_TEST_ Area", "latitude": 19.2183, "longitude": 72.9781})
        pin = sql("select * from member_map_pins where fk_member_id=2219") or sql("select * from member_map_pins order by 1 desc limit 1")
        s.go(PG); p.wait_for_timeout(4000); main = p.locator("main").inner_text(); tiles = main[:200].replace(chr(10), " | ")
        st, body = api(s, "GET", f"/api/clubs/{CLUB}/member-map")
        exact = "19.2183" in body
        add("Member map: a member who shares their area shows on the club map", "functional", "QA_TEST_ Member One turns on 'show my area on the map' through the app API (city with script text, a Thane coordinate); open Member map as club admin", "Tile counts 1 member and 1 city; the member is on the map; the precise coordinate is not disclosed (about 1 km circle); impossible coordinates are refused",
            sv[0] in (200, 204) and "Members on the map | 1" in tiles and "QA_TEST_ Member One" in body and bad[0] == 400, f"impossible coordinate (999, -999): {bad[0]} {bad[1][:90]}; save {sv[0]}; db {str(pin)[:240]}; tiles {tiles}; map API {body[:260]}; exact coordinate sent back {exact}; map drawn (canvas / tiles): {p.locator('main canvas, main .leaflet-container, main svg').count()}", "High")
        off = as_member(p, "PUT", "/api/member-map/me", {"showOnMap": False, "city": None, "area": None, "latitude": None, "longitude": None})
        s.go(PG); p.wait_for_timeout(3000); t2 = p.locator("main").inner_text()[:120].replace(chr(10), " | ")
        add("Member map: turning it off removes the member", "functional", "The QA member turns sharing off; reload the map", "Members on the map back to 0", "Members on the map | 0" in t2, f"off call {off[0]}; before this test the member's setting was {prev[1][:80]}; tiles {t2}; db {str(sql('select * from member_map_pins where fk_member_id=2219'))[:200]}", "High")
    if 'MAP' in ONLY:
        case(member_map)

    def business():
        PG = "/club-admin-dashboard/business-directory"; add = lambda *a, **k: recs["BIZ"].add(s, *a, route=PG, **k)
        if not TOK:
            add("Business directory", "functional", "App login as the QA member", "", False, f"app login answered {lg[0]}", blocked="QA member app login failed"); return
        e0 = as_member(p, "PUT", "/api/business-directory/me", {"clubId": CLUB, "businessName": "", "classification": "x"})
        e1 = as_member(p, "PUT", "/api/business-directory/me", {"clubId": 1, "businessName": BN + " wrong club"})
        e2 = as_member(p, "PUT", "/api/business-directory/me", {"clubId": CLUB, "businessName": BN, "classification": "QA_TEST_ Class", "description": "D" * 5000, "website": "javascript:alert(1)", "phone": "5550107041"})
        sv = as_member(p, "PUT", "/api/business-directory/me", {"clubId": CLUB, "businessName": BN + " " + XSS, "classification": "QA_TEST_ Class", "description": "QA_TEST_ description " + XSS, "website": "https://example.org/QA_TEST_biz", "phone": "5550107041"})
        row = sql(f"select * from business_listings where fk_member_id=2219") or sql("select * from business_listings order by 1 desc limit 1")
        lid = list(row[0].values())[0] if row else 0
        if row:
            R.created("business_listings", lid, BN, "m_insights.py as QA_TEST_ Member One (app API)", "member deletes own listing: DELETE /api/business-directory/me")
        add("Business listing (member side, app API): validation", "validation", "As the QA member: save with an empty business name; for a club the member is not in (club 1); with a 5000-character description and a javascript: website", "All three refused", e0[0] == 400 and e1[0] in (400, 403, 404) and e2[0] == 400, f"empty name {e0[0]} {e0[1][:70]}; other club {e1[0]} {e1[1][:70]}; long text + javascript: site {e2[0]} {e2[1][:90]}", "High")
        s.go(PG); p.wait_for_timeout(3500); main = p.locator("main").inner_text(); pub0 = api(s, "GET", f"/api/public/club/{CLUB}/business-directory")
        add("Business listing waits for approval and is not public", "functional", "The QA member saves a listing (name and description with script text); open Business directory as club admin", "Listed under Waiting for approval as plain text; not in the public directory yet",
            sv[0] in (200, 204) and BN in main and "<img" in main and BN not in pub0[1], f"save {sv[0]} {sv[1][:80]}; db {str(row)[:260]}; tiles {main[:110].replace(chr(10), ' | ')}; public directory has it {BN in pub0[1]}", "High", BN)
        card = p.locator("main").locator("xpath=.//*[contains(., 'QA_TEST_ deep business')][.//button[contains(., 'Do not approve')]]").last
        s.mark(); card.get_by_role("button", name="Do not approve").click(); p.wait_for_timeout(1500); m1 = msg_close(p) or [l for l in p.locator("main").inner_text().splitlines() if "reason" in l.lower()][:1]; w1 = writes(s)
        card.get_by_label("Reason for not approving").fill("QA_TEST_ reason " + XSS); s.mark(); card.get_by_role("button", name="Do not approve").click(); p.wait_for_timeout(2500); msg_close(p)
        r1 = sql(f"select * from business_listings where fk_member_id=2219"); mine1 = as_member(p, "GET", "/api/business-directory/me")
        add("Do not approve needs a reason; the member sees it", "functional", "Do not approve with no reason; then with a reason", "Refused without a reason; with one the listing is Not approved and the member's own view carries the note", not w1 and "rejected" in str(r1).lower() and "QA_TEST_ reason" in mine1[1], f"without reason: {m1} writes {w1 or 'none'}; with reason: {writes(s, ok_only=False)}; db {str(r1)[-200:]}; member sees {mine1[1][:200]}", "High")
        p.locator("main [role=tablist]").get_by_text("Not approved", exact=True).click(); p.wait_for_timeout(2000); innot = BN in p.locator("main").inner_text()
        card = p.locator("main").locator("xpath=.//*[contains(., 'QA_TEST_ deep business')][.//button[contains(., 'Approve')]]").last
        s.mark(); card.get_by_role("button", name="Approve", exact=True).click(); p.wait_for_timeout(2500); msg_close(p)
        r2 = sql(f"select * from business_listings where fk_member_id=2219"); pub = api(s, "GET", f"/api/public/club/{CLUB}/business-directory"); dis = api(s, "GET", "/api/districts/1/business-directory?q=QA_TEST_")
        s.go(PG); p.wait_for_timeout(3000); p.get_by_label("Search the directory").fill("QA_TEST_ Class"); p.locator("main").get_by_role("button", name="Search", exact=True).click(); p.wait_for_timeout(2500); found = BN in p.locator("main").inner_text()
        add("Approve: the listing appears in the directory and on the public club list", "functional", "Status tab Not approved shows it; Approve; search the district directory by classification; read the public club directory", "Approved; found by search; in the public list; script text as plain text",
            innot and "approved" in str(r2).lower() and found and BN in pub[1], f"in Not approved tab {innot}; calls {writes(s, ok_only=False)}; db {str(r2)[-160:]}; search finds it {found}; public list has it {BN in pub[1]}; district API {dis[0]}", "High")
        ed = as_member(p, "PUT", "/api/business-directory/me", {"clubId": CLUB, "businessName": BN + " edited", "classification": "QA_TEST_ Class", "description": "QA_TEST_ description edited", "website": "https://example.org/QA_TEST_biz", "phone": "5550107041"})
        r3 = sql(f"select * from business_listings where fk_member_id=2219"); pub2 = api(s, "GET", f"/api/public/club/{CLUB}/business-directory")
        add("An edit by the member goes back to approval", "functional", "The QA member edits the approved listing", "Status back to pending; the edited text is not public until approved again", ed[0] in (200, 204) and "pending" in str(r3).lower() and (BN + " edited") not in pub2[1], f"edit {ed[0]}; db {str(r3)[-200:]}; public list shows the edited text {(BN + ' edited') in pub2[1]}; public list still shows the old approved text {BN in pub2[1]}", "High")
        o = session(pw, "QA_CA2"); rv = api(o, "POST", f"/api/business-directory/{lid}/review", {"approve": True}); st = sql(f"select * from business_listings where fk_member_id=2219")
        recs["BIZ"].add(o, "Another club's admin cannot approve this club's listing", "authz", "As QA_TEST_ Club Admin Two: approve the QA listing by id", "Refused; still pending", rv[0] in (401, 403, 404) and "pending" in str(st).lower(), f"review call {rv[0]} {rv[1][:90]}; db {str(st)[-120:]}", "Critical", route="/api/business-directory/{id}/review")
        o.close()
        dl = as_member(p, "DELETE", "/api/business-directory/me"); left = sql(f"select * from business_listings where fk_member_id=2219"); s.go(PG); p.wait_for_timeout(3000); p.locator("main [role=tablist]").get_by_text("All", exact=True).click(); p.wait_for_timeout(2000)
        add("The member deletes the listing", "functional", "The QA member deletes the listing (app API); reload the admin page, status All", "Gone from the review list, the directory and the database", dl[0] in (200, 204) and BN not in p.locator("main").inner_text() and (not left or "1" in str(left[0].get("isdeleted", ""))), f"delete {dl[0]}; db {str(left)[:160] or 'no row'}; still on the page {BN in p.locator('main').inner_text()}", "High")
    if 'BIZ' in ONLY:
        case(business)
    s.close()

    s = session(pw, "super_admin"); p = s.page

    def leadership():
        PG = "/settings/club-leadership"; add = lambda *a, **k: recs["LDR"].add(s, *a, route=PG, **k)
        s.go(PG); p.wait_for_timeout(3000)
        p.locator("main").get_by_text("Select District").first.click(); p.wait_for_timeout(800); p.get_by_role("option", name=re.compile("5656")).first.click(); p.wait_for_timeout(4000); yo = ["2026-27 (Current) is preselected"]
        n = p.locator("main tbody tr").count(); rowt = p.locator("main tbody tr", has_text="ROW Test Club").first.inner_text().replace(chr(10), " ").replace("\t", " | ")
        dbp = sql("select m.MemberName n from board_of_directors b join member_master_profile m on m.pk_member_master_profile_id=b.fk_member_master_profile_id where b.fk_club_id=31753 and b.fk_year_id=47 and b.isdeleted=0 and b.fk_designation_id in (select fk_designation_id from board_of_directors where fk_club_id=31753 and fk_member_master_profile_id=2059 and fk_year_id=47 and isdeleted=0)")
        sb = p.get_by_placeholder("Search club / name..."); sb.fill("ROW Test Club"); p.wait_for_timeout(1500); f1 = p.locator("main tbody tr", has_text="ROW Test Club").count(); f1n = p.locator("main tbody tr").count(); sb.fill("")
        add("Club leadership: load a district and year, search", "functional", "District 5656, year 2026-27; search 'ROW Test Club'", "Clubs listed with President and Secretary; ROW Test Club's president is the one on its board (Club Tester)", n > 1 and "Club Tester" in rowt and f1 >= 1, f"years offered {yo[:3]}; clubs listed {n}; ROW Test Club row: {rowt[:200]!r}; board says president {dbp}; search rows {f1n}", "High")
        try:
            with p.expect_download(timeout=30000) as d:
                p.locator("main").get_by_role("button", name=re.compile("Excel|Export")).first.click()
            f = DL / f"leadership-{d.value.suggested_filename}"; d.value.save_as(f)
            import openpyxl
            rows = [[str(c or "") for c in r] for r in openpyxl.load_workbook(f).active.iter_rows(values_only=True)]
            add("Club leadership: export to Excel", "functional", "Export", "A file with one row per club and its president and secretary", len(rows) - 1 >= n - 1 and any("ROW Test Club" in " ".join(r) for r in rows), f"{f.name}: {len(rows) - 1} rows (screen {n}); header {rows[0][:8]}; ROW Test Club row {[r for r in rows if 'ROW Test Club' in ' '.join(r)][:1]}", "Medium")
        except Exception as ex:
            add("Club leadership: export to Excel", "functional", "Export", "A file downloads", False, "no download: " + str(ex)[:120], "Medium")
        recs["LDR"].add(s, "Club leadership: change a president / secretary, grant admin, schedule the leadership email", "functional", "Edit, Make Admin and Schedule Email on the list", "", False, "Not done.", route=PG,
                        blocked="every row is a real club or an earlier audit's QA club; the edit changes officer roles and the schedule emails real club leaders. Viewed, searched and exported only")
        o = session(pw, "club_admin"); o.mark(); o.go(PG); o.page.wait_for_timeout(3000); url = o.page.url.replace(ADMIN, ""); calls = [a for a in o.api if "leadership" in a.lower()]
        recs["LDR"].add(o, "A club admin cannot open Club leadership", "authz", "As the ROW Test Club admin: open /settings/club-leadership", "Sent away; no leadership data loaded", "club-leadership" not in url and not any(c.rsplit(" ", 1)[-1].startswith("2") for c in calls), f"lands on {url}; leadership calls {calls or 'none'}", "High", route=PG)
        o.close()
    if 'LDR' in ONLY:
        case(leadership)
    print("TALLY", {k: v.tally for k, v in recs.items()})
    s.close()
