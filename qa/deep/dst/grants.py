"""Cross-district access (Super Admin > Districts > Cross-district access): grant QA_DA2 (member 2215) read access to test district 5657 (id 483), verify, revoke."""
import re, json, datetime
from common import *
M, PATH, T = "cross-district-access", "/settings/cross-district-access", "XDA"
R.remove("DEEP-DST-XDA-"); n = [0]
NOTE = f"QA_TEST_ deep grant {STAMP} {XSS}"
def case(s, feature, cat, steps, expected, ok, actual, sev="High", data="", role="super_admin", blocked=None):
    n[0] += 1
    rec(s, f"DEEP-DST-XDA-{n[0]:02d}", M, feature, PATH, role, cat, steps, expected, ok, actual, sev, data, blocked)
grants = lambda: sql("select pk_grant_id id, fk_member_id m, fk_district_id d, can_write w, purpose p, left(note,60) note, starts_at_utc s, expires_at_utc e, revoked_at_utc r, left(revoke_reason,40) rr from district_access_grants where note like 'QA_TEST_ deep grant " + STAMP + "%' order by 1 desc")
PROBES = ["/api/Districts/483", "/api/districts/483/announcements", "/api/district-admin/districts/483/all-clubs", "/api/districts/483/district-committee/groups"]
probe = lambda: {u: A.call("GET", u, role="QA_DA2")[0] for u in PROBES}
before = probe(); print("BEFORE", before, "as SA", {u: A.call("GET", u, role="super_admin")[0] for u in PROBES})
today = datetime.date.today()
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; reqs = []
    p.on("request", lambda r: r.method == "POST" and "district-access-grants" in r.url and reqs.append((r.url.replace(BASE, ""), r.post_data)))
    form = p.locator("main form").first
    try:
        s.go(PATH); p.get_by_role("button", name="New grant").click(); p.wait_for_timeout(1000); s.mark()
        g = p.get_by_role("button", name="Grant access")
        dis = g.is_disabled()
        if not dis: g.click(); p.wait_for_timeout(1500)
        case(s, "Empty grant form is refused", "validation", "New grant; press Grant access with nothing chosen", "Nothing saved; member and district asked for", not [a for a in s.api if a.startswith("POST")], f"button disabled={dis}; calls={[a for a in s.api if a.startswith('POST')]}; message={dismiss(s)!r}")
        # fill
        mi = p.get_by_placeholder("Type a name or member id"); mi.fill("QA_TEST_ District"); p.wait_for_timeout(2500)
        opts = p.locator("[role=option], [role=listbox] li, main ul li button, main ul li").all_inner_texts()[:8]; print("MEMBER OPTS", opts)
        p.get_by_text(re.compile("QA_TEST_ District Admin Two")).last.click(); p.wait_for_timeout(600)
        print("BTNS", p.locator("main form button, main button").evaluate_all("els => els.map(e => (e.getAttribute('aria-label')||'') + '|' + e.innerText.trim().slice(0,25) + '|' + e.disabled + '|' + (e.getAttribute('role')||'') + '|' + (e.getAttribute('aria-haspopup')||''))")[8:16])
        p.get_by_text("Choose a district").first.click(); p.wait_for_timeout(1200)
        o2 = p.locator("[role=option]"); print("DIST OPTS", o2.count(), o2.all_inner_texts()[:6])
        sb = p.locator("[role=dialog] input, [role=listbox] input, input[type=search]").last
        try:
            p.keyboard.type("5657"); p.wait_for_timeout(1000)
        except Exception as e: print(e)
        print("DIST OPTS after typing", p.locator("[role=option]").all_inner_texts()[:6])
        p.locator("[role=option]").filter(has_text="5657").first.click(); p.wait_for_timeout(500)
        p.locator("main select").first.select_option(label="RLI")
        d = p.locator("main input[type=date]")
        # expiry before start
        d.nth(0).fill(str(today)); d.nth(1).fill(str(today - datetime.timedelta(days=3))); p.locator("main textarea").fill(NOTE); s.mark()
        if not g.is_disabled(): g.click(); p.wait_for_timeout(2000)
        w = [a for a in s.api if a.startswith("POST")]; msg = dismiss(s)
        case(s, "Expiry before the start date is refused", "validation", "member QA_TEST_ District Admin Two, district 5657, purpose RLI, starts today, expires 3 days ago", "Refused with a message", not [a for a in w if a.endswith(" 200")] and not grants(), f"calls={w}; rows={grants()}; message={msg!r}", "Medium")
        d.nth(1).fill(str(today + datetime.timedelta(days=2))); s.mark(); reqs.clear()
        try: g.dblclick(timeout=5000)
        except Exception as e: print("dbl", str(e)[:60])
        p.wait_for_timeout(3500); s.settle(); print("MSG", dismiss(s))
        rows = grants(); print("ROWS", rows, "REQ", reqs)
        ok = len(rows) == 1 and rows[0]["m"] == "2215" and rows[0]["d"] == "483" and rows[0]["w"] == "0" and rows[0]["p"].upper() == "RLI" and rows[0]["r"] == "NULL"
        txt = s.text()
        case(s, "Create a grant (double click on Grant access)", "functional", f"same form, expires in 2 days, note '{NOTE}', write box unticked; double click Grant access; select from district_access_grants", "One row: member 2215, district 483, read only, purpose RLI; listed under Live; the note's script text shows as text",
             ok and "QA_TEST_ District Admin Two" in txt and p.locator('main img[src="x"]').count() == 0, f"SQL={rows}; listed={'QA_TEST_ District Admin Two' in txt}; injected img={p.locator('main img[src=x]').count()}; calls={[a for a in s.api if a.startswith('POST')]}", data=NOTE)
        for r in rows: R.created("district_access_grants", r["id"], NOTE[:40], "UI New grant", "Revoke on the same screen (grants are never deleted)")
        gid = rows[0]["id"] if rows else None
        # verify it works
        p.wait_for_timeout(1000); after = probe(); print("AFTER", after)
        opened = [u for u in PROBES if before[u] in (401, 403, 404) and after[u] == 200]
        wr = {u: A.call("POST", u, role="QA_DA2", body={})[0] for u in ("/api/districts/483/announcements", "/api/districts/483/weblinks")}
        case(None, "The grant really opens the district for the grantee (read only)", "functional", "As QA_DA2 (district admin of QA district 484 only): GET district 5657 addresses before and after the grant; then POST (empty body) to its announcements and weblinks", "Before: refused. After: 200 on reads. Writes still refused (403), because the write box was not ticked",
             bool(opened) and all(v in (401, 403) for v in wr.values()), f"before={before}; after={after}; opened by the grant={opened}; write answers={wr}", role="QA_DA2")
        # grantee signs in: does the UI show the district?
        s2 = Session(pw, "QA_DA2", ENV["QA_DA2_EMAIL"], ENV["QA_DA2_PASSWORD"]); s2.go("/district-admin-dashboard"); s2.page.wait_for_timeout(1500)
        t2 = s2.text(); has = "5657" in t2
        sw = s2.page.locator("header button, header [role=combobox], header select").all_inner_texts()[:10]
        s2.go("/districts/483/announcements/v2"); s2.page.wait_for_timeout(1500); t3 = s2.text()[:300].replace("\n", " / ")
        n[0] += 1; rec(s2, f"DEEP-DST-XDA-{n[0]:02d}", M, "Grantee can reach the granted district in the admin screens", PATH, "QA_DA2", "functional", "Sign in as QA_DA2; look for district 5657 on the dashboard / district switcher; open /districts/483/announcements/v2", "The granted district is offered somewhere and its pages open read only", has or ("5657" in t3 or "Announcement" in t3 and "denied" not in t3.lower() and "not allowed" not in t3.lower()),
            f"'5657' on dashboard={has}; header controls={sw}; /districts/483/announcements/v2 shows: {t3[:220]}; api={[a for a in s2.api if '483' in a][-4:]}", "High")
        s2.close()
        # api validations (replay create with changes)
        if reqs:
            body = json.loads(reqs[0][1]); print("BODY", body)
            def rp(**ch):
                b = dict(body); b.update(ch); b["note"] = ch.get("note", f"QA_TEST_ deep grant api {STAMP}"); return A.call("POST", "/api/district-access-grants", role="super_admin", body=b)[:2]
            v = {"to myself (member 1)": rp(memberId=1), "member that does not exist": rp(memberId=99999999), "district that does not exist": rp(districtId=99999999), "note of 600 characters": rp(note="QA_TEST_ deep grant long " + "x" * 600),
                 "10 year expiry": rp(expiresAtUtc=(today + datetime.timedelta(days=3650)).isoformat() + "T00:00:00Z"), "same member and district again": rp()}
            print("VALID", v)
            bad = [k for k, x in v.items() if x[0] == 200 and k != "same member and district again"] + [k for k, x in v.items() if x[0] >= 500]
            case(None, "Server-side checks on a grant", "validation", "replay the create call as Super Admin with: myself as member; unknown member; unknown district; 600 character note; expiry 10 years away; the same grant again", "Each refused with 400 and a clear message (a repeat may be refused or accepted, never a 500)", not bad, "; ".join(f"{k}: {x[0]} {str(x[1])[:70]}" for k, x in v.items()), "Medium")
            az = {r: A.call("POST", "/api/district-access-grants", role=r, body=dict(body, note=f"QA_TEST_ deep grant authz {STAMP}"))[0] for r in ("district_admin", "club_admin", "QA_DA2")}
            lz = {r: A.call("GET", "/api/district-access-grants", role=r)[0] for r in ("district_admin", "QA_DA2")}
            rz = {r: A.call("POST", f"/api/district-access-grants/{gid}/revoke", role=r, body={})[0] for r in ("district_admin", "QA_DA2")}
            still = [r for r in grants() if r["id"] == gid and r["r"] == "NULL"]
            case(None, "Only a Super Admin (or zone officer) can grant, list or revoke", "authz", "As district admin 5656, club admin and the grantee: POST a grant, GET the list, POST revoke on the QA grant", "All 403; the grant stays live", all(x in (401, 403) for x in list(az.values()) + list(rz.values())) and bool(still) and all(x in (401, 403) for x in lz.values()), f"create={az}; list={lz}; revoke={rz}; grant still live={bool(still)}", "Critical", role="district_admin")
        # tabs
        s.go(PATH); p.wait_for_timeout(1200); tabs = {}
        for tb in ("Live", "Expiring soon", "Starts later", "Expired", "Revoked", "All"):
            p.locator("main button").filter(has_text=re.compile("^" + tb)).last.click(); p.wait_for_timeout(900); tabs[tb] = s.text().count("QA_TEST_ District Admin Two")
        live_sql = sql("select count(*) n from district_access_grants where revoked_at_utc is null and starts_at_utc<=utc_timestamp() and expires_at_utc>utc_timestamp()")[0]["n"]
        card = re.search(r"Live\s*\n\s*(\d+)", s.text())
        case(s, "Tabs and the Live count", "functional", "press each tab; compare the Live card with SQL", "The QA grants are under Live (and Expiring soon, as they end within 7 days) and All, not under Revoked/Expired; the card equals the SQL count", tabs["Live"] == 1 and tabs["All"] >= 1 and tabs["Expired"] == 0 and tabs["Starts later"] == 0 and card and card.group(1) == live_sql, f"rows naming the QA member per tab={tabs}; Live card={card.group(1) if card else None}; SQL live={live_sql}", "Medium")
        # phone
        p.set_viewport_size({"width": 390, "height": 844}); s.go(PATH); p.wait_for_timeout(1000)
        ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(s, "Phone width 390", "responsive", "open at 390 wide", "No sideways page scroll; New grant reachable", ov <= 4 and p.get_by_role("button", name="New grant").is_visible(), f"page {ov}px wider than the screen; New grant visible={p.get_by_role('button', name='New grant').is_visible()}", "Low")
        p.set_viewport_size({"width": 1440, "height": 900})
        # revoke through the screen
        s.go(PATH); p.wait_for_timeout(1200)
        rb = p.get_by_role("button", name="Revoke", exact=True); print("REVOKE BTNS", rb.count(), rb.all_inner_texts()[:4])
        guard = 0
        while rb.count() and guard < 6:
            s.mark(); rb.first.click(); p.wait_for_timeout(1000)
            ta = p.locator("[role=dialog] textarea, [role=dialog] input").last
            if ta.count(): ta.fill("QA_TEST_ deep revoke")
            cf = p.locator("[role=dialog]").get_by_role("button", name=re.compile("^(Revoke|Confirm|Yes)", re.I))
            if cf.count(): cf.last.click()
            p.wait_for_timeout(2500); guard += 1; s.go(PATH); p.wait_for_timeout(1000); rb = p.get_by_role("button", name="Revoke", exact=True)
        rows = grants(); live = [r for r in rows if r["r"] == "NULL"]
        p.locator("main button").filter(has_text=re.compile("^Revoked")).last.click(); p.wait_for_timeout(900)
        case(s, "Revoke the grant(s)", "functional", "press Revoke on each QA grant, give a reason, confirm; select; open the Revoked tab", "revoked_at_utc and revoked_by set, reason stored; row moves to Revoked", not live and "QA_TEST_ District Admin Two" in s.text(), f"still live={live}; rows={[(r['id'], r['r'], r['rr']) for r in rows]}; under Revoked tab={'QA_TEST_ District Admin Two' in s.text()}")
        p.wait_for_timeout(800); end = probe()
        case(None, "After the revoke the district is closed again for the grantee", "authz", "As QA_DA2 repeat the GETs on district 5657", "Refused again, at once", all(end[u] == before[u] for u in PROBES), f"before={before}; after revoke={end}", "Critical", role="QA_DA2")
    except Exception as e:
        print("ERROR", str(e)[:500]); p.screenshot(path=str(TMP / "dst_grants_fail.png"))
        case(s, "Script stopped", "functional", "see actual", "-", False, "automation stopped: " + str(e)[:300], "Medium")
    finally:
        for r in grants():
            if r["r"] == "NULL": print("cleanup revoke", r["id"], A.call("POST", f"/api/district-access-grants/{r['id']}/revoke", role="super_admin", body={"reason": "QA_TEST_ deep cleanup"})[:2])
        print("FINAL", grants())
        s.close()
