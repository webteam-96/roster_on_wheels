"""Mass email part 3: resend to non-openers (QA member only), delete a draft, access by other logins, email log screen, phone width, signature reset, district compose.
usage: python mass_email3.py <sentId> <draftId to delete>"""
import re, json, sys
from common import *
CLUB, QA_MEM, SID, DRAFT = 31753, 2219, int(sys.argv[1]), int(sys.argv[2])
C = "/club-admin-dashboard/communication/mass-email/compose"
V = "/club-admin-dashboard/communication/mass-email"
LIST = "/club-admin-dashboard/communication?tab=massemail"
LOG = "/club-admin-dashboard/email-log"
drop("MAS", 25, 99)
rec = Rec("MAS", "mass-emails", "club_admin", "Signed in as the ROW Test Club admin. ", start=24)
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    rec.add(None, "Mass email appears in the Email log", "functional", LOG, "Send a mass email to the QA member; SQL on email_log (no row with the subject; no mass email type among the log's types)", "The sent mass email is listed in the club's Email log", False,
            "email_log has no row for the mass email sent at 20:18 UTC (types present: Sync Report, Other, Reminder, Password Reset, Welcome, Club Website, OTP, Attachment). The send is only visible on the mass email's own screen.", "Medium")
    # resend to non-openers
    s.go(f"{V}/{SID}"); p.wait_for_timeout(2500)
    only = rows(f"select distinct fk_member_id m from club_mass_email_recipients where fk_mass_email_id={SID} and isdeleted=0")
    if [o["m"] for o in only] == [str(QA_MEM)]:
        n0 = rows(f"select count(*) n from club_mass_emails where fk_club_id={CLUB}")[0]["n"]
        p.get_by_label(re.compile("New subject")).fill(f"QA_TEST_ deep resend {STAMP}")
        s.mark(); p.get_by_role("button", name=re.compile("^Resend to 1")).click(); p.wait_for_timeout(1200)
        c = p.get_by_role("button", name=re.compile("^(Resend|Confirm|Yes|Send)", re.I)).last
        if c.count() and c.is_visible(): c.click()
        p.wait_for_timeout(8000); msg = okbox(p)
        nw = rows(f"select pk_mass_email_id id, left(Subject,50) s, Status, TotalRecipients tr, SentCount sc from club_mass_emails where fk_club_id={CLUB} and Subject like 'QA_TEST_ deep resend%'")
        rr = rows(f"select fk_member_id m, Email, Status from club_mass_email_recipients where fk_mass_email_id in (select pk_mass_email_id from club_mass_emails where Subject like 'QA_TEST_ deep resend {STAMP}%') and isdeleted=0")
        rec.add(s, "Resend to members who did not open", "functional", V + "/[emailId]", "On the sent email: type a new subject; 'Resend to 1'", "A new email with the new subject goes only to the non-opener (the QA member)", bool(nw) and all(r["m"] == str(QA_MEM) for r in rr) and len(rr) == 1, f"new email rows: {nw}; recipients: {rr}; message: {msg}; calls: {writes(s)}", "High")
        for r in nw: R.created("club_mass_emails", r["id"], r["s"], "mass_email3.py resend", "sent emails have no delete on screen; left in place")
    # sent email: row actions
    s.go(LIST); p.wait_for_timeout(2500)
    row = p.locator("main tr").filter(has_text=f"QA_TEST_ deep massemail").filter(has_text="Sent").first
    try:
        row.get_by_role("button", name="Row actions").click(); p.wait_for_timeout(600)
        acts = p.locator("[role=menu] [role=menuitem], [role=dialog] button").all_inner_texts()
        p.keyboard.press("Escape")
    except Exception as ex:
        acts = ["could not open: " + str(ex)[:100]]
    rec.add(s, "Row actions on a sent email", "functional", LIST, "Mass Email tab; Row actions on the sent QA email", "View (and no Edit / Delete: a sent email is a record)", any("View" in a for a in acts) and not any(a.strip() == "Delete" for a in acts), f"actions: {acts}")
    # status filter
    try:
        pick(p, "All statuses", "Draft"); p.wait_for_timeout(1500); t = p.inner_text("main")
        rec.add(s, "Status filter", "functional", LIST, "Mass Email tab; Status = Draft", "Only drafts listed", "Draft" in t and "\tSent\t" not in t and "\tFailed\t" not in t, "rows: " + " / ".join(l for l in t.splitlines() if "\t" in l)[:300])
    except Exception as ex:
        rec.add(s, "Status filter", "functional", LIST, "Status = Draft", "Only drafts listed", False, str(ex)[:200], "Medium")
    # delete draft: cancel then confirm
    try:
        row = p.locator("main tr").filter(has_text="QA_TEST_ deep massemail").filter(has_text="Draft").first
        row.get_by_role("button", name="Row actions").click(); p.wait_for_timeout(600)
        p.locator("[role=menu], [role=dialog]").get_by_text("Delete", exact=True).click(); p.wait_for_timeout(700)
        p.get_by_role("button", name="Cancel").last.click(); p.wait_for_timeout(600)
        still = rows(f"select isdeleted from club_mass_emails where pk_mass_email_id={DRAFT}")[0]["isdeleted"]
        row.get_by_role("button", name="Row actions").click(); p.wait_for_timeout(600)
        p.locator("[role=menu], [role=dialog]").get_by_text("Delete", exact=True).click(); p.wait_for_timeout(700)
        s.mark(); p.get_by_role("button", name="Delete", exact=True).last.click(); p.wait_for_timeout(3000); msg = okbox(p)
        gone = rows(f"select isdeleted from club_mass_emails where pk_mass_email_id={DRAFT}")
        rec.add(s, "Delete a draft (cancel, then confirm)", "functional", LIST, "Row actions > Delete > Cancel; again > Delete", "Cancel keeps it; confirm removes it from the list (soft delete)", still == "0" and ((not gone) or gone[0]["isdeleted"] == "1") and p.locator("main tr").filter(has_text="Draft").filter(has_text="QA_TEST_ deep massemail").count() == 0,
                f"after cancel isdeleted={still}; after confirm db: {gone or 'row gone'}; message: {msg}; calls: {writes(s)}", "High")
    except Exception as ex:
        rec.add(s, "Delete a draft", "functional", LIST, "Row actions > Delete", "Deleted", False, "stopped: " + str(ex)[:250], "High")
    # email log screen
    s.go(LOG); p.wait_for_timeout(2500)
    try:
        p.get_by_label("Recipient email").fill("qa+member+1"); p.get_by_role("button", name="Search").click(); p.wait_for_timeout(2500)
        lines = [l for l in p.inner_text("main").splitlines() if "@" in l]
        okf = bool(lines) and all("qa+member+1" in l for l in lines)
        rec.add(s, "Email log: filter by recipient", "functional", LOG, "Reports > Email log; Recipient email contains qa+member+1; Search", "Only rows to that address", okf, f"{len(lines)} rows; others: {[l[:60] for l in lines if 'qa+member+1' not in l][:3]}", "Medium")
        pick(p, "^All$", "Failed"); p.get_by_role("button", name="Search").click(); p.wait_for_timeout(2500)
        lines2 = [l for l in p.inner_text("main").splitlines() if "@" in l]
        rec.add(s, "Email log: status filter", "functional", LOG, "Status = Failed with the recipient filter", "Only failed rows (or the empty state)", all("Failed" in l for l in lines2), f"{len(lines2)} rows; statuses ok: {all('Failed' in l for l in lines2)}")
        p.get_by_role("button", name="Reset").click(); p.wait_for_timeout(2000)
        with p.expect_download(timeout=30000) as dl: p.get_by_role("button", name="Export to Excel").click()
        f = dl.value.path(); import openpyxl
        ws = openpyxl.load_workbook(f).active; hdr = [c.value for c in ws[1]]
        emails = {str(r[i]) for r in ws.iter_rows(min_row=2, values_only=True) for i in range(len(r)) if r[i] and "@" in str(r[i])}
        dbn = rows(f"select count(*) n from email_log where fk_club_id={CLUB}")[0]["n"]
        rec.add(s, "Email log: Export to Excel", "functional", LOG, "Reset; Export to Excel; open the file", "File downloads with a header row and the club's log rows", ws.max_row > 1, f"{dl.value.suggested_filename}: {ws.max_row - 1} rows, header {hdr}; db rows for the club: {dbn}", "Medium")
    except Exception as ex:
        rec.add(s, "Email log filters / export", "functional", LOG, "Filter and export", "Work", False, "stopped: " + str(ex)[:300], "Medium")
    # signature reset
    try:
        s.go(C); p.wait_for_timeout(2000)
        p.get_by_role("button", name=re.compile("signature", re.I)).filter(has_not_text="Add my").first.click(); p.wait_for_timeout(600)
        ed = p.locator('section[aria-label="Signature"] .ql-editor'); ed.click(); p.keyboard.press("Control+A"); p.keyboard.press("Delete")
        s.mark(); p.get_by_role("button", name="Save signature").click(); p.wait_for_timeout(2000); msg = okbox(p)
        sg = rows("select SignatureHtml h from mass_email_signatures where fk_member_id=2059")
        rec.add(s, "Edit and clear the signature", "functional", C, "Edit my signature; delete the text; Save signature", "Signature cleared; 'Add my signature' is off again", (not sg) or "QA_TEST_" not in sg[0]["h"], f"db: {sg or 'row gone'}; calls: {writes(s)} {msg}; notes on screen: {alerts(p)[:150]}", "Medium")
    except Exception as ex:
        rec.add(s, "Edit and clear the signature", "functional", C, "Edit my signature", "Cleared", False, "stopped: " + str(ex)[:250], "Medium")
    s.close()
    # access: other club's admin, AG of another club, member
    out = []
    for who in ("QA_CA2", "QA_AG1", "QA_MEM2"):
        for m, path, body in (("GET", f"/api/clubs/{CLUB}/mass-emails", None), ("GET", f"/api/clubs/{CLUB}/mass-emails/{SID}", None), ("GET", f"/api/clubs/{CLUB}/mass-emails/{SID}/recipients", None),
                              ("POST", f"/api/clubs/{CLUB}/mass-emails", {"recipientType": 3, "memberIds": [QA_MEM], "fromName": "QA_TEST_ x", "subject": "QA_TEST_ deep authz", "emailBody": "<p>x</p>", "saveAsDraft": True}),
                              ("PUT", f"/api/clubs/{CLUB}/mass-emails/{SID}", {"recipientType": 3, "memberIds": [QA_MEM], "fromName": "QA_TEST_ x", "subject": "QA_TEST_ deep authz", "emailBody": "<p>x</p>", "saveAsDraft": True}),
                              ("POST", f"/api/clubs/{CLUB}/mass-emails/{SID}/send", None), ("POST", f"/api/clubs/{CLUB}/mass-emails/{SID}/resend-non-openers", {}), ("DELETE", f"/api/clubs/{CLUB}/mass-emails/{SID}", None),
                              ("GET", f"/api/clubs/{CLUB}/mass-email-templates", None), ("POST", f"/api/clubs/{CLUB}/mass-email-templates", {"name": "QA_TEST_ deep authz", "subject": "x", "bodyHtml": "<p>x</p>"}),
                              ("GET", f"/api/clubs/{CLUB}/mass-emails/{SID}/attachments", None), ("GET", f"/api/email-log/club/{CLUB}", None), ("GET", f"/api/clubs/{CLUB}/comms/usage", None)):
            try:
                st = A.call(m, path, role=who, body=body)[0]
            except Exception as ex:
                st = "login:" + str(ex)[:40]
            out.append((who, m, path.replace(f"/api/clubs/{CLUB}", ""), st))
    bad = [o for o in out if o[3] not in (401, 403, 404)]
    rec.add(None, "Other logins cannot read or write this club's mass emails", "authz", "/api/clubs/31753/mass-emails*", "As the admin of another club (QA_CA2), an AG of another club (QA_AG1) and a member of another club (QA_MEM2): list, view, recipients, create, edit, send, resend, delete, templates, attachments, email log, usage", "Every call refused (401/403/404)", not bad,
            ("all refused: " + str(sorted({str(o[3]) for o in out}))) if not bad else "ALLOWED: " + str(bad)[:700], "Critical")
    lf = rows("select pk_mass_email_id id, Status from club_mass_emails where Subject like 'QA_TEST_ deep authz%'"); print("AUTHZ leftovers", lf)
    # phone
    s = Session(pw, "club_admin", mobile=True); p = s.page
    for path, name in ((C, "Compose"), (LIST, "Mass Email tab"), (f"{V}/{SID}", "Sent email view"), (LOG, "Email log")):
        s.go(path); p.wait_for_timeout(2500)
        over = p.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        rec.add(s, f"{name} at phone width", "responsive", path, "Open at 390 px wide", "No sideways scroll of the page; main buttons reachable", over <= 4, f"page is {over}px wider than the screen", "Low")
    s.close()
