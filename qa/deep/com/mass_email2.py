"""Mass email part 2 (run after mass_email.py): templates use/update/delete, send to the QA member only, tracking screen, resend to non-openers, email log, delete, access, phone, signature reset.
usage: python mass_email2.py <draftId to send> """
import re, json, sys
from common import *
CLUB, QA_MEM, DID = 31753, 2219, int(sys.argv[1])
C = "/club-admin-dashboard/communication/mass-email/compose"
V = "/club-admin-dashboard/communication/mass-email"
LIST = "/club-admin-dashboard/communication?tab=massemail"
drop("MAS", 5, 6); drop("MAS", 17, 24)
rec = Rec("MAS", "mass-emails", "club_admin", "Signed in as the ROW Test Club admin. ", start=16)
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    # templates
    tp = rows(f"select pk_template_id id, Name, Subject from mass_email_templates where fk_club_id={CLUB} and Name like 'QA_TEST_ deep tpl%' and isdeleted=0 order by 1")
    rec.add(None, "Save subject and body as a template (double click)", "functional", C, "Type a subject and body, name the template, double-click 'Save subject and body as template' (done in part 1, two runs)", "One row per run, with the subject typed", len(tp) == 2 and all(t["Subject"].startswith("QA_TEST_ deep massemail") for t in tp), f"db: {tp}", "High")
    s.go(C); p.wait_for_timeout(1500)
    for i, t in enumerate(tp):
        try:
            p.get_by_role("button", name=re.compile("^(Template|Pick a template)")).first.click(); p.get_by_role("option", name=t["Name"] + " (saved)").click(); p.wait_for_timeout(500)
            if i == 0:
                p.get_by_role("button", name="Use template").click(); p.wait_for_timeout(1000)
                got = p.get_by_placeholder("Email subject").input_value(); body = p.locator(".ql-editor").first.inner_text()
                rec.add(s, "Use a saved template", "functional", C, "Pick the QA template; Use template", "Subject and body are filled from the template", got == t["Subject"] and "template body" in body, f"subject now '{got}', body '{body[:60]}'", "High")
                p.get_by_placeholder("Email subject").fill(t["Subject"] + " v2"); s.mark()
                p.get_by_role("button", name="Update with current text").click(); p.wait_for_timeout(2000); m = okbox(p)
                r2 = rows(f"select Subject from mass_email_templates where pk_template_id={t['id']}")
                rec.add(s, "Update a template with the current text", "functional", C, "Change the subject; 'Update with current text'", "Template row holds the new subject", bool(r2) and r2[0]["Subject"] == t["Subject"] + " v2", f"db: {r2}; calls: {writes(s)} {m}", "High")
                p.get_by_role("button", name=re.compile("^(Template|.*saved.*)")).first.click(); p.get_by_role("option", name=t["Name"] + " (saved)").click(); p.wait_for_timeout(500)
            s.mark(); p.get_by_role("button", name="Delete", exact=True).click(); p.wait_for_timeout(800)
            c = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last
            if c.count() and c.is_visible(): c.click()
            p.wait_for_timeout(2000); okbox(p)
            r3 = rows(f"select isdeleted from mass_email_templates where pk_template_id={t['id']}")
            if i == 0:
                rec.add(s, "Delete own template", "functional", C, "Template picked; Delete", "Template removed (soft delete) and gone from the picker", (not r3) or r3[0]["isdeleted"] == "1", f"db: {r3 or 'row gone'}; calls: {writes(s)}", "Medium")
        except Exception as ex:
            rec.add(s, "Template use / update / delete", "functional", C, "Templates section of compose", "Works", False, "stopped: " + str(ex)[:300], "High")
    # send: only when the saved recipient list is exactly the QA member
    det = A.call("GET", f"/api/clubs/{CLUB}/mass-emails/{DID}", role="club_admin")[1]
    ids = [r["memberId"] for r in det.get("recipients", [])]
    left0 = None
    if ids != [QA_MEM] or det.get("recipientType") != 3:
        rec.add(None, "Send", "functional", C, "Send the draft", "Sent", False, "", blocked=f"recipient list is {ids}, not only the QA member; not sent")
    else:
        s.go(f"{C}?editId={DID}"); p.wait_for_timeout(2500)
        m = re.search(r"(\d+) of this month's (\d+) emails are left", p.inner_text("main")); left0 = int(m.group(1)) if m else None
        b = p.get_by_role("button", name=re.compile("^Send to")); lab = b.last.inner_text()
        assert "1 member" in lab, lab
        s.mark(); b.last.click(); p.wait_for_timeout(1200)
        c = p.get_by_role("button", name=re.compile("^(Send|Confirm|Yes)", re.I)).last
        if c.count() and c.is_visible() and "Send to" not in c.inner_text(): c.click()
        p.wait_for_timeout(6000); msg = okbox(p)
        st = {}
        for _ in range(12):
            st = rows(f"select Status, TotalRecipients tr, SentCount sc, FailedCount fc from club_mass_emails where pk_mass_email_id={DID}")[0]
            if st["Status"] in ("Sent", "Failed"): break
            p.wait_for_timeout(5000)
        rc = rows(f"select fk_member_id m, Email, Status, DeliveryStatus ds, MessageId is not null mid, ErrorMessage em from club_mass_email_recipients where fk_mass_email_id={DID} and isdeleted=0")
        rec.add(s, "Send to one selected member (the QA member)", "functional", C + "?editId=", f"Open the draft; button reads '{lab}'; click it", "Status Sent, 1 recipient = QA_TEST_ Member One, sent count 1", st.get("Status") == "Sent" and len(rc) == 1 and rc[0]["m"] == str(QA_MEM) and st["sc"] == "1", f"email row: {st}; recipients: {rc}; message: {msg}; calls: {writes(s)}", "High")
        lg = rows(f"select recipient_email, left(subject,60) subject, email_type, status, sent_at from email_log where fk_club_id={CLUB} and subject like 'QA_TEST_ deep massemail%' order by pk_id desc limit 5")
        body = rows(f"select body_html like '%&lt;img src=x%' esc, body_html like '%<img src=x%' raw, body_html like '%{{{{first_name}}}}%' unmerged, body_html like '%QA_TEST_ deep signature%' sig from email_log where fk_club_id={CLUB} and subject like 'QA_TEST_ deep massemail%' order by pk_id desc limit 1")
        rec.add(None, "Sent email is in the email log, merge fields filled, script text escaped", "functional", "/club-admin-dashboard/email-log", "SQL on email_log for the sent subject", "One log row to the QA address only; {{first_name}} replaced; script tag escaped", len(lg) == 1 and lg[0]["recipient_email"].startswith("qa+member+1") and body and body[0]["unmerged"] == "0" and body[0]["raw"] == "0", f"log: {lg}; body flags: {body}", "High")
        # credits
        s.go(C); p.wait_for_timeout(2000)
        m = re.search(r"(\d+) of this month's (\d+) emails are left", p.inner_text("main")); left1 = int(m.group(1)) if m else None
        rec.add(s, "Allowance goes down after a send", "functional", C, "Reopen compose after sending 1 email", f"Allowance is one less than before ({left0})", left0 is not None and left1 == left0 - 1, f"before {left0}, after {left1}", "Medium")
        # detail / tracking
        s.go(f"{V}/{DID}"); p.wait_for_timeout(2500); t = p.inner_text("main")
        print("DETAILTEXT", " / ".join(l.strip() for l in t.splitlines() if l.strip())[:1500], flush=True)
        print("DETAILBTN", [b.inner_text()[:40] for b in p.locator("main button").all()], flush=True)
        rec.add(s, "View a sent email: delivery, opens and clicks", "functional", V + "/[emailId]", "Open the sent email", "Shows from / reply / recipients / body, delivery rate, opened and clicked counts, recipient table with the QA member", "QA_TEST_ Member One" in t and re.search("open", t, re.I) and re.search("click", t, re.I) and p.locator("main img[src=x]").count() == 0, f"has recipient: {'QA_TEST_ Member One' in t}; opens shown: {bool(re.search('open', t, re.I))}; clicks shown: {bool(re.search('click', t, re.I))}; script img injected: {p.locator('main img[src=x]').count()}", "High")
        non = A.call("GET", f"/api/clubs/{CLUB}/mass-emails/{DID}/non-openers", role="club_admin")
        print("NONOPEN", non[0], str(non[1])[:400], flush=True)
    s.close()
