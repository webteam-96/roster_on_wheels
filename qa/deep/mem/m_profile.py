"""Birth / anniversary day pickers on the member form, anniversaries and years-of-service report, profile update requests (QA members only).
usage: python m_profile.py <QA member id in ROW Test Club>"""
import sys, re, io, csv as _csv, time, traceback
from common import *

MID = int(sys.argv[1]); CLUB = 31753
MNAME = sql(f"select MemberName n from member_master_profile where pk_member_master_profile_id={MID}")[0]["n"]
assert MNAME.startswith("QA TEST deep")
QA1 = "QA_TEST_ Member One"
rec = Rec("PUA", "profile-updates", "club_admin", "Signed in as the ROW Test Club admin; pages opened by address (menu items are switched off). ")


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name=re.compile("^(OK|Ok|Close)$"))
        if ok.count():
            ok.last.click(); p.wait_for_timeout(600); return t
    return ""


def pick(p, button_re, option):
    p.locator("main").get_by_role("button", name=re.compile(button_re)).first.click(); p.wait_for_timeout(500)
    p.get_by_role("option", name=option, exact=True).first.click(); p.wait_for_timeout(2000)


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:500]); traceback.print_exc(limit=1)
        try:
            print("  AT", s.page.url[-70:], "|", s.page.locator("main").inner_text()[:600].replace(chr(10), " | "))
        except Exception:
            pass
        msg_close(s.page); s.page.keyboard.press("Escape")


with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    R.remove("DEEP-MEM-PUA-")
    add = lambda _s, *a, **k: rec.add(_s or s, *a, **k)
    MON = time.strftime("%B"); MM = time.strftime("%m")

    def day_pickers():
        s.go(f"/members/edit-v2/{MID}?clubId={CLUB}"); p.wait_for_timeout(3000)
        for _ in range(p.get_by_label("Clear date").count()):  # values left by an earlier run
            p.get_by_label("Clear date").first.click(); p.wait_for_timeout(400)
        trig = p.locator("main").get_by_role("button", name=re.compile("Day & Month"))
        n0 = trig.count(); pop = []
        for i, day in ((0, "15"), (1, "20")):
            p.locator("main").get_by_role("button", name=re.compile("Day & Month")).first.click(); p.wait_for_timeout(700)
            box = p.locator('[data-radix-popper-content-wrapper]').last
            pop.append(box.inner_text()[:60].replace(chr(10), " "))
            box.get_by_role("button", name=day, exact=True).first.click(); p.wait_for_timeout(700)
            p.keyboard.press("Escape")
        s.mark(); p.get_by_role("button", name="Save Changes").click(); p.wait_for_timeout(4000); s.settle(); m = msg_close(p)
        r_ = sql(f"select BirthDate b, AnniversaryDate a from member_master_profile where pk_member_master_profile_id={MID}")
        s.go(f"/members/edit-v2/{MID}?clubId={CLUB}"); p.wait_for_timeout(3000); shown = [x for x in p.locator("main button").all_inner_texts() if re.search(r"^\d{1,2} \w+|\w+ \d{1,2}$", x.strip())][:3]
        add(None, "Member form: birth day and wedding anniversary pickers", "functional", f"Edit the QA member: Date of Birth picker > 15; Anniversary Date picker > 20 (month shown: {MON}); Save Changes; reload", "Day and month saved with the placeholder year 1900 and shown again; no year is asked",
            r_[0]["b"].startswith(f"1900-{MM}-15") and r_[0]["a"].startswith(f"1900-{MM}-20"), f"pickers found {n0}; popover {pop}; calls {writes(s, ok_only=False)}; {m!r}; db {r_}; shown after reload {shown}", "High", route="/members/edit-v2/[id]")
    case(day_pickers)

    def anniversaries():
        PG = "/club-admin-dashboard/anniversaries"
        s.go(PG); p.wait_for_timeout(3000); main = p.locator("main").inner_text()
        row = p.locator("main tbody tr", has_text=MNAME).first; rt = row.inner_text().replace(chr(10), " ").replace("\t", " | ") if row.count() else "(QA member not listed)"
        tiles = main[:260].replace(chr(10), " | ")
        add(None, "Anniversaries: this month shows the QA member's birthday and wedding anniversary", "functional", f"Anniversaries ({MON}): read the tiles and the table", f"The QA member is listed with birthday 15 {MON} and wedding anniversary 20 {MON}; tiles count them",
            row.count() == 1 and "15" in rt and "20" in rt, f"tiles: {tiles}; row: {rt}", "High", route=PG)
        pick(p, "^" + MON, "March"); rowm = p.locator("main tbody tr", has_text=MNAME).first; rm = rowm.inner_text().replace(chr(10), " ").replace("\t", " | ") if rowm.count() else "(not listed)"
        tm = p.locator("main").inner_text()[:260].replace(chr(10), " | ")
        yrs = time.localtime().tm_year - 2021
        pick(p, "2026", "2027"); rm27 = p.locator("main tbody tr", has_text=MNAME).first.inner_text().replace(chr(10), " ").replace("\t", " | ") if p.locator("main tbody tr", has_text=MNAME).count() else "(not listed)"
        add(None, "Anniversaries: joining anniversary and years of service", "functional", "Month March (member joined 05/03/2021): read the row; then Year 2027", f"Listed in March with joining anniversary 5 March and {yrs} years of service in {time.localtime().tm_year} (a 5-year milestone in 2026); 6 years in 2027",
            "5" in rm and str(yrs) in rm and "6" in rm27, f"March {time.localtime().tm_year}: tiles {tm[:200]}; row {rm}; March 2027 row {rm27}", "High", route=PG)
        pick(p, "Occasions this month", "All members (years of service)"); n = p.locator("main tbody tr").count(); dbn = int(sql(f"select count(*) c from club_members cm join member_master_profile m on m.pk_member_master_profile_id=cm.fk_member_master_profile_id where cm.fk_club_id={CLUB} and cm.isdeleted=0 and cm.IsActive=1 and m.isdeleted=0")[0]["c"])
        try:
            with p.expect_download(timeout=30000) as d:
                s.mark(); p.get_by_role("button", name="Export CSV").click()
            f = DL / d.value.suggested_filename; d.value.save_as(f); cr = list(_csv.reader(io.open(f, encoding="utf-8-sig"))); qa = [r for r in cr if any(MNAME in c for c in r)]
            exp = f"{f.name}: {len(cr) - 1} rows; header {cr[0]}; QA row {qa[:1]}"; okx = bool(qa) and len(cr) - 1 >= 1
        except Exception as ex:
            exp = "no download: " + str(ex)[:120] + " " + msg_close(p); okx = False
        p.evaluate("window.__printed = 0; window.print = () => { window.__printed++; }"); p.get_by_role("button", name="Print").click(); p.wait_for_timeout(1500); pr = p.evaluate("window.__printed")
        add(None, "Anniversaries: all members view, Export CSV, Print", "functional", "Table shows: All members (years of service); Export CSV; Print", "All active members listed; CSV downloads with the QA member; Print opens the browser's print", n == dbn and okx and pr >= 1, f"rows {n} (db active {dbn}); export {exp}; print called {pr} time(s)", "High", route=PG)
        o = session(pw, "QA_CA2"); a1 = api(o, "GET", f"/api/clubs/{CLUB}/anniversaries"); a2 = api(o, "GET", f"/api/clubs/{CLUB}/anniversaries?format=csv"); a3 = api(o, "GET", f"/api/clubs/{CLUB}/profile-updates/members"); a4 = api(o, "POST", f"/api/clubs/{CLUB}/profile-updates/requests", {"memberIds": [MID], "incompleteOnly": False, "message": "QA_TEST_ hack"})
        hk = sql(f"select count(*) c from profile_update_requests where message='QA_TEST_ hack'")[0]["c"]
        rec.add(o, "Another club's admin cannot read the report or send profile requests", "authz", f"As QA_TEST_ Club Admin Two (club 31766): anniversaries report and CSV, profile-update member list, send a request, all for club {CLUB}", "All refused; no request row", all(a[0] in (401, 403, 404) for a in (a1, a2, a3, a4)) and hk == "0", f"report {a1[0]}; csv {a2[0]}; members {a3[0]}; send {a4[0]} {a4[1][:80]}; rogue request rows {hk}", "Critical", route="/api/clubs/{id}/anniversaries, /profile-updates")
        o.close()
        m = session(pw, "club_admin", mobile=True); ov = {}
        for path in (PG, "/club-admin-dashboard/profile-updates"):
            m.go(path); m.page.wait_for_timeout(2500); ov[path[-16:]] = m.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        rec.add(m, "Phone width (390)", "responsive", "Anniversaries and Profile Updates at 390 px", "No sideways scroll of the page", all(v <= 4 for v in ov.values()), f"sideways overflow px {ov}", "Low", route=PG)
        m.close()
    case(anniversaries)

    def requests():
        PG = "/club-admin-dashboard/profile-updates"
        s.go(PG); p.wait_for_timeout(3000)
        dis0 = p.get_by_role("button", name=re.compile(r"^Ask 0 selected")).is_disabled()
        pick(p, "Incomplete profiles", "All active members")
        for nm_ in (QA1, MNAME):
            p.get_by_role("checkbox", name=f"Select {nm_}").evaluate("e => e.click()"); p.wait_for_timeout(300)
        ta = p.locator("main textarea").first; ta.fill("Z" * 1300); kept = len(ta.input_value()); note = "QA_TEST_ deep profile note " + XSS
        ta.fill(note)
        btn = p.get_by_role("button", name=re.compile(r"^Ask \d+ selected")); label = btn.inner_text()
        before = int(sql(f"select count(*) c from profile_update_requests where fk_club_id={CLUB}")[0]["c"])
        if label.strip() != "Ask 2 selected":
            add(None, "Profile update request to the two QA members", "functional", "Tick the two QA members", "Button reads 'Ask 2 selected'", False, f"button reads {label!r}; nothing sent", "High", route=PG); return
        s.mark(); btn.dblclick(); p.wait_for_timeout(5000); m = msg_close(p); notice = [l for l in p.locator("main").inner_text().splitlines() if re.search("asked|sent|email|request", l, re.I)][:4]
        rows = sql(f"select pk_request_id id, fk_member_id m, left(message,50) msg, email_status e, expires_at x, completed_at c from profile_update_requests where fk_club_id={CLUB} order by 1 desc limit {max(0, int(sql(f'select count(*) c from profile_update_requests where fk_club_id={CLUB}')[0]['c']) - before)}")
        for r_ in rows:
            R.created("profile_update_requests", r_["id"], f"request to QA member {r_['m']}", "m_profile.py", "no delete in the UI; the link expires by itself")
        posts = [a for a in writes(s, ok_only=False) if "profile-updates/requests" in a]
        s.go(PG); p.wait_for_timeout(3000); pick(p, "Incomplete profiles", "All active members"); la = p.locator("main tbody tr", has_text=MNAME).first.inner_text().replace(chr(10), " ").replace("\t", " | ")
        ok = sorted(r_["m"] for r_ in rows) == sorted(["2219", str(MID)]) and len(posts) == 1 and all("QA_TEST_ deep profile note" in r_["msg"] for r_ in rows) and "Waiting" in la
        add(None, "Profile update request to the two QA members (double click)", "functional", f"Profile Updates: 'Ask 0 selected' is disabled; show All active members; tick {QA1} and the QA member; note of 1300 characters is cut; note with script text; double-click 'Ask 2 selected'", "One request per chosen member (two rows, nobody else); note saved; the list shows today as last asked, Waiting",
            ok and dis0 and kept <= 1000, f"Ask disabled with 0 selected {dis0}; note kept {kept} chars; calls {posts}; {m!r} {notice}; new rows {rows}; row now {la!r}", "High", route=PG)
        o = session(pw, "anon"); o.go("/public/profile-update/QA_TEST_not_a_real_token_000000"); o.page.wait_for_timeout(3000); t = o.text()[:300].replace(chr(10), " | "); calls = [a for a in o.api if "profile-update" in a]
        rec.add(o, "Public profile-update page with a wrong link", "validation", "Open /public/profile-update/<made-up token> signed out", "A clear 'link not valid or expired' message; no member data", any(a.endswith("404") or a.endswith("400") or a.endswith("410") for a in calls) and "QA" not in t.replace("QA_TEST_not", ""), f"calls {calls}; page: {t}", "Medium", route="/public/profile-update/[token]")
        o.close()
        rec.add(s, "Member fills the public profile-update form", "functional", "Open the personal link from the email and submit changes", "Changes saved to the member; request marked Updated", False, "Not done: the link's token exists only in the email (the database keeps a hash), and the QA mailbox cannot be read from here.", route="/public/profile-update/[token]", blocked="personal link is only in the email sent to the QA mailbox")
    case(requests)
    print("TALLY", rec.tally)
    s.close()
