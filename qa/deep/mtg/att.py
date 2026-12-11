"""Attendance deep cycle. usage: python att.py ca | tcv
ca = ROW Test Club as its club admin (full cycle); tcv = Thane City View through Super Admin > Global Search > Open
(core cycle only: no makeups / leave / exemptions / settings on a real club's members)."""
from common import *
run = sys.argv[1]
CLUB = 31753 if run == "ca" else 1
ROLE = "club_admin" if run == "ca" else "super_admin"
VIA = "" if run == "ca" else "Thane City View opened as Super Admin through Global Search > Open. "
rec = Rec("ATT" if run == "ca" else "ATC", "attendance", ROLE, VIA)
NAME = f"QA_TEST_ deep attendance {STAMP}"
ADD = f"/clubs/{CLUB}/attendance/v2/add"
API = f"/api/clubs/{CLUB}/attendance"
STAND = "/clubs/[id]/attendance/standing"
day = lambda off, fmt="%Y-%m-%d": time.strftime(fmt, time.localtime(time.time() + off * 86400))
att = lambda: sqlrows(f"select pk_attendance_id id, EventName, left(Description,60) d, EventDateTime, MeetingMode, MeetingLink, isdeleted from club_attendance where fk_club_id={CLUB} and EventName like 'QA_TEST_ deep attendance {STAMP}%'")

with sync_playwright() as pw:
    s = S(pw, ROLE); p = s.page; hook_bodies(s)
    if run == "tcv":
        open_club(p)
    save = lambda: p.get_by_role("button", name="Save Attendance")
    ID = None
    try:
        s.go("/club-admin-dashboard/attendance"); s.mark()
        p.get_by_role("button", name="Add Attendance").or_(p.get_by_role("link", name="Add Attendance")).first.click()
        p.wait_for_url(lambda u: "/attendance/" in u and "add" in u, timeout=20000); s.settle()
        rec.add(s, "Open Add Attendance from the list", "functional", "Dashboard > Attendance > Add Attendance", "Add form opens for this club", f"/clubs/{CLUB}/" in p.url, p.url.replace(ADMIN, ""), route=ADD)
        s.mark(); save().click(); p.wait_for_timeout(1500)
        w = wsucc(s, "/attendance")
        msgs = dlgok(p)
        rec.add(s, "Empty form is refused", "validation", "Click Save Attendance with nothing filled", "Not saved, required fields flagged", not w, ("nothing saved; page says: " + msgs) if not w else f"SAVED {w}", "High", route=ADD)
        p.get_by_placeholder("Event name").fill("QA_TEST_ deep attendance nodate"); p.get_by_placeholder(re.compile("Describe the event")).fill("x")
        s.mark(); save().click(); p.wait_for_timeout(1500)
        w = wsucc(s, "/attendance"); msgs = dlgok(p)
        rec.add(s, "Missing date is refused", "validation", "Name and description filled, date left empty, Save", "Not saved", not w, f"refused: {msgs}" if not w else f"SAVED {w}", "High", route=ADD)
        t = p.get_by_placeholder("Event name"); t.fill("A" * 600); n = len(t.input_value())
        rec.add(s, "Event name length limit", "validation", "Paste 600 characters in Event Name", "Stops at 500", n <= 500, f"field holds {n}", "Low", "600 x A", route=ADD)

        # create with every field
        s.go(ADD)
        p.get_by_placeholder("Event name").fill(NAME)
        p.get_by_placeholder(re.compile("Describe the event")).fill(f"QA_TEST_ body {XSS} Ünï 日本 ' \" & <b>b</b>")
        p.locator('input[type="datetime-local"]').fill(day(-1) + "T10:00")
        p.locator("label").filter(has_text=re.compile(r"^\s*Hybrid\s*$")).click(); p.wait_for_timeout(500)
        link = p.locator('main input[type=url], main input[placeholder*="ink" i], main input[placeholder*="http" i]')
        haslink = link.count() > 0
        if haslink:
            link.first.fill("https://example.org/QA_TEST_meet")
        picked = []

        def tile(name):
            p.get_by_role("button", name=re.compile("^" + re.escape(name))).first.click(); p.wait_for_timeout(700)
            return p.locator("[role=dialog]").last
        d = tile("Members")
        rows = d.locator("label").filter(has_text=re.compile("QA_TEST_")) if run == "ca" else d.locator("label").filter(has_not_text=re.compile("Select All"))
        for i in range(min(2, rows.count())):
            lab = rows.nth(i)
            picked.append(lab.inner_text().strip()[:40]); lab.click()
        d.get_by_role("button", name="Done").click(); p.wait_for_timeout(400)
        filled = {}
        for tl in ("Anns", "Annets", "Visitors", "Rotarians (Other Club)", "District Delegates"):
            d = tile(tl)
            ins = d.locator("input:not([type=checkbox])")
            for i in range(ins.count()):
                ins.nth(i).fill(f"QA_TEST_ {tl[:6]} {i} {XSS if i == 0 and tl == 'Visitors' else ''}".strip())
            filled[tl] = ins.count()
            d.get_by_role("button", name="Add", exact=True).click(); p.wait_for_timeout(300)
            d.get_by_role("button", name="Done").click(); p.wait_for_timeout(400)
        tiles = " ".join(p.locator("main").inner_text().split())[-230:]
        s.mark(); save().dblclick(); p.wait_for_timeout(3000); s.settle(10000)
        posts = wsucc(s, "/attendance", "POST")
        r = att()
        ok = len(r) == 1 and r[0]["MeetingMode"].lower().startswith("hy")
        rec.add(s, "Create a meeting with every field", "functional", "Fill name, description (with script text), date yesterday 10:00, Hybrid, 2 members, one Ann, Annet, Visitor, Rotarian, Delegate; double-click Save",
                "One row saved with the typed values", ok, f"SQL rows: {r}; tiles before save: {tiles}", "High", NAME + f"; members {picked}; text inputs per tile {filled}", route=ADD)
        rec.add(s, "Double click on Save creates one meeting", "validation", "Double-click Save Attendance", "One row", len(r) <= 1, f"{len(posts)} POST, {len(r)} rows", "High", NAME, route=ADD)
        rec.add(s, "Hybrid meeting takes a join link", "functional", "Choose Hybrid on the add form", "A meeting link field appears and is saved", bool(haslink and r and "example.org" in (r[0]["MeetingLink"] or "")),
                f"link field shown: {haslink}; saved MeetingLink: {r[0]['MeetingLink'] if r else '-'}", "Medium", route=ADD)
        if not r:
            raise SystemExit("create failed")
        ID = int(r[0]["id"]); R.created("club_attendance", ID, NAME, f"att.py {run}", "deleted at the end of the run; else Attendance list > Delete")
        body = s.bodies.get(f"POST clubs/{CLUB}/attendance")
        c = sqlrows(f"select (select count(*) from club_attendance_members where fk_attendance_id={ID}) m, (select count(*) from club_attendance_anns where fk_attendance_id={ID}) an, (select count(*) from club_attendance_annets where fk_attendance_id={ID}) at, (select count(*) from club_attendance_visitors where fk_attendance_id={ID}) v, (select count(*) from club_attendance_rotarians where fk_attendance_id={ID}) r, (select count(*) from club_attendance_delegates where fk_attendance_id={ID}) dl")[0]
        rec.add(s, "Attendees of every category are saved", "functional", "SQL count per attendee table for the new meeting", "2 members and 1 each of Ann, Annet, Visitor, Rotarian, Delegate",
                c == {"m": "2", "an": "1", "at": "1", "v": "1", "r": "1", "dl": "1"}, f"saved counts {c}", "High", route=ADD)

        def find():
            s.go("/club-admin-dashboard/attendance"); p.get_by_placeholder(re.compile("Search")).first.fill(NAME); p.keyboard.press("Enter"); p.wait_for_timeout(1500); s.settle(6000)
            return p.locator("main tr").filter(has_text=NAME)

        def listing():
            rows = find(); n = rows.count()
            rowtxt = " ".join(rows.first.inner_text().split()) if n else ""
            rec.add(s, "Meeting shows once in the list, search finds it", "functional", "Attendance list, search the name", "One row, 2 members counted", n == 1 and "2/" in rowtxt, f"{n} rows: {rowtxt}", "High", route="/club-admin-dashboard/attendance")
            fn, txt = download(s, lambda: p.get_by_role("button", name="Export CSV").click())
            rec.add(s, "Export CSV has the meeting", "functional", "Attendance list > Export CSV", "File downloads and holds the new meeting", bool(fn) and NAME in txt,
                    f"{fn}: {len(txt.splitlines()) if fn else txt} lines; has row: {NAME in (txt or '')}", "Medium", route="/club-admin-dashboard/attendance")
            s.go(f"/clubs/{CLUB}/attendance/{ID}"); p.wait_for_timeout(1000); bt = s.text()
            rec.add(s, "View page shows what was typed, script text inert", "functional", f"Open /clubs/{CLUB}/attendance/{ID}", "Name, description as plain text; no script dialog",
                    NAME in bt and "onerror" in bt and not s.dialogs, f"name shown {NAME in bt}; script text shown as text {'onerror' in bt}; dialogs {s.dialogs}", "High", route="/clubs/[id]/attendance/[attendanceId]")
        tryit(rec, s, "List / export / view", listing)

        def edit():
            row = find().first
            row.get_by_role("button", name="Edit attendance").or_(row.get_by_role("link", name="Edit attendance")).first.click()
            p.wait_for_url(lambda u: "/edit" in u, timeout=20000); s.settle(); p.wait_for_timeout(1500)
            kept = p.get_by_placeholder("Event name").input_value()
            p.get_by_placeholder("Event name").fill(NAME + " edited"); p.get_by_placeholder(re.compile("Describe the event")).fill("QA_TEST_ edited body")
            p.locator('input[type="datetime-local"]').fill(day(-2) + "T18:30"); p.locator("label").filter(has_text=re.compile(r"^\s*In person\s*$")).click()
            d = tile("Members"); cb = d.locator("label").filter(has_text=picked[1]).locator("input[type=checkbox]"); was = cb.is_checked(); d.locator("label").filter(has_text=picked[1]).click(); d.get_by_role("button", name="Done").click()
            s.mark(); p.get_by_role("button", name=re.compile("Save|Update")).last.click(); p.wait_for_timeout(3000); s.settle(10000)
            r = att(); m = sqlrows(f"select count(*) m from club_attendance_members where fk_attendance_id={ID}")[0]["m"]
            ok = bool(r) and r[0]["EventName"].endswith("edited") and utc(day(-2) + " 18:30") in r[0]["EventDateTime"] and r[0]["MeetingMode"].lower().startswith("in") and m == "1"
            rec.add(s, "Edit every field", "functional", "List > Edit attendance; change name, description, date, mode to In person, untick one member; save", "Row updated, 1 member left", ok,
                    f"form opened with name '{kept}', member was ticked {was}; SQL now {r}, members {m}", "High", route="/clubs/[id]/attendance/v2/[attendanceId]/edit")
        tryit(rec, s, "Edit", edit)

        jumps = []

        def saved(tabname):
            """press OK on the 'Saved' message; note whether the screen fell back to the first tab; go back to the tab"""
            m = dlgok(p)
            if p.get_by_role("tab", name=tabname, exact=True).get_attribute("aria-selected") != "true":
                jumps.append(tabname)
            tabc(p, tabname)
            return m

        def closing():
            s.go(f"/clubs/{CLUB}/attendance/standing"); tabc(p, "Meetings"); p.wait_for_timeout(1000)
            row = p.locator("main tr").filter(has_text=NAME).first
            s.mark(); fn, txt = download(s, lambda: row.get_by_role("button", name="Sign-in sheet").click()); p.wait_for_timeout(800)
            rec.add(s, "Sign-in sheet for the meeting", "functional", "Standing > Meetings > Sign-in sheet on the QA meeting", "A file downloads", bool(fn), f"{fn}: {len(txt or '')} bytes, starts {repr((txt or '')[:8])}", "Medium", route=STAND)
            saved("Meetings")
            row = p.locator("main tr").filter(has_text=NAME).first
            s.mark(); row.get_by_role("button", name="Close", exact=True).click(); confirm(p); s.settle(5000); saved("Meetings")
            cl = sqlrows(f"select * from club_attendance_closures where fk_attendance_id={ID}")
            rowt = " ".join(p.locator("main tr").filter(has_text=NAME).first.inner_text().split())
            rec.add(s, "Close a meeting", "functional", "Standing > Meetings > Close", "Closure saved, row shows Closed", len(cl) == 1 and "Closed" in rowt, f"closure rows {len(cl)}; row: {rowt}", "High", route=STAND)
            pb = s.bodies.get(f"PUT clubs/{CLUB}/attendance/{ID}") or body or {}
            st, b = api("PUT", f"{API}/{ID}", ROLE, dict(pb, eventName=NAME + " edited closed", EventName=NAME + " edited closed"))
            r2 = att()
            rec.add(s, "A closed meeting cannot be edited", "validation", "Send the edit call again while the meeting is closed", "Refused; name unchanged", st >= 400 and not r2[0]["EventName"].endswith("closed"),
                    f"HTTP {st} {str(b)[:120]}; name now {r2[0]['EventName']}", "Medium", route=f"PUT {API}/[id]")
            s.mark(); p.locator("main tr").filter(has_text=NAME).first.get_by_role("button", name=re.compile("Reopen")).click(); confirm(p); s.settle(5000); saved("Meetings")
            cl = sqlrows(f"select * from club_attendance_closures where fk_attendance_id={ID}")
            rec.add(s, "Reopen a meeting", "functional", "Standing > Meetings > Reopen", "Closure removed, row shows Open", len(cl) == 0,
                    f"closure rows {len(cl)}; row: {' '.join(p.locator('main tr').filter(has_text=NAME).first.inner_text().split())}", "High", route=STAND)
        tryit(rec, s, "Close / reopen", closing)

        if run == "ca":
            QM = "QA_TEST_ Member One"

            def tab(name):
                s.go(f"/clubs/{CLUB}/attendance/standing"); tabc(p, name); p.wait_for_timeout(1000)
                return p.locator("main select")

            def rowdel(text, tabname):
                tabc(p, tabname)
                row = p.locator("main tr, main li").filter(has_text=text).last
                b = row.get_by_role("button"); names = [x.strip() for x in b.all_inner_texts()] + [x.get_attribute("aria-label") or "" for x in b.all()]
                s.mark(); row.get_by_role("button", name=re.compile("Delete|Remove|End|Cancel", re.I)).first.click(timeout=8000); confirm(p); s.settle(5000); saved(tabname)
                return names

            def makeups():
                sel = tab("Makeups")
                s.mark(); p.get_by_role("button", name="Record makeup").click(); p.wait_for_timeout(1200)
                rec.add(s, "Makeup without a member is refused", "validation", "Standing > Makeups > Record makeup with nothing chosen", "Not saved", not wsucc(s, "makeups"), "refused " + dlgok(p) if not wsucc(s, "makeups") else str(wsucc(s, "makeups")), "High", route=STAND)
                sel.nth(2).select_option(label=QM); p.locator("main input[type=date]").first.fill(day(-1)); sel.nth(3).select_option(label="District event")
                p.get_by_placeholder("Note (optional)").fill(f"QA_TEST_ deep makeup {STAMP} {XSS}")
                s.mark(); p.get_by_role("button", name="Record makeup").dblclick(); p.wait_for_timeout(2500); s.settle(5000); saved("Makeups")
                q = f"select pk_makeup_id id, fk_member_id, makeup_date, makeup_type, status, fk_missed_attendance_id missed from club_attendance_makeups where fk_club_id={CLUB} and note like 'QA_TEST_ deep makeup {STAMP}%'"
                r = sqlrows(q); shown = p.locator("main").get_by_text(re.compile("QA_TEST_ deep makeup " + STAMP)).count()
                rec.add(s, "Record a makeup (double click saves one)", "functional", f"Makeups: member {QM}, date yesterday, District event, note with script text; double-click Record makeup", "One row saved and listed, script text inert",
                        len(r) == 1 and r[0]["fk_member_id"] == "2219" and shown >= 1 and not s.dialogs, f"SQL {r}; shown in list {shown}; dialogs {s.dialogs}", "High", route=STAND)
                for x in r:
                    R.created("club_attendance_makeups", x["id"], "QA_TEST_ deep makeup", "att.py", "deleted in the same run")
                mb = s.bodies.get(f"POST clubs/{CLUB}/attendance/makeups") or {}
                st, b = api("POST", f"{API}/makeups", ROLE, dict(mb, makeupDate=day(400), note="QA_TEST_ deep makeup future " + LONG * 2))
                rec.add(s, "Makeup 400 days ahead with a 640 character note is refused", "validation", "Same save call with a date 400 days ahead and an over-long note", "Refused (400)", st >= 400, f"HTTP {st} {str(b)[:160]}; body keys {list(mb)}", "Medium", route=f"POST {API}/makeups")
                names = rowdel("QA_TEST_ deep makeup " + STAMP, "Makeups") if r else []
                r2 = sqlrows(q)
                rec.add(s, "Remove a makeup", "functional", "Makeups list > remove on the QA row", "Row gone in SQL and on screen", len(r2) == 0, f"row buttons {names}; SQL rows left {len(r2)}", "High", route=STAND)
            tryit(rec, s, "Makeups", makeups)

            def leaves():
                sel = tab("Leave of absence"); dts = p.locator("main input[type=date]")
                sel.nth(2).select_option(label=QM); dts.nth(0).fill(day(5)); dts.nth(1).fill(day(1)); p.get_by_placeholder("Reason (optional)").fill("QA_TEST_ deep leave bad")
                s.mark(); p.get_by_role("button", name="Save leave").click(); p.wait_for_timeout(1500)
                w = wsucc(s, "leaves"); dlgok(p)
                rec.add(s, "Leave ending before it starts is refused", "validation", "Leave of absence: from today+5, to today+1, save", "Not saved", not w, "refused" if not w else f"SAVED {w}", "Medium", route=STAND)
                if w:
                    sel = tab("Leave of absence"); dts = p.locator("main input[type=date]"); sel.nth(2).select_option(label=QM)
                dts.nth(0).fill(day(1)); dts.nth(1).fill(day(8)); p.get_by_placeholder("Reason (optional)").fill(f"QA_TEST_ deep leave {STAMP} {XSS}")
                s.mark(); p.get_by_role("button", name="Save leave").dblclick(); p.wait_for_timeout(2500); s.settle(5000); saved("Leave of absence")
                q = f"select pk_leave_id id, fk_member_id, from_date, to_date, left(reason,30) reason from club_member_leaves where fk_club_id={CLUB} and reason like 'QA_TEST_ deep leave%'"
                r = sqlrows(q); good = [x for x in r if day(1) in x["from_date"] and day(8) in x["to_date"]]
                rec.add(s, "Grant leave of absence (double click saves one)", "functional", f"Leave: member {QM}, tomorrow to +8 days, reason; double-click Save leave", "One row with the typed dates", len(good) == 1 and not s.dialogs, f"SQL {r}; dialogs {s.dialogs}", "High", route=STAND)
                names = []
                for _ in r:
                    names = rowdel(QM, "Leave of absence")
                r2 = sqlrows(q)
                rec.add(s, "Remove a leave of absence", "functional", "Leave list > remove on the QA row", "Row gone", len(r2) == 0, f"row buttons {names}; rows left {len(r2)}", "High", route=STAND)
            tryit(rec, s, "Leave of absence", leaves)

            def exempt():
                sel = tab("Exemptions")
                s.mark(); p.get_by_role("button", name="Save exemption").click(); p.wait_for_timeout(1200)
                rec.add(s, "Exemption without a member is refused", "validation", "Exemptions > Save exemption with nothing chosen", "Not saved", not wsucc(s, "exemptions"), "refused " + dlgok(p) if not wsucc(s, "exemptions") else str(wsucc(s, "exemptions")), "High", route=STAND)
                sel.nth(2).select_option(label=QM); p.get_by_placeholder(re.compile("Reason, for example")).fill(f"QA_TEST_ deep exempt {STAMP}"); p.locator("main input[type=date]").first.fill(day(30))
                s.mark(); p.get_by_role("button", name="Save exemption").click(); p.wait_for_timeout(2500); s.settle(5000); saved("Exemptions")
                q = f"select pk_exemption_id id, fk_member_id, reason, end_date from club_member_attendance_exemptions where fk_club_id={CLUB} and reason like 'QA_TEST_ deep exempt%'"
                r = sqlrows(q)
                rec.add(s, "Exempt a member", "functional", f"Exemptions: member {QM}, reason, end date +30 days; save", "Row saved with reason and end date", len(r) == 1 and day(30) in r[0]["end_date"], f"SQL {r}", "High", route=STAND)
                tabc(p, "Standing"); p.wait_for_timeout(1500)
                srow = " ".join(p.locator("main tr").filter(has_text=QM).first.inner_text().split())
                rec.add(s, "Exempt member is marked on the standing table", "functional", "Standing tab after the exemption", "The member's row shows exempt / not counted", bool(re.search("xempt|Not counted", srow)), srow, "Medium", route=STAND)
                names = rowdel(QM, "Exemptions") if r else []
                r2 = sqlrows(q)
                rec.add(s, "Remove an exemption", "functional", "Exemptions list > remove on the QA row", "Row gone", len(r2) == 0, f"row buttons {names}; rows left {len(r2)}", "High", route=STAND)
            tryit(rec, s, "Exemptions", exempt)

            def settings():
                qd = f"select makeup_window_days d from club_attendance_settings where fk_club_id={CLUB}"
                qr = f"select member_type, count_rule from club_attendance_member_type_rules where fk_club_id={CLUB}"
                before = sqlrows(qd); rules0 = sqlrows(qr)
                tab("Settings"); num = p.locator("main input[type=number]").first; old = num.input_value()
                num.fill("21"); s.mark(); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(2000); saved("Settings")
                now = sqlrows(qd)
                rec.add(s, "Change the makeup window", "functional", f"Settings: makeup window {old} -> 21, Save", "21 saved", bool(now) and now[0]["d"] == "21", f"before {before} (field {old}); after {now}", "High", route=STAND)
                res = {}
                for bad in ("-5", "99999"):
                    num.fill(bad); s.mark(); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(1500)
                    saved("Settings"); res[bad] = (sqlrows(qd) or [{"d": "none"}])[0]["d"]
                rec.add(s, "Makeup window refuses negative and huge numbers", "validation", "Settings: makeup window -5, then 99999; Save each", "Refused, 21 kept", all(v == "21" for v in res.values()), f"value in SQL after each: {res}", "Medium", route=STAND)
                num.fill(old or "14"); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(1500); saved("Settings")
                sel = p.locator("main select"); hon = sel.nth(sel.count() - 1); oldv = hon.input_value()
                s.mark(); hon.select_option(label="Own figure only, not in the club total"); p.wait_for_timeout(2000); saved("Settings")
                sv = p.get_by_role("button", name="Save", exact=True)
                if not wsucc(s, "member-type-rules") and sv.count() > 1:
                    sv.last.click(); p.wait_for_timeout(1500)
                rules = sqlrows(qr)
                rec.add(s, "Attendance rule per member type", "functional", "Settings > Member types: Honorary -> 'Own figure only, not in the club total'", "Rule saved for the club",
                        any("onor" in x["member_type"] for x in rules) and rules != rules0, f"before {rules0}; after {rules}; calls {wsucc(s, 'member-type-rules')}", "High", route=STAND)
                sel = p.locator("main select"); hon = sel.nth(sel.count() - 1); hon.select_option(value=oldv); p.wait_for_timeout(1500); saved("Settings")
                if sv.count() > 1:
                    sv.last.click(); p.wait_for_timeout(1500)
                back = sqlrows(qd); rb = sqlrows(qr)
                rec.add(s, "Settings put back", "functional", "Restore the makeup window and the Honorary rule", f"window {old}, rules as before", bool(back) and back[0]["d"] == (old or "14"), f"window now {back}; rules now {rb} (before {rules0})", "Medium", route=STAND)
            tryit(rec, s, "Settings", settings)

            def reports():
                sel = tab("Standing"); s.mark(); sel.nth(1).select_option(label="December"); p.wait_for_timeout(1500)
                g = [a for a in s.api if "standing" in a]
                t1 = " ".join(p.locator("main table").first.inner_text().split())[:300]
                rec.add(s, "Standing report filters by month", "functional", "Standing: Month = December", "Report reloads for the month and counts the QA meeting", bool(g), f"calls {g[-2:]}; table: {t1}", "Medium", route=STAND)
                tabc(p, "Rule of 85"); p.wait_for_timeout(800)
                fn, txt = download(s, lambda: p.get_by_role("button", name="CSV", exact=True).click())
                rec.add(s, "Rule of 85 CSV", "functional", "Standing > Rule of 85 > CSV", "A CSV downloads (header row at least)", bool(fn) and len(txt) > 10, f"{fn}: {txt[:150]}", "Medium", route=STAND)
            tryit(rec, s, "Reports", reports)
            rec.add(s, "The screen stays on the tab after a save", "functional", "Save on Makeups / Leave of absence / Exemptions / Meetings / Settings", "The same tab stays open", not jumps, f"fell back to the first tab (Standing) after a save on: {sorted(set(jumps))}" if jumps else "stayed", "Low", route=STAND)

            b0 = dict(body or {}, eventName="QA_TEST_ deep attendance authz " + STAMP, EventName="QA_TEST_ deep attendance authz " + STAMP)
            for r_ in ("QA_CA2", "QA_AG2", "QA_MEM1"):
                st, b = api("POST", API, r_, b0)
                rec.add(None, f"Add a meeting in another club refused for {r_}", "authz", f"POST {API} with the token of {r_}", "401/403", st in (401, 403, 404), f"HTTP {st} {str(b)[:120]}", "Critical", route=f"POST {API}", role=r_)
                rr = "QA_MEM2" if r_ == "QA_MEM1" else r_   # a member may read the meetings of his own club
                st, b = api("GET", API, rr)
                rec.add(None, f"Read another club's meetings refused for {rr}", "authz", f"GET {API} with the token of {rr}", "401/403", st in (401, 403, 404), f"HTTP {st} {str(b)[:100]}", "Critical", route=f"GET {API}", role=r_)
                st, b = api("PUT", f"{API}/settings", r_, {"makeupWindowDays": 3})
                st2, b2 = api("DELETE", f"{API}/{ID}", r_)
                rec.add(None, f"Settings and delete refused for {r_}", "authz", f"PUT {API}/settings and DELETE {API}/{ID} with the token of {r_}", "401/403 both", st in (401, 403, 404) and st2 in (401, 403, 404), f"settings HTTP {st}; delete HTTP {st2}", "Critical", route=API, role=r_)

            def phone():
                s.mobile(); res = {}
                for path in ("/club-admin-dashboard/attendance", ADD, f"/clubs/{CLUB}/attendance/standing"):
                    s.go(path); p.wait_for_timeout(800); res[path] = s.overflow()
                rec.add(s, "Phone width 390", "responsive", "Open list, add form and standing at 390 wide", "No sideways overflow", all(v <= 4 for v in res.values()), f"px wider than screen: {res}", "Low", route="/club-admin-dashboard/attendance")
                s.mobile(False)
            tryit(rec, s, "Phone", phone)

        def delete():
            row = find().first
            s.mark(); row.get_by_role("button", name="Delete attendance").click(); confirm(p); s.settle(6000); p.wait_for_timeout(1000)
            r = att(); n = p.locator("main tr").filter(has_text=NAME).count()
            rec.add(s, "Delete the meeting", "functional", "List > Delete attendance on the QA row, confirm", "Gone from the list, soft-deleted in SQL", n == 0 and bool(r) and r[0]["isdeleted"] == "1", f"rows on screen {n}; SQL {r}", "High", route="/club-admin-dashboard/attendance")
        tryit(rec, s, "Delete", delete)
    finally:
        # safety net: nothing of this run may stay
        for x in sqlrows(f"select pk_attendance_id id from club_attendance where fk_club_id={CLUB} and EventName like 'QA_TEST_ deep attendance%' and isdeleted=0"):
            print("cleanup meeting", x, api("DELETE", f"{API}/{x['id']}", ROLE)[0])
        if run == "ca":
            for x in sqlrows(f"select pk_makeup_id id from club_attendance_makeups where fk_club_id={CLUB} and note like 'QA_TEST_ deep%'"):
                print("cleanup makeup", x, api("DELETE", f"{API}/makeups/{x['id']}", ROLE)[0])
            for x in sqlrows(f"select pk_leave_id id from club_member_leaves where fk_club_id={CLUB} and reason like 'QA_TEST_ deep%'"):
                print("cleanup leave", x, api("DELETE", f"{API}/leaves/{x['id']}", ROLE)[0])
            for x in sqlrows(f"select pk_exemption_id id from club_member_attendance_exemptions where fk_club_id={CLUB} and reason like 'QA_TEST_ deep%'"):
                print("cleanup exemption", x, api("DELETE", f"{API}/exemptions/{x['id']}", ROLE)[0])
        s.close()
