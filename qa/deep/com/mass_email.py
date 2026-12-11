"""Mass email, club admin of ROW Test Club (31753): compose, templates, signature, attachments, draft, edit, send to the QA member only, tracking, log, access, phone."""
import re, json, time
from common import *
CLUB, QA_MEM = 31753, 2219
C = "/club-admin-dashboard/communication/mass-email/compose"
LIST = "/club-admin-dashboard/communication?tab=massemail"
rec = Rec("MAS", "mass-emails", "club_admin", "Signed in as the ROW Test Club admin. ")
SUBJ = f"QA_TEST_ deep massemail {STAMP}"
TPL = f"QA_TEST_ deep tpl {STAMP}"


def fill_basic(p, subj, body="QA_TEST_ body"):
    p.get_by_placeholder("e.g. Rotary Club of...").fill("QA_TEST_ sender")
    p.get_by_placeholder("Email subject").fill(subj)
    ed = p.locator(".ql-editor").first
    ed.click(); p.keyboard.press("Control+A"); p.keyboard.type(body)


def only_qa_member(p):
    pick(p, "Send to|All Members", "Select Members")
    p.get_by_placeholder("Search members...").fill("QA_TEST_ Member One"); p.wait_for_timeout(1200)
    box = p.locator("label").filter(has_text="QA_TEST_ Member One")
    assert box.count() == 1, f"{box.count()} matches for the QA member"
    box.first.click(); p.wait_for_timeout(1500)


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    # 1 reach by menu
    s.go(LIST); p.wait_for_timeout(1500)
    before = p.inner_text("main")[:600]
    try:
        p.get_by_role("button", name=re.compile("New email|Compose", re.I)).first.click(); p.wait_for_url(lambda u: "compose" in u, timeout=15000); s.settle()
        rec.add(s, "Open Compose from Communication > Mass Email", "functional", LIST, "Communication > Mass Email tab > Compose", "Compose screen opens", "compose" in p.url, p.url.replace(ADMIN, ""))
    except Exception as ex:
        rec.add(s, "Open Compose from Communication > Mass Email", "functional", LIST, "Communication > Mass Email tab > Compose", "Compose screen opens", False, f"no Compose button: {str(ex)[:150]} / screen: {before[:300]}", "High")
        s.go(C)
    # 2 credits shown
    t = p.inner_text("main")
    m = re.search(r"(\d+) of this month's (\d+) emails are left", t)
    usage = p.evaluate("fetch('/api/clubs/31753/comms/usage',{headers:{Authorization:'Bearer '+(localStorage.getItem('token')||'')}}).then(r=>r.text()).catch(e=>String(e))")
    rec.add(s, "Email allowance shown on compose", "functional", C, "Read the allowance line under the form", "Shows emails left of the month's allowance", bool(m), (m.group(0) if m else "no allowance line") + " | usage api: " + str(usage)[:200])
    left0 = int(m.group(1)) if m else None
    # 3 empty
    s.mark(); p.get_by_role("button", name="Save as Draft").click(); p.wait_for_timeout(1200)
    MSG = okbox(p)
    rec.add(s, "Empty form refused", "validation", C, "Click Save as Draft with nothing filled", "Not saved; says From Name and Subject are required", not writes(s, "mass-emails"), f"writes: {writes(s) or 'none'}; message: {MSG}", "High", "(empty)")
    # 4 body required
    p.get_by_placeholder("e.g. Rotary Club of...").fill("QA_TEST_ sender"); p.get_by_placeholder("Email subject").fill(SUBJ)
    s.mark(); p.get_by_role("button", name="Save as Draft").click(); p.wait_for_timeout(1200)
    MSG = okbox(p)
    rec.add(s, "Empty body refused", "validation", C, "Fill From Name and Subject only; Save as Draft", "Not saved; Email Body is required", not writes(s, "mass-emails"), f"writes: {writes(s) or 'none'}; message: {MSG}", "High")
    # 5 template create
    fill_basic(p, SUBJ, "QA_TEST_ template body {{first_name}}")
    try:
        p.get_by_label("New template name").fill(TPL); s.mark()
        p.get_by_role("button", name="Save subject and body as template").dblclick(); p.wait_for_timeout(2500); okbox(p)
        r = rows(f"select pk_template_id id, Name, Subject, left(BodyHtml,80) body, isdeleted from mass_email_templates where fk_club_id={CLUB} and Name like 'QA_TEST_ deep tpl%' and isdeleted=0")
        rec.add(s, "Save subject and body as a template", "functional", C, "Type a subject and body, name the template, double-click 'Save subject and body as template'", "One template row saved with the subject and body", len(r) == 1 and r[0]["Subject"] == SUBJ, f"rows: {r}; calls: {writes(s)}", "High" if not r else "Medium", TPL)
        if r: R.created("mass_email_templates", r[0]["id"], TPL, "mass_email.py", "deleted by the same run")
        # 6 use template
        p.get_by_placeholder("Email subject").fill("changed"); 
        p.get_by_role("button", name=re.compile("^(Template|Pick a template)")).first.click(); p.get_by_role("option", name=TPL).click(); p.wait_for_timeout(500)
        p.get_by_role("button", name="Use template").click(); p.wait_for_timeout(1000)
        got = p.get_by_placeholder("Email subject").input_value(); body = p.locator(".ql-editor").first.inner_text()
        rec.add(s, "Use a saved template", "functional", C, "Pick the QA template; Use template", "Subject and body are replaced by the template's", got == SUBJ and "template body" in body, f"subject now '{got}', body '{body[:60]}'", "High")
        # 7 update template
        p.get_by_placeholder("Email subject").fill(SUBJ + " v2"); s.mark()
        p.get_by_role("button", name="Update with current text").click(); p.wait_for_timeout(2000); okbox(p)
        r2 = rows(f"select Subject from mass_email_templates where pk_template_id={r[0]['id']}")
        rec.add(s, "Update a template with the current text", "functional", C, "Change the subject; 'Update with current text'", "Template row holds the new subject", r2 and r2[0]["Subject"] == SUBJ + " v2", f"db subject: {r2}; calls: {writes(s)}", "High")
        # 8 delete template
        s.mark(); p.get_by_role("button", name="Delete", exact=True).click(); p.wait_for_timeout(800)
        c = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last
        if c.count() and c.is_visible(): c.click()
        p.wait_for_timeout(2000)
        r3 = rows(f"select isdeleted from mass_email_templates where pk_template_id={r[0]['id']}")
        rec.add(s, "Delete own template", "functional", C, "Template picked; Delete", "Template removed (soft delete)", (not r3) or r3[0]["isdeleted"] == "1", f"db: {r3 or 'row gone'}; calls: {writes(s)}", "Medium")
    except Exception as ex:
        rec.add(s, "Template save / use / update / delete", "functional", C, "Templates section of compose", "Works", False, "stopped: " + str(ex)[:300], "High")
    # 9 signature
    sig0 = rows("select SignatureHtml from mass_email_signatures where fk_member_id=2059")
    try:
        p.get_by_role("button", name=re.compile("Create my signature|Edit my signature|Change")).first.click(); p.wait_for_timeout(600)
        ed = p.locator('section[aria-label="Signature"] .ql-editor'); ed.click(); p.keyboard.press("Control+A"); p.keyboard.type(f"QA_TEST_ deep signature {STAMP} {XSS}")
        s.mark(); p.get_by_role("button", name="Save signature").click(); p.wait_for_timeout(2000); okbox(p)
        sg = rows("select SignatureHtml from mass_email_signatures where fk_member_id=2059")
        p.get_by_role("button", name="Add my signature to the body").click(); p.wait_for_timeout(600)
        body = p.locator(".ql-editor").first.inner_text()
        rec.add(s, "Create signature and add it to the body", "functional", C, "Create my signature; type text with a script tag; Save signature; Add my signature to the body", "Signature saved for this user; text appended to the body; script tag stays text",
                bool(sg) and "QA_TEST_ deep signature" in sg[0]["SignatureHtml"] and "QA_TEST_ deep signature" in body and "<img src=x" not in sg[0]["SignatureHtml"].replace("&lt;", "<").replace("<img src=x", "<img src=x") or ("&lt;img" in sg[0]["SignatureHtml"] if sg else False),
                f"db: {sg}; body ends: '{body[-80:]}'; calls: {writes(s)}", "High")
    except Exception as ex:
        rec.add(s, "Create signature", "functional", C, "Signature section", "Saved", False, "stopped: " + str(ex)[:300], "High")
    # 10 invalid reply email
    s.go(C); fill_basic(p, SUBJ + " badreply"); only_qa_member(p)
    opt = p.get_by_placeholder("Optional"); opt.nth(0).fill("QA_TEST_ reply"); opt.nth(1).fill("not-an-email")
    s.mark(); p.get_by_role("button", name="Save as Draft").click(); p.wait_for_timeout(2500)
    w = [a for a in writes(s, "mass-emails") if ok2(a)]
    MSG = okbox(p)
    rec.add(s, "Reply Email with a wrong format refused", "validation", C, "Reply Email = not-an-email; Save as Draft", "Not saved; message about the email format", not w, f"{'SAVED: ' + str(w) if w else 'refused: ' + str(writes(s))}; message: {MSG}", "Medium", "not-an-email")
    # 11 select members with nobody picked
    s.go(C); fill_basic(p, SUBJ + " nobody"); pick(p, "Send to|All Members", "Select Members"); p.wait_for_timeout(1000)
    btn = p.get_by_role("button", name=re.compile("^Send to"))
    lab = btn.last.inner_text() if btn.count() else "?"; dis = btn.last.is_disabled() if btn.count() else None
    rec.add(s, "Send with no member picked", "validation", C, "Send to = Select Members, tick nobody; look at the Send button", "Send is disabled or refused", bool(dis) or "0" in lab, f"Send button reads '{lab}', disabled={dis}", "Medium")
    # 12 long subject + script, the real draft, double click
    s.go(C); long = SUBJ + " " + XSS + " " + "L" * 320
    fill_basic(p, long, f"QA_TEST_ deep body {STAMP} {XSS} Hello {{{{first_name}}}} of {{{{club_name}}}}")
    opt = p.get_by_placeholder("Optional"); opt.nth(0).fill("QA_TEST_ reply"); opt.nth(1).fill("qa+member+1@kaizeninfotech.com")
    only_qa_member(p)
    summ = re.search(r"Selected\s*(\d+)", p.inner_text("main")); 
    p.locator('input[type="file"]').first.set_input_files(PDF); p.wait_for_timeout(800)
    s.mark(); p.get_by_role("button", name="Save as Draft").dblclick(); p.wait_for_timeout(5000); s.settle()
    dr = rows(f"select pk_mass_email_id id, RecipientType rt, FromName, ReplyName, ReplyEmail, char_length(Subject) sl, Status, TotalRecipients tr, isdeleted from club_mass_emails where fk_club_id={CLUB} and Subject like '{SUBJ}%' order by 1")
    posts = [a for a in s.api if a.startswith("POST") and a.split()[1].endswith("/mass-emails")]
    mine = [d for d in dr if "badreply" not in str(d)]
    rec.add(s, "Save a draft to one selected member with every field and an attachment", "functional", C, "Fill From, Reply name/email, Subject (script tag + 320 extra characters), Body with merge fields; Select Members > QA_TEST_ Member One only; attach a PDF; double-click Save as Draft",
            "One draft row, values as typed, recipient type Select Members", len(posts) == 1 and len(dr) >= 1, f"summary selected: {summ.group(1) if summ else '?'}; create calls: {posts}; rows: {dr}; message: {MSG}", "High", long[:120])
    rec.add(s, "Subject longer than 300 characters", "validation", C, "Same draft: subject of about 400 characters", "Either cut to the field limit or refused with a message; never a silent server error", all(not a.endswith(" 500") for a in s.api), f"saved subject length: {[d['sl'] for d in dr]}; calls: {writes(s)}", "Medium")
    for d in dr: R.created("club_mass_emails", d["id"], SUBJ, "mass_email.py", "deleted by the same run when the screen allows; else listed in the report")
    print("DRAFTS", dr, flush=True)
    did = dr[-1]["id"] if dr else None
    if did:
        att = rows(f"select pk_attachment_id id, FileName, SizeBytes, isdeleted from mass_email_attachments where fk_mass_email_id={did}")
        rec.add(s, "Attachment saved with the draft", "functional", C, "Same draft: PDF attached before saving", "One attachment row for the draft", len(att) == 1, f"db: {att}", "High")
        # list, filter, search
        s.go(LIST); p.wait_for_timeout(2000)
        sb = p.locator('main input[type=search]:visible').first
        if sb.count(): sb.fill(SUBJ); p.wait_for_timeout(1500)
        n = p.get_by_text(SUBJ, exact=False).count(); dlg = "none"
        rec.add(s, "Draft listed; subject search; script text inert", "functional", LIST, "Communication > Mass Email; search the subject", "Draft listed once with status Draft; script shown as text", n >= 1 and "Draft" in p.inner_text("main"), f"{n} matches; statuses on screen include Draft: {'Draft' in p.inner_text('main')}; img tags injected: {p.locator('main img[src=x]').count()}", "High")
        # edit
        s.go(f"{C}?editId={did}"); p.wait_for_timeout(2500)
        subj_loaded = p.get_by_placeholder("Email subject").input_value(); frm = p.get_by_placeholder("e.g. Rotary Club of...").input_value()
        rp = [p.get_by_placeholder("Optional").nth(i).input_value() for i in (0, 1)]
        t = p.inner_text("main"); sel = re.search(r"Selected\s*(\d+)", t)
        attl = p.get_by_role("button", name=re.compile("^Download QA_TEST_doc")).count()
        rec.add(s, "Draft reopens with saved values", "functional", C + "?editId=", "Open the draft for editing", "From, reply, subject, body, selected member (1) and the attachment are loaded", frm == "QA_TEST_ sender" and subj_loaded.startswith(SUBJ) and rp[1].startswith("qa+member") and sel and sel.group(1) == "1" and attl == 1,
                f"from '{frm}', reply {rp}, subject {len(subj_loaded)} chars, selected {sel.group(1) if sel else '?'}, attachment download buttons {attl}", "High")
        # download + remove attachment
        try:
            with p.expect_download(timeout=15000) as dl: p.get_by_role("button", name=re.compile("^Download QA_TEST_doc")).first.click()
            size = Path(dl.value.path()).stat().st_size
            rec.add(s, "Download an attachment from the draft", "functional", C + "?editId=", "Click the download icon next to the file", "The PDF downloads with content", size > 100, f"downloaded {dl.value.suggested_filename}, {size} bytes")
        except Exception as ex:
            rec.add(s, "Download an attachment from the draft", "functional", C + "?editId=", "Click the download icon", "The PDF downloads", False, "no download: " + str(ex)[:200], "Medium")
        newsub = SUBJ + " edited"
        p.get_by_placeholder("Email subject").fill(newsub); p.get_by_placeholder("e.g. Rotary Club of...").fill("QA_TEST_ sender2")
        s.mark(); p.get_by_role("button", name=re.compile("^(Save as Draft|Update draft|Update|Save changes)$", re.I)).first.click(); p.wait_for_timeout(3500)
        e = rows(f"select Subject, FromName, Status from club_mass_emails where pk_mass_email_id={did}")
        MSG = okbox(p)
        rec.add(s, "Edit a draft", "functional", C + "?editId=", "Change From Name and Subject; save", "Row updated", e and e[0]["Subject"] == newsub and e[0]["FromName"] == "QA_TEST_ sender2", f"db: {e}; calls: {writes(s)}; message: {MSG}", "High")
        det = A.call("GET", f"/api/clubs/{CLUB}/mass-emails/{did}", role="club_admin")
        print("DETAIL", det[0], json.dumps(det[1])[:900], flush=True)
    s.close()
print("ID", did)
