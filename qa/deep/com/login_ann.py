"""Login announcement (Super Admin). The test announcement is aimed ONLY at District QA_TEST_9901 (id 484), whose only users are the QA second-tenant accounts."""
import json, re
from common import *
L = "/settings/login-announcement"; API = "/api/login-announcements"
rec = Rec("LAN", "login-announcement", "super_admin", "Signed in as Super Admin. ")
MSG = f"QA_TEST_ deep login notice {STAMP}"
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; s.go(L); p.wait_for_timeout(2000)
    p.get_by_role("button", name="Add Announcement").click(); p.wait_for_timeout(2000)
    d = p.locator("[role=dialog]").last
    s.mark(); d.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(1500)
    w = [a for a in writes(s, "login-announcements") if ok2(a)]
    rec.add(s, "Empty message refused", "validation", L, "Settings > Login announcement > Add Announcement; Save with no message", "Not saved; message required", not w, f"{'SAVED ' + str(w) if w else 'refused'}; note: {alerts(p)[:200] or okbox(p)}", "High")
    if w: print("EMPTY SAVED", rows("select pk_announcement_id id, content, is_active from login_announcements where isdeleted=0 order by 1 desc limit 2"))
    okbox(p)
    ed = d.locator("[contenteditable=true]").first; ed.click(); p.keyboard.type(f"{MSG} {XSS}")
    d.get_by_placeholder("Search districts…").fill("QA_TEST_9901"); p.wait_for_timeout(800)
    d.locator("label").filter(has_text="District QA_TEST_9901").first.click(); p.wait_for_timeout(800)
    now = d.get_by_label("Show to users now")
    state = now.is_checked() if now.count() else None
    if now.count() and not state: now.check(force=True)
    shot = s.shot("login-announcement", "DEEP-COM-LAN-form")
    s.mark(); d.get_by_role("button", name="Save", exact=True).dblclick(); p.wait_for_timeout(3000); m = okbox(p)
    r = rows(f"select pk_announcement_id id, replace(content,'\\n',' ') content, is_active a, target_roles tr, target_filters tf, target_locations tl, isdeleted from login_announcements where content like '%{MSG}%'")
    print("ROWS", r, flush=True)
    good = len(r) == 1 and "484" in (r[0]["tl"] or "") and r[0]["a"] == "1" and "<img src=x" not in r[0]["content"]
    rec.add(s, "Create an announcement for one district, shown now (double click on Save)", "functional", L, "Type a message with a script tag; pick District QA_TEST_9901 only; 'Show to users now' on; double-click Save", "One row: message as text, active, location = district 484 only", good, f"db: {r}; message: {m}; calls: {writes(s)}", "High" if len(r) != 1 else "Critical" if r and "484" not in (r[0]["tl"] or "") else "Medium", MSG)
    for x in r: R.created("login_announcements", x["id"], MSG, "login_ann.py", "deleted by the same run")
    if not r or "484" not in (r[0]["tl"] or ""):
        # never leave an untargeted announcement live
        for x in r: print("SAFETY DELETE", A.call("DELETE", f"{API}/{x['id']}", role="super_admin")[0])
        raise SystemExit("announcement was not limited to the QA district; removed")
    aid = r[0]["id"]
    t = p.inner_text("main"); print("LIST", " / ".join(l.strip() for l in t.splitlines() if l.strip())[-500:]); print("LISTBTN", [(b.get_attribute("aria-label") or b.inner_text())[:40] for b in p.locator("main button").all()][-12:], flush=True)
    rec.add(s, "Announcement listed with its audience", "functional", L, "Back on the list", "Listed as active, By location count goes up; script text inert", MSG in t and p.locator("main img[src=x]").count() == 0, " / ".join(l.strip() for l in t.splitlines() if l.strip())[60:420], "High")
    # who gets it
    act = {w_: A.call("GET", "/api/mobile/login-announcement/active" if w_.startswith("QA_MEM") else f"{API}/active", role=w_) for w_ in ("QA_DA2", "QA_CA2", "QA_MEM2", "club_admin", "district_admin", "QA_AG1", "QA_MEM1")}
    has = {k: MSG in json.dumps(v[1]) for k, v in act.items()}
    rec.add(None, "Only the chosen district's users get the announcement", "functional", f"{API}/active", "Ask for the active announcement as users of district QA_TEST_9901 (DA, club admin, member) and as users of district 5656 (club admin, district admin, AG, member)", "The three QA-district users get it; the four 5656 users do not", has == {"QA_DA2": True, "QA_CA2": True, "QA_MEM2": True, "club_admin": False, "district_admin": False, "QA_AG1": False, "QA_MEM1": False}, f"got it: {has}; statuses: { {k: v[0] for k, v in act.items()} }", "Critical" if any(has[k] for k in ("club_admin", "district_admin", "QA_AG1", "QA_MEM1")) else "High")
    s2 = Session(pw, "QA_CA2"); q = s2.page; q.wait_for_timeout(3000)
    seen = MSG in q.inner_text("body"); inj = q.locator("img[src=x]").count()
    rec.add(s2, "Popup after sign-in", "functional", "/login", "Sign in as QA_TEST_ Club Admin Two (district QA_TEST_9901)", "The announcement pops up after sign-in with the message as text", seen and inj == 0, f"popup shows the message: {seen}; injected img: {inj}", "High")
    try:
        s2.mark(); q.get_by_role("button", name=re.compile("^(OK|Got it|Close|Acknowledge|I understand|Dismiss)", re.I)).last.click(); q.wait_for_timeout(2000)
        rd = rows(f"select * from login_announcement_reads where fk_announcement_id={aid}") or rows(f"select count(*) n from login_announcement_reads")
        s2.go("/club-admin-dashboard/dashboard"); q.wait_for_timeout(2500)
        rec.add(s2, "Acknowledge: it does not come back", "functional", "/login", "Close the popup; open the dashboard again", "A read is saved; the popup does not show again", MSG not in q.inner_text("body") and bool(rd), f"shown again: {MSG in q.inner_text('body')}; reads: {str(rd)[:200]}; calls: {s2.calls()}", "Medium")
    except Exception as ex:
        rec.add(s2, "Acknowledge the popup", "functional", "/login", "Close the popup", "Closes and is remembered", False, "stopped: " + str(ex)[:200], "Medium")
    s2.close()
    # edit
    try:
        row = p.locator("main tr, main li, main article").filter(has_text=MSG).first
        row.get_by_role("button", name=re.compile("Edit", re.I)).first.click(); p.wait_for_timeout(2000)
        d = p.locator("[role=dialog]").last; ed = d.locator("[contenteditable=true]").first
        loaded = ed.inner_text()[:80]; ed.click(); p.keyboard.press("Control+End"); p.keyboard.type(" edited")
        s.mark(); d.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); m = okbox(p)
        r2 = rows(f"select replace(content,'\\n',' ') content, target_locations tl, is_active a from login_announcements where pk_announcement_id={aid}")
        again = MSG in json.dumps(A.call("GET", f"{API}/active", role="QA_CA2")[1])
        rec.add(s, "Edit: message changed, shown again to those who had read it", "functional", L, "Edit on the row; add ' edited' to the message; Save", "Form opens with the saved message and district; change saved; the reader gets it again", MSG in loaded and "edited" in r2[0]["content"] and "484" in r2[0]["tl"] and again, f"loaded '{loaded}'; db: {r2}; shown again to the reader: {again}; calls: {writes(s)}", "High")
    except Exception as ex:
        rec.add(s, "Edit an announcement", "functional", L, "Edit on the row", "Edit form opens and saves", False, "stopped: " + str(ex)[:250], "High")
        okbox(p); p.keyboard.press("Escape")
    # switch off
    try:
        s.go(L); p.wait_for_timeout(2000); row = p.locator("main tr, main li, main article").filter(has_text=MSG).first
        s.mark(); row.get_by_role("switch").or_(row.get_by_role("button", name=re.compile("Deactivate|Turn off|Disable|Active", re.I))).first.click(force=True); p.wait_for_timeout(2500); okbox(p)
        r3 = rows(f"select is_active a from login_announcements where pk_announcement_id={aid}"); off = MSG not in json.dumps(A.call("GET", f"{API}/active", role="QA_DA2")[1])
        rec.add(s, "Switch an announcement off", "functional", L, "Use the on/off control on the row", "Saved inactive; users stop getting it", r3[0]["a"] == "0" and off, f"db active: {r3}; QA district user no longer gets it: {off}; calls: {writes(s)}", "High")
    except Exception as ex:
        rec.add(s, "Switch an announcement off", "functional", L, "On/off control on the row", "Switches off", False, "stopped: " + str(ex)[:250], "High")
    a = [(w_, m_, A.call(m_, pth, role=w_, body=b)[0]) for w_ in ("district_admin", "club_admin", "QA_CA2") for m_, pth, b in (("GET", API, None), ("POST", API, {"content": "QA_TEST_ deep authz", "isActive": False}), ("PUT", f"{API}/{aid}", {"content": "QA_TEST_ deep authz", "isActive": False}), ("PUT", f"{API}/{aid}/toggle", None), ("DELETE", f"{API}/{aid}", None))]
    rec.add(None, "Only Super Admin manages login announcements", "authz", API, "As district admin, club admin and another club's admin: list, create, edit, toggle, delete", "All refused", all(x[2] in (401, 403) for x in a), str([x for x in a if x[2] not in (401, 403)] or "all refused"), "Critical")
    try:
        s.go(L); p.wait_for_timeout(2000); row = p.locator("main tr, main li, main article").filter(has_text=MSG).first
        row.get_by_role("button", name=re.compile("Delete", re.I)).first.click(); p.wait_for_timeout(800); s.mark()
        c = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last
        if c.count() and c.is_visible(): c.click()
        p.wait_for_timeout(2500); okbox(p)
    except Exception as ex:
        print("delete via UI failed", str(ex)[:150])
    r4 = rows(f"select isdeleted from login_announcements where pk_announcement_id={aid}")
    if r4 and r4[0]["isdeleted"] != "1": print("API DELETE", A.call("DELETE", f"{API}/{aid}", role="super_admin")[0])
    rec.add(s, "Delete the announcement", "functional", L, "Delete on the row; confirm", "Removed from the list (soft delete)", (not r4) or r4[0]["isdeleted"] == "1", f"db after screen delete: {r4 or 'row gone'}; calls: {writes(s)}", "High")
    s.close()
    s, over = phone(pw, "super_admin", L)
    rec.add(s, "Login announcement at phone width", "responsive", L, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low"); s.close()
print(rows("select pk_announcement_id id, left(content,40) c, is_active, isdeleted from login_announcements where content like '%QA_TEST_ deep%'"))
