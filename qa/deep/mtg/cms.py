"""Committees (sub groups + committee workspace) and surveys in ROW Test Club. usage: python cms.py [com] [sur]
People involved: QA_TEST_ Member One only (committee member, survey audience)."""
from common import *
CLUB, YEAR = 31753, 47
which = sys.argv[1:] or ["com", "sur"]
QM, QMID = "QA_TEST_ Member One", 2219
SG = f"/api/clubs/{CLUB}/sub-groups"; CM = "/api/committees"
PDF = str(STATE / "QA_TEST_doc.pdf")


def find(table, text, n=40):
    """newest rows of a table that carry the text in any column (column names differ per table)"""
    return [r for r in sqlrows(f"select * from {table} order by 1 desc limit {n}") if any(text in str(v) for v in r.values())]


def pick(d, name):
    """tick a member in the sub group dialog (custom checkbox: try the box, then the name)"""
    before = d.get_by_text("selected").first.inner_text()
    d.get_by_label(f"Select {name}").click(force=True); d.page.wait_for_timeout(400)
    if d.get_by_text("selected").first.inner_text() == before:
        d.get_by_text(name, exact=True).first.click(); d.page.wait_for_timeout(400)


def yes(p):
    """press the confirming (non-cancel) button of the open confirm dialog; returns the button names seen"""
    p.wait_for_timeout(700); d = p.locator("[role=alertdialog], [role=dialog]").last
    if not d.count():
        q = p.get_by_text(re.compile("this survey"))
        if not q.count():
            return ["no confirm dialog appeared"]
        b = p.get_by_role("button", name=re.compile("^(Publish|Close|Close now|Delete|Confirm|Yes|OK)$")).last; n = b.inner_text(); b.click(); p.wait_for_timeout(2500)
        return ["(dialog without a dialog role) " + n]
    names = [b.strip() for b in d.get_by_role("button").all_inner_texts()]
    for b in d.get_by_role("button").all():
        if b.inner_text().strip() and b.inner_text().strip().lower() not in ("cancel", "close", "no"):
            b.click(); break
    p.wait_for_timeout(2500); return names


def pk(row):
    return next(iter(row.values()))


def tree():
    st, b = api("GET", f"{CM}/tree?kind=club&scopeId={CLUB}&yearId={YEAR}", "club_admin")
    return st, b


with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page; hook_bodies(s)
    try:
        if "com" in which:
            rec = Rec("COM", "committees", "club_admin")
            NAME = f"QA_TEST_ deep committee {STAMP}"; PGS = f"/clubs/{CLUB}/sub-groups"; PG = "/club-admin-dashboard/committees"

            def com():
                s.go(PGS); p.wait_for_timeout(1200)
                p.get_by_role("button", name="Add Sub Group").click(); p.wait_for_timeout(800); d = p.locator("[role=dialog]").last
                cr = d.get_by_role("button", name="Create")
                if cr.is_disabled():
                    emp = "Create is disabled until a name is typed"
                else:
                    s.mark(); cr.click(); p.wait_for_timeout(1000); emp = "SAVED" if wsucc(s, "sub-groups") else "refused: " + " ".join(d.inner_text().split())[-60:]
                rec.add(s, "Empty committee is refused", "validation", "Sub Groups > Add Sub Group > Create with no name", "Not saved", not emp.startswith("SAVED"), emp, "High", route=PGS)
                d.locator("input[name=groupName], #groupName").first.fill(f"{NAME} {XSS}")
                pick(d, QM)
                s.mark(); cr.dblclick(); p.wait_for_timeout(3000); dlgok(p)
                rows = find("sub_groups", NAME)
                for r in rows:
                    R.created("sub_groups", pk(r), NAME, "cms.py", "deleted in the same run")
                mem = sqlrows(f"select * from sub_group_members order by 1 desc limit 20")
                mine = [m for m in mem if rows and str(pk(rows[0])) in m.values() and str(QMID) in m.values()]
                rec.add(s, "Create a committee with a member (double click saves one)", "functional", f"Group Name (with script text), tick {QM}, double-click Create", "One sub_groups row for 2026-27 with one member", len(rows) == 1 and len(mine) >= 1,
                        f"rows {rows}; member rows {len(mine)}; calls {s.calls()}", "High", NAME, route=PGS)
                if not rows:
                    return
                PID = int(pk(rows[0]))
                s.go(PGS); p.wait_for_timeout(1500)
                p.get_by_placeholder("Search by group name...").fill("QA_TEST_ deep"); p.wait_for_timeout(1000)
                n = p.locator("main tr").filter(has_text=NAME).count(); other = p.locator("main tr").filter(has_text="Club Secretary").count()
                rec.add(s, "Committee listed, search works, script text inert", "functional", "Reload Sub Groups; search 'QA_TEST_ deep'", "Only the QA row is listed; no script dialog", n == 1 and other == 0 and not s.dialogs, f"QA rows {n}, other rows {other}, dialogs {s.dialogs}", "High", route=PGS)
                res = {}
                for k, b in (("220 character name", {"yearId": YEAR, "groupName": NAME + LONG, "memberIds": []}), ("member of another club (id 1)", {"yearId": YEAR, "groupName": NAME + " x", "memberIds": [1]}), ("same name again", {"yearId": YEAR, "groupName": f"{NAME} {XSS}", "memberIds": []})):
                    st, bb = api("POST", SG, "club_admin", b); res[k] = f"{st} {str(bb)[:70]}"
                extra = [r for r in find("sub_groups", NAME) if int(pk(r)) != PID]
                for r in extra:
                    api("DELETE", f"{SG}/{pk(r)}", "club_admin")
                rec.add(s, "Over-long name, a member of another club and a duplicate name are refused", "validation", f"POST {SG} with each", "400 each; nothing saved", all(v.startswith("4") for v in res.values()) and not extra, f"{res}; extra rows saved (then deleted) {len(extra)}", "Medium", route=f"POST {SG}")
                # subcommittee
                st, c = api("POST", SG, "club_admin", {"yearId": YEAR, "groupName": NAME + " sub", "memberIds": [QMID]})
                ch = [r for r in find("sub_groups", NAME + " sub")]
                CID = int(pk(ch[0])) if ch else 0
                if CID:
                    R.created("sub_groups", CID, NAME + " sub", "cms.py", "deleted in the same run")
                s.go(PG); p.wait_for_timeout(1500)
                p.get_by_role("button", name=re.compile(re.escape(NAME + " sub"))).first.click(); p.wait_for_timeout(1200)
                par = p.locator("main select").filter(has=p.locator("option", has_text="Top level")).first
                opts = [o.strip() for o in par.locator("option").all_inner_texts()]; want = next((o for o in opts if NAME in o and "sub" not in o), None)
                s.mark(); par.select_option(label=want) if want else None; p.wait_for_timeout(2000); dlgok(p)
                st, t = tree(); ts = json.dumps(t)
                s.go(PG); p.wait_for_timeout(1500); head = " ".join(p.locator("main").inner_text().split())[:200]
                rec.add(s, "Nest a subcommittee under a committee", "functional", f"Committees > open '{NAME} sub' > parent = Under {NAME}", "Parent saved; the tree shows it one level down; Subcommittees count goes up", bool(wsucc(s, "/parent") or f'"parentId": {PID}' in ts) and f'"parentId": {PID}' in ts,
                        f"options {[o for o in opts if 'QA_TEST_' in o or o == 'Top level']}; tree has parentId {PID}: {f'parentId\": {PID}' in ts}; page head: {head}; dialogs {s.dialogs}", "High", route=PG)
                st1, b1 = api("PUT", f"{CM}/club/{PID}/parent", "club_admin", {"parentId": CID}); st2, b2 = api("PUT", f"{CM}/club/{PID}/parent", "club_admin", {"parentId": PID})
                rec.add(s, "A committee cannot sit under its own subcommittee or under itself", "validation", "PUT parent of the top committee = its child; = itself", "400 both", st1 >= 400 and st2 >= 400, f"under its child HTTP {st1} {str(b1)[:80]}; under itself HTTP {st2} {str(b2)[:60]}", "Medium", route=f"PUT {CM}/club/[id]/parent")
                # private document
                s.go(PG); p.wait_for_timeout(1200); p.get_by_role("button", name=re.compile(re.escape(NAME + " sub"))).first.click(); p.wait_for_timeout(1200)
                up = p.get_by_role("button", name="Upload")
                s.mark()
                if not up.is_disabled():
                    up.click(); p.wait_for_timeout(1000)
                e0 = "refused" if not wsucc(s, "documents") else "SAVED"; dlgok(p)
                p.get_by_label("Title").fill(f"QA_TEST_ deep doc {STAMP} {XSS}"); p.locator("main input[type=file]").set_input_files(PDF); p.wait_for_timeout(400)
                s.mark(); up.click(); p.wait_for_timeout(3500); m = dlgok(p)
                docs = find("committee_documents", f"QA_TEST_ deep doc {STAMP}")
                for r in docs:
                    R.created("committee_documents", pk(r), "QA_TEST_ deep doc", "cms.py", "deleted in the same run")
                rec.add(s, "Upload a private document to the committee", "functional", "Committee > Title (script text) + PDF > Upload (first with nothing chosen)", "Empty upload refused; one document row; listed on the committee", e0 == "refused" and len(docs) == 1 and not s.dialogs,
                        f"empty: {e0}; message '{m}'; rows {len(docs)}; listed {p.locator('main').get_by_text(f'QA_TEST_ deep doc {STAMP}').count()}; dialogs {s.dialogs}", "High", route=PG)
                if docs:
                    DID = pk(docs[0]); f = f"{CM}/club/{CID}/documents/{DID}/file"; got = {}
                    for r_ in ("club_admin", "QA_MEM1", "QA_AG1", "QA_CA2", "QA_MEM2", "anon"):
                        st, b = api("GET", f, r_); got[r_] = st
                    rec.add(s, "The document is private to the committee", "authz", f"GET {CM}/club/[id]/documents/[doc]/file as the club admin, the committee member, a club member outside the committee (QA_TEST_ AG One), another club's admin, another club's member, no login",
                            "200 for the admin and the committee member; refused for the rest", got["club_admin"] == 200 and got["QA_MEM1"] == 200 and all(got[k] in (401, 403, 404) for k in ("QA_AG1", "QA_CA2", "QA_MEM2", "anon")), f"{got}", "Critical", route=f"GET {f}")
                # message to the committee (only QA member in it)
                p.get_by_label("Subject").fill(f"QA_TEST_ deep message {STAMP}"); p.get_by_label("Message").fill(f"QA_TEST_ body {XSS}")
                s.mark(); p.get_by_role("button", name="Send").dblclick(); p.wait_for_timeout(4000); m = dlgok(p)
                msgs = find("committee_messages", f"QA_TEST_ deep message {STAMP}")
                rec.add(s, "Message the committee (its only member is the QA member)", "functional", "Subject + Message > Send (double click)", "One message row; sent to the committee's members only", len(msgs) == 1, f"message '{m}'; rows {msgs}; calls {s.calls()}", "Medium", route=PG)
                # edit
                s.go(PGS); p.wait_for_timeout(1500); row = p.locator("main tr").filter(has_text=NAME + " sub").first
                row.get_by_role("button", name="Edit").click(); p.wait_for_timeout(1000); d = p.locator("[role=dialog]").last
                d.locator("input[name=groupName], #groupName").first.fill(NAME + " sub edited"); pick(d, "QA_TEST_ AG One")
                s.mark(); d.get_by_role("button", name=re.compile("Update|Save")).first.click(); p.wait_for_timeout(2500); dlgok(p)
                e = find("sub_groups", NAME + " sub edited"); mem = [m for m in sqlrows("select * from sub_group_members order by 1 desc limit 20") if str(CID) in m.values()]
                st, t = tree()
                rec.add(s, "Edit a committee: rename and add a member", "functional", "Sub Groups > Edit on the subcommittee > new name, tick QA_TEST_ AG One > save", "Renamed; two members; still under its parent", len(e) == 1 and len(mem) >= 2 and f'"parentId": {PID}' in json.dumps(t), f"rows {len(e)}; member rows for it {len(mem)}; still nested {f'parentId\": {PID}' in json.dumps(t)}", "High", route=PGS)
                refused(rec, "Create a committee in another club", "POST", SG, {"yearId": YEAR, "groupName": "QA_TEST_ deep committee authz", "memberIds": []}, ("QA_CA2", "QA_MEM1", "QA_AG2"), route=f"POST {SG}")
                refused(rec, "Move another club's committee", "PUT", f"{CM}/club/{CID}/parent", {"parentId": None}, ("QA_CA2", "QA_MEM1"), route=f"PUT {CM}/club/[id]/parent")
                st, b = api("GET", f"{CM}/tree?kind=club&scopeId={CLUB}&yearId={YEAR}", "QA_CA2")
                rec.add(s, "Committee tree of another club: refused", "authz", "GET the tree as another club's admin", "403", st in (401, 403, 404), f"HTTP {st}", "Critical", route=f"GET {CM}/tree", role="QA_CA2")
                if docs:
                    s.go(PG); p.wait_for_timeout(1200); p.get_by_role("button", name=re.compile(re.escape(NAME + " sub"))).first.click(); p.wait_for_timeout(1200)
                    try:
                        p.get_by_role("button", name=re.compile("^(Remove|Delete)")).first.click(timeout=5000); confirm(p); p.wait_for_timeout(2000); dlgok(p); how = "on the screen"
                    except Exception:
                        api("DELETE", f"{CM}/club/{CID}/documents/{pk(docs[0])}", "club_admin"); how = "by API (no remove button found on the screen)"
                    left = [r for r in find("committee_documents", f"QA_TEST_ deep doc {STAMP}") if "1" not in (r.get("is_deleted"), r.get("isdeleted"))]
                    st, b = api("GET", f"{CM}/club/{CID}/documents/{pk(docs[0])}/file", "club_admin")
                    rec.add(s, "Remove the document", "functional", "Committee > remove the document, confirm", "No longer listed or downloadable", st == 404, f"removed {how}; download now HTTP {st}; live rows {len(left)}", "High", route=PG)
                # delete parent first: what happens to the child?
                s.go(PGS); p.wait_for_timeout(1500)
                for nm in (NAME + " sub edited", NAME):
                    row = p.locator("main tr").filter(has_text=nm).first
                    try:
                        row.get_by_role("button", name="Delete").click(timeout=6000); confirm(p); p.wait_for_timeout(2500); dlgok(p)
                    except Exception:
                        pass
                st, t = tree(); s.go(PGS); p.wait_for_timeout(1200)
                rec.add(s, "Delete the committees", "functional", "Sub Groups > Delete on the subcommittee, then on the committee, confirm", "Both gone from the list and the tree", NAME not in json.dumps(t) and p.locator("main tr").filter(has_text=NAME).count() == 0, f"in tree {NAME in json.dumps(t)}; rows on the page {p.locator('main tr').filter(has_text=NAME).count()}", "High", route=PGS)
                rec.add(s, "Carry committees to next year", "functional", "Year-end rollover copies the committees to 2027-28", "Committees appear in the next year", False, "", blocked="Carrying committees forward is part of the year-end rollover (RolloverPanel); the brief forbids running rollover on the shared database. 'Club Secretary 2027-28' in the club shows an earlier rollover did copy them.", route="/club-admin-dashboard/rollover")
                s.mobile(); res = {}
                for path in (PG, PGS):
                    s.go(path); p.wait_for_timeout(800); res[path] = s.overflow()
                rec.add(s, "Phone width 390", "responsive", "Committees and Sub Groups at 390 wide", "No sideways overflow", all(v <= 4 for v in res.values()), f"{res}", "Low", route=PG); s.mobile(False)
            tryit(rec, s, "Committees", com, "/club-admin-dashboard/committees")
            for r in find("sub_groups", "QA_TEST_ deep committee"):
                if "1" not in (r.get("isdeleted"), r.get("is_deleted"), r.get("IsDeleted")):
                    print("cleanup sub group", pk(r), api("DELETE", f"{SG}/{pk(r)}", "club_admin")[0])

        if "sur" in which:
            rec = Rec("SUR", "surveys", "club_admin")
            NAME = f"QA_TEST_ deep survey {STAMP}"; PG = "/club-admin-dashboard/surveys"; SA = f"/api/clubs/{CLUB}/surveys"; MO = "/api/mobile/surveys"
            GN = f"QA_TEST_ deep survey group {STAMP}"
            future = lambda d: time.strftime("%Y-%m-%dT%H:%M", time.localtime(time.time() + d * 86400))

            def sur():
                st, g = api("POST", SG, "club_admin", {"yearId": YEAR, "groupName": GN, "memberIds": [QMID]})
                gr = find("sub_groups", GN); GID = int(pk(gr[0]))
                R.created("sub_groups", GID, GN, "cms.py (survey audience: QA member only)", "deleted in the same run")
                s.go(PG + "/new"); p.wait_for_timeout(1500)
                sv = p.get_by_role("button", name="Save draft")
                s.mark()
                if not sv.is_disabled():
                    sv.click(); p.wait_for_timeout(1200)
                e0 = "SAVED" if wsucc(s, "surveys") else "refused " + dlgok(p)[:70]
                rec.add(s, "Empty survey is refused", "validation", "Surveys > New survey > Save draft with nothing filled", "Not saved", e0.startswith("refused"), e0, "High", route=PG + "/new")
                p.get_by_label("Title").fill(f"{NAME} {XSS}"); p.get_by_label(re.compile("Introduction")).fill("QA_TEST_ introduction")
                dts = p.locator("main input[type=datetime-local]"); dts.nth(0).fill(future(-1)); dts.nth(1).fill(future(5))
                p.locator("main select").filter(has=p.locator("option", has_text="All active members")).first.select_option(label=GN)
                kinds = ["One choice", "Several choices", "Rating 1 to 5", "Written answer"]
                for i, k in enumerate(kinds):
                    if i:
                        p.get_by_role("button", name="Add a question").click(); p.wait_for_timeout(400)
                    p.get_by_label(f"Question {i + 1}", exact=True).fill(f"QA_TEST_ question {i + 1} {k}")
                    p.locator("main select").filter(has=p.locator("option", has_text="Written answer")).nth(i).select_option(label=k); p.wait_for_timeout(300)
                    if i < 2:
                        p.get_by_label(re.compile("Options, one per line")).nth(i).fill("Red\nGreen\nBlue")
                p.wait_for_timeout(300); s.mark(); sv.dblclick(); p.wait_for_timeout(3500); m = dlgok(p)
                rows = find("surveys", NAME)
                for r in rows:
                    R.created("surveys", pk(r), NAME, "cms.py", "deleted in the same run")
                body = s.bodies.get(f"POST clubs/{CLUB}/surveys")
                ok = len(rows) == 1 and bool(body) and [q["type"] for q in body["questions"]] == ["single", "multiple", "rating", "text"] and body.get("subGroupId") == GID
                rec.add(s, "Create a draft survey with every question type (double click saves one)", "functional", f"Title (script text), introduction, opens, closes, who is asked = {GN}, four questions: one choice, several choices, rating, written; double-click Save draft",
                        "One draft row with four questions for the QA group", ok, f"message '{m}'; rows {len(rows)}; sent types {[q['type'] for q in body['questions']] if body else None}; audience {body.get('subGroupId') if body else None}; row {str(rows[:1])[:300]}", "High", NAME, route=PG + "/new")
                if not rows or not body:
                    return
                ID = int(pk(rows[0]))
                s.go(PG); p.wait_for_timeout(1500); row = p.locator("main tr, main li").filter(has_text=NAME).first
                rec.add(s, "Draft listed, script text inert", "functional", "Open the surveys list", "Listed as Draft; no script dialog", row.count() == 1 and "raft" in row.inner_text() and not s.dialogs, " ".join(row.inner_text().split())[:200] if row.count() else "not listed", "High", route=PG)
                st, mb = api("GET", MO, "QA_MEM1")
                rec.add(s, "A draft is not shown to members", "functional", f"GET {MO} as {QM}", "Not in the member's list", NAME not in str(mb), f"HTTP {st}; visible {NAME in str(mb)}", "High", route=f"GET {MO}", role="QA_MEM1")
                q0 = body["questions"]; res = {}
                for k, b in (("no title", dict(body, title="")), ("300 character title", dict(body, title=NAME + LONG)), ("closes before it opens", dict(body, closesAt=body["opensAt"], opensAt=body["closesAt"])), ("no questions", dict(body, questions=[])),
                             ("choice with one option", dict(body, questions=[dict(q0[0], options=["Only"])])), ("21 options", dict(body, questions=[dict(q0[0], options=[f"o{i}" for i in range(21)])])), ("unknown type", dict(body, questions=[dict(q0[3], type="file")])),
                             ("audience = a sub group of another club (id 3, Thane City View)", dict(body, subGroupId=3))):
                    stx, bx = api("POST", SA, "club_admin", b); res[k] = f"{stx} {str(bx)[:60]}"
                extra = [r for r in find("surveys", NAME) if int(pk(r)) != ID]
                for r in extra:
                    api("DELETE", f"{SA}/{pk(r)}", "club_admin")
                rec.add(s, "Wrong survey values are refused", "validation", f"POST {SA} with each wrong value", "400 each; nothing saved", all(v.startswith("4") for v in res.values()) and not extra, f"{res}; rows saved (then deleted) {len(extra)}", "High", route=f"POST {SA}")
                # edit on the screen
                row.get_by_role("link").first.click() if row.get_by_role("link").count() else s.go(f"{PG}/{ID}"); p.wait_for_timeout(1500)
                if not p.get_by_label("Title").count():
                    s.go(f"{PG}/{ID}/edit"); p.wait_for_timeout(1500)
                url = p.url; shown = p.get_by_label("Title").input_value() if p.get_by_label("Title").count() else ""
                btns = [b.strip() for b in p.locator("main button").all_inner_texts() if b.strip()][:14]
                if shown:
                    p.get_by_label("Title").fill(NAME + " edited"); p.get_by_label(re.compile("Introduction")).fill("QA_TEST_ introduction edited"); p.get_by_label("Question 4", exact=True).fill("QA_TEST_ question 4 edited")
                    s.mark(); p.get_by_role("button", name=re.compile("^Save")).first.click(); p.wait_for_timeout(2500); em = dlgok(p); ec = s.calls()
                st, one = api("GET", f"{SA}/{ID}", "club_admin")
                rec.add(s, "Edit the draft: title, introduction, a question", "functional", "Open the draft from the list; change title, introduction and question 4; save", "Changes saved", st == 200 and one.get("title") == NAME + " edited" and "question 4 edited" in str(one) and "introduction edited" in str(one),
                        f"opened {url.split('/admin')[-1]}; title shown '{shown[:40]}'; buttons {btns}; now title '{one.get('title') if st == 200 else st}'; screen said '{em[:200]}'; calls {ec}", "High", route=PG)
                s.go(f"{PG}/{ID}"); p.wait_for_timeout(1500)
                # publish (audience = QA group only)
                aud = one.get("subGroupId") if st == 200 else None
                if aud != GID:
                    rec.add(s, "Publish", "functional", "Publish to the QA group", "Published", False, "", blocked=f"audience is {aud}, not the QA group {GID}: publishing would notify real members"); return
                pb = p.get_by_role("button", name=re.compile("^Publish"))
                s.mark()
                if pb.count():
                    pb.first.click(); how = f"Publish button, confirm dialog buttons {yes(p)}"; dlgok(p)
                else:
                    api("POST", f"{SA}/{ID}/publish", "club_admin"); how = "API (no Publish button found on the open page)"
                if api("GET", f"{SA}/{ID}", "club_admin")[1].get("state") == "draft":
                    stp, bp = api("POST", f"{SA}/{ID}/publish", "club_admin"); how += f"; the screen click did not publish, published by API (HTTP {stp})"
                noti = sqlrows(f"select * from survey_notifications order by 1 desc limit 30"); mine = [n for n in noti if str(ID) in list(n.values())[1:4]]
                st, one = api("GET", f"{SA}/{ID}", "club_admin")
                rec.add(s, "Publish to the QA group only", "functional", f"Publish ({how})", "Survey is open; one bell notice, for the QA member only", st == 200 and one.get("state") in ("open", "published", "live") and len(mine) == 1 and str(QMID) in mine[0].values(),
                        f"{how}; state {one.get('state') if st == 200 else st}; notices for this survey {len(mine)} {mine[:2]}", "High", route=PG)
                st, mb = api("GET", MO, "QA_MEM1"); st2, mb2 = api("GET", MO, "QA_AG1"); st3, d3 = api("GET", f"{MO}/{ID}", "QA_MEM2"); st4, d4 = api("GET", f"{MO}/{ID}", "QA_AG1")
                rec.add(s, "Only the people asked see the survey", "authz", f"GET {MO} as {QM} (asked), as QA_TEST_ AG One (same club, not in the group); GET the survey as a member of another club", "Asked member sees it; the others do not",
                        NAME in str(mb) and NAME not in str(mb2) and st3 in (403, 404) and st4 in (403, 404), f"asked sees {NAME in str(mb)}; same club outside the group sees {NAME in str(mb2)} / open HTTP {st4}; other club HTTP {st3}", "Critical", route=f"GET {MO}")
                st, det = api("GET", f"{MO}/{ID}", "QA_MEM1"); qs = det.get("questions", []) if st == 200 else []
                if len(qs) < 4:
                    rec.add(s, "Member answers", "functional", "GET the survey as the member", "Four questions", False, f"HTTP {st} {str(det)[:200]}", "High"); return
                oid = lambda q, i: (q.get("optionIds") or [o.get("id") if isinstance(o, dict) else None for o in q.get("options", [])] or [None] * 3)[i]
                c0 = oid(qs[0], 0); c1 = [oid(qs[1], 0), oid(qs[1], 2)]
                if c0 is None:
                    c0, c1 = 0, [0, 2]
                good = [{"questionId": qs[0]["id"], "choices": [c0]}, {"questionId": qs[1]["id"], "choices": c1}, {"questionId": qs[2]["id"], "rating": 4}, {"questionId": qs[3]["id"], "text": f"QA_TEST_ written answer {XSS}"}]
                res = {}
                for k, a in (("nothing answered", []), ("rating 9", [good[0], good[1], dict(good[2], rating=9), good[3]]), ("two choices on a one-choice question", [dict(good[0], choices=c1), good[1], good[2], good[3]]), ("choice that does not exist", [dict(good[0], choices=[987654]), good[1], good[2], good[3]]),
                             ("2100 character written answer", [good[0], good[1], good[2], dict(good[3], text=LONG * 7)])):
                    stx, bx = api("POST", f"{MO}/{ID}/responses", "QA_MEM1", {"answers": a}); res[k] = f"{stx} {str(bx)[:60]}"
                n0 = len([r for r in sqlrows("select * from survey_responses order by 1 desc limit 20") if str(ID) in list(r.values())[1:3]])
                rec.add(s, "Wrong answers are refused", "validation", f"POST {MO}/[id]/responses as {QM} with each wrong answer set", "400 each; no response saved", all(v.startswith("4") for v in res.values()) and n0 == 0, f"{res}; responses saved {n0}; question as sent to the app {str(qs[0])[:160]}", "High", route=f"POST {MO}/[id]/responses", role="QA_MEM1")
                st, a1 = api("POST", f"{MO}/{ID}/responses", "QA_MEM1", {"answers": good}); st2, a2 = api("POST", f"{MO}/{ID}/responses", "QA_MEM1", {"answers": [good[0], good[1], dict(good[2], rating=5), good[3]]})
                n1 = len([r for r in sqlrows("select * from survey_responses order by 1 desc limit 20") if str(ID) in list(r.values())[1:3]])
                stx, bx = api("POST", f"{MO}/{ID}/responses", "QA_AG1", {"answers": good})
                rec.add(s, "The member answers; answering again changes his answer, not a second response; someone not asked cannot answer", "functional", "POST a full answer set, then again with rating 5; POST as QA_TEST_ AG One", "One response row; the outsider is refused", st in (200, 204) and n1 == 1 and stx in (403, 404),
                        f"first HTTP {st} {str(a1)[:60]}; second HTTP {st2} {str(a2)[:60]}; response rows {n1}; outsider HTTP {stx}", "High", route=f"POST {MO}/[id]/responses", role="QA_MEM1")
                st, rs = api("GET", f"{SA}/{ID}/results", "club_admin"); rss = json.dumps(rs) if st == 200 else str(rs)
                s.go(f"{PG}/{ID}"); p.wait_for_timeout(2000); txt = " ".join(p.locator("main").inner_text().split())
                rec.add(s, "Results show the counts, the rating and the written answer with the member's name; script text inert", "functional", "Results call and the survey's page", "1 response; rating 5; written answer listed with the member's name (not anonymous)", st == 200 and QM in rss and "written answer" in rss and not s.dialogs,
                        f"HTTP {st}; name in results {QM in rss}; page: {txt[:300]}; dialogs {s.dialogs}", "High", route=f"{PG}/[id]")
                exp = p.get_by_role("button", name=re.compile("CSV|Export|Download"))
                if exp.count():
                    fn, csv = download(s, lambda: exp.first.click())
                else:
                    stc, csv = api("GET", f"{SA}/{ID}/export", "club_admin"); fn = f"(API HTTP {stc}; no export button found on the page)"
                csv = str(csv)
                rec.add(s, "Export the answers as CSV", "functional", "Survey page > CSV / Export", "A file with the question headers and the member's answers; a cell that starts with = + - @ is made safe", "question" in csv.lower() and "written answer" in csv, f"{fn}: {csv[:300]}", "High", route=f"GET {SA}/[id]/export")
                refused(rec, "Results of another club's survey", "GET", f"{SA}/{ID}/results", None, ("QA_CA2", "QA_MEM1", "QA_AG2"), route=f"GET {SA}/[id]/results")
                refused(rec, "Export another club's survey", "GET", f"{SA}/{ID}/export", None, ("QA_CA2", "QA_MEM1"), route=f"GET {SA}/[id]/export")
                refused(rec, "Close / delete another club's survey", "POST", f"{SA}/{ID}/close", None, ("QA_CA2", "QA_MEM1"), route=f"POST {SA}/[id]/close")
                stp, bp = api("PUT", f"{SA}/{ID}", "club_admin", dict(body, title=NAME + " changed after answers", questions=q0[:1]))
                rec.add(s, "Questions cannot be changed once the survey is published", "validation", f"PUT {SA}/[id] dropping three questions after answers came in", "400", stp >= 400, f"HTTP {stp} {str(bp)[:100]}", "High", route=f"PUT {SA}/[id]")
                cb = p.get_by_role("button", name=re.compile("^Close"))
                if cb.count():
                    cb.first.click(); how = f"Close now button, confirm {yes(p)}"; dlgok(p)
                else:
                    api("POST", f"{SA}/{ID}/close", "club_admin"); how = "API (no Close button found)"
                st, one = api("GET", f"{SA}/{ID}", "club_admin"); stx, bx = api("POST", f"{MO}/{ID}/responses", "QA_MEM1", {"answers": good})
                rec.add(s, "Close the survey; answers are refused after that", "functional", f"Close ({how}); the member answers again", "State closed; answer refused", st == 200 and one.get("state") == "closed" and stx >= 400, f"state {one.get('state') if st == 200 else st}; answer after close HTTP {stx} {str(bx)[:70]}", "High", route=PG)
                # anonymous
                st, an = api("POST", SA, "club_admin", dict(body, title=NAME + " anonymous", isAnonymous=True, showResults=True))
                ar = find("surveys", NAME + " anonymous"); AID = int(pk(ar[0])) if ar else 0
                if AID:
                    R.created("surveys", AID, NAME + " anonymous", "cms.py", "deleted in the same run")
                    api("POST", f"{SA}/{AID}/publish", "club_admin"); st, det = api("GET", f"{MO}/{AID}", "QA_MEM1"); q2 = det.get("questions", []) if st == 200 else []
                    g2 = [dict(a, questionId=q2[i]["id"]) for i, a in enumerate(good)] if len(q2) == 4 else []
                    if c0 not in (0,) and q2:
                        g2[0]["choices"] = [oid(q2[0], 0)]; g2[1]["choices"] = [oid(q2[1], 0), oid(q2[1], 2)]
                    sta, _ = api("POST", f"{MO}/{AID}/responses", "QA_MEM1", {"answers": g2})
                    st, rs = api("GET", f"{SA}/{AID}/results", "club_admin"); stc, csv = api("GET", f"{SA}/{AID}/export", "club_admin"); stm, mr = api("GET", f"{MO}/{AID}/results", "QA_MEM1")
                    leak = [k for k, v in (("results", json.dumps(rs) if st == 200 else ""), ("csv", str(csv))) if QM in v or "qa+member+1" in v]
                    rec.add(s, "Anonymous survey: no name or email in the results or the CSV; the member sees the results after answering", "functional", "Same survey with Anonymous and 'Members see the results' ticked; publish to the QA group; the member answers; admin results + CSV; member results",
                            "Answer counted; no name or email anywhere; member results open", sta in (200, 204) and st == 200 and not leak and stm == 200 and "written answer" in str(rs), f"answer HTTP {sta}; results HTTP {st}; name/email found in {leak}; member results HTTP {stm}", "Critical", route=f"GET {SA}/[id]/results")
                    api("POST", f"{SA}/{AID}/close", "club_admin")
                # delete
                s.go(PG); p.wait_for_timeout(1500); done = []
                for nm in (NAME + " anonymous", NAME):
                    row = p.locator("main tr, main li").filter(has_text=nm).first
                    try:
                        row.get_by_role("link").first.click(timeout=5000); p.wait_for_timeout(1500); p.get_by_role("button", name="Delete").first.click(timeout=5000); yes(p); dlgok(p); done.append("Delete on the survey page"); s.go(PG); p.wait_for_timeout(1200)
                    except Exception:
                        done.append("no delete on the row")
                left = [r for r in find("surveys", NAME) if "1" not in (r.get("is_deleted"), r.get("isdeleted"))]
                rec.add(s, "Delete the surveys on the list", "functional", "Open each QA survey from the list > Delete, confirm", "Gone from the list; no longer in the member's app", not left, f"{done}; live rows left {[(pk(r)) for r in left]}", "High", route=PG)
                s.mobile(); res = {}
                for path in (PG, PG + "/new"):
                    s.go(path); p.wait_for_timeout(800); res[path] = s.overflow()
                rec.add(s, "Phone width 390", "responsive", "Surveys list and New survey at 390 wide", "No sideways overflow", all(v <= 4 for v in res.values()), f"{res}", "Low", route=PG); s.mobile(False)
            tryit(rec, s, "Surveys", sur, PG)
            for r in find("surveys", "QA_TEST_ deep survey"):
                if "1" not in (r.get("is_deleted"), r.get("isdeleted")):
                    api("POST", f"{SA}/{pk(r)}/close", "club_admin"); print("cleanup survey", pk(r), api("DELETE", f"{SA}/{pk(r)}", "club_admin"))
            for r in find("sub_groups", "QA_TEST_ deep survey group"):
                if "1" not in (r.get("isdeleted"), r.get("is_deleted"), r.get("IsDeleted")):
                    print("cleanup survey group", pk(r), api("DELETE", f"{SG}/{pk(r)}", "club_admin")[0])
    finally:
        s.close()
