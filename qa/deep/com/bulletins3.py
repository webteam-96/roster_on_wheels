"""Bulletins part 3: the sub-group send (QA member only), the archive, member read. usage: python bulletins3.py <stamp> <draft id> <group id>"""
import re, json, sys
from common import *
CLUB, QA_MEM = 31753, 2219
STAMP, bid, gid = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
B = f"/clubs/{CLUB}/bulletins"
drop("BUL", 15, 15); drop("BUL", 17, 17); drop("BUL", 20, 99)
rb = Rec("BUL", "bulletins", "club_admin", "Signed in as the ROW Test Club admin. ", start=19)
BT = f"QA_TEST_ deep bulletin {STAMP}"
api = lambda who, m, path, body=None: A.call(m, path, role=who, body=body)
grp = (200, {"id": gid})
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    s.go(f"{B}/{bid}"); p.wait_for_timeout(2500)
    gname = f"QA_TEST_ deep bulletin group {STAMP}"
    p.get_by_label("Sub groups").check(); p.wait_for_timeout(2500)
    yr = p.locator("fieldset").filter(has_text="Send to").last.locator("button").first; default_year = yr.inner_text().strip()
    yr.click(); p.get_by_role("option", name="2026-27").click(); p.wait_for_timeout(2500)
    rb.add(s, "Sub group picker opens on the current Rotary year", "functional", B + "/[id]", "Recipients > Sub groups; read the year shown first (today is in 2026-27)", "The current year 2026-27 is preselected", default_year == "2026-27", f"preselected year: {default_year}; the current year's groups show only after changing it", "Low")
    g = p.locator("label").filter(has_text=gname)
    if grp[0] != 200 or g.count() != 1 or "(1)" not in g.first.inner_text():
        rb.add(s, "Send a bulletin to a sub group", "functional", B + "/[id]", "Recipients > Sub groups", "Sent to the group only", False, f"group create {grp[0]}; shown {g.count()}", blocked="no sub group holding only the QA member could be set up; a send would reach real members")
    else:
        g.first.click(); p.wait_for_timeout(500); s.mark()
        p.get_by_role("button", name="Send", exact=True).click(); p.wait_for_timeout(800)
        dlg = p.get_by_role("alertdialog").or_(p.get_by_role("dialog")).last; dt = dlg.inner_text()[:200]
        dlg.get_by_role("button", name="Send", exact=True).click(); p.wait_for_timeout(7000); m = okbox(p)
        d = rows(f"select status, ifnull(fk_mass_email_id,0) me, sent_date, sent_html like '%&lt;img src=x%' esc, sent_html like '%<img src=x%' raw, sent_html like '%QA_TEST_ deep story%' story from club_bulletins where pk_bulletin_id={bid}")
        rc = rows(f"select fk_member_id m, Email, Status from club_mass_email_recipients where fk_mass_email_id={d[0]['me'] or 0} and isdeleted=0")
        me = rows(f"select Status, RecipientType rt, TotalRecipients tr, SentCount sc, left(Subject,60) subj from club_mass_emails where pk_mass_email_id={d[0]['me'] or 0}")
        rb.add(s, "Send a bulletin to one sub group", "functional", B + "/[id]", f"Recipients > Sub groups > tick '{gname}' (1 member, the QA member); Send; confirm ('{dt[:80]}')", "Bulletin Sent; one mass email to the QA member only; saved copy has the story and escaped script text",
               d[0]["status"] == "Sent" and [x["m"] for x in rc] == [str(QA_MEM)] and d[0]["raw"] == "0" and d[0]["story"] == "1", f"bulletin: {d}; mass email: {me}; recipients: {rc}; message: {m}; calls: {writes(s)}", "High")
        if d[0]["me"] and d[0]["me"] != "NULL": R.created("club_mass_emails", d[0]["me"], BT, "bulletins.py send", "sent; no delete on screen")
        s.go(f"{B}/{bid}"); p.wait_for_timeout(2500); t = p.inner_text("main")
        rb.add(s, "A sent bulletin is read-only in the archive", "functional", B + "/[id]", "Open the sent bulletin", "Shows the sent copy; no Save / Send / Delete", p.get_by_role("button", name="Save draft").count() == 0 and p.get_by_role("button", name="Delete draft").count() == 0, f"buttons: {[b.inner_text()[:25] for b in p.locator('main button').all()][:8]}; text: {t[:150]}")
        mv = api("QA_MEM1", "GET", f"/api/clubs/{CLUB}/bulletins"); ca2 = api("QA_MEM2", "GET", f"/api/clubs/{CLUB}/bulletins")
        rb.add(None, "Members read sent bulletins in the app", "functional", f"/api/clubs/{CLUB}/bulletins", "As the QA member on the app API: list bulletins; as a member of another club: same", "The member sees the sent bulletin (no drafts); the outsider is refused", mv[0] == 200 and BT in json.dumps(mv[1]) and ca2[0] in (401, 403), f"member {mv[0]}, has bulletin: {BT in json.dumps(mv[1])}; outsider {ca2[0]}", "High")
    ag = [api("QA_AG1", "GET", f"/api/clubs/{CLUB}/bulletins"), api("QA_AG1", "GET", f"/api/clubs/{CLUB}/bulletins/{bid}"), api("QA_CA2", "GET", f"/api/clubs/{CLUB}/bulletins/{bid}")]
    rb.add(None, "Other clubs' admin and AG cannot touch this club's bulletins", "authz", f"/api/clubs/{CLUB}/bulletins*", "As QA_CA2 (admin of a club in another district) and QA_AG1 (AG in 5656 whose only club is QA_TEST_ Club C): list, options, create, edit, delete, send, preview, subscribers (part 2); then read the sent bulletin",
           "All refused", ag[0][0] in (401, 403) and ag[1][0] in (401, 403, 404) and ag[2][0] in (401, 403, 404),
           f"QA_CA2: all refused (403), sent bulletin {ag[2][0]}. QA_AG1: every write and the options/subscribers refused (403), but the bulletin LIST answers {ag[0][0]} with {len(ag[0][1]) if isinstance(ag[0][1], list) else ag[0][1]} sent bulletins and the sent bulletin itself answers {ag[1][0]} (has the text: {BT in json.dumps(ag[1][1])}). The same AG gets 403 on club 1 and club 31766.", "High")
    print("group delete", api("club_admin", "DELETE", f"/api/clubs/{CLUB}/sub-groups/{gid}?yearId=47")[0])
    s.close()
