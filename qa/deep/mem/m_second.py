"""Second pass, part 2. usage: python m_second.py <A id> <B id or 0> <case> [<case> ...]
cases: hon srv mkb adm term dir sort end"""
import re, sys, json, io, traceback
from common import *
from qaenv import creds

A, B = int(sys.argv[1]), int(sys.argv[2]); CASES = sys.argv[3:]; CLUB = 31753
for i in (A, B):
    if i:
        assert sql(f"select MemberName n from member_master_profile where pk_member_master_profile_id={i}")[0]["n"].startswith(("QA TEST deep vone", "QA TEST deep vtwo", "Erased member")), i
NM = lambda i: sql(f"select MemberName n from member_master_profile where pk_member_master_profile_id={i}")[0]["n"]
CM = lambda i: sql(f"select IsHonoraryMember h, IsActive a, isdeleted d, TerminationDate td, TerminationReason tr, termination_reason_code trc from club_members where fk_club_id={CLUB} and fk_member_master_profile_id={i}")
ROLES = lambda: sql(f"select fk_member_master_profile_id m, IsActive a, isdeleted d from member_roles where fk_club_id={CLUB} and fk_role_id=2 and IsActive=1 and isdeleted=0 order by 1")
G = {"hon": ("HON", "members"), "srv": ("SRV", "members"), "mkb": ("OLD", "members"), "adm": ("ADM", "club-leadership"), "term": ("TRM", "members"), "dir": ("DIR", "members"), "sort": ("SRT", "members"), "end": ("END", "privacy")}
recs = {}


def rec(k, role, via=""):
    if k not in recs:
        recs[k] = Rec(G[k][0], G[k][1], role, via)
    return recs[k]


def full(s, method, path, body=None, token=None):
    return tuple(s.page.evaluate("""async ([m, u, b, t]) => { const r = await fetch(u, {method: m, headers: {'Authorization': 'Bearer ' + (t || localStorage.getItem('auth_token')), 'Content-Type': 'application/json'}, body: b ? JSON.stringify(b) : undefined}); return [r.status, await r.text()]; }""", [method, BASE + path, body, token]))


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name=re.compile("^(OK|Ok)$"))
        if ok.count():
            ok.last.click(); p.wait_for_timeout(600)
        return t
    return ""


def dlg(p):
    return p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last


def dump(p, tag):
    d = p.locator('[role=dialog], [role=alertdialog], [role=menu]').locator("visible=true")
    print(f"  {tag}", (d.last.inner_text()[:500].replace(chr(10), " | ") if d.count() else "(no dialog)"), "| BTN", [b for b in (d.last if d.count() else p.locator("main")).locator("button, [role=menuitem]").all_inner_texts() if b.strip()][:14], flush=True)


def case(name, fn):
    if name not in CASES:
        return
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", name, str(e)[:600]); traceback.print_exc(limit=1)


with sync_playwright() as pw:
    def hon():
        r = rec("hon", "super_admin", "Honorary flag set on the old edit form as Super Admin; effects read as the ROW Test Club admin. "); R.remove("DEEP-MEM-HON-")
        ca = session(pw, "club_admin")

        def look():
            h = full(ca, "POST", f"/api/clubs/{CLUB}/smart-lists/preview", {"filter": {"memberType": "honorary"}, "page": 1, "pageSize": 100}); a = full(ca, "POST", f"/api/clubs/{CLUB}/smart-lists/preview", {"filter": {"memberType": "active"}, "page": 1, "pageSize": 100})
            st = full(ca, "GET", f"/api/clubs/{CLUB}/attendance/standing?yearId=47"); me = [m for m in json.loads(st[1]).get("members", []) if m.get("memberId") == A] if st[0] == 200 else []
            hj, aj = json.loads(h[1]), json.loads(a[1])
            if "shape" not in look.__dict__:
                look.shape = True; print("  PREVIEW SHAPE", h[0], h[1][:300]); print("  STANDING", st[0], st[1][:300], "| me", str(me)[:300])
            ids = lambda j: sorted(m["memberId"] for m in (j.get("members") or j.get("items") or []))
            return {"honorary list": ids(hj), "active list has A": A in ids(aj), "honorary list has A": A in ids(hj), "attendance standing row": me[0] if me else f"not in standing ({st[0]})"}
        before = look(); dbh = [x["m"] for x in sql(f"select fk_member_master_profile_id m from club_members where fk_club_id={CLUB} and isdeleted=0 and IsActive=1 and IsHonoraryMember=1")]
        rules = full(ca, "GET", f"/api/clubs/{CLUB}/attendance/member-type-rules")
        r.add(ca, "Smart list 'Member type' filter, sent the way the screen sends it", "functional", "Member Lists preview with Member type = Honorary, then = Active, before the QA member is honorary", "Honorary list = the club's honorary members only (the QA member not in it); active list has the QA member",
              before["honorary list"] == sorted(int(x) for x in dbh) and before["active list has A"] and not before["honorary list has A"], f"{str(before)[:500]}; honorary members in the database {dbh}", "High", route="/club-admin-dashboard/member-lists")
        sa = session(pw, "super_admin"); p = sa.page; ED = f"/members/edit/{A}?clubId={CLUB}"
        sa.go(ED); p.wait_for_timeout(3500); cb = p.locator("#isHonoraryMember"); was = cb.is_checked(); cb.check(); sa.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).first.click(); p.wait_for_timeout(4500); m1 = msg_close(p)
        c1 = CM(A); after = look()
        r.add(sa, "Honorary flag on: saved, and picked up by smart lists and attendance", "functional", f"Open {ED}; tick 'Honorary Member (this club)'; Save. Then read the smart list previews and the attendance standing", "Flag saved on the club membership; the member moves from the active list to the honorary list; attendance: the club's rule for honorary is 'excluded', so the member leaves the attendance standing",
              not was and c1[0]["h"] == "1" and after["honorary list has A"] and not after["active list has A"] and str(after["attendance standing row"]).startswith("not in standing") and '"honorary","label":"Honorary","rule":"excluded"' in rules[1], f"calls {writes(sa, ok_only=False)}; {m1[:80]!r}; club link {c1}; {str(after)[:500]}; member-type rules {rules[1][:200]}", "High", route="/members/edit/[id]")
        sa.go(ED); p.wait_for_timeout(3500); cb = p.locator("#isHonoraryMember"); shown = cb.is_checked(); cb.uncheck(); sa.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).first.click(); p.wait_for_timeout(4500); msg_close(p)
        c2 = CM(A); back = look()
        r.add(sa, "Honorary flag off again", "functional", "Reopen the edit form (box shown ticked); untick; Save; read the same lists", "Flag cleared; back in the active list and counted for attendance", shown and c2[0]["h"] == "0" and back["active list has A"] and not back["honorary list has A"], f"box was ticked on reopen {shown}; club link {c2}; {str(back)[:500]}", "High", route="/members/edit/[id]")
        sa.close(); ca.close()
    case("hon", hon)

    def srv():
        r = rec("srv", "club_admin", "Signed in as the ROW Test Club admin; the same save calls the forms make, sent with bad values (the input boxes have no limit, so the form sends them as typed). "); R.remove("DEEP-MEM-SRV-")
        ca = session(pw, "club_admin"); L = "QA_TEST_ deep long " + "L" * 340; out = {}; left = []

        def form(path, fields):  # the web link form posts multipart form data
            return tuple(ca.page.evaluate("""async ([u, f]) => { const fd = new FormData(); for (const k in f) fd.append(k, f[k]); const r = await fetch(u, {method: 'POST', headers: {'Authorization': 'Bearer ' + localStorage.getItem('auth_token')}, body: fd}); return [r.status, await r.text()]; }""", [BASE + path, fields]))

        def tryit(key, path, body, table, where, delete):
            st = form(path, body) if "weblinks" in path else full(ca, "POST", path, body); rows = sql(f"select {table[1]} id from {table[0]} where {where}")
            out[key] = f"{st[0]} {st[1][:170]}" + (f" -> SAVED row {rows[0]['id']}" if rows else "")
            for x in rows:
                R.created(table[0], x["id"], key, "m_second.py srv", "deleted straight away"); d = full(ca, "DELETE", delete.format(id=x["id"])); out[key] += f" (deleted again: {d[0]})"
                if d[0] not in (200, 204):
                    left.append((table[0], x["id"]))
            return st[0], bool(rows)
        b = "/api/clubs/31753/board-of-directors"; bt = ("board_of_directors", "pk_board_director_id"); bd = b + "/{id}"
        r1 = tryit("board: 350-character non-member name", b, {"nonMemberName": L, "nonMemberMobile": "5550107051", "nonMemberEmail": "qa+deep+srv@kaizeninfotech.com", "designationId": 12, "yearId": 47}, bt, "fk_club_id=31753 and isdeleted=0 and non_member_name like 'QA_TEST_ deep long%'", bd)
        r2 = tryit("board: letters in mobile", b, {"nonMemberName": f"QA_TEST_ deep srv mob {STAMP}", "nonMemberMobile": "abcdefghij", "nonMemberEmail": "qa+deep+srv@kaizeninfotech.com", "designationId": 12, "yearId": 47}, bt, f"fk_club_id=31753 and isdeleted=0 and non_member_name='QA_TEST_ deep srv mob {STAMP}'", bd)
        r3 = tryit("board: 45-digit mobile", b, {"nonMemberName": f"QA_TEST_ deep srv mobl {STAMP}", "nonMemberMobile": "9" * 45, "nonMemberEmail": "qa+deep+srv@kaizeninfotech.com", "designationId": 12, "yearId": 47}, bt, f"fk_club_id=31753 and isdeleted=0 and non_member_name='QA_TEST_ deep srv mobl {STAMP}'", bd)
        r4 = tryit("sub-group: 350-character name", "/api/clubs/31753/sub-groups", {"yearId": 47, "groupName": L, "memberIds": []}, ("sub_groups", "pk_sub_group_id"), "fk_club_id=31753 and isdeleted=0 and GroupName like 'QA_TEST_ deep long%'", "/api/clubs/31753/sub-groups/{id}")
        r5 = tryit("web link: 350-character title", "/api/clubs/31753/weblinks", {"Title": L, "LinkType": "None", "SortOrder": "99"}, ("weblinks", "pk_weblink_id"), "fk_club_id=31753 and isdeleted=0 and Title like 'QA_TEST_ deep long%'", "/api/clubs/31753/weblinks/{id}")
        r6 = tryit("web link: sort order as text", "/api/clubs/31753/weblinks", {"Title": f"QA_TEST_ deep srv sort {STAMP}", "LinkType": "URL", "LinkUrl": "https://example.org/QA", "SortOrder": "abc"}, ("weblinks", "pk_weblink_id"), f"fk_club_id=31753 and isdeleted=0 and Title='QA_TEST_ deep srv sort {STAMP}'", "/api/clubs/31753/weblinks/{id}")
        for k_, v_ in out.items():
            print("  SRV", k_, "=>", v_)
        r.add(ca, "Board: over-long name and wrong mobile sent to the server", "validation", "Save a non-member director with a 350-character name; with letters as the mobile; with a 45-digit mobile", "Each refused (400) with a message a user can read; nothing saved", r1 == (400, False) and r2 == (400, False) and r3 == (400, False), " || ".join(f"{k_}: {v_}" for k_, v_ in list(out.items())[:3]), "Medium", route="/api/clubs/{id}/board-of-directors")
        r.add(ca, "Sub-group and web link: over-long and wrong-type values sent to the server", "validation", "Save a sub-group with a 350-character name; a web link with a 350-character title; a web link whose sort order is text", "Each refused (400) with a message a user can read; nothing saved", r4 == (400, False) and r5 == (400, False) and r6[0] == 400 and not r6[1], " || ".join(f"{k_}: {v_}" for k_, v_ in list(out.items())[3:]) + (f"; NOT deleted {left}" if left else ""), "Medium", route="/api/clubs/{id}/sub-groups, /weblinks")
        ca.close()
    case("srv", srv)

    def mkb():
        global B
        r = rec("mkb", "super_admin", "Signed in as Super Admin; old member form opened by address. "); R.remove("DEEP-MEM-OLD-06")
        sa = session(pw, "super_admin"); p = sa.page; LET = "".join("abcdefghij"[int(c)] for c in STAMP); em = f"qa+deep+mem+w{STAMP}@kaizeninfotech.com"
        sa.go(f"/members/new?clubId={CLUB}"); p.wait_for_timeout(2000); p.get_by_placeholder(re.compile("Search by mobile")).fill(em); p.get_by_role("button", name="Search", exact=True).click(); p.wait_for_timeout(2500); p.get_by_role("button", name="Create New Member").click(); p.wait_for_timeout(1500)
        field(p, "Full Name").fill(f"QA TEST deep vtwo {LET}"); field(p, "Email").fill(em); field(p, "Mobile Number").fill("55503" + STAMP[1:]); field(p, "Rotary ID").fill("9903" + STAMP[1:])
        d = p.locator('input[placeholder="dd/mm/yyyy"]').first; d.click(); d.press("Control+A"); d.press("Delete"); d.type("01072024", delay=40); d.press("Tab")
        sa.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(5000); m = msg_close(p)
        rows = sql(f"select pk_member_master_profile_id id from member_master_profile where EmailId='{em}'"); cm = sql(f"select JoinedDate j from club_members where fk_member_master_profile_id={rows[0]['id'] if rows else 0}")
        if rows:
            B = int(rows[0]["id"]); R.created("member_master_profile", B, f"QA TEST deep vtwo {LET}", "m_second.py", "terminated, then erased at the end")
        r.add(sa, "Old form: create with only the required fields", "functional", "Full Name, Email, Mobile, Rotary ID, joining date 01/07/2024; Save", "Saved with a club link", len(rows) == 1 and len(cm) == 1 and cm[0]["j"].startswith("2024-07-01"), f"calls {writes(sa, ok_only=False)}; {m[:90]!r}; member {rows}; club link {cm}", "High", route="/members/new", n=6)
        print("BID", B); sa.close()
    case("mkb", mkb)

    def adm():
        r = rec("adm", "super_admin", "Signed in as Super Admin. "); R.remove("DEEP-MEM-ADM-")
        base_roles = ROLES()
        sa = session(pw, "super_admin"); p = sa.page; LP = f"/clubs/{CLUB}/members"
        gl = full(sa, "GET", "/api/admin/club-admin-limit"); print("  LIMIT", gl, "roles", base_roles)

        def row_menu(mid, item):
            sa.go(LP); p.wait_for_timeout(3000); box = p.get_by_placeholder(re.compile("Name, email or Rotary ID")); box.fill(NM(mid)); box.press("Enter"); p.wait_for_timeout(3000)
            row = p.locator("tr", has_text=NM(mid)).first; row.get_by_role("button").last.click(); p.wait_for_timeout(700); items = p.get_by_role("menuitem").all_inner_texts()
            sa.mark(); p.get_by_role("menuitem", name=item).click(); p.wait_for_timeout(1200); return items

        def confirm_years():
            dump(p, "ADMIN DLG"); d = dlg(p); t = d.inner_text().replace(chr(10), " | ")[:260]
            b = d.get_by_role("button", name=re.compile("^(Make Admin|Save|Confirm|Assign|Grant)"))
            b.last.click(); p.wait_for_timeout(3500); return t, msg_close(p)
        i1 = row_menu(A, "Make Admin"); t1, m1 = confirm_years(); ra = ROLES()
        r.add(sa, "Make Admin: a QA member becomes the club's third admin", "functional", f"Club members list > row menu of the QA member > Make Admin; confirm the years dialog (menu offered {i1})", "Role granted; the club now has 3 active admins", any(x["m"] == str(A) for x in ra) and len(ra) == len(base_roles) + 1, f"dialog {t1!r}; calls {writes(sa, ok_only=False)}; message {m1[:140]!r}; admins before {base_roles}; after {ra}; limit API {gl[1][:120]}", "High", route=LP)
        if dlg(p).count():
            p.keyboard.press("Escape")
        i2 = row_menu(B, "Make Admin"); t2, m2 = confirm_years(); w2 = writes(sa, ok_only=False); rb = ROLES()
        if dlg(p).count():
            m2 += " | " + dlg(p).inner_text()[:200].replace(chr(10), " | "); msg_close(p); p.keyboard.press("Escape")
        r.add(sa, "Club admin limit: a fourth admin is refused", "validation", "Same action on a second QA member while the club has 3 admins", "Refused with a clear message; still 3 admins", not any(x["m"] == str(B) for x in rb) and len(rb) == len(ra) and any(" 409" in c or " 400" in c for c in w2), f"calls {w2}; message {m2[:260]!r}; admins now {rb}", "High", route=LP)
        # leadership: officer for next year (2027-28 has no President in ROW Test Club, so nobody is replaced)
        PG = "/settings/club-leadership"; Q50 = lambda: sql(f"select pk_board_director_id id, fk_member_master_profile_id m, fk_designation_id d from board_of_directors where fk_club_id={CLUB} and fk_year_id=50 and isdeleted=0 order by 1"); b50 = Q50()

        def assign(mid):
            sa.go(PG); p.wait_for_timeout(3000); p.locator("main").get_by_text("Select District").first.click(); p.wait_for_timeout(800); p.get_by_role("option", name=re.compile("5656")).first.click(); p.wait_for_timeout(2500)
            p.locator("main").get_by_text("2026-27 (Current)").first.click(); p.wait_for_timeout(700); p.get_by_role("option", name=re.compile("2027-28")).first.click(); p.wait_for_timeout(4000)
            row = p.locator("main tbody tr", has_text="ROW Test Club").first; cells = row.locator("td"); print("  LDR ROW", row.inner_text().replace(chr(10), " ").replace(chr(9), " | ")[:200], "| president cell buttons", cells.nth(1).locator("button").all_inner_texts())
            cells.nth(1).locator("button").first.click(); p.wait_for_timeout(1500); dump(p, "LDR DLG"); d = dlg(p)
            inp = d.locator("input").first
            if inp.count():
                inp.fill("QA TEST deep"); p.wait_for_timeout(2000)
            opt = d.get_by_text(NM(mid), exact=False)
            if not opt.count():
                cb_ = d.locator("[role=combobox], select").first; cb_.click(); p.wait_for_timeout(800); opt = p.get_by_role("option", name=re.compile(re.escape(NM(mid))))
            opt.first.click(); p.wait_for_timeout(600); dump(p, "LDR DLG picked")
            sa.mark(); d.get_by_role("button", name=re.compile("^(Save|Assign|Update|Confirm)")).last.click(); p.wait_for_timeout(4000); return msg_close(p) or (dlg(p).inner_text()[:200].replace(chr(10), " | ") if dlg(p).count() else ""), writes(sa, ok_only=False)
        try:
            mB, wB = assign(B); rB = ROLES(); bB = sql(f"select pk_board_director_id id from board_of_directors where fk_club_id={CLUB} and fk_year_id=50 and isdeleted=0 and fk_member_master_profile_id={B}")
            if dlg(p).count():
                p.keyboard.press("Escape")
            r.add(sa, "Club leadership: naming a non-admin as next year's President is refused at the admin limit", "validation", "Settings > Club Leadership, district 5656, year 2027-28, ROW Test Club: set the second QA member as President (it would make a 4th admin)", "Refused; no board row and no role for that member (the whole save is rolled back)", not bB and not any(x["m"] == str(B) for x in rB) and any(" 409" in c or " 400" in c for c in wB), f"calls {wB}; message {mB[:220]!r}; board rows for the member {bB or 'none'}; admins {rB}", "High", route=PG)
            for x in bB:
                R.created("board_of_directors", x["id"], NM(B), "m_second.py adm", "deleted at the end of this case")
            mA, wA = assign(A); bA = sql(f"select pk_board_director_id id, fk_designation_id d from board_of_directors where fk_club_id={CLUB} and fk_year_id=50 and isdeleted=0 and fk_member_master_profile_id={A}"); rA = ROLES(); b50b = Q50()
            for x in bA:
                R.created("board_of_directors", x["id"], NM(A), "m_second.py adm", "deleted at the end of this case")
            sa.go(PG); p.wait_for_timeout(1500)
            r.add(sa, "Club leadership: set next year's President (a QA member who is already admin)", "functional", "Same screen: set the first QA member as President for 2027-28", "Saved on the 2027-28 board as President; the other officers of that year and the admins are unchanged", len(bA) == 1 and bA[0]["d"] == "1" and len(b50b) == len(b50) + 1 and rA == rB, f"calls {wA}; message {mA[:160]!r}; board row {bA}; 2027-28 board before {b50} after {b50b}; admins {rA}", "High", route=PG)
        except Exception as e:
            print("LEADERSHIP ERROR", str(e)[:500]); traceback.print_exc(limit=1)
            for _ in range(2):
                msg_close(p); p.keyboard.press("Escape")
        # put everything back
        for x in sql(f"select pk_board_director_id id from board_of_directors where fk_club_id={CLUB} and fk_year_id=50 and isdeleted=0 and fk_member_master_profile_id in ({A},{B})"):
            print("  delete board row", x["id"], full(sa, "DELETE", f"/api/clubs/{CLUB}/board-of-directors/{x['id']}")[0])
        for mid in (A, B):
            if any(x["m"] == str(mid) for x in ROLES()):
                row_menu(mid, "Remove Admin"); p.wait_for_timeout(1500)
                if dlg(p).count() and dlg(p).get_by_role("button", name=re.compile("Remove|Yes|Confirm")).count():
                    dlg(p).get_by_role("button", name=re.compile("Remove|Yes|Confirm")).last.click(); p.wait_for_timeout(3000)
                print("  remove admin", mid, writes(sa, ok_only=False), msg_close(p)[:120])
        end_roles = ROLES(); b50c = Q50()
        r.add(sa, "Remove Admin, and everything put back", "functional", "Row menu > Remove Admin on the QA member; delete the 2027-28 President row", "Admins and the 2027-28 board are exactly as before the test", end_roles == base_roles and b50c == b50, f"admins before {base_roles}; now {end_roles}; 2027-28 board before {b50}; now {b50c}", "High", route=LP)
        sa.close()
    case("adm", adm)

    def term():
        r = rec("term", "club_admin", "Signed in as the ROW Test Club admin; pages opened by address. "); R.remove("DEEP-MEM-TRM-")
        ca = session(pw, "club_admin"); p = ca.page; TP = f"/clubs/{CLUB}/rotary-network/terminated-members"; name = NM(B)
        ca.go(TP + "/v2/add"); p.wait_for_timeout(2500)
        ca.mark(); p.get_by_role("button", name="Review & Terminate").click(); p.wait_for_timeout(1200); m0 = msg_close(p); w0 = writes(ca, ok_only=False)
        sb = p.get_by_placeholder(re.compile("Search active members")); sb.click(); sb.type("QA TEST deep vtwo", delay=40); p.wait_for_timeout(2500)
        p.locator("main").get_by_text(name).last.click(); p.wait_for_timeout(600)
        p.locator("main select").first.select_option(label="Resigned"); p.wait_for_timeout(400)
        p.get_by_role("button", name="Review & Terminate").click(); p.wait_for_timeout(1500); dump(p, "TERM DLG"); d = dlg(p); dt = d.inner_text().replace(chr(10), " | ")[:300]
        ca.mark(); d.get_by_role("button", name=re.compile("Terminate|Confirm|Yes")).last.dblclick(); p.wait_for_timeout(4500); m = msg_close(p); c = CM(B)
        r.add(ca, "Status change: terminate a member with a reason (double click on confirm)", "functional", f"{TP}/v2/add: Review & Terminate with nothing chosen; then pick the second QA member, reason Resigned, review, confirm", "Nothing happens without a member and reason; then the membership is ended once with today's date and the reason; the profile stays",
              not w0 and len(c) == 1 and c[0]["d"] == "1" and c[0]["td"] != "NULL" and "esign" in (c[0]["tr"] + c[0]["trc"]) and NM(B) == name, f"empty: {m0[:100]!r} calls {w0 or 'none'}; review dialog {dt!r}; calls {writes(ca, ok_only=False)}; {m[:120]!r}; club link {c}", "High", route=TP + "/v2/add")
        ca.go(TP); p.wait_for_timeout(3000); inl = name in p.locator("main").inner_text(); rowt = p.locator("main tbody tr", has_text=name).first.inner_text().replace(chr(10), " ").replace(chr(9), " | ")[:220] if inl else ""
        acts = [b.get_attribute("aria-label") or b.get_attribute("title") or b.inner_text() for b in p.locator("main tbody tr", has_text=name).first.locator("button, a").all()] if inl else []
        qa = []
        try:
            with p.expect_download(timeout=30000) as dl_:
                p.get_by_role("button", name="Export Excel").click()
            f = DL / f"terminated-{dl_.value.suggested_filename}"; dl_.value.save_as(f)
            import openpyxl
            xr = [[str(c_ or "") for c_ in row] for row in openpyxl.load_workbook(f).active.iter_rows(values_only=True)]; qa = [x for x in xr if name in " ".join(x)]
            dbn = sql(f"select count(*) c from club_members where fk_club_id={CLUB} and isdeleted=1 and TerminationDate is not null")[0]["c"]
            exp = f"{f.name}: {len(xr) - 1} data rows (db terminated with a date {dbn}); header {xr[0][:8]}; QA row {qa[:1]}"
        except Exception as ex:
            exp = "no download: " + str(ex)[:120]
        act = full(ca, "GET", f"/api/clubs/{CLUB}/members?page=1&pageSize=50&search=QA%20TEST%20deep%20vtwo")
        r.add(ca, "Terminated members list and Excel export; the member is off the active list", "functional", "Terminated Members list; Export Excel; search the active member list", "Listed with date and reason; in the export; no longer among active members", inl and bool(qa) and '"totalCount":0' in act[1], f"row {rowt!r}; row actions {acts}; export {exp}; active list search {act[1][:80]}", "High", route=TP)
        o = session(pw, "QA_CA2"); o.mark(); o.go(TP); o.page.wait_for_timeout(3000); see = name in o.text(); calls = [a for a in o.api if f"/{CLUB}/" in a][:4]
        r.add(o, "Another club's admin cannot see the terminated list", "authz", f"As QA_TEST_ Club Admin Two: open {TP}", "Refused; the QA member's name not shown", not see and not any(c_.rsplit(" ", 1)[-1].startswith("2") for c_ in calls), f"name shown {see}; calls {calls}", "Critical", route=TP)
        o.close()
        mob = session(pw, "club_admin", mobile=True); ov = {}
        for path in (TP, TP + "/v2/add"):
            mob.go(path); mob.page.wait_for_timeout(2500); ov[path[-12:]] = mob.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        r.add(mob, "Phone width (390): terminated members and the terminate form", "responsive", "Both pages at 390 px", "No sideways scroll of the page", all(v <= 4 for v in ov.values()), f"sideways overflow px {ov}", "Low", route=TP)
        mob.close(); ca.close()
    case("term", term)

    def directory():
        R.remove("DEEP-MEM-DIR-")
        s = session(pw, "QA_AG1"); p = s.page
        em, pwd = creds("QA_MEM1")
        tok = p.evaluate("""async ([u, e, w]) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: e, emailId: e, password: w})}); const j = await r.json().catch(() => ({})); return j.token || j.accessToken || (j.data || {}).token || ''; }""", [BASE + "/api/mobile/auth/login", em, pwd])
        real = sql("select fk_member_master_profile_id m from club_members where fk_club_id=1 and isdeleted=0 and IsActive=1 and fk_member_master_profile_id not in (1,2058,2059) limit 1")[0]["m"]
        paths = [("own club list (ROW Test Club)", f"/api/clubs/{CLUB}/members?page=1&pageSize=5"), ("Thane City View list", "/api/clubs/1/members?page=1&pageSize=5"), ("other district's club list (31766)", "/api/clubs/31766/members?page=1&pageSize=5"), ("own club Excel export", f"/api/clubs/{CLUB}/members/export"), ("own club mailing labels", f"/api/clubs/{CLUB}/members/print?kind=labels&paper=a4"),
                 ("Thane City View Excel export", "/api/clubs/1/members/export"), ("profile of a QA member of own club", f"/api/members/{A}"), ("profile of a Thane City View member", f"/api/members/{real}"), ("profile of a member of the other district (2216)", "/api/members/2216"), ("app search 'QA'", "/api/mobile/find-rotarian?search=QA&page=1&pageSize=5"), ("own profile", "")]

        def run(token, own_id):
            out = {}
            for k_, pth in paths:
                if k_ == "own profile":
                    pth = f"/api/members/{own_id}"
                st, body = full(s, "GET", pth, None, token); tc = re.findall(r'"totalCount":(\d+)', body)[:1]
                out[k_] = f"{st}" + (f" total {tc[0]}" if tc else "") + (f" {body[:70]}" if st >= 400 else "") + (" (email addresses in the answer)" if st == 200 and "@" in body and "export" not in pth and "print" not in pth else "")
            return out
        mem = run(tok, 2219); ag = run(None, 2218)
        bad = lambda v: v.startswith(("401", "403", "404"))
        okm = bool(tok) and bad(mem["Thane City View list"]) and bad(mem["other district's club list (31766)"]) and bad(mem["own club Excel export"]) and bad(mem["Thane City View Excel export"]) and bad(mem["profile of a member of the other district (2216)"])
        Rec("DIR", "members", "member", "QA_TEST_ Member One has an app login only, so the calls were sent with that member's app token. ").add(s, "Member directory as a plain member (QA_TEST_ Member One)", "authz", "Own club list, another club's list, another district's club list, exports, labels, profiles, app search", "Own club readable; other clubs' lists, all exports and the other district's member profile refused", okm, "; ".join(f"{k_}: {v_}" for k_, v_ in mem.items()), "Critical", route="/api/clubs/{id}/members", n=1)
        s.mark(); s.go(f"/clubs/{CLUB}/members"); p.wait_for_timeout(3500); u1 = p.url.replace(ADMIN, ""); t1 = p.locator("main").inner_text()[:160].replace(chr(10), " | ") if p.locator("main").count() else s.text()[:160]
        s.go("/clubs/1/members"); p.wait_for_timeout(3500); u2 = p.url.replace(ADMIN, ""); rows2 = p.locator("main tbody tr").count() if p.locator("main").count() else 0
        s.go("/clubs/31766/members"); p.wait_for_timeout(3500); u3 = p.url.replace(ADMIN, ""); rows3 = p.locator("main tbody tr").count() if p.locator("main").count() else 0; t3 = (p.locator("main").inner_text()[-140:] if p.locator("main").count() else "").replace(chr(10), " | ")
        oka = bad(ag["other district's club list (31766)"]) and bad(ag["profile of a member of the other district (2216)"])
        Rec("DIR", "members", "ag", "Signed in on the web as QA_TEST_ AG One (district 5656, group with QA_TEST_ Club C). ").add(s, "Member directory as an Assistant Governor", "authz", "The same calls, and the member list pages of ROW Test Club, Thane City View and a club of another district by address", "The other district's club and member refused; within the own district only what an AG is meant to see", oka, "; ".join(f"{k_}: {v_}" for k_, v_ in ag.items()) + f" || pages: /clubs/{CLUB}/members -> {u1} ({t1[:90]}); /clubs/1/members -> {u2} rows {rows2}; /clubs/31766/members -> {u3} rows {rows3} ({t3[-90:]})", "Critical", route="/clubs/[id]/members", n=2)
        s.close()
    case("dir", directory)

    def sort():
        r = rec("sort", "super_admin", "Thane City View member list as Super Admin, read only. "); R.remove("DEEP-MEM-SRT-")
        s = session(pw, "super_admin"); p = s.page; s.go("/clubs/1/members"); p.wait_for_timeout(4000)
        total = int(sql("select count(*) c from club_members cm join member_master_profile m on m.pk_member_master_profile_id=cm.fk_member_master_profile_id where cm.fk_club_id=1 and cm.isdeleted=0 and m.isdeleted=0")[0]["c"])
        names = lambda: [t.split(chr(10))[0].strip() for t in p.locator("main tbody tr").all_inner_texts()]
        n1 = names(); foot = [l for l in p.locator("main").inner_text().splitlines() if re.search(r"\d+\s*(of|/)\s*\d+|Page \d|Showing", l)][:3]
        heads = p.locator("main thead th").all_inner_texts(); sortable = p.locator("main thead th button, main thead th[aria-sort], main thead th[role=button]").count()
        print("  FOOT", foot, "| pager buttons", [(b.get_attribute("aria-label"), b.inner_text()[:12]) for b in p.locator("main button").all()][-8:])
        nxt = p.get_by_role("button", name=re.compile("^(Next|Next page|›|>)$")).or_(p.get_by_label(re.compile("next page", re.I)))
        n2 = []
        if nxt.count() and nxt.first.is_enabled():
            s.mark(); nxt.first.click(); p.wait_for_timeout(3000); n2 = names()
        r.add(s, "Member list: pagination", "functional", "Open the list; read the page footer; go to the next page", "Footer total matches the database; the next page shows different members", bool(n1) and (total <= len(n1) or (bool(n2) and not set(n1) & set(n2))) and any(str(total) in f_ for f_ in foot), f"database members {total}; page 1 rows {len(n1)}; footer {foot}; page 2 rows {len(n2)}; overlap {len(set(n1) & set(n2))}; calls {[c for c in s.api if '/members?' in c][-2:]}", "Medium", route="/clubs/[id]/members")
        s.go("/clubs/1/members"); p.wait_for_timeout(3500); before = names(); res = "no sortable column heading"
        if sortable:
            h = p.locator("main thead th button, main thead th[role=button]").first; lab = h.inner_text(); h.click(); p.wait_for_timeout(2500); a1 = names(); h.click(); p.wait_for_timeout(2500); a2 = names(); res = f"clicked '{lab}': order changed {a1 != before or a2 != before}; first rows {before[:2]} -> {a1[:2]} -> {a2[:2]}"
        r.add(s, "Member list: sort by a column", "functional", "Click a column heading to sort", "The list can be sorted (ClubRunner and DACdb lists can)", bool(sortable) and "order changed True" in res, f"headings {heads}; sortable headings {sortable}; {res}", "Low", route="/clubs/[id]/members")
        s.close()
    case("sort", sort)

    def end():
        r = rec("end", "super_admin", "Signed in as Super Admin. "); R.remove("DEEP-MEM-END-")
        sa = session(pw, "super_admin"); out = {}
        if CM(A) and CM(A)[0]["d"] == "0":
            out["remove A from the club"] = full(sa, "DELETE", f"/api/clubs/{CLUB}/members/{A}")[0]
        for mid in (A, B):
            if not mid or NM(mid) == "Erased member":
                continue
            pv = full(sa, "GET", f"/api/privacy/members/{mid}/erase-preview"); ct = json.loads(pv[1]).get("confirmText", "")
            e = full(sa, "POST", f"/api/privacy/members/{mid}/erase", {"reason": "QA_TEST_ deep second pass cleanup", "confirm": ct}); out[f"erase {mid}"] = f"{e[0]} {e[1][:90]}"
        sa.page.wait_for_timeout(12000)
        fin = sql(f"select pk_member_master_profile_id id, MemberName n, EmailId e, PrimaryMobileNumber mob, RotaryId rid, isdeleted d from member_master_profile where pk_member_master_profile_id in ({A},{B or A})")
        ad = sql(f"select count(*) c from member_address_details where fk_member_master_profile_id in ({A},{B or A}) and (Address like 'QA_TEST_%' or City like 'QA %')")[0]["c"]
        rq = sql(f"select pk_request_id id, fk_member_id m, status s from privacy_requests where fk_member_id in ({A},{B or A})")
        r.add(sa, "Second-pass QA members removed and erased (Super Admin: at once)", "functional", "Remove the first QA member from the club; erase both through the privacy erase call with the typed name", "Both read 'Erased member' with email, mobile and Rotary ID emptied; their typed addresses are gone", all(x["n"] == "Erased member" and x["e"] == "NULL" and x["rid"] == "NULL" for x in fin) and ad == "0", f"{out}; profiles {fin}; address rows still holding the typed text {ad}; requests {rq}", "High", route="/api/privacy/members/{id}/erase")
        sa.close()
    case("end", end)
    print("TALLY", {k: v.tally for k, v in recs.items()})
