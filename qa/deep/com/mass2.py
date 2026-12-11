"""Mass email to a Sub group and to Contact groups (club 31753), and district 5656 mass email to a Contact group. Every audience is a QA-only group made here (sub group = QA member 2219 only; contact groups = one QA mailbox address).
A send happens only after the saved draft's audience is read back from the database and holds exactly that one QA address. Contacts cycle (add / validate / edit / group / delete) is tested on the way."""
import re, json, sys
from common import *
CLUB = 31753; DIST = 1; QA_MEM = 2219; QMAIL = f"qa+contact+{STAMP}@kaizeninfotech.com"
ONLY = [a for a in sys.argv[1:] if a != "nosg"] or ["club", "district"]


def confirm(p, rx="^(Delete|Confirm|Yes|Remove|Send)"):
    p.wait_for_timeout(700)
    b = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile(rx, re.I))
    if b.count(): b.last.click()
    p.wait_for_timeout(3000); return okbox(p)


CF = {"name": "^Name", "email": "^Email", "mobile": "^(Phone|Mobile)", "org": "^Organi[sz]ation", "notes": "^Notes"}


def cf(p, k): return p.locator("[role=dialog]").last.get_by_label(re.compile(CF[k])).first


def recips(mid): return rows(f"select fk_member_id m, fk_contact_id c, Email e, Status s from club_mass_email_recipients where fk_mass_email_id={mid} and isdeleted=0")


def contacts_cycle(s, p, r, scope, oid, base):
    """Add / validate / edit / group a QA contact. Returns (contact id, group id)."""
    API = f"/api/{scope}/{oid}"; own = f"fk_club_id={oid}" if scope == "clubs" else f"fk_district_id={oid} and fk_club_id is null"
    qc = f"select pk_contact_id id, name, email, mobile, contact_type t, organisation o from contacts where name like 'QA_TEST_ deep contact%' and (fk_club_id={oid} or fk_district_id={oid})"
    s.go(base); p.wait_for_timeout(3000); print("CONTACTS", scope, " ".join(p.inner_text("main").split())[:200], flush=True)
    p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(1000); dlg = p.locator("[role=dialog]").last
    sv = dlg.get_by_role("button", name=re.compile("^(Save|Add|Create)")).last; s.mark(); st = "button disabled" if sv.is_disabled() else (sv.click() or "clicked"); p.wait_for_timeout(1200)
    r.add(s, "Contacts: empty form refused", "validation", base, "Contacts > Add contact; save with nothing typed", "Not saved; name asked for", not [a for a in writes(s) if ok2(a)], f"save: {st}; writes: {writes(s) or 'none'}; message: {alerts(p)[:200] or ' '.join(dlg.inner_text().split())[-120:]}", "High")
    cf(p, "name").fill("N" * 320); kept = len(cf(p, "name").input_value()); cf(p, "name").fill(f"QA_TEST_ deep contact {STAMP} {XSS}"); cf(p, "email").fill("not-an-email"); cf(p, "mobile").fill("+1 555 010 0142")
    s.mark(); sv.click(); p.wait_for_timeout(1800); bad = rows(qc)
    r.add(s, "Contacts: bad email refused; name limit", "validation", base, "Name of 320 characters, then a QA_TEST_ name holding script text; email 'not-an-email'; save", "Name box stops at its limit; email refused", not bad and kept < 320, f"name box kept {kept} of 320; saved: {bool(bad)}; calls: {writes(s) or 'none'}; message: {alerts(p)[:200]}", "High")
    cf(p, "email").fill(QMAIL); cf(p, "org").fill("QA_TEST_ org"); cf(p, "notes").fill("QA_TEST_ note")
    s.mark(); sv.dblclick(); p.wait_for_timeout(3000); okbox(p); d = rows(qc)
    r.add(s, "Contacts: add a contact (double click)", "functional", base, f"QA_TEST_ name, email {QMAIL} (QA mailbox), phone, organisation, note; double-click save", "One contact row", len(d) == 1 and d[0]["email"] == QMAIL, f"db: {d}; calls: {writes(s)}", "High")
    if not d: return None, None
    cid = d[0]["id"]; R.created("contacts", cid, d[0]["name"][:40], "mass2.py", "deleted by the same run")
    GN = f"QA_TEST_ deep cgroup {STAMP}"
    if p.locator("[role=dialog]").count() and p.locator("[role=dialog]").last.is_visible(): p.keyboard.press("Escape")
    s.go(base); p.wait_for_timeout(3000); lt = p.inner_text("main"); inert = p.locator("main img[src=x]").count()
    ng = p.get_by_placeholder("New group"); ng.fill(GN); s.mark(); ng.press("Enter"); p.wait_for_timeout(2500); okbox(p)
    gq = f"select pk_contact_group_id id, name from contact_groups where name like 'QA_TEST_ deep cgroup%' and ({own.replace(' and fk_club_id is null', '')})"; gr = rows(gq)
    r.add(s, "Contacts: listed with script text inert; add a group", "functional", base, "Open Contacts; type a group name in 'New group'; Enter", "Contact listed as text; one new group", f"QA_TEST_ deep contact {STAMP}" in lt and inert == 0 and len(gr) == 1, f"listed: {f'QA_TEST_ deep contact {STAMP}' in lt}; injected img: {inert}; groups: {gr}; calls: {writes(s)}", "High")
    if not gr: return cid, None
    g = gr[0]["id"]; R.created("contact_groups", g, GN, "mass2.py", "deleted by the same run")
    s.go(base); p.wait_for_timeout(3000); p.get_by_role("button", name=re.compile("^Edit QA_TEST_ deep contact")).first.click(); p.wait_for_timeout(1200); dlg = p.locator("[role=dialog]").last
    loaded = (cf(p, "email").input_value(), cf(p, "org").input_value()); cf(p, "org").fill("QA_TEST_ org edited")
    lab = dlg.locator("label").filter(has_text=GN).first; lab.click(); p.wait_for_timeout(300)
    s.mark(); dlg.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); okbox(p); d2 = rows(qc); gm = rows(f"select fk_contact_id c from contact_group_members where fk_contact_group_id={g}")
    r.add(s, "Contacts: edit and put in the group", "functional", base, "Edit the contact: saved values load; change organisation; tick the QA group; save", "Organisation updated; the contact is the group's only member", loaded == (QMAIL, "QA_TEST_ org") and d2[0]["o"] == "QA_TEST_ org edited" and [x["c"] for x in gm] == [cid], f"loaded: {loaded}; db: {d2}; group members: {gm}; calls: {writes(s)}", "High")
    for typ in ("csv",):
        try:
            with p.expect_download(timeout=20000) as dl: p.get_by_role("button", name="CSV").click()
            ct = open(dl.value.path(), encoding="utf-8", errors="replace").read()
            r.add(s, "Contacts: CSV export", "functional", base, "Press CSV", "The file holds the QA contact; its name does not start a formula", QMAIL in ct, f"{len(ct.splitlines())} lines; QA row: {[l for l in ct.splitlines() if QMAIL in l][:1]}")
        except Exception as ex:
            r.add(s, "Contacts: CSV export", "functional", base, "Press CSV", "A file downloads", False, "no download: " + str(ex)[:200])
    other = ("QA_CA2", "QA_MEM1") if scope == "clubs" else ("club_admin", "QA_DA2")
    o = [(w, A.call("GET", f"{API}/contacts", role=w)[0], A.call("POST", f"{API}/contacts", role=w, body={"name": "QA_TEST_ hijack", "email": "x@example.org"})[0], A.call("DELETE", f"{API}/contacts/{cid}", role=w)[0], A.call("DELETE", f"{API}/contact-groups/{g}", role=w)[0]) for w in other]
    r.add(None, "Contacts: other logins cannot read or change them", "security", f"{API}/contacts", f"As {other[0]} and {other[1]}: list, add, delete the contact, delete the group", "403 for every call; contact and group still there", all(c in (401, 403, 404) for row in o for c in row[1:]) and rows(qc) and rows(gq), f"(who, list, add, delete contact, delete group): {o}", "High", shot=False)
    return cid, g


def api_setup(scope, oid, role):
    """Fallback when the contact dialog could not be driven: the same QA contact and group through the API."""
    API = f"/api/{scope}/{oid}"
    for x in rows(f"select pk_contact_id id from contacts where name like 'QA_TEST_%' and (fk_club_id={oid} or fk_district_id={oid})"): A.call("DELETE", f"{API}/contacts/{x['id']}", role=role)
    for x in rows(f"select pk_contact_group_id id from contact_groups where name like 'QA_TEST_%' and (fk_club_id={oid} or fk_district_id={oid})"): A.call("DELETE", f"{API}/contact-groups/{x['id']}", role=role)
    g = A.call("POST", f"{API}/contact-groups", role=role, body={"name": f"QA_TEST_ deep cgroup {STAMP}"}); gid = (rows(f"select pk_contact_group_id id from contact_groups where name='QA_TEST_ deep cgroup {STAMP}' and (fk_club_id={oid} or fk_district_id={oid})") or [{"id": None}])[0]["id"]
    c = A.call("POST", f"{API}/contacts", role=role, body={"name": f"QA_TEST_ deep contact {STAMP}", "email": QMAIL, "contactType": "guest", "groupIds": [int(gid)] if gid else []})
    cid = (rows(f"select pk_contact_id id from contacts where email='{QMAIL}' and (fk_club_id={oid} or fk_district_id={oid})") or [{"id": None}])[0]["id"]
    print("API SETUP", scope, g[0], c[0], json.dumps(c[1])[:200], cid, gid, rows(f"select * from contact_group_members where fk_contact_group_id={gid}") if gid else "", flush=True)
    return cid, gid


def cleanup(scope, oid):
    API = f"/api/{scope}/{oid}"
    for x in rows(f"select pk_contact_id id from contacts where name like 'QA_TEST_%' and (fk_club_id={oid} or fk_district_id={oid})"): print("contact delete", x["id"], A.call("DELETE", f"{API}/contacts/{x['id']}", role="club_admin" if scope == "clubs" else "district_admin")[0])
    for x in rows(f"select pk_contact_group_id id from contact_groups where name like 'QA_TEST_%' and (fk_club_id={oid} or fk_district_id={oid})"): print("group delete", x["id"], A.call("DELETE", f"{API}/contact-groups/{x['id']}", role="club_admin" if scope == "clubs" else "district_admin")[0])


with sync_playwright() as pw:
    if "club" in ONLY:
        s = Session(pw, "club_admin"); p = s.page; via = "Signed in as the ROW Test Club admin. "; C = "/club-admin-dashboard/communication/mass-email/compose"
        rc = Rec("CON", "contacts", "club_admin", via); r = Rec("MAS", "mass-emails", "club_admin", via, start=34 if "nosg" not in sys.argv else 37)
        if "nosg" not in sys.argv: drop("MAS", 35, 99)
        else: drop("MAS", 38, 99)
        cid = g = sgid = None
        try:
            cid, g = contacts_cycle(s, p, rc, "clubs", CLUB, "/club-admin-dashboard/contacts")
        except Exception as ex:
            rc.add(s, "Contacts: cycle stopped", "functional", "/club-admin-dashboard/contacts", "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="the script could not drive the Add contact box; the QA contact and group were made through the API instead")
            cid, g = api_setup("clubs", CLUB, "club_admin")
        g = g or (rows(f"select pk_contact_group_id id from contact_groups where name like 'QA_TEST_ deep cgroup {STAMP}%'") or [{"id": None}])[0]["id"]
        # ---- contact group send
        try:
            gm = rows(f"select c.email e from contact_group_members m join contacts c on c.pk_contact_id=m.fk_contact_id where m.fk_contact_group_id={g}") if g else []
            assert [x["e"] for x in gm] == [QMAIL], f"QA contact group does not hold exactly the QA address: {gm}"
            SUBJ = f"QA_TEST_ deep cg email {STAMP}"; s.go(C); p.wait_for_timeout(2500); p.get_by_placeholder("e.g. Rotary Club of...").fill("QA_TEST_ sender"); p.get_by_placeholder("Email subject").fill(SUBJ)
            ed = p.locator(".ql-editor").first; ed.click(); p.keyboard.type("QA_TEST_ body for a contact group")
            pick(p, "Send to|All Members", "Contact groups (non-members)"); p.wait_for_timeout(1500); p.locator("label").filter(has_text=f"QA_TEST_ deep cgroup {STAMP}").first.click(); p.wait_for_timeout(2500)
            b = p.get_by_role("button", name=re.compile("^Send to")); lab = b.last.inner_text().strip(); print("CG send button:", lab, [x.inner_text()[:25] for x in p.locator("main button").all()][-6:], flush=True)
            s.mark(); p.get_by_role("button", name=re.compile("Save (as )?draft", re.I)).first.click(); p.wait_for_timeout(3500); okbox(p)
            dr = rows(f"select pk_mass_email_id id, RecipientType rt, ContactGroupIds cg, Status st from club_mass_emails where Subject='{SUBJ}' and fk_club_id={CLUB} and isdeleted=0")
            r.add(s, "Mass email to a contact group: recipient count and draft", "functional", C, "Compose; Send to = Contact groups (non-members); tick the QA group (1 contact); read the Send button; Save as draft", "Send button counts 1 contact; draft saved with recipient type 4 and that group only", len(dr) == 1 and dr[0]["rt"] == "4" and dr[0]["cg"].strip("[] ") == str(g) and "1" in lab, f"send button: '{lab}'; draft: {dr}; calls: {writes(s)}", "High")
            assert len(dr) == 1 and dr[0]["rt"] == "4" and dr[0]["cg"].strip("[] ") == str(g), "draft audience is not exactly the QA contact group: not sending"
            mid = dr[0]["id"]; R.created("club_mass_emails", mid, SUBJ, "mass2.py", "sent to the QA mailbox only; a sent email cannot be deleted")
            s.go(f"{C}?editId={mid}"); p.wait_for_timeout(3500); b = p.get_by_role("button", name=re.compile("^Send to")); lab2 = b.last.inner_text().strip(); assert re.search(r"\b1\b", lab2), f"send button does not say 1: {lab2}"
            s.mark(); b.last.click(); p.wait_for_timeout(1200); c = p.get_by_role("button", name=re.compile("^(Send|Confirm|Yes)", re.I)).last
            if c.count() and c.is_visible() and "Send to" not in c.inner_text(): c.click()
            p.wait_for_timeout(9000); okbox(p); st = rows(f"select Status st, TotalRecipients tr, SentCount sc, FailedCount fc from club_mass_emails where pk_mass_email_id={mid}")[0]; rcp = recips(mid)
            r.add(s, "Mass email to a contact group: send", "functional", C + "?editId=", f"Reopen the draft (button '{lab2}'); send", "Status Sent; exactly one recipient: the QA contact's address; no member receives it", len(rcp) == 1 and rcp[0]["e"] == QMAIL and rcp[0]["c"] == str(cid) and st["st"] in ("Sent", "Sending", "Queued"), f"email: {st}; recipients: {rcp}; calls: {writes(s)}", "High")
        except Exception as ex:
            r.add(s, "Mass email to a contact group: stopped", "functional", C, "see earlier rows", "Cycle completes", False, "stopped before / during send: " + str(ex)[:300], blocked="not sent: " + str(ex)[:120])
        # ---- sub group send
        try:
            assert "nosg" not in sys.argv, "sub group part already run (MAS-36 / MAS-37 kept)"
            A.call("POST", f"/api/clubs/{CLUB}/sub-groups", role="club_admin", body={"yearId": 47, "groupName": f"QA_TEST_ deep mail group {STAMP}", "memberIds": [QA_MEM]})
            sg = rows(f"select pk_sub_group_id id from sub_groups where fk_club_id={CLUB} and GroupName='QA_TEST_ deep mail group {STAMP}' and isdeleted=0"); sgid = sg[0]["id"]; sm = rows(f"select fk_member_master_profile_id m from sub_group_members where fk_sub_group_id={sgid} and isdeleted=0")
            assert [x["m"] for x in sm] == [str(QA_MEM)], f"sub group is not QA-only: {sm}"; R.created("sub_groups", sgid, "QA_TEST_ deep mail group", "mass2.py", "deleted by the same run")
            SUBJ = f"QA_TEST_ deep sg email {STAMP}"; s.go(C); p.wait_for_timeout(2500); p.get_by_placeholder("e.g. Rotary Club of...").fill("QA_TEST_ sender"); p.get_by_placeholder("Email subject").fill(SUBJ)
            ed = p.locator(".ql-editor").first; ed.click(); p.keyboard.type("QA_TEST_ body for a sub group")
            pick(p, "Send to|All Members", "Subgroup"); p.wait_for_timeout(1500); yb = p.get_by_role("button", name=re.compile("Rotary year")); ydef = yb.first.inner_text().strip() if yb.count() else "?"
            if yb.count() and "2026-27" not in ydef: yb.first.click(); p.get_by_role("option", name=re.compile("^2026-27")).first.click(); p.wait_for_timeout(1500)
            p.locator("label").filter(has_text=f"QA_TEST_ deep mail group {STAMP}").first.click(); p.wait_for_timeout(2500); lab = p.get_by_role("button", name=re.compile("^Send to")).last.inner_text().strip()
            s.mark(); p.get_by_role("button", name=re.compile("Save (as )?draft", re.I)).first.click(); p.wait_for_timeout(3500); okbox(p)
            dr = rows(f"select pk_mass_email_id id, RecipientType rt, fk_subgroup_id sg, RecipientSubgroupIds sgs, Status st from club_mass_emails where Subject='{SUBJ}' and fk_club_id={CLUB} and isdeleted=0")
            only_mine = len(dr) == 1 and dr[0]["rt"] == "2" and str(sgid) in (dr[0]["sg"], dr[0]["sgs"].strip("[] "))
            r.add(s, "Mass email to a sub group: year, count and draft", "functional", C, "Compose; Send to = Subgroup; read the year the list opens on; tick the QA sub group (1 member); read the Send button; Save as draft", "The list opens on the current year 2026-27; Send button counts 1; draft saved with recipient type 2 and that sub group only", only_mine and "1" in lab and "2026-27" in ydef, f"year the list opened on: '{ydef}'; send button: '{lab}'; draft: {dr}; calls: {writes(s)}", "Medium")
            assert only_mine, "draft audience is not exactly the QA sub group: not sending"
            mid = dr[0]["id"]; R.created("club_mass_emails", mid, SUBJ, "mass2.py", "sent to the QA member only; a sent email cannot be deleted")
            s.go(f"{C}?editId={mid}"); p.wait_for_timeout(3500); b = p.get_by_role("button", name=re.compile("^Send to")); lab2 = b.last.inner_text().strip(); assert re.search(r"\b1\b", lab2), f"send button does not say 1: {lab2}"
            s.mark(); b.last.click(); p.wait_for_timeout(1200); c = p.get_by_role("button", name=re.compile("^(Send|Confirm|Yes)", re.I)).last
            if c.count() and c.is_visible() and "Send to" not in c.inner_text(): c.click()
            p.wait_for_timeout(9000); okbox(p); st = rows(f"select Status st, TotalRecipients tr, SentCount sc, FailedCount fc from club_mass_emails where pk_mass_email_id={mid}")[0]; rcp = recips(mid)
            r.add(s, "Mass email to a sub group: send", "functional", C + "?editId=", f"Reopen the draft (button '{lab2}'); send", "Status Sent; exactly one recipient: QA member 2219", len(rcp) == 1 and rcp[0]["m"] == str(QA_MEM), f"email: {st}; recipients: {rcp}; calls: {writes(s)}", "High")
        except Exception as ex:
            if "nosg" not in sys.argv: r.add(s, "Mass email to a sub group: stopped", "functional", C, "see earlier rows", "Cycle completes", False, "stopped before / during send: " + str(ex)[:300], blocked="not sent: " + str(ex)[:120])
        # ---- delete contact + group through the screen
        try:
            base = "/club-admin-dashboard/contacts"; s.go(base); p.wait_for_timeout(3000); s.mark(); p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep contact")).first.click(); m1 = confirm(p)
            s.go(base); p.wait_for_timeout(3000); p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep cgroup")).first.click(); m2 = confirm(p)
            left = (rows(f"select pk_contact_id id from contacts where name like 'QA_TEST_%' and fk_club_id={CLUB}"), rows(f"select pk_contact_group_id id from contact_groups where name like 'QA_TEST_%' and fk_club_id={CLUB}"))
            rc.add(s, "Contacts: delete the contact and the group", "functional", base, "Delete on the contact (confirm); Delete on the group (confirm)", "Both removed; the system group 'Friends of the club' untouched", not left[0] and not left[1] and "Friends of the club" in p.inner_text("main"), f"left: {left}; messages: {m1} | {m2}; calls: {writes(s)}", "High")
        except Exception as ex:
            rc.add(s, "Contacts: delete", "functional", "/club-admin-dashboard/contacts", "Delete contact and group", "Removed", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; removed by API instead")
        cleanup("clubs", CLUB)
        if sgid: print("sub group delete", A.call("DELETE", f"/api/clubs/{CLUB}/sub-groups/{sgid}?yearId=47", role="club_admin")[0])
        s.close()
    if "district" in ONLY:
        s = Session(pw, "district_admin"); p = s.page; via = "Signed in as the district 5656 admin. "; C = "/district-admin-dashboard/quick-links/mass-email/compose"; LIST = "/district-admin-dashboard/quick-links/mass-email"
        rc = Rec("DCO", "contacts", "district_admin", via); r = Rec("DME", "mass-emails", "district_admin", via)
        cid = g = None
        try:
            cid, g = contacts_cycle(s, p, rc, "districts", DIST, "/district-admin-dashboard/contacts")
        except Exception as ex:
            rc.add(s, "District contacts: cycle stopped", "functional", "/district-admin-dashboard/contacts", "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="the script could not drive the Add contact box; the QA contact and group were made through the API instead")
            cid, g = api_setup("districts", DIST, "district_admin")
        try:
            s.go(LIST); p.wait_for_timeout(3000); lt = " ".join(p.inner_text("main").split()); print("D LIST", lt[:300], flush=True)
            s.go(C); p.wait_for_timeout(3000); opts = p.locator("[role=radiogroup] label").all_inner_texts(); print("D RECIP OPTS", opts, [x.inner_text()[:25] for x in p.locator("main button").all()][-8:], flush=True)
            sb = p.get_by_role("button", name=re.compile("^Save and send")); s.mark(); st = "button disabled" if sb.last.is_disabled() else (sb.last.click() or "clicked"); p.wait_for_timeout(1500); msg = okbox(p)
            r.add(s, "District mass email: empty form refused", "validation", C, "District admin > Mass Email > compose; Save & Send with nothing typed", "Not sent; from name, subject and body asked for", not [a for a in writes(s, "mass-email") if ok2(a)], f"send: {st}; writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "High")
            if p.locator("[role=dialog]").count() and p.locator("[role=dialog]").last.is_visible(): p.keyboard.press("Escape")
            SUBJ = f"QA_TEST_ deep district email {STAMP}"; p.get_by_placeholder("For example Rotary District 3141").fill("QA_TEST_ district sender"); p.get_by_placeholder("Email subject").fill(SUBJ + " " + XSS)
            p.get_by_label("Reply email").fill("not-an-email"); ed = p.locator(".ql-editor").first; ed.click(); p.keyboard.type("QA_TEST_ district body")
            allm = p.get_by_text(re.compile("with an email")).first.inner_text() if p.get_by_text(re.compile("with an email")).count() else ""
            kp = " ".join(p.locator("main").inner_text().split()); m_all = re.search(r"Recipients ([\d,]+)", kp)
            p.locator("[role=radiogroup] label").filter(has_text="Contact groups").first.click(); p.wait_for_timeout(1500); p.locator("label").filter(has_text=f"QA_TEST_ deep cgroup {STAMP}").first.click(); p.wait_for_timeout(2500)
            kp2 = " ".join(p.locator("main").inner_text().split()); m_one = re.search(r"Recipients ([\d,]+)", kp2); cr = re.search(r"Credits left ([\d,]+)", kp2)
            s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(2500); msg = okbox(p)
            q = f"select pk_mass_email_id id, RecipientType rt, ContactGroupIds cg, Status st, ReplyEmail re, Scope sc from club_mass_emails where Subject like '{SUBJ}%' and fk_district_id={DIST} and isdeleted=0"; d0 = rows(q)
            r.add(s, "District mass email: bad reply email refused", "validation", C, "From name, subject with script text, body, Reply email 'not-an-email'; recipients = Contact groups, the QA group; Save Draft", "Refused: reply email is not an email", not d0, f"saved: {d0}; message: {msg or alerts(p)[:200]}; calls: {writes(s)}", "Medium")
            p.get_by_label("Reply email").fill("qa+reply@kaizeninfotech.com")
            if not d0:
                s.mark(); p.get_by_role("button", name="Save draft").dblclick(); p.wait_for_timeout(4000); msg = okbox(p)
            d1 = rows(q)
            r.add(s, "District mass email: recipient count follows the choice; save a draft (double click)", "functional", C, "Recipients 'All members' count, then 'Contact groups' with the QA group ticked; double-click Save Draft", "Count drops to 1 for the QA group; one draft with recipient type 4 and that group only", len(d1) == 1 and d1[0]["rt"] == "4" and d1[0]["cg"].strip("[] ") == str(g) and m_one and m_one.group(1) == "1", f"recipients for All members: {m_all.group(1) if m_all else '?'}; for the QA group: {m_one.group(1) if m_one else '?'}; credits left: {cr.group(1) if cr else '?'}; draft: {d1}; message: {msg}; calls: {writes(s)}", "High")
            assert len(d1) == 1 and d1[0]["rt"] == "4" and d1[0]["cg"].strip("[] ") == str(g), "district draft audience is not exactly the QA contact group: not sending"
            mid = d1[0]["id"]; R.created("club_mass_emails", mid, SUBJ, "mass2.py", "district email sent to the QA mailbox only")
            gm = rows(f"select c.email e from contact_group_members m join contacts c on c.pk_contact_id=m.fk_contact_id where m.fk_contact_group_id={g}"); assert [x["e"] for x in gm] == [QMAIL], gm
            s.go(LIST); p.wait_for_timeout(3000); lt = p.inner_text("main"); print("D LIST btns", [(b.get_attribute("aria-label") or b.inner_text())[:30] for b in p.locator("main button, main a").all()][:20], flush=True)
            r.add(s, "District mass email: draft listed, script text inert", "functional", LIST, "Open the district Mass Email list", "Draft listed with status Draft; script text shown as text", SUBJ in lt and p.locator("main img[src=x]").count() == 0, f"listed: {SUBJ in lt}; injected img: {p.locator('main img[src=x]').count()}")
            o = [(w, A.call("GET", f"/api/districts/{DIST}/mass-emails", role=w)[0], A.call("GET", f"/api/districts/{DIST}/mass-emails/{mid}", role=w)[0], A.call("DELETE", f"/api/districts/{DIST}/mass-emails/{mid}", role=w)[0], A.call("POST", f"/api/districts/{DIST}/mass-emails/{mid}/send", role=w)[0]) for w in ("club_admin", "QA_DA2", "QA_MEM1")]
            r.add(None, "District mass email: other logins cannot read, delete or send it", "security", f"/api/districts/{DIST}/mass-emails", "As a club admin of the district, another district's admin and a member: list, open, delete, send", "Refused every time; the draft is still a draft", all(c in (401, 403, 404, 405) for row in o for c in row[1:]) and rows(q)[0]["st"] == d1[0]["st"], f"(who, list, open, delete, send): {o}; draft now: {rows(q)}", "High", shot=False)
            s.go(f"{C}?editId={mid}"); p.wait_for_timeout(4000); loaded = (p.get_by_placeholder("Email subject").input_value(), p.get_by_label("Reply email").input_value()); kp3 = " ".join(p.locator("main").inner_text().split()); m3 = re.search(r"Recipients ([\d,]+)", kp3)
            assert m3 and m3.group(1) == "1" and p.locator("[role=radiogroup] input[value='4']").is_checked(), f"reopened draft does not show 1 recipient / contact groups: {m3.group(1) if m3 else '?'}"
            s.mark(); p.get_by_role("button", name=re.compile("^Save and send")).click(); p.wait_for_timeout(1200); c = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Send|Confirm|Yes)", re.I))
            if c.count(): c.last.click()
            p.wait_for_timeout(9000); msg = okbox(p); st = rows(f"select Status st, TotalRecipients tr, SentCount sc, FailedCount fc from club_mass_emails where pk_mass_email_id={mid}")[0]; rcp = recips(mid)
            r.add(s, "District mass email: reopen the draft and send to the QA contact group", "functional", C + "?editId=", "Reopen the draft: subject, reply email, recipients (1) are loaded; Save & Send", "Loaded as saved; status Sent; exactly one recipient: the QA contact's address", loaded[0].startswith(SUBJ) and len(rcp) == 1 and rcp[0]["e"] == QMAIL, f"loaded: {loaded}; email: {st}; recipients: {rcp}; message: {msg}; calls: {writes(s)}", "High")
            s.go(LIST); p.wait_for_timeout(3000); row = p.locator("main tr, main li, main article").filter(has_text=SUBJ).first; rt = " ".join(row.inner_text().split())[:200] if row.count() else ""
            r.add(s, "District mass email: sent email on the list", "functional", LIST, "Open the list after sending", "Row reads Sent with 1 recipient", "Sent" in rt, f"row: {rt}")
        except Exception as ex:
            r.add(s, "District mass email: stopped", "functional", C, "see earlier rows", "Cycle completes", False, "stopped: " + str(ex)[:300], blocked="not completed: " + str(ex)[:120])
        try:
            base = "/district-admin-dashboard/contacts"; s.go(base); p.wait_for_timeout(3000); s.mark(); p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep contact")).first.click(); m1 = confirm(p)
            s.go(base); p.wait_for_timeout(3000); p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep cgroup")).first.click(); m2 = confirm(p)
            left = (rows(f"select pk_contact_id id from contacts where name like 'QA_TEST_%' and fk_district_id={DIST}"), rows(f"select pk_contact_group_id id from contact_groups where name like 'QA_TEST_%' and fk_district_id={DIST}"))
            rc.add(s, "District contacts: delete the contact and the group", "functional", base, "Delete on the contact (confirm); Delete on the group (confirm)", "Both removed", not left[0] and not left[1], f"left: {left}; messages: {m1} | {m2}; calls: {writes(s)}", "High")
        except Exception as ex:
            rc.add(s, "District contacts: delete", "functional", "/district-admin-dashboard/contacts", "Delete contact and group", "Removed", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; removed by API instead")
        cleanup("districts", DIST); s.close()
print("LEFT", rows("select pk_contact_id id, name from contacts where name like 'QA_TEST_%'"), rows("select pk_contact_group_id id, name from contact_groups where name like 'QA_TEST_%'"), rows("select pk_sub_group_id id from sub_groups where GroupName like 'QA_TEST_ deep mail%' and isdeleted=0"),
      rows("select pk_mass_email_id id, Subject, Status, fk_club_id c, fk_district_id d from club_mass_emails where Subject like 'QA_TEST_ deep%' and created_date >= curdate() and isdeleted=0 order by 1 desc limit 8"))
