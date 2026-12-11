"""Contacts (non-members), Friends of the club, groups, export, import, duplicates + merge.
usage: python m_contacts.py club_admin | club_tcv"""
import sys, re, io, csv as _csv, traceback
from common import *

run = sys.argv[1]
CLUB = 1 if run == "club_tcv" else 31753
T = "T" if run == "club_tcv" else ""
ROLE = "super_admin" if run == "club_tcv" else "club_admin"
VIA = "Thane City View opened as Super Admin through Global Search > Open. " if run == "club_tcv" else "Signed in as the ROW Test Club admin. "
PAGE = "/club-admin-dashboard/contacts"
A, B, FR, G = f"QA_TEST_ deep contact A {STAMP}", f"QA_TEST_ deep contact B {STAMP}", f"QA_TEST_ deep friend {STAMP}", f"QA_TEST_ deep group {STAMP}"
MAIL = f"qa+deep+contact+{STAMP}@kaizeninfotech.com"
rec = Rec("CON", "contacts", ROLE, VIA)
Q = lambda where: sql(f"select pk_contact_id id, name, email, mobile, contact_type, organisation, left(notes,80) notes, source from contacts where fk_club_id={CLUB} and {where}")


def dlg(p):
    return p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last


def msg_close(p):
    """Read and close a Done / Error message box if one is open (it sits on top of the form dialog)."""
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name="OK", exact=True)
        if ok.count() and (t.startswith("Error") or t.startswith("Done")):
            ok.click(); p.wait_for_timeout(500); return t
    return ""


LAB = {"#c-name": "Name", "#c-email": "Email", "#c-mobile": "Phone", "#c-org": "Organisation", "#c-notes": "Notes"}


def F(p, key):
    """A field of the open contact dialog (the live build gives them generated ids, so go by label)."""
    d = dlg(p)
    return d.locator("select").first if key == "#c-type" else d.get_by_label(re.compile("^" + LAB[key]))


def rsel(p, has_option, option):
    """Pick in one of the page's custom drop-downs: find it by an option it holds, open it, click the option."""
    p.locator(f'xpath=//main//select[option[normalize-space()="{has_option}"]]/ancestor::*[.//button][1]//button').first.click(); p.wait_for_timeout(400)
    p.get_by_role("option", name=option, exact=True).click(); p.wait_for_timeout(1500)


def fill(p, name, email="", mobile="", typ=None, org="", notes=""):
    for k, v in (("#c-name", name), ("#c-email", email), ("#c-mobile", mobile), ("#c-org", org), ("#c-notes", notes)):
        F(p, k).fill(v)
    if typ:
        F(p, "#c-type").select_option(label=typ)


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:300]); traceback.print_exc(limit=1)
        try:
            s.page.keyboard.press("Escape"); s.page.keyboard.press("Escape")
        except Exception:
            pass


with sync_playwright() as pw:
    s = session(pw, ROLE); p = s.page
    if run == "club_tcv":
        open_club(p)
    R.remove(f"DEEP-MEM-CON{T}-")
    add = lambda *a, **k: rec.add(s, *a, tag=T, route=k.pop("route", PAGE), **k)
    s.go(PAGE); p.wait_for_timeout(2000)
    def empty_and_limits():
        p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(800)
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(1200)
        m1 = msg_close(p); w = writes(s)
        add("Empty contact is refused", "validation", "Add contact; Save with nothing filled", "Not saved; Name is required", not w, f"writes: {w or 'none'}; message: {m1!r}; Save disabled: {dlg(p).get_by_role('button', name='Save').is_disabled() if dlg(p).count() else 'dialog closed'}", "High")
        if not dlg(p).count():
            p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(800)
        fill(p, "N" * 350, "not-an-email", "abc" * 30, org="O" * 350, notes="X" * 1500)
        lens = {k: len(F(p, v).input_value()) for k, v in (("name", "#c-name"), ("phone", "#c-mobile"), ("org", "#c-org"), ("notes", "#c-notes"))}
        F(p, "#c-name").fill(f"QA_TEST_ deep contact bad {STAMP}")
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(1500); m2 = msg_close(p)
        bad = Q(f"name='QA_TEST_ deep contact bad {STAMP}'")
        add("Length limits, wrong email, letters as phone", "validation", "Name 350 chars, Organisation 350, Notes 1500, Phone 90 letters, Email 'not-an-email'; Save", "Lengths stop at 200 / 200 / 1000 / 30; wrong email and a phone made of letters are refused",
            lens == {"name": 200, "phone": 30, "org": 200, "notes": 1000} and not bad, f"lengths kept {lens}; calls {writes(s, ok_only=False)}; message {m2!r}; saved row: {bad or 'none'}", "Medium", "not-an-email / abcabc...")
        if bad:
            R.created("contacts", bad[0]["id"], bad[0]["name"], "m_contacts.py validation case", "deleted at the end of the script")
        p.keyboard.press("Escape")
    case(empty_and_limits)

    def create():
        s.go(PAGE); p.wait_for_timeout(1500)
        p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(800)
        fill(p, A, MAIL, "5550107001", "Speaker", "QA_TEST_ Org " + XSS, "QA_TEST_ notes " + XSS + " Ünïcödé 日本語 ' \" &")
        s.mark(); dlg(p).get_by_role("button", name="Save").dblclick(); p.wait_for_timeout(2500); m = msg_close(p)
        posts = [a for a in writes(s) if a.startswith("POST")]
        rows = Q(f"name='{A}'")
        for r_ in rows:
            R.created("contacts", r_["id"], A, "m_contacts.py", "Contacts > Delete")
        main = p.locator("main").inner_text()
        ok = len(rows) == 1 and rows[0]["email"] == MAIL and rows[0]["mobile"] == "5550107001" and rows[0]["contact_type"].lower() == "speaker" and XSS in rows[0]["organisation"] and A in main and "<img" in main
        add("Create contact with every field", "functional", "Add contact: name, email, phone, type Speaker, organisation and notes with script text and non-English letters; double-click Save", "One row saved with the typed values; listed; script text shown as text",
            ok, f"posts: {posts}; message {m!r}; db: {rows}; in list: {A in main}; script shown as text: {'<img' in main}", "High", A)
        add("Double click on Save", "validation", "Same dialog: double-click Save", "One contact only", len(rows) == 1 and len(posts) <= 1, f"{len(posts)} create calls, {len(rows)} rows", "High")
    case(create)

    def edit():
        p.get_by_role("button", name=f"Edit {A}").click(); p.wait_for_timeout(800)
        back = {k: F(p, v).input_value() for k, v in (("email", "#c-email"), ("phone", "#c-mobile"), ("org", "#c-org"))}
        fill(p, A, MAIL, "5550107002", "Sponsor", "QA_TEST_ Org edited", "QA_TEST_ notes edited")
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); m = msg_close(p)
        rows = Q(f"name='{A}'")
        ok = rows and rows[0]["mobile"] == "5550107002" and rows[0]["contact_type"].lower() == "sponsor" and rows[0]["organisation"] == "QA_TEST_ Org edited" and rows[0]["notes"] == "QA_TEST_ notes edited" and back["email"] == MAIL
        add("Edit contact", "functional", "Edit the contact: the dialog shows the saved values; change phone, type, organisation, notes; Save", "Saved; database shows the new values", bool(ok), f"dialog showed {back}; writes {writes(s, ok_only=False)}; db {rows}", "High")
    case(edit)

    def filters_export():
        res = {}
        box = p.get_by_label("Search contacts by name, email, phone or organisation"); box.fill("QA_TEST_ Org edited"); p.wait_for_timeout(1500); res["search by organisation"] = A in p.locator("main").inner_text()
        box.fill("zz-none-zz"); box.press("Enter"); p.wait_for_timeout(3000); res["no match hides it"] = p.get_by_role("button", name=f"Edit {A}").count() == 0; res["no-match text"] = p.locator("main").inner_text()[-150:]; box.fill(""); box.press("Enter"); p.wait_for_timeout(2000)
        rsel(p, "All types", "Guest"); res["type Guest hides a Sponsor"] = A not in p.locator("main").inner_text()
        rsel(p, "All types", "Sponsor"); res["type Sponsor shows it"] = A in p.locator("main").inner_text()
        rsel(p, "All types", "All types")
        add("Search and type filter", "functional", "Search by organisation; search with no match; filter type Guest, then Sponsor", "Each filter shows or hides the QA contact correctly", all(v for v in res.values() if isinstance(v, bool)), str(res), "Medium")
        out = {}
        for b in ("Excel", "CSV"):
            try:
                with p.expect_download(timeout=30000) as d:
                    s.mark(); p.get_by_role("button", name=b, exact=True).click()
                f = DL / f"{run}-contacts-{d.value.suggested_filename}"; d.value.save_as(f); out[b] = f
            except Exception as e:
                out[b] = f"NO DOWNLOAD ({s.calls(False)}) {msg_close(p)}"
        import openpyxl
        x = out["Excel"]; c = out["CSV"]
        xr = [[str(v or "") for v in r] for r in openpyxl.load_workbook(x).active.iter_rows(values_only=True)] if not isinstance(x, str) else []
        cr = list(_csv.reader(io.open(c, encoding="utf-8-sig"))) if not isinstance(c, str) else []
        n = int(sql(f"select count(*) c from contacts where fk_club_id={CLUB}")[0]["c"])
        okx = any(A in r and MAIL in r for r in xr) and len(xr) - 1 == n; okc = any(A in r and MAIL in r for r in cr) and len(cr) - 1 == n
        add("Contacts export to Excel", "functional", "Contacts > Excel", "File downloads with one row per contact and the QA contact's values", okx, f"{x if isinstance(x, str) else x.name}: {len(xr) - 1} rows (db {n}); header {xr[:1]}; QA row {[r for r in xr if A in r][:1]}", "High")
        add("Contacts export to CSV", "functional", "Contacts > CSV", "File downloads with one row per contact and the QA contact's values", okc, f"{c if isinstance(c, str) else c.name}: {len(cr) - 1} rows (db {n}); QA row {[r for r in cr if A in r][:1]}", "High")
    case(filters_export)

    def duplicate_merge():
        p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(800)
        fill(p, B, MAIL, "5550107009", "Guest", "QA_TEST_ Org B", "QA_TEST_ notes B")
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); m = msg_close(p)
        refused = not Q(f"name='{B}'")
        add("Second contact with the same email is refused", "validation", "Add contact B with the same email as A", "Refused with a message; not saved", refused and "already exists" in m, f"message {m!r}; calls {writes(s, ok_only=False)}; saved: {not refused}", "Medium", MAIL)
        if refused:
            fill(p, B, MAIL.replace("contact", "contactb"), "5550107002", "Guest", "QA_TEST_ Org B", "QA_TEST_ notes B")
            s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); m = msg_close(p)
        rb = Q(f"name='{B}'")
        for r_ in rb:
            R.created("contacts", r_["id"], B, "m_contacts.py", "merged into contact A or Contacts > Delete")
        if not rb:
            p.keyboard.press("Escape"); return
        ida = Q(f"name='{A}'")[0]["id"]; idb = rb[0]["id"]
        p.get_by_role("button", name="Find duplicates").click(); p.wait_for_timeout(2500)
        d = dlg(p); txt = d.inner_text()
        grp = d.locator("section", has_text=A)
        offered = grp.count() == 1 and B in grp.inner_text()
        others = d.locator("section").count() - grp.count()
        if not offered:
            add("Find duplicates offers the two QA contacts", "functional", "Find duplicates", "A and B are offered as one group", False, txt[:500], "High"); p.keyboard.press("Escape"); return
        # keep A (first column), but take the phone and notes from B
        grp.locator('input[type=radio]').first.check()
        for t_ in ("Email", "Notes"):
            r_ = grp.get_by_label(re.compile(f"^{t_} from {re.escape(B)}$"))
            if r_.count():
                r_.check()
        labels = grp.locator("tbody th").all_inner_texts()
        s.mark(); grp.get_by_role("button", name="Merge into one contact").click(); p.wait_for_timeout(3000); m = msg_close(p)
        p.keyboard.press("Escape")
        ra = Q(f"pk_contact_id={ida}"); rb2 = Q(f"pk_contact_id={idb}")
        log = sql(f"select pk_merge_id, fk_survivor_contact_id, merged_contact_id, left(merged_snapshot,160) snap, field_sources from contact_merge_log where fk_survivor_contact_id={ida}")
        ok = ra and not rb2 and ra[0]["email"] == MAIL.replace("contact", "contactb") and ra[0]["notes"] == "QA_TEST_ notes B" and ra[0]["organisation"] == "QA_TEST_ Org edited" and len(log) == 1 and log[0]["merged_contact_id"] == str(idb)
        add("Merge two QA contacts", "functional", f"Find duplicates: group with A and B (other groups shown: {others}); B has another email and the same phone as A; keep A, take Email and Notes from B; Merge into one contact",
            "B is gone; A keeps its own name and organisation and takes B's email and notes; the merge is logged with a copy of B", bool(ok), f"fields offered {labels}; calls {writes(s, ok_only=False)}; message {m!r}; A now {ra}; B now {rb2 or 'gone'}; log {log}", "High")
        s.go(PAGE); p.wait_for_timeout(1500); p.get_by_role("button", name=f"Edit {A}").click(); p.wait_for_timeout(1500)
        h = dlg(p).inner_text()
        add("Merge history on the kept contact", "functional", "Open contact A again", "The dialog lists 'Merged into this contact' with B's old values", "Merged into this contact" in h and B in h, h[-400:].replace("\n", " | "), "Medium")
        p.keyboard.press("Escape")
    case(duplicate_merge)

    def groups_friends():
        s.go(PAGE); p.wait_for_timeout(1500)
        g = p.get_by_label("New group"); g.fill(G); s.mark(); g.press("Enter"); p.wait_for_timeout(1500)
        if not sql(f"select 1 from contact_groups where name='{G}'"):
            p.locator('button[aria-label="Add group"], button:has-text("Add")').last.click(); p.wait_for_timeout(1500)
        gr = sql(f"select pk_contact_group_id id from contact_groups where fk_club_id={CLUB} and name='{G}'"); m = msg_close(p)
        if gr:
            R.created("contact_groups", gr[0]["id"], G, "m_contacts.py", "Contacts > Groups > Delete")
        p.get_by_role("button", name=f"Edit {A}").click(); p.wait_for_timeout(800)
        dlg(p).locator("label", has_text=G).click(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); msg_close(p)
        ida = Q(f"name='{A}'")[0]["id"]
        gm = sql(f"select count(*) c from contact_group_members where fk_contact_id={ida} and fk_contact_group_id={gr[0]['id'] if gr else 0}")[0]["c"]
        rsel(p, "All groups", G); flt = A in p.locator("main").inner_text()
        rsel(p, "All groups", "All groups")
        p.get_by_role("button", name=f"Rename {G}").click(); p.wait_for_timeout(500); p.get_by_label("Group name").fill(G + " ren"); p.get_by_role("button", name="Save name").click(); p.wait_for_timeout(1500); mr = msg_close(p)
        ren = sql(f"select name from contact_groups where pk_contact_group_id={gr[0]['id']}") if gr else []
        add("Contact groups: add, put a contact in, filter, rename", "functional", f"Groups: add '{G}'; edit contact A and tick the group; filter by the group; rename the group", "Group saved; membership saved; filter shows A; new name saved",
            bool(gr) and gm == "1" and flt and ren and ren[0]["name"] == G + " ren", f"group {gr} {m!r}; membership rows {gm}; filter shows A: {flt}; name now {ren}", "High", G)
        s.mark(); p.get_by_role("button", name=f"Delete {G} ren").click(); p.wait_for_timeout(800)
        dt = dlg(p).inner_text(); dlg(p).get_by_role("button", name=re.compile("^Delete")).click(); p.wait_for_timeout(2000); msg_close(p)
        left = sql(f"select count(*) c from contact_groups where pk_contact_group_id={gr[0]['id']}")[0]["c"]; still = Q(f"pk_contact_id={ida}")
        add("Delete a contact group", "functional", "Groups: Delete the QA group; confirm", "Group gone; its contacts stay", left == "0" and bool(still), f"confirm text {dt[:160]!r}; group rows {left}; contact A still there: {bool(still)}", "High")
        # friends
        s.go(PAGE + "/friends"); p.wait_for_timeout(1500)
        p.get_by_role("button", name="Add friend").first.click(); p.wait_for_timeout(800)
        typ = F(p, "#c-type").input_value() if dlg(p).locator("select").count() else "(no type field)"
        fill(p, FR, "", "5550107003", None, "QA_TEST_ Org F", "QA_TEST_ friend")
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); msg_close(p)
        rf = Q(f"name='{FR}'")
        for r_ in rf:
            R.created("contacts", r_["id"], FR, "m_contacts.py", "Friends of the club > Delete")
        onf = FR in p.locator("main").inner_text()
        sysg = sql(f"select g.name, g.system_key from contact_group_members m join contact_groups g on g.pk_contact_group_id=m.fk_contact_group_id where m.fk_contact_id={rf[0]['id']}") if rf else []
        s.go(PAGE); p.wait_for_timeout(1500); rsel(p, "All types", "Friend of the club"); onc = FR in p.locator("main").inner_text() and A not in p.locator("main").inner_text()
        add("Friends of the club: add a friend", "functional", "Friends of the club > Add friend (type preset " + str(typ) + "); then Contacts filtered by type Friend of the club", "Saved as type friend; listed on the Friends page and in Contacts under that type; placed in the Friends of the club group",
            bool(rf) and "friend" in rf[0]["contact_type"].lower() and onf and onc, f"db {rf}; on Friends page: {onf}; in Contacts under the Friend type only: {onc}; groups: {sysg}", "High", FR, route=PAGE + "/friends")
    case(groups_friends)

    def importer():
        f = DL / f"QA_TEST_import_{STAMP}.csv"
        f.write_text(f"Name,Email,Phone,Type,Organisation,Notes\nQA_TEST_ deep import one {STAMP},qa+deep+imp1+{STAMP}@kaizeninfotech.com,5550107011,Partner,QA_TEST_ Imp Org,first\n{A},{MAIL},5550107002,Guest,,duplicate of A\n,,,,,row without a name\nQA_TEST_ deep import bad {STAMP},not-an-email,,Wizard,,bad email and type\n", encoding="utf-8")
        s.go(PAGE); p.wait_for_timeout(1500); p.get_by_role("button", name="Import", exact=True).first.click(); p.wait_for_timeout(800)
        s.mark(); dlg(p).locator('input[type=file]').set_input_files(str(f)); p.wait_for_timeout(2500)
        prev = dlg(p).inner_text().replace("\n", " | ")
        c1 = s.calls(False)
        b = dlg(p).get_by_role("button", name=re.compile("^Import"))
        s.mark(); b.last.click(); p.wait_for_timeout(3000)
        after = (dlg(p).inner_text() if dlg(p).count() else "") + msg_close(p)
        rows = Q(f"name like 'QA_TEST_ deep import % {STAMP}'"); dupa = Q(f"name='{A}'")
        for r_ in rows:
            R.created("contacts", r_["id"], r_["name"], "m_contacts.py import", "Contacts > Delete")
        good = [r_ for r_ in rows if "one" in r_["name"]]
        ok = len(good) == 1 and good[0]["contact_type"].lower() == "partner" and len(dupa) == 1 and not any(r_["email"] == "not-an-email" for r_ in rows)
        add("Import contacts from a CSV", "functional", "Import a 4-row CSV: one new contact, one duplicate of A, one row without a name, one with a bad email and unknown type", "Preview counts the rows; the new one is added as Partner; the duplicate and the bad rows are skipped and reported",
            ok, f"preview: {prev[-420:]} ({c1}); after: {after[-300:]!r} ({s.calls(False)}); imported rows {rows}; copies of A: {len(dupa)}", "High", f.name)
        p.keyboard.press("Escape")
    case(importer)

    def blocked_and_phone():
        rec.add(s, "Guest invite prompts (Schedule)", "functional", "Contacts > Guest invite prompts: pick a meeting date and Schedule", "Members get a nudge on the send day", False, "Not scheduled: the prompt goes to every member of the club and real people are members here.",
                route=PAGE, blocked="would notify real members; the send cannot be limited to QA accounts", tag=T)
        s.go(PAGE); p.wait_for_timeout(1200); p.get_by_role("button", name="Invite to an event").click(); p.wait_for_timeout(1500); t = dlg(p).inner_text().replace("\n", " | "); p.keyboard.press("Escape")
        rec.add(s, "Invite contacts to an event", "functional", "Contacts > Invite to an event", "Pick an event and contact groups; an invitation is created", False, t[:300], route=PAGE,
                blocked="needs an upcoming event (owned by the Communication tester) and creates an email to the group; opened the dialog only", tag=T)
        m = session(pw, ROLE, mobile=True)
        if run == "club_tcv":
            open_club(m.page)
        m.go(PAGE); m.page.wait_for_timeout(2000); ov = m.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        m.page.get_by_role("button", name="Add contact").first.click(); m.page.wait_for_timeout(800)
        box = m.page.locator('[role=dialog]').last.bounding_box(); sv = m.page.locator('[role=dialog]').last.get_by_role("button", name="Save").is_visible()
        rec.add(m, "Phone width (390)", "responsive", "Contacts at 390 px; open Add contact", "No sideways scroll; the dialog fits and Save is reachable", ov <= 4 and box and box["width"] <= 392 and sv, f"sideways overflow {ov}px; dialog {box}; Save visible {sv}", "Low", route=PAGE, tag=T)
        m.close()
    case(blocked_and_phone)

    def access():
        ida = Q(f"name='{A}'")[0]["id"]
        o = session(pw, "QA_CA2")
        r1 = api(o, "GET", f"/api/clubs/{CLUB}/contacts"); r2 = api(o, "POST", f"/api/clubs/{CLUB}/contacts", {"name": f"QA_TEST_ deep contact hack {STAMP}", "contactType": "guest", "groupIds": []})
        r3 = api(o, "PUT", f"/api/clubs/{CLUB}/contacts/{ida}", {"name": "QA_TEST_ hacked", "contactType": "guest", "groupIds": []}); r4 = api(o, "DELETE", f"/api/clubs/{CLUB}/contacts/{ida}")
        r5 = api(o, "GET", f"/api/clubs/{CLUB}/contacts/duplicates"); r6 = api(o, "PUT", f"/api/clubs/31766/contacts/{ida}", {"name": "QA_TEST_ hacked via own club", "contactType": "guest", "groupIds": []})
        hack = Q(f"name like 'QA_TEST_ deep contact hack%' or name like 'QA_TEST_ hacked%'"); still = Q(f"pk_contact_id={ida}")
        rec.add(o, "Another club's admin cannot read or change contacts", "authz", f"As QA_TEST_ Club Admin Two (club 31766): list, create, edit, delete, duplicates on club {CLUB}; edit contact A through the address of their own club",
                "All refused (403 / 404); nothing changed", all(r[0] in (401, 403, 404) for r in (r1, r2, r3, r4, r5, r6)) and not hack and still and still[0]["name"] == A,
                f"list {r1[0]}; create {r2[0]}; edit {r3[0]}; delete {r4[0]}; duplicates {r5[0]}; edit through own club {r6[0]} {r6[1][:80]}; rogue rows {hack or 'none'}; A still '{still[0]['name'] if still else 'GONE'}'", "Critical", route="/api/clubs/{id}/contacts", tag=T)
        o.close()
    case(access)

    def delete_all():
        s.go(PAGE); p.wait_for_timeout(1500)
        mine = Q("name like 'QA_TEST_ deep %'"); done = []  # every leftover of this script, also from an earlier broken run
        for r_ in mine:
            b = p.get_by_role("button", name=f"Delete {r_['name']}")
            if not b.count():
                continue
            s.mark(); b.first.click(); p.wait_for_timeout(700); t = dlg(p).inner_text(); dlg(p).get_by_role("button", name=re.compile("^Delete")).click(); p.wait_for_timeout(1800); msg_close(p); done.append(r_["name"])
        left = Q("name like 'QA_TEST_ deep %'"); gl = sql(f"select count(*) c from contact_group_members m left join contacts c on c.pk_contact_id=m.fk_contact_id where c.pk_contact_id is null")[0]["c"]
        ui = [n for n in (A, FR) if n in p.locator("main").inner_text()]
        add("Delete contacts", "functional", f"Delete each QA contact ({len(mine)}) with its Delete button; confirm", "Gone from the list and from the database; no orphan group rows", not left and not ui and gl == "0", f"deleted {done}; rows left {left or 'none'}; still on screen {ui or 'none'}; orphan group-member rows {gl}", "High")
    case(delete_all)

    def delete_groups():
        s.go(PAGE); p.wait_for_timeout(1500)
        for g_ in sql(f"select name from contact_groups where fk_club_id={CLUB} and name like 'QA_TEST_ deep group%'"):
            b = p.get_by_role("button", name=f"Delete {g_['name']}", exact=True)
            if b.count():
                b.click(); p.wait_for_timeout(700); dlg(p).get_by_role("button", name=re.compile("^Delete")).click(); p.wait_for_timeout(1500); msg_close(p)
        print("groups left:", sql(f"select name from contact_groups where fk_club_id={CLUB} and name like 'QA_TEST_ deep group%'"))
    case(delete_groups)
    print("TALLY", rec.tally)
    s.close()
