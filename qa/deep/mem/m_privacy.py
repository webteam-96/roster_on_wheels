"""Privacy: export request and erase / anonymise, only on the two QA_TEST_ persons made by this tester.
usage: python m_privacy.py pre <active QA member>      (member still active: refusals + data export)
       python m_privacy.py main <former QA member of club 1> <former QA member of ROW Test Club>"""
import sys, re, json, traceback
from common import *

PHASE = sys.argv[1]
ids = [int(x) for x in sys.argv[2:]]
for i in ids:  # safety: only persons this tester created
    n = sql(f"select MemberName n, EmailId e from member_master_profile where pk_member_master_profile_id={i}")[0]
    assert n["n"].startswith("QA TEST deep member") and n["e"].startswith("qa+deep+mem+"), n
rec = Rec("PRV", "privacy", "district_admin", "")
PR = lambda w: sql(f"select pk_request_id id, request_type t, fk_member_id m, requested_by rb, approved_by ab, status s, left(reason,40) r, error e from privacy_requests where {w} order by 1")
PROF = lambda i: sql(f"select MemberName n, EmailId e, PrimaryMobileNumber mob, RotaryId rid, isdeleted d from member_master_profile where pk_member_master_profile_id={i}")[0]
def J(t):  # api() keeps the first 600 characters only: read the leading fields without a full parse
    out = {}
    for k_, v_ in re.findall(r'"(\w+)":("(?:[^"\\]|\\.)*"|true|false|\d+)', t):
        out.setdefault(k_, json.loads(v_))
    if '"changes":[' in t:
        out["changes"] = re.findall(r'\{[^{}]*\}', t.split('"changes":[', 1)[1])
    return out


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:500]); traceback.print_exc(limit=1)


def wait_done(rid, s):
    for _ in range(6):  # the erasure runs in a background job; look at most 6 times, 10 s apart
        r = PR(f"pk_request_id={rid}")[0]
        if r["s"] in ("completed", "failed"):
            return r
        s.page.wait_for_timeout(10000)
    return r


with sync_playwright() as pw:
    if PHASE == "pre":
        A = ids[0]; R.remove("DEEP-MEM-PRV-0")
        ca = session(pw, "club_admin")
        pv = api(ca, "GET", f"/api/privacy/members/{A}/erase-preview"); er = api(ca, "POST", f"/api/privacy/members/{A}/erase", {"reason": "QA_TEST_ deep erase", "confirm": J(pv[1]).get("confirmText", "x")})
        ca.go("/club-admin-dashboard/privacy"); ca.page.wait_for_timeout(3000); listed = "QA TEST deep member" in ca.page.locator("main").inner_text()
        rec.add(ca, "A club admin cannot erase a member who is still active", "authz", f"As the ROW Test Club admin: Privacy page lists former members only; send the erase call for the active QA member {A}", "Not listed; the call is refused; nothing changes", not listed and er[0] == 403 and PROF(A)["d"] == "0" and not PR(f"fk_member_id={A} and request_type='erase'"),
                f"active QA member listed as former {listed}; preview {pv[0]} {pv[1][:120]}; erase {er[0]} {er[1][:140]}", "Critical", route="/club-admin-dashboard/privacy", n=1)
        ex0 = api(ca, "POST", f"/api/privacy/members/{A}/export"); ca.close()
        o = session(pw, "QA_DA2"); ex1 = api(o, "POST", f"/api/privacy/members/{A}/export"); ls = api(o, "GET", "/api/privacy/requests?districtId=1"); o.close()
        da = session(pw, "district_admin"); p = da.page
        ex = api(da, "POST", f"/api/privacy/members/{A}/export"); rid = J(ex[1]).get("id")
        r = wait_done(rid, da) if rid else {}
        if rid:
            R.created("privacy_requests", rid, f"export of QA member {A}", "m_privacy.py", "no delete in the UI; the export file expires by itself")
        da.go("/district-admin-dashboard/privacy"); p.wait_for_timeout(3500); row = p.locator("main tbody tr", has_text="QA TEST deep member").first
        rt = row.inner_text().replace(chr(10), " ").replace("\t", " | ") if row.count() else "(not listed)"
        got = "no download link"
        lk = row.get_by_role("link", name=re.compile("Download", re.I)).or_(row.get_by_role("button", name=re.compile("Download", re.I))) if row.count() else None
        if lk is not None and lk.count():
            try:
                with p.expect_download(timeout=30000) as d:
                    lk.first.click()
                f = DL / f"privacy-{d.value.suggested_filename}"; d.value.save_as(f)
                import zipfile
                z = zipfile.ZipFile(f); names = z.namelist(); body = " ".join(z.read(n_).decode("utf-8", "ignore")[:20000] for n_ in names[:6])
                got = f"{f.name} {f.stat().st_size} bytes; files {names[:8]}; has the member's email {('qa+deep+mem+' in body)}"
            except Exception as ex_:
                got = "download failed: " + str(ex_)[:120]
        rec.add(da, "Data export of the QA member (District Admin); refused for other roles", "functional", f"District Admin: export request for QA member {A}; open District Admin > Privacy; download. Same call as the club admin and as another district's admin",
                "Request completes; the list shows it with a download holding the member's data; club admin and the other district's admin are refused and cannot list district 5656's requests",
                ex[0] == 200 and r.get("s") == "completed" and "has the member's email True" in got and ex0[0] == 403 and ex1[0] == 403 and ls[0] == 403,
                f"request {ex[0]} {ex[1][:100]}; db {r}; list row {rt[:200]!r}; download: {got}; club admin {ex0[0]}; other district's admin: export {ex1[0]}, list {ls[0]}", "High", route="/district-admin-dashboard/privacy", n=2)
        da.close(); print("TALLY", rec.tally)
    else:
        T, C = ids  # T: former member of Thane City View (District Admin path, second approval). C: former member of ROW Test Club (club admin path)
        R.remove("DEEP-MEM-PRV-1"); R.remove("DEEP-MEM-PRV-2")
        k = [10]
        def add(s, *a, **kw):
            k[0] += 1; rec.add(s, *a, n=k[0], **kw)
        o = session(pw, "QA_CA2"); o1 = api(o, "GET", f"/api/privacy/members/{T}/erase-preview"); o2 = api(o, "POST", f"/api/privacy/members/{T}/erase", {"reason": "QA_TEST_ hack", "confirm": PROF(T)["n"]}); o3 = api(o, "GET", "/api/privacy/clubs/1/former-members"); o.close()
        da = session(pw, "district_admin"); p = da.page
        pv = api(da, "GET", f"/api/privacy/members/{T}/erase-preview"); pj = J(pv[1]); ct = pj.get("confirmText", "")
        print("PREVIEW", pv[0], pv[1][:500])
        v1 = api(da, "POST", f"/api/privacy/members/{T}/erase", {"reason": "", "confirm": ct}); v2 = api(da, "POST", f"/api/privacy/members/{T}/erase", {"reason": "QA_TEST_ deep erase", "confirm": ct + "x"})
        add(da, "Erase: preview, reason and typed name are required; other club's admin refused", "validation", f"District Admin: erase preview of former QA member {T}; erase with no reason; with a wrong typed name. Another club's admin: preview, erase, former-member list of club 1", "Preview lists what will be removed and says a second approval is needed; both bad calls refused; the other admin refused; no request row",
            pv[0] == 200 and pj.get("needsApproval") is True and v1[0] == 400 and v2[0] == 400 and o1[0] in (403, 404) and o2[0] in (403, 404) and o3[0] == 403 and not PR(f"fk_member_id={T}"),
            f"preview: needsApproval {pj.get('needsApproval')}, files {pj.get('files')}, changes {len(pj.get('changes', []))} e.g. {str(pj.get('changes', [])[:2])[:200]}; no reason {v1[0]} {v1[1][:60]}; wrong name {v2[0]} {v2[1][:70]}; other club's admin: preview {o1[0]}, erase {o2[0]}, former members {o3[0]}", "Critical", route="/api/privacy/members/{id}/erase")
        e1 = api(da, "POST", f"/api/privacy/members/{T}/erase", {"reason": "QA_TEST_ deep erase " + XSS, "confirm": ct}); e2 = api(da, "POST", f"/api/privacy/members/{T}/erase", {"reason": "QA_TEST_ deep erase again", "confirm": ct})
        rows = PR(f"fk_member_id={T} and request_type='erase'"); rid = rows[-1]["id"] if rows else 0
        for r_ in rows:
            R.created("privacy_requests", r_["id"], f"erase of QA member {T}", "m_privacy.py", "kept as the audit record")
        sa_ = api(da, "POST", f"/api/privacy/requests/{rid}/approve")
        o = session(pw, "QA_DA2"); oa = api(o, "POST", f"/api/privacy/requests/{rid}/approve"); orj = api(o, "POST", f"/api/privacy/requests/{rid}/reject"); o.close()
        st = PR(f"pk_request_id={rid}")
        add(da, "Erase by a District Admin waits for a second admin; requester cannot approve own request", "authz", "District Admin: erase request (twice); approve it as the same District Admin; approve and reject as another district's admin", "One request, awaiting approval; all three approval attempts refused; the member's data untouched",
            len(rows) == 1 and e1[0] == 200 and sa_[0] == 403 and oa[0] == 403 and orj[0] == 403 and st[0]["s"] == "awaiting_approval" and PROF(T)["n"].startswith("QA TEST"),
            f"request {e1[0]} {e1[1][:90]}; repeat {e2[0]}; rows {rows}; own approval {sa_[0]} {sa_[1][:70]}; other district: approve {oa[0]}, reject {orj[0]}; status now {st[0]['s']}; profile {PROF(T)}", "Critical", route="/api/privacy/requests/{id}/approve")
        da.go("/district-admin-dashboard/privacy"); p.wait_for_timeout(3500); row = p.locator("main tbody tr", has_text="QA TEST deep member").filter(has_text=re.compile("await|approval", re.I)).first
        rt = row.inner_text().replace(chr(10), " ").replace("\t", " | ") if row.count() else "(row not found)"; btns = [b for b in row.locator("button").all_inner_texts()] if row.count() else []
        tiles = p.locator("main").inner_text()[:200].replace(chr(10), " | "); xss = "<img" in rt
        da.mark(); rj = row.get_by_role("button", name=re.compile("Reject", re.I))
        if rj.count():
            rj.first.click(); p.wait_for_timeout(2500)
        st2 = PR(f"pk_request_id={rid}")
        add(da, "District Admin > Privacy: the request is listed; Reject leaves the member untouched", "functional", "District Admin > Privacy: read the row (reason with script text) and the tiles; Reject", "Row shows member, type, reason as plain text, status awaiting approval; after Reject the status is rejected and the profile is unchanged",
            row.count() == 1 and xss and st2[0]["s"] == "rejected" and PROF(T)["n"].startswith("QA TEST"), f"tiles {tiles}; row {rt[:240]!r}; buttons {btns}; calls {writes(da, ok_only=False)}; db {st2}; profile name {PROF(T)['n']!r}", "High", route="/district-admin-dashboard/privacy")
        m_ = session(pw, "district_admin", mobile=True); m_.go("/district-admin-dashboard/privacy"); m_.page.wait_for_timeout(3000); ov = m_.page.evaluate("document.documentElement.scrollWidth - window.innerWidth"); m_.close()
        e3 = api(da, "POST", f"/api/privacy/members/{T}/erase", {"reason": "QA_TEST_ deep erase second request", "confirm": ct}); rid2 = J(e3[1]).get("id") or PR(f"fk_member_id={T} and status='awaiting_approval'")[-1]["id"]
        R.created("privacy_requests", rid2, f"erase of QA member {T}", "m_privacy.py", "kept as the audit record"); da.close()
        sa = session(pw, "super_admin"); p = sa.page; before = PROF(T)
        sa.go("/district-admin-dashboard/privacy?districtId=1"); p.wait_for_timeout(3500); row = p.locator("main tbody tr", has_text="QA TEST deep member").filter(has_text=re.compile("await|approval", re.I)).first; how = "screen"
        sa.mark()
        if row.count() and row.get_by_role("button", name=re.compile("Approve", re.I)).count():
            row.get_by_role("button", name=re.compile("Approve", re.I)).first.click(); p.wait_for_timeout(1000)
            d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last; ctext = d.inner_text().replace(chr(10), " | ")[:200]
            d.get_by_role("button", name=re.compile("Approve", re.I)).last.click(); p.wait_for_timeout(3000)
        else:
            how = "API (the Super Admin does not get this district's list on the screen)"; ctext = ""; a_ = api(sa, "POST", f"/api/privacy/requests/{rid2}/approve"); print("approve by API", a_)
        fin = wait_done(rid2, sa); after = PROF(T)
        tomb = sql("select fk_club_id c, erased_by b, left(reason,40) r, erased_at_utc t from member_erasure_tombstone order by erased_at_utc desc limit 1")
        lg = api(sa, "POST", "/api/auth/login", {"email": before["e"], "password": "x"})
        again = api(sa, "POST", f"/api/privacy/members/{T}/erase", {"reason": "QA_TEST_ again", "confirm": after["n"]})
        add(sa, "Second approval erases the member: profile anonymised, tombstone written", "functional", f"District Admin asks again; a second admin (Super Admin) approves through the {how}; wait for the job; read the profile; ask to erase once more", "Request completed; name, email, mobile and Rotary ID no longer hold the person's data; a tombstone row is written; erasing again is refused",
            fin["s"] == "completed" and after["n"] != before["n"] and "qa+deep" not in after["e"] and after["mob"] != before["mob"] and bool(tomb) and again[0] == 400,
            f"confirm text {ctext!r}; calls {writes(sa, ok_only=False)}; request {fin}; before {before}; after {after}; tombstone {tomb}; erase again {again[0]} {again[1][:60]}", "Critical", route="/district-admin-dashboard/privacy")
        rec.add(sa, "Phone width (390): District Admin > Privacy", "responsive", "The page at 390 px", "No sideways scroll of the page", ov <= 4, f"sideways overflow px {ov}", "Low", route="/district-admin-dashboard/privacy", n=20)
        sa.close()
        ca = session(pw, "club_admin"); p = ca.page; PG = "/club-admin-dashboard/privacy"; before = PROF(C)
        ca.go(PG); p.wait_for_timeout(3500); sb = p.get_by_label(re.compile("Search", re.I)).first; sb.fill("QA TEST deep"); p.wait_for_timeout(2500)
        row = p.locator("main tbody tr", has_text=before["n"]).first; n_rows = p.locator("main tbody tr").count()
        row.get_by_role("button", name=re.compile("Erase", re.I)).click(); p.wait_for_timeout(2500)
        d = p.locator('[role=dialog]').locator("visible=true").last; dt = d.inner_text().replace(chr(10), " | ")
        sub = d.locator("button[type=submit]"); dis0 = sub.is_disabled()
        p.fill("#erase-reason", "R" * 700); kept = len(p.input_value("#erase-reason")); p.fill("#erase-reason", "QA_TEST_ deep erase by club admin"); p.fill("#erase-confirm", "wrong name"); dis1 = sub.is_disabled()
        ctc = J(api(ca, "GET", f"/api/privacy/members/{C}/erase-preview")[1]); p.fill("#erase-confirm", ctc.get("confirmText", "")); dis2 = sub.is_disabled()
        ca.shot("privacy", "DEEP-MEM-PRV-21")
        ca.mark(); sub.click(); p.wait_for_timeout(4000); notice = [l for l in p.locator("main").inner_text().splitlines() if re.search("eras|approv", l, re.I)][:3]
        rq = PR(f"fk_member_id={C} and request_type='erase'")
        for r_ in rq:
            R.created("privacy_requests", r_["id"], f"erase of QA member {C}", "m_privacy.py", "kept as the audit record")
        fin = wait_done(rq[-1]["id"], ca) if rq else {}; after = PROF(C)
        ca.go(PG); p.wait_for_timeout(3000); still = before["n"] in p.locator("main").inner_text()
        rec.add(ca, "Club admin erases a former member from the club's Privacy page (typed confirmation)", "functional", f"ROW Test Club admin > Privacy (by address): search; Erase on the former QA member {C}; the button stays off with no reason and with a wrong typed name; 700-character reason; type the name; confirm",
                "Dialog lists what is removed; submit only with a reason and the exact name; reason limited to 500; the member is erased at once (a club admin with no district role needs no second approval) and leaves the list",
                dis0 and dis1 and not dis2 and kept <= 500 and fin.get("s") == "completed" and after["n"] != before["n"] and "qa+deep" not in after["e"] and not still,
                f"rows after search {n_rows}; dialog: {dt[:300]}; needsApproval {ctc.get('needsApproval')}; submit disabled empty/wrong/right {dis0}/{dis1}/{dis2}; reason kept {kept}; calls {writes(ca, ok_only=False)}; notice {notice}; request {fin}; before {before}; after {after}; still listed {still}", "Critical", route=PG, n=21)
        m_ = session(pw, "club_admin", mobile=True); m_.go(PG); m_.page.wait_for_timeout(3000); ov = m_.page.evaluate("document.documentElement.scrollWidth - window.innerWidth"); m_.close()
        rec.add(ca, "Phone width (390): club Privacy page", "responsive", "The page at 390 px", "No sideways scroll of the page", ov <= 4, f"sideways overflow px {ov}", "Low", route=PG, n=22)
        ca.close(); print("TALLY", rec.tally)
