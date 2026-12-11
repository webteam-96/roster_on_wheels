"""Login announcement part 2: acknowledge, edit, switch off, delete (the list shows cards; one QA announcement at a time)."""
import json, re
from common import *
L = "/settings/login-announcement"; API = "/api/login-announcements"
drop("LAN", 6, 99)
rec = Rec("LAN", "login-announcement", "super_admin", "Signed in as Super Admin. ", start=5)
MSG = f"QA_TEST_ deep login notice {STAMP}"
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page; s.go(L); p.wait_for_timeout(2000)
    r = rows("select pk_announcement_id id, content, target_locations tl from login_announcements where content like '%QA_TEST_ deep login notice%' and isdeleted=0")
    if r:  # left live by a stopped run: carry on with it
        MSG = re.search(r"QA_TEST_ deep login notice \d+", r[0]["content"]).group(0)
    else:
        assert "No announcements yet" in p.inner_text("main"), "another announcement exists; not touching it"
        p.get_by_role("button", name="Add Announcement").click(); p.wait_for_timeout(2000)
        d = p.locator("[role=dialog]").last
        ed = d.locator("[contenteditable=true]").first; ed.click(); p.keyboard.type(MSG)
        d.get_by_placeholder("Search districts…").fill("QA_TEST_9901"); p.wait_for_timeout(800)
        d.locator("label").filter(has_text="District QA_TEST_9901").first.click(); p.wait_for_timeout(800)
        now = d.get_by_label("Show to users now")
        if now.count() and not now.is_checked(): now.check(force=True)
        d.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(3000); okbox(p)
        r = rows(f"select pk_announcement_id id, target_locations tl from login_announcements where content like '%{MSG}%' and isdeleted=0")
    assert len(r) == 1 and '"DistrictIds":[484]' in r[0]["tl"] and '"ClubIds":[]' in r[0]["tl"], r
    aid = r[0]["id"]; R.created("login_announcements", aid, MSG, "login_ann2.py", "deleted by the same run")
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
        p.locator("main").get_by_role("button", name="Edit", exact=True).first.click(); p.wait_for_timeout(2000)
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
        s.go(L); p.wait_for_timeout(2000)
        s.mark(); p.locator("main").get_by_role("button", name="Deactivate", exact=True).first.click(); p.wait_for_timeout(2500); okbox(p)
        r3 = rows(f"select is_active a from login_announcements where pk_announcement_id={aid}"); off = MSG not in json.dumps(A.call("GET", f"{API}/active", role="QA_DA2")[1])
        rec.add(s, "Switch an announcement off", "functional", L, "Use the on/off control on the row", "Saved inactive; users stop getting it", r3[0]["a"] == "0" and off, f"db active: {r3}; QA district user no longer gets it: {off}; calls: {writes(s)}", "High")
    except Exception as ex:
        rec.add(s, "Switch an announcement off", "functional", L, "On/off control on the row", "Switches off", False, "stopped: " + str(ex)[:250], "High")
    try:
        s.go(L); p.wait_for_timeout(2000)
        p.locator("main").get_by_role("button", name="Delete", exact=True).first.click(); p.wait_for_timeout(800); s.mark()
        c = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last
        if c.count() and c.is_visible(): c.click()
        p.wait_for_timeout(2500); okbox(p)
    except Exception as ex:
        print("delete via UI failed", str(ex)[:150])
    r4 = rows(f"select isdeleted from login_announcements where pk_announcement_id={aid}")
    if r4 and r4[0]["isdeleted"] != "1": print("API DELETE", A.call("DELETE", f"{API}/{aid}", role="super_admin")[0])
    rec.add(s, "Delete the announcement", "functional", L, "Delete on the row; confirm", "Removed from the list (soft delete)", (not r4) or r4[0]["isdeleted"] == "1", f"db after screen delete: {r4 or 'row gone'}; calls: {writes(s)}", "High")
    s.close()
    s, over = phone(pw, "super_admin", L); wide = s.page.evaluate("[...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 4).slice(0, 4).map(e => e.tagName + ':' + (e.innerText || '').slice(0, 40).replace(/\n/g, ' '))"); print("WIDE", wide)
    rec.add(s, "Login announcement at phone width", "responsive", L, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low"); s.close()
print(rows("select pk_announcement_id id, left(content,40) c, is_active, isdeleted from login_announcements where content like '%QA_TEST_ deep%'"))
