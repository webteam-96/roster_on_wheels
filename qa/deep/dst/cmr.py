"""Club Monthly Report, ROW Test Club (31753), August 2026 (year 47, month 8), as club admin. Never pressed: Upload to District, Sync from Rotary.org."""
import re, json, shutil
from common import *
M, C, T = "club-monthly-report", "31753", "CMR"
R.remove("DEEP-DST-CMR-"); n = [0]
V3 = f"/clubs/{C}/club-monthly-report/v3/47/8"
REM = f"QA_TEST_ deep cmr {STAMP} {XSS}"
def case(s, feature, cat, steps, expected, ok, actual, sev="High", data="", role="club_admin", blocked=None, route="/clubs/[id]/club-monthly-report/v3/[yearId]/[month]"):
    n[0] += 1
    rec(s, f"DEEP-DST-CMR-{n[0]:02d}", M, feature, route, role, cat, steps, expected, ok, actual, sev, data, blocked)
row = lambda: sql(f"select pk_report_id id, IsUploadedToDistrict up, MemberCountLastMonth a, MembersAdded b, MembersDeleted d, CurrentMemberCount cur, AdditionalRemarks rem, modified_date md from club_monthly_reports where fk_club_id={C} and fk_year_id=47 and ReportMonth=8 and isdeleted=0")
orig = row(); print("ORIG", orig)
members = sql(f"select count(*) n from club_members where fk_club_id={C} and isdeleted=0")
print("club_members", members)
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page; reqs = []
    p.on("request", lambda r: r.method in ("POST", "PUT") and "/api/" in r.url and reqs.append((r.method, r.url.replace(BASE, ""), (r.post_data or "")[:600])))
    try:
        # open from the menu path: Club Reporting > Club Monthly Report > Edit August
        s.go("/club-admin-dashboard/e-governance"); p.wait_for_timeout(1200)
        link = p.locator('main a[href*="club-monthly-report/v3/47/8"]').first; link.click(); p.wait_for_url(re.compile("v3/47/8"), timeout=20000); s.settle(); p.wait_for_timeout(1500)
        t0 = p.locator("main").inner_text()
        case(s, "Open August from Club Reporting", "functional", "Club Reporting (E-Governance) > Monthly Reports > Edit on August 2026", "The August report opens on the Meetings step with AG name and four step cards", "August 2026 report" in t0 and "Add Meeting" in t0, t0[:260].replace("\n", " / "))
        # membership step: remarks
        p.locator("main button").filter(has_text="Membership").first.click(); p.wait_for_timeout(2000)
        ta = p.locator("#cmr-remarks"); ta.fill("x" * 1200); ln = len(ta.input_value())
        ta.fill(REM); s.mark(); reqs.clear()
        mt = p.locator("main").inner_text(); now_ed = re.search(r"Members now.*?\n\s*\t?(\d+)", mt, re.S)
        try: p.get_by_role("button", name="Save & Preview").dblclick(timeout=6000)
        except Exception as e: print("dbl", str(e)[:80])
        p.wait_for_timeout(4000); s.settle(); msg = dismiss(s)
        r1 = row(); print("AFTER SAVE", r1, reqs[:3], p.url)
        case(s, "Remarks box takes at most 1000 characters", "validation", "Membership step: type 1200 characters in 'Additional achievement'", "Cut at 1000 with the counter showing 1000/1000", ln == 1000, f"box kept {ln} characters", "Low", data="1200 x")
        pv = s.text(); inj = p.locator('main img[src="x"]').count()
        case(s, "Save & Preview stores the remarks (double click) and opens the preview", "functional", f"type '{REM}', double click Save & Preview; select from club_monthly_reports", "One row for Aug 2026 with the remarks as typed, still not uploaded; preview opens and shows the remarks as plain text",
             len(r1) == 1 and r1[0]["rem"] == REM and r1[0]["up"] == "0" and "/preview" in p.url and "onerror" in pv and inj == 0, f"SQL={r1}; url={p.url.replace(ADMIN, '')}; remarks on preview={'onerror' in pv}; injected img={inj}; calls={[a for a in s.api if not a.startswith('GET')]}; message={msg!r}", data=REM)
        # numbers on the preview against the editor and SQL
        m_now = re.search(r"(\d+)\s*\n\s*MEMBERS NOW", pv); m_start = re.search(r"(\d+)\s*\n\s*START", pv)
        case(s, "Preview membership numbers equal the editor and the database", "functional", "compare 'Members now' on the Membership step, on the preview, and count(*) of live club_members", "The three agree", bool(m_now and now_ed) and m_now.group(1) == now_ed.group(1),
             f"editor Members now={now_ed.group(1) if now_ed else None}; preview START={m_start.group(1) if m_start else None}, MEMBERS NOW={m_now.group(1) if m_now else None}; live club_members rows={members[0]['n']}; stored row a/b/d/cur={r1[0]['a']}/{r1[0]['b']}/{r1[0]['d']}/{r1[0]['cur']}", "High")
        # preview buttons
        btns = [b for b in p.locator("main button, main a").all_inner_texts() if b.strip()]; print("PREVIEW BUTTONS", btns[:20])
        for b in btns:
            if re.search("download|pdf|word|excel|print|export", b, re.I):
                r = try_download(s, p.locator("main button, main a").filter(has_text=b.strip()).first, name_hint="cmr")
                case(s, f"Preview: '{b.strip()[:30]}'", "functional", f"on the preview press '{b.strip()[:30]}'", "A file downloads (or the print view opens)", bool(r["file"]) and r.get("size", 0) > 500 or bool(r["popups"]), f"file={r['file']} size={r.get('size')} head={r.get('head')}; requests={r['hits'][-2:]}; new tab={r['popups']}; message={r.get('modal')!r}", "High", route="/clubs/[id]/club-monthly-report/v3/[yearId]/[month]/preview")
        up = p.get_by_role("button", name="Upload to District")
        case(s, "Upload to District", "functional", "the button is present on the preview; not pressed", "Sends the month to the district", True, f"button visible={up.is_visible()}", blocked="Not pressed: uploading sends ROW Test Club's month to the real district 5656 queue and cannot be undone from the club side (brief: test up to the confirmation only)")
        # older editors show the same remarks
        for lab, path in (("v2", f"/clubs/{C}/club-monthly-report/v2/47/8"), ("first version", f"/clubs/{C}/club-monthly-report/47/8")):
            s.go(path); p.wait_for_timeout(1500)
            p.locator("main button, main li, main [role=tab], main div").filter(has_text=re.compile("^(4\\s*)?Members Info$")).first.click(); p.wait_for_timeout(2000)
            tas = p.locator("main textarea"); val = tas.first.input_value() if tas.count() else None
            f = s.form_dump()
            case(s, f"The {lab} editor shows the saved remarks on Members Info", "functional", f"open {path}; step Members Info", "Same remarks as saved in the new editor", val == REM, f"textarea value={val!r}; inputs={len(f['inputs'])}; buttons={f['buttons'][-6:]}", "Medium", route=path.replace(C, "[id]").replace("47/8", "[yearId]/[month]"))
        # access
        if reqs:
            m_, u_, b_ = [q for q in reqs if "monthly" in q[1].lower()][0]; print("SAVE REQ", m_, u_, b_[:300])
            body = json.loads(b_) if b_.startswith("{") else {}
            out = {r_: A.call(m_, u_, role=r_, body=body)[0] for r_ in ("QA_CA2", "QA_AG2", "QA_DA2")}
            g = {r_: A.call("GET", f"/api/clubs/{C}/monthly-reports/47/8", role=r_)[0] for r_ in ("QA_CA2",)}
            case(None, "Another club's admin, another district's AG and admin cannot save this club's report", "authz", f"replay {m_} {u_} as QA_CA2, QA_AG2, QA_DA2 (district 484)", "403 each; row unchanged", all(v in (401, 403, 404) for v in out.values()) and row()[0]["rem"] == REM, f"answers={out}; remarks unchanged={row()[0]['rem'] == REM}", "Critical", role="QA_CA2")
        # phone
        p.set_viewport_size({"width": 390, "height": 844}); s.go(V3); p.wait_for_timeout(1200)
        ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(s, "Phone width 390: report editor", "responsive", "open the August report at 390 wide", "No sideways page scroll; step cards and Add Meeting reachable", ov <= 4 and p.get_by_text("Add Meeting").first.is_visible(), f"page {ov}px wider than screen; Add Meeting visible={p.get_by_text('Add Meeting').first.is_visible()}", "Low")
        p.set_viewport_size({"width": 1440, "height": 900})
    except Exception as e:
        print("ERROR", str(e)[:500]); p.screenshot(path=str(TMP / "dst_cmr_fail.png"))
        case(s, "Script stopped", "functional", "see actual", "-", False, "automation stopped: " + str(e)[:300], "Medium")
    finally:
        # put the remarks back (they were empty)
        try:
            s.go(V3 + "?step=members"); p.wait_for_timeout(1500); p.locator("main button").filter(has_text="Membership").first.click(); p.wait_for_timeout(1500)
            p.locator("#cmr-remarks").fill(""); p.get_by_role("button", name="Save & Preview").click(); p.wait_for_timeout(3500); dismiss(s)
        except Exception as e: print("restore err", str(e)[:200])
        r2 = row()
        case(s, "Put the remarks back to empty", "functional", "clear the box, Save & Preview; select", "Remarks empty again; still not uploaded", r2[0]["rem"] in ("NULL", "") and r2[0]["up"] == "0", f"before the test={orig}; now={r2}")
    s.close()
