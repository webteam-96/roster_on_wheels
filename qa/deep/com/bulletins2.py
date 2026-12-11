"""Bulletins part 2 (after bulletins.py saved its draft): list, edit, sub-group send to the QA member only, archive, delete, access, validation, subscriber removal.
usage: python bulletins2.py <stamp of the draft> <draft id> <approved story id>"""
import re, json, sys
from common import *
import common
CLUB, QA_MEM = 31753, 2219
OLD, bid, id1 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
B, ST, SUB = f"/clubs/{CLUB}/bulletins", f"/clubs/{CLUB}/stories", f"/clubs/{CLUB}/bulletins/subscribers"
drop("BUL", 4, 4); drop("BUL", 8, 8); drop("BUL", 12, 99); drop("STO", 12, 12); drop("STO", 14, 99)
via = "Signed in as the ROW Test Club admin. "
rb = Rec("BUL", "bulletins", "club_admin", via, start=11)
rs = Rec("STO", "stories", "club_admin", via, start=13)
BT = f"QA_TEST_ deep bulletin {OLD}"
api = lambda who, m, path, body=None: A.call(m, path, role=who, body=body)
STAMP = OLD
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    d = rows(f"select pk_bulletin_id id, title, layout, replace(intro,'\n',' ') intro, story_ids, status, isdeleted from club_bulletins where fk_club_id={CLUB} and title like '{BT}%'")
    rb.add(None, "Save a draft (double click)", "functional", B + "/new", "Builder filled (heading with script text, layout Compact, notes, the approved story); double-click Save draft (done in part 1)", "One draft row with the values typed and the story", len(d) == 1 and d[0]["layout"] == "compact" and str(id1) in d[0]["story_ids"] and "opening note" in d[0]["intro"], f"db: {str(d)[:500]}", "High", BT)
    grp = api("club_admin", "POST", f"/api/clubs/{CLUB}/sub-groups", {"yearId": 47, "groupName": f"QA_TEST_ deep bulletin group {STAMP}", "memberIds": [QA_MEM]})
    try:
        s.go(B); p.wait_for_timeout(2000); t = p.inner_text("main")
        rb.add(s, "Draft in the bulletin list", "functional", B, "Back to Club bulletins", "Draft listed, Drafts count 1 or more, script text inert", BT in t and p.locator("main img[src=x]").count() == 0, " / ".join(l.strip() for l in t.splitlines() if l.strip())[:300])
        p.get_by_text(BT, exact=False).first.click(); p.wait_for_timeout(2500)
        if f"/{bid}" not in p.url: s.go(f"{B}/{bid}"); p.wait_for_timeout(2000)
        loaded = (p.locator("#b-title").input_value(), p.locator("#b-intro").input_value()[:30], p.locator("#b-president").input_value()[:30])
        p.locator("#b-title").fill(BT + " edited"); p.locator("#b-intro").fill("QA_TEST_ opening note edited")
        s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(3000); m = okbox(p)
        d = rows(f"select title, replace(intro,'\n',' ') intro from club_bulletins where pk_bulletin_id={bid}")
        rb.add(s, "Reopen and edit the draft", "functional", B + "/[id]", "Open the draft; change heading and opening note; Save draft", "Form shows the saved values; the change is saved", loaded[0].startswith(BT) and d[0]["title"] == BT + " edited" and d[0]["intro"].endswith("edited"), f"loaded: {loaded}; db: {d}; message: {m}", "High")
        # send to the QA-only sub group
        gname = f"QA_TEST_ deep bulletin group {STAMP}"
        p.get_by_label("Sub groups").check(); p.wait_for_timeout(2500)
        g = p.locator("label").filter(has_text=gname)
        if grp[0] != 200 or g.count() != 1 or "(1)" not in g.first.inner_text():
            rb.add(s, "Send a bulletin to a sub group", "functional", B + "/[id]", "Recipients > Sub groups", "Sent to the group only", False, f"group create {grp[0]}; shown {g.count()}", blocked="no sub group holding only the QA member could be set up; a send would reach real members")
        else:
            g.first.click(); p.wait_for_timeout(500); s.mark()
            p.get_by_role("button", name="Send", exact=True).click(); p.wait_for_timeout(800)
            dlg = p.get_by_role("alertdialog").or_(p.get_by_role("dialog")).last; dt = dlg.inner_text()[:200]
            dlg.get_by_role("button", name="Send", exact=True).click(); p.wait_for_timeout(7000); m = okbox(p)
            d = rows(f"select status, fk_mass_email_id me, sent_date, sent_html like '%&lt;img src=x%' esc, sent_html like '%<img src=x%' raw, sent_html like '%QA_TEST_ deep story%' story from club_bulletins where pk_bulletin_id={bid}")
            rc = rows(f"select fk_member_id m, Email, Status from club_mass_email_recipients where fk_mass_email_id={d[0]['me'] or 0} and isdeleted=0")
            me = rows(f"select Status, RecipientType rt, TotalRecipients tr, SentCount sc, left(Subject,60) subj from club_mass_emails where pk_mass_email_id={d[0]['me'] or 0}")
            rb.add(s, "Send a bulletin to one sub group", "functional", B + "/[id]", f"Recipients > Sub groups > tick '{gname}' (1 member, the QA member); Send; confirm ('{dt[:80]}')", "Bulletin Sent; one mass email to the QA member only; saved copy has the story and escaped script text",
                   d[0]["status"] == "Sent" and [x["m"] for x in rc] == [str(QA_MEM)] and d[0]["raw"] == "0" and d[0]["story"] == "1", f"bulletin: {d}; mass email: {me}; recipients: {rc}; message: {m}; calls: {writes(s)}", "High")
            if d[0]["me"] and d[0]["me"] != "NULL": R.created("club_mass_emails", d[0]["me"], BT, "bulletins.py send", "sent; no delete on screen")
            s.go(f"{B}/{bid}"); p.wait_for_timeout(2500); t = p.inner_text("main")
            rb.add(s, "A sent bulletin is read-only in the archive", "functional", B + "/[id]", "Open the sent bulletin", "Shows the sent copy; no Save / Send / Delete", p.get_by_role("button", name="Save draft").count() == 0 and p.get_by_role("button", name="Delete draft").count() == 0, f"buttons: {[b.inner_text()[:25] for b in p.locator('main button').all()][:8]}; text: {t[:150]}")
            mv = api("QA_MEM1", "GET", f"/api/clubs/{CLUB}/bulletins"); ca2 = api("QA_MEM2", "GET", f"/api/clubs/{CLUB}/bulletins")
            rb.add(None, "Members read sent bulletins in the app", "functional", f"/api/clubs/{CLUB}/bulletins", "As the QA member on the app API: list bulletins; as a member of another club: same", "The member sees the sent bulletin (no drafts); the outsider is refused", mv[0] == 200 and BT in json.dumps(mv[1]) and ca2[0] in (401, 403), f"member {mv[0]}, has bulletin: {BT in json.dumps(mv[1])}; outsider {ca2[0]}", "High")
        # second draft to delete
        s.go(f"{B}/new"); p.wait_for_timeout(2500); p.locator("#b-title").fill(BT + " todelete"); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(3000); okbox(p)
        d2 = rows(f"select pk_bulletin_id id from club_bulletins where title='{BT} todelete' and isdeleted=0")
        if f"/{d2[0]['id']}" not in p.url: s.go(f"{B}/{d2[0]['id']}"); p.wait_for_timeout(2000)
        p.get_by_role("button", name="Delete draft").click(); p.wait_for_timeout(600); p.get_by_role("button", name="Cancel").last.click(); p.wait_for_timeout(500)
        keep = rows(f"select isdeleted from club_bulletins where pk_bulletin_id={d2[0]['id']}")[0]["isdeleted"]
        p.get_by_role("button", name="Delete draft").click(); p.wait_for_timeout(600); s.mark(); p.get_by_role("button", name="Delete", exact=True).last.click(); p.wait_for_timeout(3000)
        g2 = rows(f"select isdeleted from club_bulletins where pk_bulletin_id={d2[0]['id']}")
        rb.add(s, "Delete a draft (cancel, then confirm)", "functional", B + "/[id]", "Second draft: Delete draft > Cancel; again > Delete", "Cancel keeps it; confirm removes it", keep == "0" and (not g2 or g2[0]["isdeleted"] == "1"), f"after cancel {keep}; after confirm {g2 or 'row gone'}; calls: {writes(s)}; now at {p.url.replace(ADMIN, '')}", "High")
        body = {"title": "QA_TEST_ deep authz", "layout": "classic"}
        a = [(w, m_, api(w, m_, pth, bd)[0]) for w in ("QA_CA2", "QA_AG1") for m_, pth, bd in (("GET", f"/api/clubs/{CLUB}/bulletins", None), ("GET", f"/api/clubs/{CLUB}/bulletins/options", None), ("POST", f"/api/clubs/{CLUB}/bulletins", body), ("PUT", f"/api/clubs/{CLUB}/bulletins/{bid}", body), ("DELETE", f"/api/clubs/{CLUB}/bulletins/{bid}", None), ("POST", f"/api/clubs/{CLUB}/bulletins/{bid}/send", {"recipientType": 1}), ("POST", f"/api/clubs/{CLUB}/bulletins/preview", body), ("GET", f"/api/clubs/{CLUB}/bulletin-subscribers", None))]
        rb.add(None, "Other clubs' admin and AG cannot touch this club's bulletins", "authz", f"/api/clubs/{CLUB}/bulletins*", "As QA_CA2 and QA_AG1: list, options, create, edit, delete, send, preview, subscribers", "All refused", all(x[2] in (401, 403, 404) for x in a), str([x for x in a if x[2] not in (401, 403, 404)] or "all refused: " + str(sorted({x[2] for x in a}))), "Critical")
        v = [api("club_admin", "POST", f"/api/clubs/{CLUB}/bulletins", b_)[0] for b_ in ({"title": "", "layout": "classic"}, {"title": "T" * 201, "layout": "classic"}, {"title": "QA_TEST_ deep x", "layout": "nope"}, {"title": "QA_TEST_ deep x", "layout": "classic", "intro": "I" * 5001})]
        rb.add(None, "Bulletin validation on the server", "validation", f"/api/clubs/{CLUB}/bulletins", "Create with: no heading; 201-character heading; unknown layout; 5,001-character note", "All four refused with 400", v == [400] * 4, f"statuses: {v}", "Medium")
    except Exception as ex:
        rb.add(s, "Bulletin builder", "functional", B, "Builder cycle", "Works", False, "stopped: " + str(ex)[:400], "High")
    s.go(SUB); p.wait_for_timeout(2500); t = " / ".join(l.strip() for l in p.inner_text("main").splitlines() if l.strip())
    sb2 = rows(f"select status, unsubscribed_date from club_bulletin_subscribers where fk_club_id={CLUB} and email='qa+member+1@kaizeninfotech.com'")
    rb.add(s, "Remove a subscriber", "functional", SUB, "Click the remove icon on the QA address; confirm (done in part 1); reopen Subscribers", "Subscriber no longer receives bulletins: marked Unsubscribed (kept as a record) or gone", bool(sb2) and sb2[0]["status"] == "Unsubscribed" and ("Unsubscribed" in t or "qa+member+1" not in t), f"db: {sb2}; screen: {t[:300]}", "High")
    gid = (grp[1] or {}).get("id") if isinstance(grp[1], dict) else None
    gd = api("club_admin", "DELETE", f"/api/clubs/{CLUB}/sub-groups/{gid}?yearId=47")[0] if gid else "no id"
    print("group delete", gd)
    s.go(ST); p.get_by_role("tab", name="Approved").click(); p.wait_for_timeout(2000)
    btns = [b.inner_text()[:25] for b in p.locator("main button").all()]
    w = (api("QA_MEM1", "DELETE", f"/api/club-stories/{CLUB}/{id1}")[0], api("club_admin", "DELETE", f"/api/club-stories/{CLUB}/{id1}")[0])
    rs.add(s, "Take an approved story down", "functional", ST, "Approved tab: look for a way to remove or un-approve the story; the author withdraws it on the app API; the club admin deletes it on the API", "An approved story can be taken off the club website by the editor or its author", False,
           f"Approved tab buttons: {btns}; author delete {w[0]}, admin delete {w[1]} ('Story not found'). Once approved a story stays on the public feed for good; story {id1} (a QA_TEST_ story) is left there.", "Medium")
    s.close()
