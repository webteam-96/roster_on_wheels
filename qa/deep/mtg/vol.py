"""Volunteer sign-up sheets: deep cycle on ROW Test Club (club admin).
Emails: the only people who sign up or coordinate are QA_TEST_ Member One (a QA account) and a public sign-up that uses the same QA account's address,
so the confirmation and the coordinator list reach QA accounts only. No service project is linked (its man-hours would change a real project)."""
from common import *
from qaenv import ENV, BASE
from ui import EVID
CLUB, ROLE = 31753, "club_admin"
rec = Rec("VOL", "volunteers", ROLE)
PAGE = "/club-admin-dashboard/volunteers"
API = f"/api/clubs/{CLUB}/volunteer-sheets"
TITLE = f"QA_TEST_ deep volunteer {STAMP}"
QM, QMID = "QA_TEST_ Member One", "2219"
QMAIL = ENV.get("QA_MEM1_EMAIL", "")
dt = lambda off, hm="09:00": time.strftime("%Y-%m-%dT", time.localtime(time.time() + off * 86400)) + hm
qs = f"select pk_sheet_id id, title, left(description,40) d, fk_event_id ev, fk_project_id proj, is_public pub, status, public_token tok, left(confirmation_text,40) conf, archived_at arch from volunteer_sheets where fk_club_id={CLUB} and title like 'QA_TEST_ deep volunteer {STAMP}%' order by pk_sheet_id"
slots = lambda sid: sqlrows(f"select pk_slot_id id, task, starts_at, ends_at, capacity cap, filled from volunteer_slots where fk_sheet_id={sid} order by pk_slot_id")
signups = lambda sid: sqlrows(f"select g.pk_signup_id id, g.fk_slot_id slot, g.fk_member_id m, g.name, g.hours, g.consent_at from volunteer_signups g join volunteer_slots s on s.pk_slot_id=g.fk_slot_id where s.fk_sheet_id={sid} order by g.pk_signup_id")

def pub_signup(tok, slot, name, consent=True, website=""):
    """public sign-up call with the form token the public page gets first"""
    s0, sheet = api("GET", f"/api/public/volunteers/{tok}", "anon")
    ft = sheet.get("formToken", "") if isinstance(sheet, dict) else ""
    time.sleep(4)   # the form refuses answers sent faster than a person types
    return api("POST", f"/api/public/volunteers/{tok}/signup", "anon", {"slotId": int(slot), "name": name, "email": QMAIL, "consent": consent, "formToken": ft, "website": website})


with sync_playwright() as pw:
    s = S(pw, ROLE); p = s.page; hook_bodies(s)
    SID = None
    try:
        def create():
            global SID
            s.go(PAGE); p.get_by_role("button", name="New sign-up sheet").or_(p.get_by_role("link", name="New sign-up sheet")).first.click(); p.wait_for_url(lambda u: "/volunteers/new" in u, timeout=20000); s.settle()
            cb = p.get_by_role("button", name="Create sheet")
            rec.add(s, "Open New sign-up sheet; no title means no Create", "validation", "Volunteers (by address /club-admin-dashboard/volunteers) > New sign-up sheet; leave Title empty", "Create sheet is disabled", cb.is_disabled(), f"disabled {cb.is_disabled()}; menu shows Volunteers: {p.locator('nav, aside').get_by_text('Volunteers').count()}", "Medium", route=PAGE + "/new")
            t = p.get_by_label("Title", exact=True); t.fill("T" * 400); n = len(t.input_value())
            rec.add(s, "Title length limit", "validation", "Paste 400 characters in Title", "Stops at 200", n <= 200, f"field holds {n}", "Low", route=PAGE + "/new")
            t.fill(TITLE); p.get_by_label("What volunteers should know").fill(f"QA_TEST_ what to know {XSS}")
            sel = p.locator("main select"); evopts = sel.nth(0).locator("option").all_inner_texts()
            ev = [o for o in evopts if o.strip() and "No event" not in o]
            if ev:
                sel.nth(0).select_option(label=ev[0])
            sel.nth(1).select_option(label="Open for sign-ups")
            pc = p.get_by_role("checkbox", name=re.compile("Public link"))
            if not pc.is_checked():
                p.locator("label").filter(has_text="Public link").click()
            p.get_by_label("Task").nth(0).fill(f"QA_TEST_ slot A {XSS}"); p.get_by_label("Starts").nth(0).fill(dt(30)); p.get_by_label("Ends").nth(0).fill(dt(30, "07:00")); p.get_by_label("Places").nth(0).fill("0")
            s.mark(); cb.click(); p.wait_for_timeout(2000); m = dlgok(p); r = sqlrows(qs)
            rec.add(s, "Slot ending before it starts, with 0 places, is refused", "validation", "Slot: starts 09:00, ends 07:00 the same day, places 0; Create sheet", "Not saved, message names the problem", not r, f"message '{m}'; rows saved {len(r)}", "High", route=PAGE + "/new")
            if r:
                return
            p.get_by_label("Ends").nth(0).fill(dt(30, "12:00")); p.get_by_label("Places").nth(0).fill("2")
            p.get_by_role("button", name=re.compile("Add a slot")).click(); p.wait_for_timeout(300)
            p.get_by_label("Task").nth(1).fill("QA_TEST_ slot B"); p.get_by_label("Starts").nth(1).fill(dt(31)); p.get_by_label("Places").nth(1).fill("1")
            s.mark(); cb.dblclick(); p.wait_for_timeout(3500); s.settle(8000); m = dlgok(p)
            r = sqlrows(qs)
            for x in r:
                R.created("volunteer_sheets", x["id"], TITLE, "vol.py", "deleted in the same run; else Volunteers > open > Delete")
            if not r:
                rec.add(s, "Create a sign-up sheet", "functional", "Fill every field, two slots, Create sheet", "Saved", False, f"message '{m}'; nothing saved; calls {s.calls()}", "High", route=PAGE + "/new"); return
            SID = int(r[0]["id"]); sl = slots(SID)
            ok = len(r) == 1 and r[0]["pub"] == "1" and r[0]["status"] == "open" and r[0]["tok"] not in ("NULL", "") and len(sl) == 2 and sl[0]["cap"] == "2" and (not ev or r[0]["ev"] != "NULL")
            rec.add(s, "Create a sheet with every field and two slots (double click saves one)", "functional", f"Title, what to know (script text), event '{ev[0] if ev else 'none to pick'}', open, public link on, slot A (2 places, 09:00 to 12:00 in 30 days), slot B (1 place); double-click Create sheet",
                    "One sheet, public with a token, two slots", ok, f"message '{m}'; sheet {dict(r[0], tok='(set)' if r[0]['tok'] != 'NULL' else 'NULL')}; slots {sl}; now at {p.url.replace(ADMIN, '')}", "High", TITLE, route=PAGE + "/new")
        tryit(rec, s, "Create", create, PAGE)
        if not SID:
            raise SystemExit("no sheet")
        ONE = f"{PAGE}/{SID}"
        TOK = sqlrows(f"select public_token t from volunteer_sheets where pk_sheet_id={SID}")[0]["t"]
        sl = slots(SID); A_, B_ = sl[0]["id"], sl[1]["id"]

        def edit():
            s.go(ONE); p.wait_for_timeout(1000)
            names = [x.strip() for x in p.locator("main button").all_inner_texts() if x.strip()]
            p.get_by_label("Title", exact=True).fill(TITLE + " edited"); p.get_by_label("What volunteers should know").fill("QA_TEST_ edited text")
            p.locator("main select").nth(1).select_option(index=2) if p.locator("main select").nth(1).locator("option").count() > 2 else p.locator("main select").nth(1).select_option(label=re.compile("Closed"))
            p.get_by_label("Places").nth(1).fill("3"); p.get_by_label("Task").nth(1).fill("QA_TEST_ slot B edited")
            s.mark(); p.get_by_role("button", name=re.compile(r"^Save( sheet| changes)?$")).first.click(); p.wait_for_timeout(3000); s.settle(6000); m = dlgok(p)
            r = sqlrows(qs); sl2 = slots(SID)
            ok = r[0]["title"].endswith("edited") and r[0]["status"] == "closed" and sl2[1]["cap"] == "3" and sl2[1]["task"].endswith("edited") and "edited" in r[0]["d"]
            rec.add(s, "Edit the sheet: title, text, status closed, slot B", "functional", "Open the sheet; change title, text, status to Closed, slot B task and places 3; Save", "Row and slot updated", ok, f"buttons on the page {names[:22]}; message '{m}'; sheet {r[0]['title'][-22:]}/{r[0]['status']}; slot B {sl2[1]}", "High", route=PAGE + "/[sheetId]")
            st, b = pub_signup(TOK, A_, "QA_TEST_ closed sheet", True, "")
            rec.add(s, "A closed sheet takes no public sign-up", "validation", "POST the public sign-up while the sheet is Closed", "Refused", st >= 400, f"HTTP {st} {str(b)[:120]}", "High", route="POST /api/public/volunteers/[token]/signup", role="anon")
            p.locator("main select").nth(1).select_option(label="Open for sign-ups"); p.get_by_role("button", name=re.compile(r"^Save( sheet| changes)?$")).first.click(); p.wait_for_timeout(2500); dlgok(p)
        tryit(rec, s, "Edit", edit, PAGE)

        def extras():
            s.go(ONE); p.wait_for_timeout(1200)
            p.locator("#confirmation").fill(f"QA_TEST_ thank you for signing up {STAMP}")
            p.get_by_role("button", name=re.compile("before|reminder", re.I)).last.click(); p.wait_for_timeout(300)
            p.get_by_role("button", name=re.compile("after|thank", re.I)).last.click(); p.wait_for_timeout(300)
            for i, (d, sub) in enumerate((("2", "QA_TEST_ reminder subject"), ("1", "QA_TEST_ thanks subject"))):
                p.get_by_label("Days").nth(i).fill(d); p.get_by_label("Subject").nth(i).fill(sub); p.get_by_label("Text", exact=True).nth(i).fill(f"QA_TEST_ follow-up text {i} {XSS}")
            p.get_by_label("Find a member").fill("QA_TEST_ Member"); p.wait_for_timeout(500)
            p.locator("label").filter(has_text=QM).first.click()
            sv = p.get_by_role("button", name=re.compile(r"^Save")); svn = sv.all_inner_texts()
            s.mark(); sv.last.click(); p.wait_for_timeout(2500); m = dlgok(p)
            r = sqlrows(qs)[0]; fu = sqlrows(f"select kind, days, subject from volunteer_followups where fk_sheet_id={SID} order by pk_followup_id"); co = sqlrows(f"select fk_member_id m from volunteer_sheet_coordinators where fk_sheet_id={SID}")
            ok = "thank you" in r["conf"] and len(fu) == 2 and {x["kind"] for x in fu} == {"before", "after"} and co == [{"m": QMID}]
            rec.add(s, "Confirmation email text, two follow-ups and a coordinator", "functional", f"Sheet > Emails to volunteers: confirmation text, a reminder 2 days before, a thank-you 1 day after, coordinator {QM}; Save", "All three saved", ok,
                    f"Save buttons {svn}; message '{m}'; confirmation '{r['conf']}'; follow-ups {fu}; coordinators {co}; calls {s.calls()}", "High", route=PAGE + "/[sheetId]")
            eb = s.bodies.get(f"PUT clubs/{CLUB}/volunteer-sheets/{SID}/extras") or {}
            bad = dict(eb); bad["followups"] = [dict((eb.get("followups") or [{}])[0], days=500)]
            st, b = api("PUT", f"{API}/{SID}/extras", ROLE, bad)
            rec.add(s, "A follow-up 500 days out is refused", "validation", "Same save call with days = 500", "400", st >= 400, f"HTTP {st} {str(b)[:140]}; body keys {list(eb)}", "Medium", route=f"PUT {API}/[id]/extras")
            if st < 400 and eb:
                api("PUT", f"{API}/{SID}/extras", ROLE, eb)
        tryit(rec, s, "Emails and coordinators", extras, PAGE)

        def signing():
            st, b = api("POST", f"/api/mobile/volunteers/slots/{A_}/signup", "QA_MEM1")
            st2, b2 = api("POST", f"/api/mobile/volunteers/slots/{A_}/signup", "QA_MEM1")
            g = signups(SID)
            rec.add(s, "A member signs up in the app; a second sign-up for the same slot does not add a row", "functional", f"POST /api/mobile/volunteers/slots/{A_}/signup as {QM}, twice", "First 200; one sign-up row for the member",
                    st in (200, 204) and st2 >= 400 and len([x for x in g if x["m"] == QMID]) == 1, f"first HTTP {st} {str(b)[:80]}; second HTTP {st2} {str(b2)[:80]}; rows {g}", "High", route="POST /api/mobile/volunteers/slots/[id]/signup", role="QA_MEM1")
            st, b = api("POST", f"/api/mobile/volunteers/slots/{A_}/signup", "QA_MEM2")
            rec.add(s, "A member of another club cannot sign up in the app", "authz", f"Same call as QA_TEST_ Member Two (club 31767)", "403/404", st in (401, 403, 404), f"HTTP {st} {str(b)[:100]}", "High", route="POST /api/mobile/volunteers/slots/[id]/signup", role="QA_MEM2")
            # public page, no login
            c2 = s.browser.new_context(viewport={"width": 390, "height": 844}); q = c2.new_page(); pd = []
            q.on("dialog", lambda d: (pd.append(d.message), d.accept()))
            q.goto(f"{ADMIN}/public/volunteer/{TOK}", wait_until="domcontentloaded", timeout=60000); q.wait_for_timeout(2500)
            txt = " ".join(q.inner_text("body").split())
            sub = q.get_by_role("button", name=re.compile("Sign|Volunteer|Submit", re.I)).last
            dis0 = sub.is_disabled()
            q.locator("label").filter(has_text="QA_TEST_ slot A").first.click()
            q.locator("#vs-name").fill(f"QA_TEST_ Public {XSS}"); q.locator("#vs-email").fill("not-an-email")
            q.get_by_role("checkbox").last.click()
            sub.click(); q.wait_for_timeout(1500); bademail = len([x for x in signups(SID) if x["m"] == "NULL"])
            q.locator("#vs-email").fill(QMAIL); sub.click(); q.wait_for_timeout(3000)
            after = " ".join(q.inner_text("body").split())[:260]; ov = q.evaluate("() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")
            d = EVID / "volunteers"; d.mkdir(parents=True, exist_ok=True); q.screenshot(path=str(d / "DEEP-MTG-VOL-public.png")); c2.close()
            g = signups(SID); pub = [x for x in g if x["m"] == "NULL"]
            rec.add(s, "Public sign-up page (no login, phone width): refuses a wrong email, then signs up", "functional", "Open the public link at 390 wide; choose slot A; name with script text; email 'not-an-email' then the QA account's address; tick consent; submit",
                    "Submit disabled until a slot and consent are chosen; wrong email adds nothing; then one sign-up with consent time; page fits the phone", dis0 and bademail == 0 and len(pub) == 1 and pub[0]["consent_at"] != "NULL" and not pd and ov <= 4,
                    f"submit disabled at first {dis0}; rows after the wrong email {bademail}; public rows {pub}; script dialogs {pd}; page wider than phone by {ov}px; page says: {after}", "High", route="/public/volunteer/[token]", role="anon")
            st, b = pub_signup(TOK, A_, "QA_TEST_ third", True, "")
            g2 = signups(SID); fa = slots(SID)[0]
            rec.add(s, "A full slot takes no more sign-ups", "validation", "Slot A has 2 places and 2 sign-ups; send a third public sign-up", "Refused; filled stays 2", st >= 400 and len(g2) == 2 and fa["filled"] == "2", f"HTTP {st} {str(b)[:120]}; rows {len(g2)}; slot A {fa}", "High", route="POST /api/public/volunteers/[token]/signup", role="anon")
            st, b = pub_signup(TOK, B_, "QA_TEST_ bot", True, "http://spam.example")
            st3, b3 = pub_signup(TOK, B_, "QA_TEST_ noconsent", False, "")
            g3 = signups(SID)
            rec.add(s, "The hidden 'Website' trap field and a missing consent add no sign-up", "validation", "Public sign-up with the trap field filled; then with consent false", "No new rows", len(g3) == len(g2), f"trap HTTP {st} {str(b)[:60]}; no consent HTTP {st3} {str(b3)[:80]}; rows {len(g3)}", "High", route="POST /api/public/volunteers/[token]/signup", role="anon")
        tryit(rec, s, "Sign-ups", signing, PAGE)

        def hours():
            s.go(ONE); p.wait_for_timeout(1500); bt = s.text()
            g = signups(SID); pubname = next((x["name"] for x in g if x["m"] == "NULL"), "")
            rec.add(s, "Sign-ups show on the sheet, script text inert", "functional", "Open the sheet after the sign-ups", "Both people listed under slot A; no script dialog", QM in bt and "QA_TEST_ Public" in bt and not s.dialogs, f"member listed {QM in bt}; public listed {'QA_TEST_ Public' in bt}; dialogs {s.dialogs}", "High", route=PAGE + "/[sheetId]")
            hs = p.locator('input[aria-label^="Hours for"]')
            hs.nth(0).fill("2.5"); hs.nth(1).fill("3")
            s.mark(); p.get_by_role("button", name=re.compile("Save hours", re.I)).click(); p.wait_for_timeout(2500); m = dlgok(p)
            g = signups(SID); tot = sorted(x["hours"] for x in g)
            rec.add(s, "Record hours per volunteer", "functional", "Sign-ups and hours: 2.5 and 3; Save hours", "Hours saved on both rows", tot == ["2.50", "3.00"], f"message '{m}'; hours in SQL {tot}; hours_applied {sqlrows(f'select hours_applied h from volunteer_sheets where pk_sheet_id={SID}')}", "High", route=PAGE + "/[sheetId]")
            hb = s.bodies.get(f"PUT clubs/{CLUB}/volunteer-sheets/{SID}/hours")
            if hb is not None:
                bad = json.loads(json.dumps(hb).replace("2.5", "-4").replace("3", "5000"))
                st, b = api("PUT", f"{API}/{SID}/hours", ROLE, bad)
                rec.add(s, "Negative and 5000 hours are refused", "validation", "Same save call with -4 and 5000 hours", "400; hours unchanged", st >= 400 and sorted(x["hours"] for x in signups(SID)) == tot, f"HTTP {st} {str(b)[:120]}; hours now {sorted(x['hours'] for x in signups(SID))}", "Medium", route=f"PUT {API}/[id]/hours")
                if st < 400:
                    api("PUT", f"{API}/{SID}/hours", ROLE, hb)
            eb = p.get_by_role("button", name=re.compile("Email", re.I)).last
            s.mark(); eb.click(); confirm(p); p.wait_for_timeout(2500); m = dlgok(p)
            rec.add(s, "Email the volunteer list to the coordinators (QA account only)", "functional", f"Coordinators > email the list (the only coordinator is {QM})", "Sent to 1 coordinator", bool(wsucc(s, "email-coordinators")) and "1 coordinator" in m, f"message '{m}'; calls {s.calls()}", "Medium", route=PAGE + "/[sheetId]")
            rm = p.get_by_role("button", name=re.compile("^Remove QA_TEST_ Public"))
            s.mark(); rm.first.click(); confirm(p); p.wait_for_timeout(2000); dlgok(p)
            g2 = signups(SID); fa = slots(SID)[0]
            rec.add(s, "Remove a sign-up frees the place", "functional", "Sign-ups: remove the public volunteer", "Row gone; slot A filled back to 1", len(g2) == 1 and fa["filled"] == "1", f"rows {len(g2)}; slot A {fa}", "High", route=PAGE + "/[sheetId]")
        tryit(rec, s, "Hours / coordinators / remove", hours, PAGE)

        def reuse():
            s.go(ONE); p.wait_for_timeout(1200)
            p.locator("#shift").fill("7"); s.mark(); p.get_by_role("button", name=re.compile("cop", re.I)).last.click(); confirm(p); p.wait_for_timeout(3000); m = dlgok(p)
            r = sqlrows(qs)
            copies = [x for x in r if int(x["id"]) != SID]
            for x in copies:
                R.created("volunteer_sheets", x["id"], x["title"], "vol.py copy", "deleted in the same run")
            ok = len(copies) == 1
            cs = slots(copies[0]["id"]) if ok else []; os_ = slots(SID)
            shifted = ok and len(cs) == 2 and cs[0]["starts_at"][:10] == time.strftime("%Y-%m-%d", time.localtime(time.time() + 37 * 86400)) and all(x["filled"] == "0" for x in cs)
            rec.add(s, "Copy the sheet with its slots moved by 7 days", "functional", "Archive or reuse: move by 7 days; copy", "A second sheet with both slots a week later and no sign-ups", bool(shifted), f"message '{m}'; copy {[(x['id'], x['title'][-30:], x['status']) for x in copies]}; its slots {cs}; original starts {os_[0]['starts_at']}", "High", route=PAGE + "/[sheetId]")
            s.go(ONE); p.wait_for_timeout(1000)
            s.mark(); p.get_by_role("button", name=re.compile("Archive sheet")).click(); confirm(p); p.wait_for_timeout(2500); m = dlgok(p)
            r1 = sqlrows(f"select status, archived_at a from volunteer_sheets where pk_sheet_id={SID}")[0]
            s.go(PAGE); p.wait_for_timeout(1200); lt = " ".join(p.locator("main").inner_text().split())[:500]
            rec.add(s, "Archive the sheet", "functional", "Archive sheet, confirm; back to the list", "archived_at set, sheet closed, list counts it under Archived", r1["a"] != "NULL", f"message '{m}'; SQL {r1}; list: {lt[:300]}", "High", route=PAGE + "/[sheetId]")
            st, b = api("POST", f"/api/mobile/volunteers/slots/{B_}/signup", "QA_MEM1")
            rec.add(s, "An archived sheet takes no sign-up", "validation", "App sign-up for slot B of the archived sheet", "Refused", st >= 400, f"HTTP {st} {str(b)[:100]}", "High", route="POST /api/mobile/volunteers/slots/[id]/signup", role="QA_MEM1")
            if st < 400:
                api("DELETE", f"/api/mobile/volunteers/slots/{B_}/signup", "QA_MEM1")
            s.go(ONE); p.wait_for_timeout(1000)
            s.mark(); p.get_by_role("button", name=re.compile("back|restore|unarchive", re.I)).last.click(); confirm(p); p.wait_for_timeout(2500); m = dlgok(p)
            r2 = sqlrows(f"select status, archived_at a from volunteer_sheets where pk_sheet_id={SID}")[0]
            rec.add(s, "Bring an archived sheet back", "functional", "Archive or reuse: put the sheet back in the list", "archived_at cleared; it stays closed until opened", r2["a"] == "NULL", f"message '{m}'; SQL {r2}", "Medium", route=PAGE + "/[sheetId]")
        tryit(rec, s, "Copy / archive", reuse, PAGE)

        cb = s.bodies.get(f"POST clubs/{CLUB}/volunteer-sheets") or {"title": "QA_TEST_ deep volunteer authz", "slots": []}
        refused(rec, "Create a sheet in another club", "POST", API, dict(cb, title="QA_TEST_ deep volunteer authz " + STAMP), ("QA_CA2", "QA_AG2", "QA_MEM1"), route=f"POST {API}")
        refused(rec, "Read another club's sheet with its sign-ups (names and emails)", "GET", f"{API}/{SID}", None, ("QA_CA2", "QA_AG2", "QA_MEM1"), route=f"GET {API}/[id]")
        refused(rec, "Delete another club's sheet", "DELETE", f"{API}/{SID}", None, ("QA_CA2", "QA_MEM1"), route=f"DELETE {API}/[id]")
        refused(rec, "Email another club's coordinators", "POST", f"{API}/{SID}/email-coordinators", None, ("QA_CA2",), route=f"POST {API}/[id]/email-coordinators")

        def finish():
            s.mobile(); res = {}
            for path in (PAGE, ONE):
                s.go(path); p.wait_for_timeout(1000); res[path] = s.overflow()
            rec.add(s, "Phone width 390 (admin screens)", "responsive", "Volunteers list and one sheet at 390 wide", "No sideways overflow", all(v <= 4 for v in res.values()), f"px wider than the screen: {res}", "Low", route=PAGE); s.mobile(False)
            for x in sqlrows(qs):
                s.go(f"{PAGE}/{x['id']}"); p.wait_for_timeout(1000)
                s.mark(); p.get_by_role("button", name=re.compile(r"^Delete")).first.click(); confirm(p); p.wait_for_timeout(2500); dlgok(p)
            r = sqlrows(qs); orphan = sqlrows(f"select count(*) n from volunteer_slots where fk_sheet_id={SID}")[0]["n"]
            rec.add(s, "Delete the sheet (with a sign-up on it) and its copy", "functional", "Open each QA sheet > Delete, confirm", "Sheets, slots and sign-ups gone", not r and orphan == "0", f"sheets left {[(x['id'], x['status']) for x in r]}; slots left for the first sheet {orphan}; calls {s.calls()}", "High", route=PAGE + "/[sheetId]")
        tryit(rec, s, "Phone / delete", finish, PAGE)
    finally:
        for x in sqlrows(f"select pk_sheet_id id from volunteer_sheets where fk_club_id={CLUB} and title like 'QA_TEST_ deep volunteer%'"):
            for g in signups(x["id"]):
                api("DELETE", f"{API}/{x['id']}/signups/{g['id']}", ROLE)
            print("cleanup sheet", x, api("DELETE", f"{API}/{x['id']}", ROLE)[0])
        s.close()
