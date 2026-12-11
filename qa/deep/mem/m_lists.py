"""Member lists: tags, custom profile fields, smart lists (filter, save, open, export, email draft, update, delete).
usage: python m_lists.py <QA member id in ROW Test Club>      (club admin of ROW Test Club; the member is the one m_members.py made)"""
import sys, re, io, csv as _csv, json, traceback
from common import *

MID = int(sys.argv[1]); CLUB = 31753
PAGE = "/club-admin-dashboard/member-lists"
me = sql(f"select MemberName, EmailId from member_master_profile where pk_member_master_profile_id={MID}")[0]
assert me["MemberName"].startswith("QA TEST deep"), me
TAG, TAG2, FT, FC, LIST = f"QA_TEST_ deep tag {STAMP}", f"QA_TEST_ deep tag {STAMP} ed", f"QA_TEST_ deep text {STAMP}", f"QA_TEST_ deep choice {STAMP}", f"QA_TEST_ deep list {STAMP}"
rec = Rec("LST", "member-lists", "club_admin", "Signed in as the ROW Test Club admin; page opened by address (menu item is switched off). ")


def dlg(p):
    return p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name="OK", exact=True)
        if ok.count() and (t.startswith("Error") or t.startswith("Done")):
            ok.click(); p.wait_for_timeout(500); return t
    return ""


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:300]); traceback.print_exc(limit=1)
        for _ in range(3):
            msg_close(s.page); s.page.keyboard.press("Escape")


def tab(p, name):
    p.locator(f'button:has-text("{name}"), [role=tab]:has-text("{name}")').locator("visible=true").first.click(); p.wait_for_timeout(1200)


with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    R.remove("DEEP-MEM-LST-")
    add = lambda *a, **k: rec.add(s, *a, route=k.pop("route", PAGE), **k)
    s.go(PAGE); p.wait_for_timeout(2000)

    def tags():
        tab(p, "Tags and fields"); p.get_by_role("button", name="Add tag").click(); p.wait_for_timeout(700)
        sv = dlg(p).get_by_role("button", name="Save"); dis = sv.is_disabled()
        s.mark()
        if not dis:
            sv.click(); p.wait_for_timeout(1000)
        m0 = msg_close(p); w0 = writes(s)
        p.fill("#tag-name", "T" * 300); ln = len(p.input_value("#tag-name"))
        add("Tag: empty name refused, length limit", "validation", "Tags and fields > Add tag; Save with no name; then type 300 characters", "Not saved; name stops at 50", not w0 and ln == 50, f"Save disabled when empty: {dis}; message {m0!r}; writes {w0 or 'none'}; name kept {ln} chars", "Medium")
        p.fill("#tag-name", TAG); p.fill("#tag-color", "#aa3311")
        s.mark(); dlg(p).get_by_role("button", name="Save").dblclick(); p.wait_for_timeout(2500); m = msg_close(p)
        rows = sql(f"select pk_club_tag_id id, name, color from club_tags where fk_club_id={CLUB} and name='{TAG}'")
        for r_ in rows:
            R.created("club_tags", r_["id"], TAG, "m_lists.py", "Member lists > Tags and fields > Delete")
        add("Tag: create (double click on Save)", "functional", f"Add tag '{TAG}', colour #aa3311; double-click Save", "One tag saved with name and colour; listed", len(rows) == 1 and rows[0]["color"].lower() == "#aa3311" and TAG in p.locator("main").inner_text(),
            f"calls {writes(s, ok_only=False)}; message {m!r}; db {rows}", "High", TAG)
        # duplicate name + script text
        p.get_by_role("button", name="Add tag").click(); p.wait_for_timeout(700); p.fill("#tag-name", TAG); s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2000); md = msg_close(p)
        n = sql(f"select count(*) c from club_tags where fk_club_id={CLUB} and name='{TAG}'")[0]["c"]
        if dlg(p).count():
            p.keyboard.press("Escape")
        add("Tag: same name twice is refused", "validation", "Add tag with the same name again", "Refused with a message; still one tag", n == "1", f"message {md!r}; tags with this name: {n}", "Medium")
        xs = f"QA_TEST_ {XSS} {STAMP}"
        p.get_by_role("button", name="Add tag").click(); p.wait_for_timeout(700); p.fill("#tag-name", xs); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2000); msg_close(p)
        xr = sql(f"select pk_club_tag_id id, name from club_tags where fk_club_id={CLUB} and name like 'QA_TEST_ <img%{STAMP}'")
        shown = "<img src=x" in p.locator("main").inner_text()
        if xr:
            R.created("club_tags", xr[0]["id"], xr[0]["name"], "m_lists.py script-text tag", "deleted in the same case")
            p.get_by_role("button", name=re.compile("^Delete QA_TEST_ <img")).click(); p.wait_for_timeout(700); dlg(p).get_by_role("button", name=re.compile("^Delete")).click(); p.wait_for_timeout(1500); msg_close(p)
        xl = sql(f"select count(*) c from club_tags where fk_club_id={CLUB} and name like 'QA_TEST_ <img%{STAMP}'")[0]["c"]
        add("Tag: script text in the name", "validation", "Add a tag named with an <img onerror> tag; look at the list; delete it", "Saved and shown as plain text (or refused); deleted again", (not xr or shown) and xl == "0", f"saved {xr or 'refused'}; shown as text {shown}; left after delete {xl}", "High")
        p.get_by_role("button", name=f"Edit {TAG}", exact=True).click(); p.wait_for_timeout(700); back = p.input_value("#tag-name"); p.fill("#tag-name", TAG2); p.fill("#tag-color", "#116633")
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2000); msg_close(p)
        r2 = sql(f"select name, color from club_tags where pk_club_tag_id={rows[0]['id']}")
        add("Tag: edit name and colour", "functional", "Edit the tag: new name and colour; Save", "Dialog shows the saved name; new values saved", back == TAG and r2[0]["name"] == TAG2 and r2[0]["color"].lower() == "#116633", f"dialog showed {back!r}; calls {writes(s, ok_only=False)}; db {r2}", "High")
    case(tags)

    def fields():
        tab(p, "Tags and fields"); p.get_by_role("button", name="Add field").click(); p.wait_for_timeout(700)
        sv = dlg(p).get_by_role("button", name="Save"); dis = sv.is_disabled(); s.mark()
        if not dis:
            sv.click(); p.wait_for_timeout(1000)
        m0 = msg_close(p); w0 = writes(s)
        p.fill("#pf-label", "F" * 300); ln = len(p.input_value("#pf-label"))
        p.select_option("#pf-type", label="Choice"); p.wait_for_timeout(400); p.fill("#pf-label", f"QA_TEST_ deep nochoice {STAMP}")
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(1500); m1 = msg_close(p)
        noopt = sql(f"select pk_profile_field_id id from club_profile_fields where label='QA_TEST_ deep nochoice {STAMP}'")
        add("Profile field: empty name, length limit, Choice with no options", "validation", "Add field; Save with no name; 300 characters in Name; type Choice with no options, Save", "None saved; name stops at 100; Choice needs options",
            not w0 and ln == 100 and not noopt, f"empty: Save disabled {dis}, message {m0!r}; name kept {ln}; Choice without options: {m1!r}, saved {noopt or 'no'}", "Medium")
        if noopt:
            R.created("club_profile_fields", noopt[0]["id"], "QA_TEST_ deep nochoice", "m_lists.py", "deleted at the end")
        if not dlg(p).count():
            p.get_by_role("button", name="Add field").click(); p.wait_for_timeout(700); p.select_option("#pf-type", label="Choice")
        p.fill("#pf-label", FC); p.fill("#pf-options", "QA Red\nQA Green\n" + XSS); p.select_option("#pf-vis", label="Club members"); p.fill("#pf-order", "91")
        s.mark(); dlg(p).get_by_role("button", name="Save").dblclick(); p.wait_for_timeout(2500); msg_close(p)
        p.get_by_role("button", name="Add field").click(); p.wait_for_timeout(700); p.fill("#pf-label", FT); p.select_option("#pf-type", label="Text"); p.fill("#pf-order", "-5")
        dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); mneg = msg_close(p)
        if dlg(p).count():
            p.fill("#pf-order", "92"); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); msg_close(p)
        rows = sql(f"select pk_profile_field_id id, label, field_type, options_json, visibility, sort_order from club_profile_fields where fk_club_id={CLUB} and label in ('{FC}','{FT}') order by label")
        for r_ in rows:
            R.created("club_profile_fields", r_["id"], r_["label"], "m_lists.py", "Member lists > Tags and fields > Delete")
        c = [r_ for r_ in rows if r_["label"] == FC]
        add("Profile field: create Choice and Text fields", "functional", f"Add field '{FC}' (Choice: QA Red, QA Green and a script-text option; Club members; order 91, double-click Save) and '{FT}' (Text, order -5)", "One row each with type, options, visibility and order; a negative order is refused or stored as typed",
            len(rows) == 2 and len(c) == 1 and "QA Green" in c[0]["options_json"] and c[0]["sort_order"] == "91" and c[0]["visibility"].lower() != "admin", f"db {rows}; message on order -5: {mneg!r}", "High")
        p.get_by_role("button", name=f"Edit {FT}", exact=True).click(); p.wait_for_timeout(700); typ_locked = p.locator("#pf-type").is_disabled(); p.fill("#pf-label", FT + " ed"); p.select_option("#pf-vis", label="Club members")
        s.mark(); dlg(p).get_by_role("button", name="Save").click(); p.wait_for_timeout(2000); msg_close(p)
        r2 = sql(f"select label, visibility, field_type from club_profile_fields where pk_profile_field_id={[r_ for r_ in rows if r_['label'] == FT][0]['id']}")
        add("Profile field: edit", "functional", "Edit the Text field: rename, visible to Club members", "Saved", r2[0]["label"] == FT + " ed" and r2[0]["visibility"].lower() != "admin", f"type locked on edit: {typ_locked}; calls {writes(s, ok_only=False)}; db {r2}", "High")
    case(fields)

    def assign():
        tab(p, "Lists"); p.locator(f'button[aria-label^="Edit tags and fields of {me["MemberName"]}"]').click(); p.wait_for_timeout(1500)
        d = dlg(p); dump = d.inner_text().replace("\n", " | ")
        d.get_by_text(TAG2, exact=True).click()
        d.get_by_label(FT + " ed").fill("QA_TEST_ value " + XSS)
        ch = d.get_by_label(FC); kind = ch.evaluate("e => e.tagName")
        if kind == "SELECT":
            opts = ch.locator("option").all_inner_texts(); ch.select_option(label="QA Green")
        else:
            opts = [kind]; ch.click(); p.get_by_role("option", name="QA Green").click()
        s.mark(); d.get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); m = msg_close(p)
        ta = sql(f"select t.name from club_tag_assignments a join club_tags t on t.pk_club_tag_id=a.fk_club_tag_id where a.entity_id={MID} and a.entity_type like 'member%'")
        st, body = api(s, "GET", f"/api/clubs/{CLUB}/members/{MID}/profile-fields")
        rowtxt = p.locator("tr", has_text=me["MemberName"]).first.inner_text()
        ok = any(t_["name"] == TAG2 for t_ in ta) and "QA_TEST_ value" in body and "QA Green" in body and TAG2 in rowtxt
        add("Give a member a tag and profile field values", "functional", "Lists > Edit tags and fields of the QA member: tick the QA tag, type a Text value with script text, choose QA Green; Save", "Tag assignment and both values saved; the tag chip shows in the member's row; script-text option listed as text",
            ok, f"dialog: {dump[:260]}; choice options {opts}; calls {writes(s, ok_only=False)}; {m!r}; tag rows {ta}; field values {body[:300]}; row: {rowtxt[:120]!r}", "High")
        p.locator(f'button[aria-label^="Edit tags and fields of {me["MemberName"]}"]').click(); p.wait_for_timeout(1500); d = dlg(p)
        v = d.get_by_label(FT + " ed").input_value(); d.get_by_label(FT + " ed").fill("V" * 1500); vl = len(d.get_by_label(FT + " ed").input_value())
        d.get_by_label(FT + " ed").fill("QA_TEST_ value edited"); s.mark(); d.get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); msg_close(p)
        st, body = api(s, "GET", f"/api/clubs/{CLUB}/members/{MID}/profile-fields")
        add("Profile field value: shown again, length limit, edit", "functional", "Open the dialog again: the saved value is there; type 1500 characters; then save a new value", "Saved value shown; long text limited; new value saved", "QA_TEST_ value" in v and vl <= 1000 and "QA_TEST_ value edited" in body, f"dialog showed {v!r}; 1500 chars kept {vl}; now {body[:200]}", "Medium")
    case(assign)

    lid = {}

    def smart():
        s.go(PAGE); p.wait_for_timeout(2000)
        before = p.locator("main tbody tr").count()
        p.locator("main").get_by_role("button", name=TAG2, exact=True).click(); p.wait_for_timeout(500)
        s.mark(); p.get_by_role("button", name="Apply filter").click(); p.wait_for_timeout(2500)
        names = p.locator("main tbody tr").all_inner_texts()
        okf = len(names) == 1 and me["MemberName"] in names[0]
        add("Smart list filter by tag", "functional", f"Filter members: pick tag '{TAG2}'; Apply filter", "Only the QA member (the one member with this tag) is listed", okf, f"rows before {before}; after {len(names)}: {[n[:50] for n in names[:3]]}; calls {s.calls(False)}", "High")
        p.get_by_role("button", name="Add field condition").click(); p.wait_for_timeout(500)
        cond = p.locator('div.grid:has(button[aria-label="Remove condition"])').last

        def pick(i, option):
            """The filter uses custom drop-downs: open the i-th one of the condition row and click the option."""
            cond.locator("button").nth(i).click(); p.wait_for_timeout(400)
            opts = p.get_by_role("option").all_inner_texts()
            (p.get_by_role("option", name=option, exact=True) if option else p.get_by_role("option").first).click(); p.wait_for_timeout(400)
            return opts
        pick(0, FC); conds = pick(1, None); vals = pick(2, "QA Red")
        p.get_by_role("button", name="Apply filter").click(); p.wait_for_timeout(2500); none = p.locator("main tbody tr").count(); empty = "No members match this filter" in p.locator("main").inner_text()
        pick(2, "QA Green")
        p.get_by_role("button", name="Apply filter").click(); p.wait_for_timeout(2500); one = p.locator("main tbody tr").all_inner_texts()
        add("Smart list filter by profile field", "functional", f"Add field condition '{FC}' = QA Red (member has QA Green), Apply; then = QA Green, Apply", "QA Red: nobody, with the empty message; QA Green: the QA member only",
            (none == 0 or empty) and len(one) == 1 and me["MemberName"] in one[0], f"conditions offered {conds}; values offered {vals}; with QA Red: {none} rows, empty message {empty}; with QA Green: {[n[:50] for n in one]}", "High")
        p.get_by_role("button", name="Save as list").click(); p.wait_for_timeout(600)
        dis = dlg(p).get_by_role("button", name="Save").is_disabled(); p.fill("#list-name", "L" * 300); ln = len(p.input_value("#list-name")); p.fill("#list-name", LIST)
        s.mark(); dlg(p).get_by_role("button", name="Save").dblclick(); p.wait_for_timeout(2500); m = msg_close(p)
        rows = sql(f"select pk_smart_list_id id, name, filter_json from club_smart_lists where fk_club_id={CLUB} and name='{LIST}'")
        for r_ in rows:
            R.created("club_smart_lists", r_["id"], LIST, "m_lists.py", "Member lists > Saved lists > Delete"); lid["id"] = r_["id"]
        add("Save the filter as a list", "functional", f"Save as list: Save is disabled with no name; 300 characters stop at 100; name '{LIST}'; double-click Save", "One saved list holding the tag and the field condition",
            dis and ln == 100 and len(rows) == 1 and "QA Green" in rows[0]["filter_json"], f"Save disabled when empty {dis}; name kept {ln}; calls {writes(s, ok_only=False)}; {m!r}; db {rows}", "High", LIST)
        # open it fresh
        s.go(PAGE); p.wait_for_timeout(2000); p.locator("li button", has_text=LIST).first.click(); p.wait_for_timeout(2500)
        names = p.locator("main tbody tr").all_inner_texts()
        st, body = api(s, "GET", f"/api/clubs/{CLUB}/smart-lists/{lid['id']}/members")
        add("Open the saved list", "functional", "Reload the page; click the saved list", "The list returns exactly the QA member, in the screen and in the API", len(names) == 1 and me["MemberName"] in names[0] and body.count('"memberId"') <= 1 and str(MID) in body,
            f"screen rows {[n[:50] for n in names]}; API {st} {body[:200]}", "High")
        try:
            with p.expect_download(timeout=30000) as d:
                p.get_by_role("button", name="Export CSV").click()
            f = DL / f"smartlist-{d.value.suggested_filename}"; d.value.save_as(f)
            cr = list(_csv.reader(io.open(f, encoding="utf-8-sig")))
            add("Export the list to CSV", "functional", "Open the list; Export CSV", "File with a header and the one QA member, with tag and field values", len(cr) == 2 and me["EmailId"] in ",".join(cr[1]), f"{f.name}: {cr[:3]}", "High")
        except Exception as e:
            add("Export the list to CSV", "functional", "Open the list; Export CSV", "A CSV downloads", False, f"no download: {str(e)[:120]}; {msg_close(p)}", "High")
        p.get_by_role("button", name="Email this list").click(); p.wait_for_timeout(700); p.fill("#email-subject", f"QA_TEST_ deep list email {STAMP}")
        s.mark(); dlg(p).get_by_role("button", name="Create draft").click(); p.wait_for_timeout(3000); t = dlg(p).inner_text().replace("\n", " | ") if dlg(p).count() else msg_close(p)
        dr = sql(f"select pk_mass_email_id id, Status, TotalRecipients, SentCount, RecipientType from club_mass_emails where fk_club_id={CLUB} and Subject='QA_TEST_ deep list email {STAMP}'")
        rc = sql(f"select fk_member_id, Email, Status from club_mass_email_recipients where fk_mass_email_id={dr[0]['id']}") if dr else []
        if dr:
            R.created("club_mass_emails", dr[0]["id"], f"QA_TEST_ deep list email {STAMP}", "m_lists.py Email this list (draft, not sent)", "delete the draft in Communication > Mass Email")
        add("Email this list (draft only, nothing sent)", "functional", "Open the list; Email this list; subject; Create draft. The draft is NOT sent.", "A mass email draft addressed to the list's one member; status draft; nothing sent",
            len(dr) == 1 and dr[0]["Status"].lower().startswith("draft") and dr[0]["SentCount"] in ("0", "NULL") and len(rc) == 1 and rc[0]["fk_member_id"] == str(MID), f"dialog {t[:200]!r}; calls {writes(s, ok_only=False)}; draft {dr}; recipients {rc}", "High")
        p.keyboard.press("Escape"); msg_close(p)
        p.locator("main").get_by_role("button", name=re.compile("All members")).first.click(); p.wait_for_timeout(400); p.get_by_role("option", name="Honorary", exact=True).click(); p.wait_for_timeout(400)
        s.mark(); p.get_by_role("button", name="Update list").click(); p.wait_for_timeout(2500); m = msg_close(p)
        r2 = sql(f"select filter_json, modified_date from club_smart_lists where pk_smart_list_id={lid['id']}"); n2 = p.locator("main tbody tr").count()
        add("Update the list", "functional", "Open the list; set Member type Honorary; Update list", "Filter saved on the same list; the QA member (not honorary) drops out", "onorary" in r2[0]["filter_json"] and n2 == 0, f"calls {writes(s, ok_only=False)}; {m!r}; db {r2}; rows now {n2}", "High")
    case(smart)

    def access():
        o = session(pw, "QA_CA2"); L = lid.get("id", 0)
        tid = sql(f"select pk_club_tag_id id from club_tags where name='{TAG2}'")[0]["id"]
        calls = {"tags list": api(o, "GET", f"/api/clubs/{CLUB}/tags"), "tag create": api(o, "POST", f"/api/clubs/{CLUB}/tags", {"name": f"QA_TEST_ deep hack {STAMP}", "color": "#000000"}),
                 "tag delete": api(o, "DELETE", f"/api/clubs/{CLUB}/tags/{tid}"), "tag delete through own club": api(o, "DELETE", f"/api/clubs/31766/tags/{tid}"),
                 "member tags": api(o, "PUT", f"/api/clubs/{CLUB}/members/{MID}/tags", {"tagIds": []}), "other club's member through own club": api(o, "PUT", f"/api/clubs/31766/members/{MID}/tags", {"tagIds": []}),
                 "field values read": api(o, "GET", f"/api/clubs/{CLUB}/members/{MID}/profile-fields"), "field values read through own club": api(o, "GET", f"/api/clubs/31766/members/{MID}/profile-fields"),
                 "lists": api(o, "GET", f"/api/clubs/{CLUB}/smart-lists"), "list members": api(o, "GET", f"/api/clubs/{CLUB}/smart-lists/{L}/members"), "list members through own club": api(o, "GET", f"/api/clubs/31766/smart-lists/{L}/members"),
                 "list export": api(o, "GET", f"/api/clubs/{CLUB}/smart-lists/{L}/export"), "list delete": api(o, "DELETE", f"/api/clubs/{CLUB}/smart-lists/{L}"), "list delete through own club": api(o, "DELETE", f"/api/clubs/31766/smart-lists/{L}"),
                 "preview": api(o, "POST", f"/api/clubs/{CLUB}/smart-lists/preview", {})}
        bad = {k: v[0] for k, v in calls.items() if v[0] not in (401, 403, 404)}
        leak = "QA_TEST_ value" in calls["field values read through own club"][1]
        ta = sql(f"select count(*) c from club_tag_assignments where entity_id={MID} and fk_club_tag_id={tid}")[0]["c"]; hk = sql(f"select count(*) c from club_tags where name='QA_TEST_ deep hack {STAMP}'")[0]["c"]
        ls = sql(f"select count(*) c from club_smart_lists where pk_smart_list_id={L}")[0]["c"]
        rec.add(o, "Another club's admin cannot use this club's tags, fields and lists", "authz", "As QA_TEST_ Club Admin Two (club 31766): 15 read and write calls on club 31753's tags, member tags, field values, lists; and the same ids through the address of their own club",
                "Every call refused; tag, assignment and list unchanged", not bad and ta == "1" and hk == "0" and ls == "1" and not leak, f"answers {{k: v[0] for k, v in calls.items()}} -> not refused: {bad or 'none'}; " + str({k: v[0] for k, v in calls.items()}) + f"; tag still on member {ta}; rogue tag {hk}; list still there {ls}; value leaked {leak}", "Critical", route="/api/clubs/{id}/tags, /smart-lists")
        o.close()
        m = session(pw, "club_admin", mobile=True); m.go(PAGE); m.page.wait_for_timeout(2500); ov = m.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        rec.add(m, "Phone width (390)", "responsive", "Member lists at 390 px", "No sideways scroll; filter and Save as list reachable", ov <= 4 and m.page.get_by_role("button", name="Save as list").is_visible(), f"sideways overflow {ov}px", "Low", route=PAGE)
        m.close()
    case(access)

    def cleanup():
        s.go(PAGE); p.wait_for_timeout(2000)
        if lid:
            s.mark(); p.get_by_role("button", name=f"Delete {LIST}", exact=True).click(); p.wait_for_timeout(700); t = dlg(p).inner_text(); dlg(p).get_by_role("button", name=re.compile("^Delete")).click(); p.wait_for_timeout(2000); msg_close(p)
            add("Delete the saved list", "functional", "Saved lists > Delete; confirm", "List gone from the screen and the database", sql(f"select count(*) c from club_smart_lists where pk_smart_list_id={lid['id']}")[0]["c"] == "0" and LIST not in p.locator("main").inner_text(), f"confirm {t[:120]!r}; calls {writes(s, ok_only=False)}", "High")
        tab(p, "Tags and fields")
        tid = sql(f"select pk_club_tag_id id from club_tags where fk_club_id={CLUB} and name like 'QA_TEST_ deep tag {STAMP}%'")
        for b in p.get_by_role("button", name=re.compile(f"^Delete QA_TEST_ deep (tag|text|choice|nochoice) {STAMP}")).all()[::-1]:
            pass
        names = [x.get_attribute("aria-label") for x in p.get_by_role("button", name=re.compile(f"^Delete QA_TEST_ deep .*{STAMP}")).all()]; texts = []
        for nme in names:
            p.get_by_role("button", name=nme, exact=True).click(); p.wait_for_timeout(700); texts.append(dlg(p).inner_text()[:140]); dlg(p).get_by_role("button", name=re.compile("^Delete")).click(); p.wait_for_timeout(1800); msg_close(p)
        lt = sql(f"select count(*) c from club_tags where fk_club_id={CLUB} and name like 'QA_TEST_ deep%{STAMP}%'")[0]["c"]; lf = sql(f"select count(*) c from club_profile_fields where fk_club_id={CLUB} and label like 'QA_TEST_ deep%{STAMP}%'")[0]["c"]
        la = sql(f"select count(*) c from club_tag_assignments where fk_club_tag_id={tid[0]['id'] if tid else 0}")[0]["c"]
        st, body = api(s, "GET", f"/api/clubs/{CLUB}/members/{MID}/profile-fields")
        add("Delete the tag and the fields while a member still uses them", "functional", f"Tags and fields: delete {names}; confirm each", "Confirm text warns it is in use; tag, fields, the member's tag row and field values are all gone", lt == "0" and lf == "0" and la == "0" and "QA_TEST_ value" not in body,
            f"confirm texts {texts}; tags left {lt}; fields left {lf}; assignment rows left {la}; member values now {body[:160]}", "High")
    case(cleanup)
    print("TALLY", rec.tally)
    s.close()
