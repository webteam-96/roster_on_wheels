"""Stories with approval, bulletin builder from stories, sub-group send (QA member only), non-member subscribers. ROW Test Club (31753) as club admin; stories are sent as the QA member through the app API."""
import re, json
from common import *
CLUB, QA_MEM = 31753, 2219
B, ST, SUB = f"/clubs/{CLUB}/bulletins", f"/clubs/{CLUB}/stories", f"/clubs/{CLUB}/bulletins/subscribers"
via = "Signed in as the ROW Test Club admin. "
rs = Rec("STO", "stories", "club_admin", via)
rb = Rec("BUL", "bulletins", "club_admin", via)
T1, T2 = f"QA_TEST_ deep story {STAMP} {XSS}", f"QA_TEST_ deep story reject {STAMP}"
BT = f"QA_TEST_ deep bulletin {STAMP}"
api = lambda who, m, path, body=None: A.call(m, path, role=who, body=body)
S = f"/api/club-stories/{CLUB}"


def tab(p, name):
    p.get_by_role("tab", name=name).click(); p.wait_for_timeout(1800)


def card(p, title):
    return p.locator("main li, main article, main div.rounded-2lg, main section").filter(has_text=title).last


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    # ---- stories
    v = [(api("QA_MEM1", "POST", S, b)[0]) for b in ({"title": "", "body": "x"}, {"title": "T" * 201, "body": "x"}, {"title": "QA_TEST_ deep x", "body": ""}, {"title": "QA_TEST_ deep x", "body": "B" * 10001})]
    rs.add(None, "Story validation (app API)", "validation", S, "As QA_TEST_ Member One on the app API: no title; 201-character title; no text; 10,001-character text", "All four refused with 400", v == [400] * 4, f"statuses: {v}", "Medium")
    r1 = api("QA_MEM1", "POST", S, {"title": T1, "body": f"QA_TEST_ deep story body {STAMP} {XSS}\nsecond line"}); r2 = api("QA_MEM1", "POST", S, {"title": T2, "body": "QA_TEST_ to be rejected"})
    id1, id2 = (r1[1] or {}).get("id"), (r2[1] or {}).get("id")
    db = rows(f"select pk_story_id id, status, fk_author_id a from club_stories where pk_story_id in ({id1 or 0},{id2 or 0})")
    rs.add(None, "Member sends a story", "functional", S, "As QA_TEST_ Member One on the app API: send two stories", "Two rows, status Pending, author the QA member", len(db) == 2 and all(d["status"] == "Pending" and d["a"] == str(QA_MEM) for d in db), f"api {r1[0]}/{r2[0]}; db: {db}", "High", T1)
    for i in (id1, id2): R.created("club_stories", i, "QA_TEST_ deep story", "bulletins.py", "withdrawn by the same run")
    s.go(B); p.get_by_role("link", name="Stories to review").or_(p.get_by_role("button", name="Stories to review")).first.click(); p.wait_for_timeout(2500)
    t = p.inner_text("main")
    rs.add(s, "Waiting stories listed; script text inert", "functional", ST, "Bulletins > Stories to review", "Both stories under Waiting with author and text; script tag shown as text", "QA_TEST_ deep story " + STAMP in t and T2 in t and p.locator("main img[src=x]").count() == 0, f"story 1 shown: {'QA_TEST_ deep story ' + STAMP in t}; story 2 shown: {T2 in t}; injected img: {p.locator('main img[src=x]').count()}; author shown: {'QA_TEST_ Member One' in t}", "High")
    try:
        c = p.locator(f"xpath=//textarea[@id='note-{id1}']/ancestor::*[.//h3][1]")
        dis = c.get_by_role("button", name="Ask for changes").is_disabled(), c.get_by_role("button", name="Reject").is_disabled()
        rs.add(s, "Send back / reject need a note", "validation", ST, "Leave the note empty; look at 'Ask for changes' and 'Reject'", "Both disabled until a note is typed", all(dis), f"disabled: {dis}")
        c.locator("textarea").fill(f"QA_TEST_ please add a photo {XSS}"); s.mark(); c.get_by_role("button", name="Ask for changes").click(); p.wait_for_timeout(2500)
        d = rows(f"select status, review_note, fk_reviewer_id r from club_stories where pk_story_id={id1}")
        rs.add(s, "Ask the author for changes", "functional", ST, "Type a note; Ask for changes", "Status ChangesRequested, note saved, reviewer = club admin (2059); the story moves to Sent back", d[0]["status"] == "ChangesRequested" and "add a photo" in d[0]["review_note"] and d[0]["r"] == "2059", f"db: {d}; calls: {writes(s)}", "High")
        tab(p, "Sent back"); t = p.inner_text("main")
        rs.add(s, "Sent back tab", "functional", ST, "Open the Sent back tab", "The story and the note are listed", "QA_TEST_ deep story " + STAMP in t and "add a photo" in t, f"listed: {'QA_TEST_ deep story ' + STAMP in t}; note shown: {'add a photo' in t}")
        e = api("QA_MEM1", "PUT", f"{S}/{id1}", {"title": T1 + " v2", "body": f"QA_TEST_ deep story body {STAMP} edited by the member"})
        d = rows(f"select status, title from club_stories where pk_story_id={id1}")
        rs.add(None, "Author edits a sent-back story", "functional", S + "/[id]", "As the QA member on the app API: change title and text", "Saved; the story is Pending again", e[0] == 200 and d[0]["status"] == "Pending" and d[0]["title"].endswith("v2"), f"api {e[0]}; db: {d}", "High")
        tab(p, "Waiting")
        c = p.locator(f"xpath=//textarea[@id='note-{id1}']/ancestor::*[.//h3][1]"); s.mark(); c.get_by_role("button", name="Approve").dblclick(); p.wait_for_timeout(2500)
        c2 = p.locator(f"xpath=//textarea[@id='note-{id2}']/ancestor::*[.//h3][1]"); c2.locator("textarea").fill("QA_TEST_ not for the bulletin"); c2.get_by_role("button", name="Reject").click(); p.wait_for_timeout(2500)
        d = rows(f"select pk_story_id id, status, review_note n from club_stories where pk_story_id in ({id1},{id2}) order by 1")
        rs.add(s, "Approve one story, reject the other", "functional", ST, "Waiting tab: double-click Approve on story 1; note + Reject on story 2", "Story 1 Approved, story 2 Rejected with its note", [x["status"] for x in d] == ["Approved", "Rejected"], f"db: {d}; calls: {writes(s)}", "High")
        tab(p, "Approved"); ta = p.inner_text("main"); tab(p, "Rejected"); tr = p.inner_text("main")
        rs.add(s, "Approved and Rejected tabs", "functional", ST, "Open Approved, then Rejected", "Each story sits in its tab only", "v2" in ta and T2 not in ta and T2 in tr, f"approved tab has story 1: {'v2' in ta}; rejected tab has story 2: {T2 in tr}; story 2 in approved: {T2 in ta}")
        pub = A.call("GET", f"/api/public/club/{CLUB}/stories")
        js = json.dumps(pub[1])
        rs.add(None, "Approved stories reach the public club site feed", "functional", f"/api/public/club/{CLUB}/stories", "Read the public stories feed without signing in", "Story 1 is in it; the rejected story is not", pub[0] == 200 and f"QA_TEST_ deep story {STAMP}" in js and T2 not in js, f"{pub[0]}; story 1 in feed: {f'QA_TEST_ deep story {STAMP}' in js}; rejected in feed: {T2 in js}", "High")
    except Exception as ex:
        rs.add(s, "Review stories", "functional", ST, "Review on the Stories screen", "Works", False, "stopped: " + str(ex)[:300], "High")
    a = [("QA_MEM2 send story", api("QA_MEM2", "POST", S, {"title": "QA_TEST_ deep authz", "body": "x"})[0]), ("QA_MEM1 review", api("QA_MEM1", "POST", f"{S}/{id2}/review", {"decision": "approve"})[0]),
         ("QA_CA2 review", api("QA_CA2", "POST", f"{S}/{id2}/review", {"decision": "approve"})[0]), ("QA_CA2 list", api("QA_CA2", "GET", S)[0]), ("QA_AG1 review", api("QA_AG1", "POST", f"{S}/{id2}/review", {"decision": "approve"})[0])]
    rs.add(None, "Others cannot send or review this club's stories", "authz", S, "Member of another club sends a story here; the author, another club's admin and another club's AG try to approve; another club's admin lists", "All refused", all(x[1] in (401, 403, 404) for x in a), str(a), "Critical")
    # ---- bulletins
    grp = api("club_admin", "POST", f"/api/clubs/{CLUB}/sub-groups", {"yearId": 47, "groupName": f"QA_TEST_ deep bulletin group {STAMP}", "memberIds": [QA_MEM]})
    print("GROUP", grp[0], str(grp[1])[:200], flush=True)
    s.go(B); p.get_by_role("link", name="New bulletin").or_(p.get_by_role("button", name="New bulletin")).first.click(); p.wait_for_timeout(2500)
    newurl = p.url.replace(ADMIN, "")
    sd = p.get_by_role("button", name="Save draft").is_disabled()
    rb.add(s, "New bulletin: heading required", "validation", B + "/new", "Bulletins > New bulletin; leave the heading empty", "Preview, Save draft and Send are disabled", sd and p.get_by_role("button", name="Send", exact=True).is_disabled(), f"opened {newurl}; Save draft disabled: {sd}")
    try:
        ti = p.locator("#b-title"); ti.fill("H" * 260); n = len(ti.input_value())
        ti.fill(BT + " " + XSS); pick_layout = p.locator("#b-layout"); pick_layout.click(); p.get_by_role("option", name="Compact").click()
        p.locator("#b-intro").fill(f"QA_TEST_ opening note {XSS}"); p.locator("#b-president").fill("QA_TEST_ from the president\nline 2")
        st_opt = p.locator("fieldset").filter(has_text="Member stories").locator("label").filter(has_text=f"QA_TEST_ deep story {STAMP}")
        has_story = st_opt.count(); 
        if has_story: st_opt.first.click()
        opts = p.locator("fieldset").filter(has_text="Member stories").inner_text()[:200]
        rb.add(s, "Builder offers approved stories only", "functional", B + "/new", "Look at Member stories in the builder", "The approved story is offered; the rejected one is not", has_story == 1 and T2 not in opts, f"approved offered: {has_story}; rejected offered: {T2 in opts}; heading field holds {n} of 260 typed", "High")
        p.get_by_role("button", name="Preview").click(); p.wait_for_timeout(4000)
        html = p.locator('iframe[title="Bulletin preview"]').get_attribute("srcdoc") or ""
        rb.add(s, "Preview shows the bulletin", "functional", B + "/new", "Fill heading, layout Compact, opening note, president's message, tick the story; Preview", "Preview has the heading, both notes and the story; script tags escaped", BT in html and "opening note" in html and "from the president" in html and f"QA_TEST_ deep story {STAMP}" in html and "<img src=x" not in html, f"heading {BT in html}; note {'opening note' in html}; president {'from the president' in html}; story {f'QA_TEST_ deep story {STAMP}' in html}; raw script tag in html: {'<img src=x' in html}; {len(html)} chars", "High")
        s.mark(); p.get_by_role("button", name="Save draft").dblclick(); p.wait_for_timeout(3500); m = okbox(p)
        d = rows(f"select pk_bulletin_id id, title, layout, intro, president_message pm, story_ids, status, isdeleted from club_bulletins where fk_club_id={CLUB} and title like '{BT}%'")
        rb.add(s, "Save a draft (double click)", "functional", B + "/new", "Double-click Save draft", "One draft row with the values typed and the story", len(d) == 1 and d[0]["layout"] == "compact" and str(id1) in d[0]["story_ids"] and "opening note" in d[0]["intro"], f"db: {str(d)[:500]}; calls: {writes(s)}; message: {m}", "High", BT)
        bid = d[0]["id"]; [R.created("club_bulletins", x["id"], BT, "bulletins.py", "sent bulletins stay as the archive; drafts deleted by the run") for x in d]
        s.go(B); p.wait_for_timeout(2000); t = p.inner_text("main")
        rb.add(s, "Draft in the bulletin list", "functional", B, "Back to Club bulletins", "Draft listed, Drafts count 1 or more, script text inert", BT in t and p.locator("main img[src=x]").count() == 0, " / ".join(l.strip() for l in t.splitlines() if l.strip())[:300])
        p.get_by_text(BT, exact=False).first.click(); p.wait_for_timeout(2500)
        if f"/{bid}" not in p.url: s.go(f"{B}/{bid}"); p.wait_for_timeout(2000)
        loaded = (p.locator("#b-title").input_value(), p.locator("#b-intro").input_value()[:30], p.locator("#b-president").input_value()[:30])
        p.locator("#b-title").fill(BT + " edited"); p.locator("#b-intro").fill("QA_TEST_ opening note edited")
        s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(3000); m = okbox(p)
        d = rows(f"select title, intro from club_bulletins where pk_bulletin_id={bid}")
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
    # ---- subscribers
    P = f"/api/public/club/{CLUB}/bulletin/subscribe"; QAE = "qa+member+1@kaizeninfotech.com"
    bad = A.call("POST", P, body={"email": "not-an-email", "name": "QA_TEST_ deep"})[0]; hp = A.call("POST", P, body={"email": "qa+honeypot@kaizeninfotech.com", "name": "QA_TEST_ deep bot", "website": "http://spam.example"})
    g1 = A.call("POST", P, body={"email": QAE, "name": f"QA_TEST_ deep subscriber {XSS}"}); g2 = A.call("POST", P, body={"email": QAE, "name": "QA_TEST_ deep subscriber"})
    sb = rows(f"select pk_subscriber_id id, email, name, status, confirm_token_hash is not null tok, confirmed_date from club_bulletin_subscribers where fk_club_id={CLUB}")
    rb.add(None, "Non-member signs up for the bulletin (public form API)", "functional", P, "Without signing in: wrong email; filled hidden trap field; the QA address twice", "Wrong email 400; trap ignored (no row); the QA address gives ONE Pending row awaiting email confirmation", bad == 400 and len([x for x in sb if x["email"] == QAE]) == 1 and not [x for x in sb if "honeypot" in x["email"]] and all(x["status"] == "Pending" for x in sb if x["email"] == QAE),
           f"wrong email {bad}; trap {hp[0]}; sign-ups {g1[0]}/{g2[0]} {str(g1[1])[:100]}; db: {sb}", "High", QAE)
    s.go(SUB); p.wait_for_timeout(2500); t = p.inner_text("main")
    rb.add(s, "Subscriber list shows the pending sign-up", "functional", SUB, "Bulletins > Subscribers", "The QA address is listed as not yet confirmed; script text in the name is inert", QAE in t and p.locator("main img[src=x]").count() == 0, " / ".join(l.strip() for l in t.splitlines() if l.strip())[:350], "High")
    rb.add(None, "Confirm a subscription from the email link", "functional", "/api/public/bulletin/confirm/[token]", "Open the confirmation link", "Subscriber becomes Confirmed and gets the next bulletin", False, "", blocked="the confirmation token exists only inside the email sent to the QA mailbox (the database keeps its hash); this pass cannot read that mailbox. A wrong token was tried instead: " + str(A.call("GET", "/api/public/bulletin/confirm/QA_TEST_wrongtoken")[0]))
    try:
        p.get_by_role("button", name=f"Remove {QAE}").click(); p.wait_for_timeout(600); s.mark(); p.get_by_role("button", name="Remove", exact=True).last.click(); p.wait_for_timeout(2500)
        sb2 = rows(f"select pk_subscriber_id id, status from club_bulletin_subscribers where fk_club_id={CLUB} and email='{QAE}'")
        rb.add(s, "Remove a subscriber", "functional", SUB, "Click the remove icon on the QA address; confirm", "Subscriber gone from the list and the table (or marked removed)", QAE not in p.inner_text("main") , f"db after: {sb2 or 'row gone'}; calls: {writes(s)}", "High")
    except Exception as ex:
        rb.add(s, "Remove a subscriber", "functional", SUB, "Remove the QA address", "Removed", False, "stopped: " + str(ex)[:250], "High")
    # cleanup: withdraw stories, delete the sub group
    w = [api("QA_MEM1", "DELETE", f"{S}/{i}")[0] for i in (id1, id2)]
    gid = (grp[1] or {}).get("id") if isinstance(grp[1], dict) else None
    gd = api("club_admin", "DELETE", f"/api/clubs/{CLUB}/sub-groups/{gid}?yearId=47")[0] if gid else "no id"
    left = rows(f"select pk_story_id id, status, isdeleted from club_stories where pk_story_id in ({id1},{id2})")
    rs.add(None, "Author withdraws own stories", "functional", S + "/[id]", "As the QA member on the app API: delete both stories (one approved and already used in a sent bulletin, one rejected)", "Withdrawn (soft delete); the approved one leaves the public feed", all(x["isdeleted"] == "1" for x in left) and f"QA_TEST_ deep story {STAMP}" not in json.dumps(A.call("GET", f"/api/public/club/{CLUB}/stories")[1]), f"api: {w}; db: {left}; sub group delete: {gd}", "Medium")
    s.close()
    s = Session(pw, "club_admin", mobile=True); p = s.page
    for path, name, r_ in ((B, "Bulletin list", rb), (f"{B}/new", "Bulletin builder", rb), (SUB, "Subscribers", rb), (ST, "Stories", rs)):
        s.go(path); p.wait_for_timeout(2500); over = p.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        r_.add(s, f"{name} at phone width", "responsive", path, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low")
    s.close()
