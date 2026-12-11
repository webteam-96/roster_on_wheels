"""Speakers, meeting duties and participation points: deep cycle on ROW Test Club (club admin). usage: python spk.py [spk] [dut] [pts]"""
import struct, zlib
from common import *
CLUB, ROLE = 31753, "club_admin"
PAGE = "/club-admin-dashboard/speakers"
which = sys.argv[1:] or ["spk", "dut", "pts"]
day = lambda off, fmt="%Y-%m-%d": time.strftime(fmt, time.localtime(time.time() + off * 86400))
QM, QMID = "QA_TEST_ Member One", "2219"


def png(path):
    """a real 64x64 PNG, written once"""
    if not path.exists():
        raw = b"".join(b"\x00" + bytes([200, 60, 40]) * 64 for _ in range(64))
        chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
        path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 64, 64, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
    return str(path)


IMG = png(STATE / "QA_TEST_img.png")
PDF = str(STATE / "QA_TEST_doc.pdf")
now = time.localtime(); NY, NM = (now.tm_year + 1, 1) if now.tm_mon == 12 else (now.tm_year, now.tm_mon + 1)
NEXT15 = f"{NY}-{NM:02d}-15"


def pickdate(p, scope, dayno=15):
    """calendar popup: next month, the given day, Apply"""
    b = scope.get_by_role("button", name=re.compile(r"Select date|\d{4}")).first
    b.scroll_into_view_if_needed(); p.wait_for_timeout(400)
    d = p.locator("[role=dialog]").filter(has_text="Apply").last
    for _ in range(3):   # the popover closes again when the page scrolls under it
        b.click(); p.wait_for_timeout(800)
        if d.count():
            break
    d.locator("button").nth(1).click(); p.wait_for_timeout(400)   # the two header arrows have no accessible name
    d.get_by_role("button", name=re.compile(rf"{dayno} \w+ {NY}")).first.click()
    d.get_by_role("button", name="Apply").click(); p.wait_for_timeout(300)


def rowinfo(row):
    b = row.get_by_role("button")
    return [x.strip() for x in b.all_inner_texts() if x.strip()] + [x.get_attribute("aria-label") or "" for x in b.all()]


with sync_playwright() as pw:
    s = S(pw, ROLE); p = s.page; hook_bodies(s)
    form = lambda btn: p.locator("form").filter(has=p.get_by_role("button", name=btn))
    try:
        if "spk" in which:
            rec = Rec("SPK", "speakers", ROLE)
            NAME = f"QA_TEST_ deep speaker {STAMP}"
            API = f"/api/clubs/{CLUB}/speakers"
            q = f"select pk_speaker_id id, meeting_date, name, left(topic,50) topic, left(bio,30) bio, photo_path, email, phone, show_on_website web from club_speakers where fk_club_id={CLUB} and name like 'QA_TEST_ deep speaker {STAMP}%'"

            def create():
                s.go(PAGE); f = form("Add speaker")
                rec.add(s, "Open Speakers and duties", "functional", "Open /club-admin-dashboard/speakers (by address; say in the report whether it is on the menu)", "Schedule, add-speaker form and duty form show", f.count() == 1, f"forms found {f.count()}; menu has Speakers: {p.locator('nav, aside').get_by_text(re.compile('Speakers')).count()}", route=PAGE)
                s.mark(); f.get_by_role("button", name="Add speaker").click(); p.wait_for_timeout(1200)
                rec.add(s, "Empty speaker form is refused", "validation", "Click Add speaker with nothing filled", "Not saved", not wsucc(s, "speakers"), "refused " + dlgok(p) if not wsucc(s, "speakers") else str(wsucc(s, "speakers")), "High", route=PAGE)
                s.go(PAGE); f = form("Add speaker"); pickdate(p, f)
                nm = f.locator('input[maxlength="150"]'); nm.fill("N" * 400); n = len(nm.input_value())
                rec.add(s, "Speaker name length limit", "validation", "Paste 400 characters in Name", "Stops at 150", n <= 150, f"field holds {n}", "Low", route=PAGE)
                nm.fill(NAME); f.locator('input[maxlength="250"]').fill(f"QA_TEST_ topic {XSS}"); f.locator("textarea").fill("QA_TEST_ bio Ünï 日本 ' \" &")
                f.locator("input[type=email]").fill("not-an-email"); f.locator("input[type=tel]").fill("+91 98200 00000")
                s.mark(); f.get_by_role("button", name="Add speaker").click(); p.wait_for_timeout(1500)
                w = wsucc(s, "speakers", "POST"); msg = dlgok(p)
                rec.add(s, "Wrong email format is refused", "validation", "Email = not-an-email, Add speaker", "Not saved", not w, f"refused {msg}" if not w else f"SAVED {w}", "Medium", route=PAGE)
                if w:
                    for x in sqlrows(q):
                        api("DELETE", f"{API}/{x['id']}", ROLE)
                    s.go(PAGE); f = form("Add speaker"); pickdate(p, f); f.locator('input[maxlength="150"]').fill(NAME); f.locator('input[maxlength="250"]').fill(f"QA_TEST_ topic {XSS}"); f.locator("textarea").fill("QA_TEST_ bio Ünï 日本 ' \" &"); f.locator("input[type=tel]").fill("+91 98200 00000")
                f.locator("input[type=email]").fill("qa-speaker@example.org")
                f.locator("input[type=file]").set_input_files(PDF); p.wait_for_timeout(800); pdfmsg = dlgok(p) or " ".join(f.inner_text().split())[-160:]
                f.locator("input[type=file]").set_input_files(IMG); p.wait_for_timeout(500)
                web = f.get_by_label("Show on the club website"); webdefault = web.is_checked()
                if not webdefault:
                    f.locator("label").filter(has_text="Show on the club website").click()
                s.mark(); f.get_by_role("button", name="Add speaker").dblclick(); p.wait_for_timeout(3500); s.settle(8000); savemsg = dlgok(p)
                r = sqlrows(q)
                ok = len(r) == 1 and NEXT15 in r[0]["meeting_date"] and r[0]["email"] == "qa-speaker@example.org" and r[0]["web"] == "1" and r[0]["photo_path"] not in ("NULL", "")
                rec.add(s, "Add a speaker with every field and a photo", "functional", f"Date 15th of next month, name, topic (script text), bio, email, phone, PNG photo, show on website; double-click Add speaker", "One row with the typed values and a photo path", ok,
                        f"SQL {r}; calls {wsucc(s, 'speakers')}; photo note after choosing a PDF first: {pdfmsg[:120]}", "High", NAME, route=PAGE)
                rec.add(s, "Double click saves one speaker", "validation", "Double-click Add speaker", "One row", len(r) <= 1, f"{len(r)} rows", "High", route=PAGE)
                for x in r:
                    R.created("club_speakers", x["id"], NAME, "spk.py", "deleted in the same run; else Speakers > delete")
                return r
            r = []
            try:
                r = create()
            except Exception as e:
                rec.add(s, "Add speaker (script could not drive the screen)", "functional", "see spk.py", "screen can be driven", False, "ERROR " + str(e)[:400].replace("\n", " "), "Medium", route=PAGE)
            if r:
                ID = r[0]["id"]

                def shown():
                    s.go(PAGE); row = p.locator("main li, main tr, main article").filter(has_text=NAME).last
                    t = " ".join(row.inner_text().split())[:300] if row.count() else ""
                    rec.add(s, "Speaker shows in the schedule, script text inert", "functional", "Reload the page, find the speaker in Speaker schedule", "Listed with topic as text, no script dialog", bool(t) and not s.dialogs, f"row: {t}; dialogs {s.dialogs}", "High", route=PAGE)
                    st, b = api("GET", f"/api/public/club/{CLUB}/speakers", "anon")
                    rec.add(s, "Website feed carries a speaker marked for the website", "functional", f"GET /api/public/club/{CLUB}/speakers without a login", "The QA speaker is in the feed; no email or phone in it", st == 200 and NAME in str(b) and "qa-speaker@example.org" not in str(b), f"HTTP {st}; has speaker {NAME in str(b)}; leaks email {'qa-speaker@example.org' in str(b)}", "High", route="/api/public/club/[id]/speakers")
                    st, b = api("POST", f"{API}/{ID}/photo", ROLE)
                    bad, b2 = api("POST", API, ROLE, dict(s.bodies.get(f"POST clubs/{CLUB}/speakers") or {}, name="QA_TEST_ deep speaker long " + LONG, email="x@y"))
                    rec.add(s, "320 character name is refused by the server", "validation", "Same save call with a 340 character name", "400", bad >= 400, f"HTTP {bad} {str(b2)[:140]}", "Medium", route=f"POST {API}")
                tryit(rec, s, "Schedule / website feed", shown, PAGE)

                def edit():
                    s.go(PAGE); row = p.locator("main li, main tr, main article").filter(has_text=NAME).last
                    info = rowinfo(row)
                    try:
                        row.get_by_role("button", name=re.compile("Edit", re.I)).first.click(timeout=6000)
                    except Exception:
                        raise RuntimeError(f"no Edit on the speaker row; row buttons: {info}")
                    p.wait_for_timeout(1000)
                    scope = p.locator("[role=dialog]").last if p.locator("[role=dialog]").count() else p.locator("form").filter(has=p.locator('input[maxlength="150"]')).first
                    scope.locator('input[maxlength="150"]').fill(NAME + " edited"); scope.locator('input[maxlength="250"]').fill("QA_TEST_ topic edited"); scope.locator("textarea").fill("QA_TEST_ bio edited")
                    scope.locator("input[type=email]").fill("qa-speaker2@example.org"); scope.locator("input[type=tel]").fill("+44 20 7946 0000")
                    if scope.get_by_label("Show on the club website").is_checked():
                        scope.locator("label").filter(has_text="Show on the club website").click()
                    s.mark(); scope.get_by_role("button", name=re.compile("Save|Update")).first.click(); p.wait_for_timeout(2500); s.settle(6000); dlgok(p)
                    r2 = sqlrows(q)
                    ok = bool(r2) and r2[0]["name"].endswith("edited") and r2[0]["email"] == "qa-speaker2@example.org" and r2[0]["web"] == "0" and "edited" in r2[0]["topic"] and "7946" in r2[0]["phone"]
                    rec.add(s, "Edit every field of a speaker", "functional", "Schedule > Edit; change name, topic, bio, email, phone, untick website; save", "Row updated; photo kept", ok and r2[0]["photo_path"] == r[0]["photo_path"], f"row buttons {info}; SQL {r2}", "High", route=PAGE)
                tryit(rec, s, "Edit speaker", edit, PAGE)
                body = s.bodies.get(f"POST clubs/{CLUB}/speakers") or {"name": "QA_TEST_ deep speaker authz", "meetingDate": NEXT15}
                refused(rec, "Add a speaker in another club", "POST", API, dict(body, name="QA_TEST_ deep speaker authz " + STAMP), ("QA_CA2", "QA_AG2", "QA_MEM1"), route=f"POST {API}")
                refused(rec, "Delete another club's speaker", "DELETE", f"{API}/{ID}", None, ("QA_CA2", "QA_MEM1"), route=f"DELETE {API}/[id]")

                def delete():
                    s.go(PAGE); row = p.locator("main li, main tr, main article").filter(has_text=NAME).last
                    info = rowinfo(row); s.mark()
                    row.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(timeout=6000); confirm(p); s.settle(5000); dlgok(p)
                    r3 = sqlrows(q); left = p.locator("main").get_by_text(NAME).count()
                    rec.add(s, "Delete the speaker", "functional", "Schedule > delete on the QA speaker, confirm", "Gone on screen and in SQL", not r3 and left == 0, f"row buttons {info}; SQL rows {len(r3)}; on screen {left}", "High", route=PAGE)
                tryit(rec, s, "Delete speaker", delete, PAGE)

                def phone():
                    s.mobile(); s.go(PAGE); p.wait_for_timeout(800)
                    rec.add(s, "Phone width 390", "responsive", "Open Speakers and duties at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px wider than the screen", "Low", route=PAGE); s.mobile(False)
                tryit(rec, s, "Phone", phone, PAGE)

        if "dut" in which:
            rec = Rec("DUT", "speakers", ROLE)
            DUTY = f"QA_TEST_ deep duty {STAMP}"
            API = f"/api/clubs/{CLUB}/meeting-duties"
            q = f"select pk_duty_id id, meeting_date, duty, fk_member_id m, left(note,40) note, reminder_sent_at sent from meeting_duties where fk_club_id={CLUB} and duty like 'QA_TEST_ deep duty {STAMP}%'"

            def duties():
                s.go(PAGE); f = form("Assign duty")
                s.mark(); f.get_by_role("button", name="Assign duty").click(); p.wait_for_timeout(1200)
                rec.add(s, "Empty duty form is refused", "validation", "Click Assign duty with nothing filled", "Not saved", not wsucc(s, "meeting-duties"), "refused " + dlgok(p) if not wsucc(s, "meeting-duties") else str(wsucc(s, "meeting-duties")), "High", route=PAGE)
                s.go(PAGE); f = form("Assign duty"); pickdate(p, f)
                sugg = f.locator("input[type=text]").first; sugg.click(); p.wait_for_timeout(500)
                opts = p.locator("[role=option]").all_inner_texts()[:12]
                sugg.fill(DUTY + " " + XSS); p.keyboard.press("Escape")
                f.locator("select").first.select_option(label=QM)
                note = f.locator("input[type=text], textarea").last; note.fill("QA_TEST_ note for the duty")
                s.mark(); f.get_by_role("button", name="Assign duty").dblclick(); p.wait_for_timeout(3000); s.settle(6000); dlgok(p)
                r = sqlrows(q)
                rec.add(s, "Assign a duty with every field", "functional", f"Date 15th of next month, duty typed (with script text), member {QM}, note; double-click Assign duty", "One row for the member; no reminder sent yet", len(r) == 1 and r[0]["m"] == QMID and NEXT15 in r[0]["meeting_date"] and r[0]["sent"] == "NULL" and not s.dialogs,
                        f"suggestions offered {opts}; SQL {r}; dialogs {s.dialogs}", "High", DUTY, route=PAGE)
                for x in r:
                    R.created("meeting_duties", x["id"], DUTY, "spk.py", "deleted in the same run")
                if not r:
                    return
                s.go(PAGE); row = p.locator("main li, main tr, main article").filter(has_text=DUTY).last
                t = " ".join(row.inner_text().split())[:250] if row.count() else ""
                rec.add(s, "Duty shows in the roster with the member", "functional", "Reload; find the duty under Meeting duties", "Listed with member name and date", QM in t, f"row: {t}", "High", route=PAGE)
                st, b = api("GET", "/api/mobile/meeting-duties", "QA_MEM1")
                rec.add(s, "The member sees the duty in the app", "functional", "GET /api/mobile/meeting-duties as QA_TEST_ Member One", "The duty is in the member's list", st == 200 and DUTY in str(b), f"HTTP {st}; has duty {DUTY in str(b)}; {str(b)[:160]}", "High", route="/api/mobile/meeting-duties", role="QA_MEM1")
                body = s.bodies.get(f"POST clubs/{CLUB}/meeting-duties") or {}
                st, b = api("POST", API, ROLE, dict(body, duty="QA_TEST_ deep duty past " + STAMP, meetingDate=day(-400)))
                st2, b2 = api("POST", API, ROLE, dict(body, duty="QA_TEST_ deep duty other " + STAMP, memberId=1))
                rec.add(s, "Duty 400 days in the past, and duty for a member of another club, are refused", "validation", "Same save call with meetingDate 400 days ago; then with memberId 1 (not in this club)", "400 for both", st >= 400 and st2 >= 400, f"past date HTTP {st} {str(b)[:100]}; outside member HTTP {st2} {str(b2)[:100]}; body keys {list(body)}", "Medium", route=f"POST {API}")
                refused(rec, "Assign a duty in another club", "POST", API, dict(body, duty="QA_TEST_ deep duty authz " + STAMP), ("QA_CA2", "QA_AG2", "QA_MEM1"), route=f"POST {API}")
                refused(rec, "Delete another club's duty", "DELETE", f"{API}/{r[0]['id']}", None, ("QA_CA2", "QA_MEM1"), route=f"DELETE {API}/[id]")
                s.go(PAGE); row = p.locator("main li, main tr, main article").filter(has_text=DUTY).last
                info = rowinfo(row); s.mark(); row.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(timeout=6000); confirm(p); s.settle(5000); dlgok(p)
                r3 = sqlrows(q)
                rec.add(s, "Remove the duty", "functional", "Meeting duties > remove on the QA duty", "Gone in SQL and on screen", not r3, f"row buttons {info}; SQL rows left {len(r3)}", "High", route=PAGE)
                rec.add(s, "Edit a duty", "functional", "Look for an edit action on a duty row", "A duty can be changed (member / date) without deleting it", any("dit" in x for x in info), f"row buttons: {info}", "Low", route=PAGE)
            tryit(rec, s, "Meeting duties", duties, PAGE)

        if "pts" in which:
            rec = Rec("PTS", "participation-points", ROLE)
            PP = "/club-admin-dashboard/participation-points"
            API = f"/api/clubs/{CLUB}/participation-points"
            REASON = f"QA_TEST_ deep points {STAMP}"
            q = f"select pk_award_id id, fk_member_id m, points, left(reason,60) reason, award_date from participation_point_awards where fk_club_id={CLUB} and reason like 'QA_TEST_ deep points {STAMP}%'"
            qr = f"select meeting_points a, duty_points b, volunteer_points c, service_hour_points d from participation_point_rules where fk_club_id={CLUB}"
            board = lambda who: " ".join(p.locator("main tr").filter(has_text=who).first.inner_text().split())

            def awards():
                s.go(PP); p.wait_for_timeout(800); before = board(QM)
                rec.add(s, "Leaderboard lists every member with a rank", "functional", "Open Participation Points", "Rank, member, meetings, duties, volunteering, service hours, awards, points", "Rank" in s.text() and bool(before), f"row of {QM}: {before}", route=PP)
                tabc(p, "Awards"); p.wait_for_timeout(800)
                addb = p.get_by_role("button", name="Add award")
                def press():
                    if addb.is_disabled():
                        return "refused (button disabled)"
                    s.mark(); addb.click(); p.wait_for_timeout(1500)
                    return ("SAVED" if wsucc(s, "awards") else "refused") + " " + dlgok(p)[:70]
                e = press()
                rec.add(s, "Empty award is refused", "validation", "Awards > Add award with nothing filled", "Not saved", e.startswith("refused"), e, "High", route=PP)
                res = {}
                for bad in ("0", "-5", "99999999"):
                    p.locator("#pa-member").select_option(label=QM); p.locator("#pa-points").fill(bad); p.locator("#pa-reason").fill(f"{REASON} bad {bad}"); p.locator("#pa-date").fill(day(0))
                    res[bad] = press()
                rec.add(s, "Award of 0, -5 and 99999999 points", "validation", "Awards: points 0, then -5, then 99999999", "0 and the huge value refused; -5 is saved as a deduction", res["0"].startswith("refused") and res["99999999"].startswith("refused"), str(res), "Medium", route=PP)
                p.locator("#pa-member").select_option(label=QM); p.locator("#pa-points").fill("7"); p.locator("#pa-reason").fill(f"{REASON} {XSS}"); p.locator("#pa-date").fill(day(-1))
                s.mark(); p.get_by_role("button", name="Add award").dblclick(); p.wait_for_timeout(2500); s.settle(5000)
                r = sqlrows(q); mine = [x for x in r if x["points"] == "7"]
                for x in r:
                    R.created("participation_point_awards", x["id"], REASON, "spk.py", "deleted in the same run")
                rec.add(s, "Add a manual award (double click saves one)", "functional", f"Awards: {QM}, 7 points, reason with script text, yesterday; double-click Add award", "One 7 point row for the member", len(mine) == 1 and mine[0]["m"] == QMID and not s.dialogs, f"SQL {r}; dialogs {s.dialogs}", "High", REASON, route=PP)
                lst = " ".join(p.locator("main").inner_text().split())[-300:]
                tabc(p, "Leaderboard"); p.wait_for_timeout(1500); after = board(QM)
                rec.add(s, "Award counts on the leaderboard", "functional", "Leaderboard after the award", "Awards column and total show 2 for the member (+7 and the -5 deduction saved just before)", after.endswith(" 2 2"), f"before: {before} | after: {after}", "High", route=PP)
                tabc(p, "Awards"); p.wait_for_timeout(800)
                for x in r:
                    row = p.locator("main tr, main li").filter(has_text=REASON).first; info = rowinfo(row)
                    s.mark(); row.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(timeout=6000); confirm(p); s.settle(4000)
                r3 = sqlrows(q)
                tabc(p, "Leaderboard"); p.wait_for_timeout(1500); end = board(QM)
                rec.add(s, "Remove an award", "functional", "Awards > remove on each QA award", "Rows gone; leaderboard back to the earlier total", not r3 and end == before, f"SQL rows left {len(r3)}; leaderboard row now: {end}", "High", route=PP)
                body = s.bodies.get(f"POST clubs/{CLUB}/participation-points/awards") or {}
                st, b = api("POST", f"{API}/awards", ROLE, dict(body, memberId=1, reason=REASON + " outside"))
                rec.add(s, "Award to a member of another club is refused", "validation", "Same save call with memberId 1", "400", st >= 400, f"HTTP {st} {str(b)[:120]}; body keys {list(body)}", "High", route=f"POST {API}/awards")
                refused(rec, "Add an award in another club", "POST", f"{API}/awards", dict(body, reason=REASON + " authz"), ("QA_CA2", "QA_AG2", "QA_MEM1"), route=f"POST {API}/awards")
            tryit(rec, s, "Awards", awards, PP)

            def rules():
                s.go(PP); meet_row = board("Poonam"); r0 = sqlrows(qr)
                tabc(p, "Points per activity"); p.wait_for_timeout(800)
                ids = ("pr-meetingPoints", "pr-dutyPoints", "pr-volunteerPoints", "pr-serviceHourPoints")
                old = [p.locator("#" + i).input_value() for i in ids]
                for i, v in zip(ids, ("3", "4", "5", "6")):
                    p.locator("#" + i).fill(v)
                s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2000); dlgok(p)
                r1 = sqlrows(qr)
                tabc(p, "Leaderboard"); p.wait_for_timeout(1500); after = board("Poonam")
                rec.add(s, "Change the points per activity", "functional", f"Points per activity: {old} -> 3, 4, 5, 6; Save; back to Leaderboard", "Saved; a member with 1 meeting now has 3 points", r1 == [{"a": "3", "b": "4", "c": "5", "d": "6"}] and after.endswith(" 3"), f"SQL before {r0}, after {r1}; Poonam row before '{meet_row}', after '{after}'", "High", route=PP)
                tabc(p, "Points per activity"); p.wait_for_timeout(800)
                p.locator("#pr-meetingPoints").fill("-2"); p.locator("#pr-dutyPoints").fill("100000"); s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(1500); m = dlgok(p)
                r2 = sqlrows(qr)
                rec.add(s, "Negative and huge weights are refused", "validation", "Meeting attended = -2, Meeting duty = 100000; Save", "Refused; 3 and 4 kept", r2 == r1, f"message '{m}'; SQL now {r2}", "Medium", route=PP)
                for i, v in zip(ids, old):
                    p.locator("#" + i).fill(v)
                p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2000); dlgok(p)
                r3 = sqlrows(qr)
                rec.add(s, "Weights put back", "functional", f"Restore {old}; Save", "Values as before the test", [r3[0][k] for k in "abcd"] == old if r3 else False, f"SQL now {r3}", "Medium", route=PP)
                refused(rec, "Change another club's weights", "PUT", f"{API}/rules", s.bodies.get(f"PUT clubs/{CLUB}/participation-points/rules") or {"meetingPoints": 9}, ("QA_CA2", "QA_AG2", "QA_MEM1"), route=f"PUT {API}/rules")
                s.mark(); p.locator("#pp-year").select_option(label="2025-26"); p.wait_for_timeout(1500)
                g = [a for a in s.api if "participation-points" in a]
                exp = p.get_by_role("button", name=re.compile("CSV|Export|Download|Print", re.I)).count()
                rec.add(s, "Leaderboard for another Rotary year", "functional", "Rotary year = 2025-26", "Leaderboard reloads for that year", bool(g) and g[-1].endswith("200"), f"calls {g[-1:]}; export buttons on the page: {exp}", "Medium", route=PP)
                s.mobile(); s.go(PP); p.wait_for_timeout(800)
                rec.add(s, "Phone width 390", "responsive", "Open Participation Points at 390 wide", "No sideways overflow (table may scroll inside its box)", s.overflow() <= 4, f"{s.overflow()} px wider than the screen", "Low", route=PP); s.mobile(False)
            tryit(rec, s, "Weights", rules, PP)
    finally:
        for x in sqlrows(f"select pk_speaker_id id from club_speakers where fk_club_id={CLUB} and name like 'QA_TEST_ deep speaker%'"):
            print("cleanup speaker", x, api("DELETE", f"/api/clubs/{CLUB}/speakers/{x['id']}", ROLE)[0])
        for x in sqlrows(f"select pk_duty_id id from meeting_duties where fk_club_id={CLUB} and duty like 'QA_TEST_ deep duty%'"):
            print("cleanup duty", x, api("DELETE", f"/api/clubs/{CLUB}/meeting-duties/{x['id']}", ROLE)[0])
        for x in sqlrows(f"select pk_award_id id from participation_point_awards where fk_club_id={CLUB} and reason like 'QA_TEST_ deep points%'"):
            print("cleanup award", x, api("DELETE", f"/api/clubs/{CLUB}/participation-points/awards/{x['id']}", ROLE)[0])
        print("rules now", sqlrows(f"select * from participation_point_rules where fk_club_id={CLUB}"))
        s.close()
