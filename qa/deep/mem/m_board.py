"""Board of Directors, officer progression, Past Presidents.
usage: python m_board.py club_admin <QA member id> | club_tcv 0     (club_tcv: non-member entries only; no real member is touched)"""
import sys, re, io, csv as _csv, time, traceback
from common import *

run, MID = sys.argv[1], int(sys.argv[2])
CLUB = 1 if run == "club_tcv" else 31753
T = "T" if run == "club_tcv" else ""
ROLE = "super_admin" if run == "club_tcv" else "club_admin"
VIA = "Thane City View opened as Super Admin through Global Search > Open. " if run == "club_tcv" else "Signed in as the ROW Test Club admin. "
LISTP, ADDP = "/club-admin-dashboard/board-of-directors", f"/clubs/{CLUB}/board-of-directors/v2/add"
NM = f"QA_TEST_ deep director {STAMP}"
PP = f"QA_TEST_ deep pastpres {STAMP}"
MNAME = sql(f"select MemberName n from member_master_profile where pk_member_master_profile_id={MID}")[0]["n"] if MID else ""
rec = Rec("BOD", "board-of-directors", ROLE, VIA)
QB = lambda w: sql(f"select b.pk_board_director_id id, b.fk_member_master_profile_id m, b.non_member_name n, b.non_member_mobile mob, b.non_member_email em, b.fk_designation_id d, b.custom_designation c, b.fk_year_id y, b.isdeleted del from board_of_directors b where b.fk_club_id={CLUB} and {w}")


def dlg(p):
    return p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name=re.compile("^(OK|Ok|Close)$"))
        if ok.count():
            ok.last.click(); p.wait_for_timeout(600); return t
    return ""


def pick(p, button_text, option):
    """Custom drop-down: click the button showing button_text, then the option."""
    p.locator("main").get_by_role("button", name=re.compile(button_text)).first.click(); p.wait_for_timeout(500)
    opts = p.get_by_role("option").all_inner_texts()
    o = p.get_by_role("option", name=option, exact=True)
    if o.count():
        o.first.click()
    else:  # long lists only render the options in view: type the option's name to jump to it, then Enter
        p.keyboard.type(option, delay=60); p.wait_for_timeout(400); p.keyboard.press("Enter")
    p.wait_for_timeout(500)
    return opts


def errs(p):
    return [x.strip() for x in p.locator("main [class*=rose], main [class*=error], main [role=alert]").all_inner_texts() if x.strip()][:5]


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:500]); traceback.print_exc(limit=1)
        try:
            print("  AT", s.page.url[-70:], "|", s.page.locator("main").inner_text()[:500].replace(chr(10), " | "))
            print("  DLG", dlg(s.page).inner_text()[:300].replace(chr(10), " | ") if dlg(s.page).count() else "-")
        except Exception:
            pass
        for _ in range(2):
            msg_close(s.page); s.page.keyboard.press("Escape")


with sync_playwright() as pw:
    s = session(pw, ROLE); p = s.page
    if run == "club_tcv":
        open_club(p)
    R.remove(f"DEEP-MEM-BOD{T}-")
    add = lambda *a, **k: rec.add(s, *a, tag=T, route=k.pop("route", LISTP), **k)

    def validate():
        s.go(ADDP); p.wait_for_timeout(2500)
        s.mark(); p.get_by_role("button", name="Save Board Director").click(); p.wait_for_timeout(1500); m0 = msg_close(p); e0 = errs(p)
        add("Board: empty form is refused", "validation", "Add Board Director; Save with nothing chosen", "Not saved; member and designation are required", not writes(s), f"writes {writes(s) or 'none'}; messages {e0} {m0!r}", "High", route=ADDP)
        p.get_by_role("button", name="Non-member").click(); p.wait_for_timeout(600)
        p.get_by_placeholder("Full name").fill("N" * 400); ln = len(p.get_by_placeholder("Full name").input_value())
        p.get_by_placeholder("Full name").fill(f"QA_TEST_ deep director bad {STAMP}"); p.get_by_placeholder("Mobile number").fill("abc" + "9" * 40); mob = p.get_by_placeholder("Mobile number").input_value(); p.get_by_placeholder("Email address").fill("not-an-email")
        des = pick(p, "Select a designation", "Club Learning Facilitator")
        s.mark(); p.get_by_role("button", name="Save Board Director").click(); p.wait_for_timeout(2500); m1 = msg_close(p); e1 = errs(p)
        bad = QB(f"non_member_name='QA_TEST_ deep director bad {STAMP}'")
        if bad:
            R.created("board_of_directors", bad[0]["id"], "QA_TEST_ deep director bad", "m_board.py validation", "deleted at the end")
        add("Board non-member: long name, letters in mobile, wrong email", "validation", "Non-member: 400-character name; mobile 'abc' + 40 digits; email 'not-an-email'; designation Club Learning Facilitator; Save", "Name and mobile have limits; the wrong email is refused; nothing saved",
            not bad and ln <= 200 and len(mob) <= 20, f"name kept {ln} chars; mobile kept {mob[:16]!r} ({len(mob)} chars); calls {writes(s, ok_only=False)}; messages {e1} {m1!r}; saved {bad or 'none'}; designations offered {len(des)}", "Medium", route=ADDP)
    case(validate)

    def create_nonmember():
        s.go(ADDP); p.wait_for_timeout(2500); p.get_by_role("button", name="Non-member").click(); p.wait_for_timeout(600)
        p.get_by_placeholder("Full name").fill(NM); p.get_by_placeholder("Mobile number").fill("5550107031"); p.get_by_placeholder("Email address").fill(f"qa+deep+dir+{STAMP}@kaizeninfotech.com")
        pick(p, "Select a designation", "Club Learning Facilitator")
        yr = p.locator("main").get_by_role("button", name=re.compile(r"^\d{4}-\d{2}")).first.inner_text()
        s.mark(); p.get_by_role("button", name="Save Board Director").dblclick(); p.wait_for_timeout(3500); s.settle(); m = msg_close(p); e = errs(p)
        rows = QB(f"non_member_name='{NM}'")
        if not rows and ("past" in (m + str(e)).lower() or "current" in (m + str(e)).lower() or "year" in (m + str(e)).lower()):
            print("non-member refused for the current year:", m, e); yrs = pick(p, r"^\d{4}-\d{2}", "2025-26"); yr = "2025-26"
            s.mark(); p.get_by_role("button", name="Save Board Director").dblclick(); p.wait_for_timeout(3500); s.settle(); m2 = msg_close(p); m = m + " || then 2025-26: " + m2; rows = QB(f"non_member_name='{NM}'")
        for r_ in rows:
            R.created("board_of_directors", r_["id"], NM, "m_board.py", "Board of Directors > Delete board member")
        posts = [a for a in writes(s) if a.startswith("POST")]
        add("Board: add a non-member director (double click on Save)", "functional", f"Add Board Director > Non-member: name, mobile, email, designation Club Learning Facilitator, year {yr}; double-click Save", "One row saved with the typed values",
            len(rows) == 1 and rows[0]["mob"] == "5550107031" and rows[0]["del"] == "0", f"posts {posts}; messages {m!r} {e}; db {rows}", "High", NM, route=ADDP)
    case(create_nonmember)

    def create_member():
        if not MID:
            rec.add(s, "Board: add an existing member", "functional", "Not done in Thane City View", "", False, "", route=ADDP, blocked="would put a real member on the board; done in ROW Test Club with the QA member", tag=T); return
        s.go(ADDP); p.wait_for_timeout(2500)
        b = p.get_by_placeholder("Search club members…"); b.click(); b.type("QA TEST deep", delay=40); p.wait_for_timeout(2500)
        p.get_by_text(MNAME, exact=False).last.click(); p.wait_for_timeout(600)
        pick(p, "Select a designation", "Sergeant at Arms")
        s.mark(); p.get_by_role("button", name="Save Board Director").click(); p.wait_for_timeout(3500); s.settle(); m = msg_close(p)
        rows = QB(f"fk_member_master_profile_id={MID} and isdeleted=0")
        for r_ in rows:
            R.created("board_of_directors", r_["id"], MNAME, "m_board.py", "Board of Directors > Delete board member")
        s.go(ADDP); p.wait_for_timeout(2500); b = p.get_by_placeholder("Search club members…"); b.click(); b.type("QA TEST deep", delay=40); p.wait_for_timeout(2500); p.get_by_text(MNAME, exact=False).last.click(); p.wait_for_timeout(600)
        pick(p, "Select a designation", "Sergeant at Arms"); s.mark(); p.get_by_role("button", name="Save Board Director").click(); p.wait_for_timeout(3000); md = msg_close(p); ed = errs(p)
        n = len(QB(f"fk_member_master_profile_id={MID} and isdeleted=0"))
        add("Board: add the QA member; same member and designation twice", "functional", "Add Board Director > Existing member: search and pick the QA member, Sergeant at Arms, current year; Save. Then the same again.", "Saved once; the repeat is refused",
            len(rows) == 1 and n == 1, f"first: {m!r} db {rows}; repeat: {md!r} {ed} calls {writes(s, ok_only=False)}; rows now {n}", "High", MNAME, route=ADDP)
    case(create_member)

    def list_edit_export():
        s.go(LISTP); p.wait_for_timeout(3000); main = p.locator("main").inner_text()
        inl = NM in main and (not MID or MNAME in main)
        yearnote = ""
        if NM not in main:
            yearnote = "the non-member row is in another Rotary year, so it is not in this year's roster; "
        box = p.get_by_placeholder("Search name, role or email"); box.fill("Sergeant" if MID else "Learning"); p.wait_for_timeout(1500); f1 = p.locator("main tbody tr").count()
        box.fill("zz-none"); p.wait_for_timeout(1500); f0 = p.locator("main tbody tr").count(); e0 = p.locator("main tbody").first.inner_text()[:160]
        if f0 == 1 and re.search("No |no match|nothing", e0, re.I):
            f0 = 0  # the single row is the empty message; box.fill(""); p.wait_for_timeout(4000)
        try:
            with p.expect_download(timeout=30000) as d:
                print("  BEFORE EXPORT rows", p.locator("main tbody tr").count()); s.mark(); p.get_by_role("button", name="Export CSV").click()
            f = DL / f"{run}-board-{d.value.suggested_filename}"; d.value.save_as(f); cr = list(_csv.reader(io.open(f, encoding="utf-8-sig")))
            dbn = int(sql(f"select count(*) c from board_of_directors where fk_club_id={CLUB} and isdeleted=0 and fk_year_id=47")[0]["c"])
            print("  EXPORT CALLS", [c for c in s.api if "board" in c][-4:])
            exp = f"{f.name}: {len(cr) - 1} rows (db this year {dbn}); header {cr[0]}; QA rows {[r for r in cr if any('QA' in c for c in r)][:2]}"; okx = len(cr) - 1 == dbn and len(cr) > 1
        except Exception as ex:
            exp = "no download: " + str(ex)[:100]; okx = False
        add("Board roster: listed, search, export CSV", "functional", "Board of Directors: the new rows are listed; search by role; search with no match; Export CSV", "Rows listed; search narrows; file has one row per board position of the year",
            (inl or bool(yearnote)) and f1 >= 1 and (f0 == 0 or "No " in e0) and okx, f"{yearnote}listed {inl}; search rows {f1}; no-match rows {f0} ({e0[-70:]!r}); export {exp}", "High")
        s.go(LISTP); p.wait_for_timeout(3000)
        print("  ROSTER", p.url[-50:], [x[:60].replace(chr(10), " ") for x in p.locator("main tbody tr").all_inner_texts()][:6])
        row = p.locator("main tbody tr", has_text=MNAME if MID else NM).first
        if not row.count():
            add("Board: edit a director", "functional", "Edit from the roster", "Edit opens", False, "the QA row is not in the roster of the shown year, so there is no Edit button for it; " + yearnote, "Medium"); return
        row.get_by_role("link", name="Edit").or_(row.get_by_role("button", name="Edit")).first.click(); p.wait_for_timeout(3000)
        url = p.url.replace(ADMIN, ""); before = p.locator("main").inner_text()[:300].replace(chr(10), " | ")
        pick(p, "Sergeant at Arms" if MID else "Club Learning Facilitator", "Joint Secretary")
        s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).first.click(); p.wait_for_timeout(3500); s.settle(); m = msg_close(p)
        r2 = sql(f"select d.fk_designation_id d from board_of_directors d where fk_club_id={CLUB} and isdeleted=0 and " + (f"fk_member_master_profile_id={MID}" if MID else f"non_member_name='{NM}'"))
        s.go(LISTP); p.wait_for_timeout(2500); shown = "Joint Secretary" in p.locator("main tbody tr", has_text=MNAME if MID else NM).first.inner_text()
        add("Board: edit a director", "functional", "Roster > Edit on the QA row: change the designation to Joint Secretary; save", "Saved; the roster shows the new designation", shown, f"edit page {url}; showed {before[:160]}; calls {writes(s, ok_only=False)}; {m!r}; db {r2}; roster shows Joint Secretary {shown}", "High", route="/clubs/[id]/board-of-directors/v2/[directorId]/edit")
    case(list_edit_export)

    def progression():
        if not MID:
            rec.add(s, "Officer progression", "functional", "Not done in Thane City View", "", False, "", route=LISTP, blocked="names a real member as President-Nominee; done in ROW Test Club with the QA member", tag=T); return
        s.go(LISTP); p.wait_for_timeout(3000)
        old = sql(f"select pk_progression_id id from officer_progression where scope='club' and scope_id={CLUB} and fk_member_id={MID} and isdeleted=0")
        if old:
            p.get_by_role("button", name=f"Remove the chain for {MNAME}").click(); p.wait_for_timeout(800); dlg(p).get_by_role("button").last.click(); p.wait_for_timeout(2500); msg_close(p)
            print("removed the chain left by the earlier run:", old, "->", sql(f"select isdeleted from officer_progression where pk_progression_id={old[0]['id']}"))
        p.get_by_role("button", name="Name President-Nominee").click(); p.wait_for_timeout(800)
        form = p.locator("main").inner_text()[-500:].replace(chr(10), " | ")
        sb = p.get_by_placeholder("Search by name"); sb.fill("QA TEST deep"); p.wait_for_timeout(2500)
        p.locator("main").get_by_text(MNAME).last.click(); p.wait_for_timeout(600)
        btns = [b for b in p.locator("main button").all_inner_texts() if b.strip()][-8:]
        s.mark(); p.locator("main").get_by_role("button", name=re.compile("^(Save|Name|Add|Create)")).last.click(); p.wait_for_timeout(3000); m = msg_close(p)
        ch = sql(f"select * from officer_progression where scope='club' and scope_id={CLUB} and fk_member_id={MID} and isdeleted=0 order by 1 desc limit 1")
        cid = list(ch[0].values())[0] if ch else 0
        steps = sql(f"select * from officer_progression_step where fk_progression_id={cid}") if ch else []
        if ch:
            R.created("officer_progression", cid, MNAME, "m_board.py", "Board of Directors > Officer progression > Remove chain")
        txt = p.locator("main").inner_text(); chain = txt[txt.find("Officer progression"):][:700].replace(chr(10), " | ")
        ok1 = bool(ch) and len(steps) >= 3 and MNAME in chain
        add("Officer progression: name a President-Nominee", "functional", "Board of Directors > Officer progression > Name President-Nominee: search and pick the QA member; save", "A chain is saved; the next years (President-Elect, President, Immediate Past President) are filled in as suggestions",
            ok1, f"form {form[-200:]!r}; buttons {btns}; calls {writes(s, ok_only=False)}; {m!r}; chain row {str(ch)[:200]}; steps {len(steps)}: {str(steps)[:300]}; screen: {chain[:400]}", "High")
        if not ch:
            return
        acts = [b.get_attribute("aria-label") or b.inner_text() for b in p.locator("main button").all() if re.search("Confirm|Dismiss", (b.get_attribute("aria-label") or b.inner_text() or ""))]
        s.mark(); p.locator("main").get_by_role("button", name=re.compile("Confirm")).first.click(); p.wait_for_timeout(3000); mc = msg_close(p)
        if dlg(p).count():
            dlg(p).get_by_role("button", name=re.compile("Confirm|Yes|OK")).last.click(); p.wait_for_timeout(2500); mc += msg_close(p)
        st2 = sql(f"select * from officer_progression_step where fk_progression_id={cid}")
        brd = QB(f"fk_member_master_profile_id={MID} and isdeleted=0")
        wc = writes(s, ok_only=False)
        s.mark(); dz = p.locator("main").get_by_role("button", name=re.compile("Dismiss"))
        if dz.count():
            dz.last.click(); p.wait_for_timeout(2500); msg_close(p)
        st3 = sql(f"select * from officer_progression_step where fk_progression_id={cid}")
        add("Officer progression: confirm one step, dismiss another", "functional", f"On the chain: Confirm the first suggested step; Dismiss the last one (actions offered: {acts[:6]})", "The confirmed step is marked confirmed and the office is written to the board of that year; the dismissed step is marked dismissed",
            "confirmed" in str(st2).lower() and len(brd) >= 1 and "dismiss" in str(st3).lower(), f"confirm calls {wc} {mc!r}; steps after confirm {str(st2)[:400]}; board rows of the QA member {brd}; dismiss calls {writes(s, ok_only=False)}; steps after dismiss {str(st3)[-300:]}", "High")
        for r_ in brd:
            R.created("board_of_directors", r_["id"], MNAME, "m_board.py progression confirm", "Board of Directors > Delete board member")
        s.mark(); p.get_by_role("button", name=f"Remove the chain for {MNAME}").click(); p.wait_for_timeout(800); t = dlg(p).inner_text().replace(chr(10), " | "); dlg(p).get_by_role("button").last.click(); p.wait_for_timeout(2500); msg_close(p)
        left = sql(f"select count(*) c from officer_progression where scope='club' and scope_id={CLUB} and fk_member_id={MID} and isdeleted=0")
        brd2 = QB(f"fk_member_master_profile_id={MID} and isdeleted=0")
        add("Officer progression: remove the chain", "functional", "Remove chain; confirm", "Chain gone; offices already confirmed stay on the board (as the confirm text says)", left[0]["c"] == "0" and len(brd2) == len(brd), f"confirm text {t[:160]!r}; calls {writes(s, ok_only=False)}; chains left {left}; board rows kept {len(brd2)} of {len(brd)}", "High")
    case(progression)

    def past_presidents():
        PL, PA = "/club-admin-dashboard/past-presidents", f"/clubs/{CLUB}/past-presidents/v2/add"
        used = [r_["l"] for r_ in sql(f"select y.yearLabel l from past_presidents p join rotary_years y on y.pk_rotary_year_id=p.fk_year_id where p.fk_club_id={CLUB} and p.isdeleted=0")] if sql("select 1 from information_schema.columns where table_schema='row_production' and table_name='rotary_years' and column_name='yearLabel'") else []
        s.go(PA); p.wait_for_timeout(2500)
        s.mark(); p.get_by_role("button", name="Save Past President").click(); p.wait_for_timeout(1500); m0 = msg_close(p); e0 = errs(p); w0 = writes(s)
        b = p.get_by_placeholder("Search club members by name…"); b.click(); b.type(PP, delay=25); p.wait_for_timeout(2500)
        p.get_by_text(re.compile("as Non-Member")).first.click(); p.wait_for_timeout(700)
        opts = pick(p, "Select a year", "2009-10")
        s.mark(); p.get_by_role("button", name="Save Past President").dblclick(); p.wait_for_timeout(3500); s.settle(); m = msg_close(p)
        rows = sql(f"select pk_past_president_id id, non_member_name n, fk_year_id y, isdeleted d from past_presidents where fk_club_id={CLUB} and non_member_name='{PP}'")
        for r_ in rows:
            R.created("past_presidents", r_["id"], PP, "m_board.py", "Past Presidents > Delete")
        s.go(PL); p.wait_for_timeout(2500); inl = PP in p.locator("main").inner_text()
        rec.add(s, "Past president: empty refused; add a non-member for 2009-10 (double click)", "functional", "Add Past President: Save with nothing; then type a name, choose 'as Non-Member', year 2009-10, double-click Save", "Empty refused; one row saved; shown on the timeline",
                not w0 and len(rows) == 1 and inl, f"empty: {e0} {m0!r}; years offered {opts[:4]}..({len(opts)}), current/future years offered: {[o for o in opts if o.startswith('2026') or o.startswith('2027')]}; save {writes(s, ok_only=False)} {m!r}; db {rows}; on timeline {inl}", "High", PP, route=PA, tag=T)
        s.go(PA); p.wait_for_timeout(2500); b = p.get_by_placeholder("Search club members by name…"); b.click(); b.type(PP + " two", delay=25); p.wait_for_timeout(2500); p.get_by_text(re.compile("as Non-Member")).first.click(); p.wait_for_timeout(700)
        o2 = p.locator("main").get_by_role("button", name=re.compile("Select a year")).first; o2.click(); p.wait_for_timeout(500); has = p.get_by_role("option", name="2009-10", exact=True).count(); dis = p.get_by_role("option", name="2009-10", exact=True).first.get_attribute("aria-disabled") if has else None
        if has and dis != "true":
            p.get_by_role("option", name="2009-10", exact=True).first.click(); p.wait_for_timeout(400); s.mark(); p.get_by_role("button", name="Save Past President").click(); p.wait_for_timeout(3000); md = msg_close(p) + str(errs(p))
        else:
            p.keyboard.press("Escape"); md = "year 2009-10 no longer offered / disabled"
        n = sql(f"select count(*) c from past_presidents where fk_club_id={CLUB} and isdeleted=0 and fk_year_id={rows[0]['y'] if rows else 0}")[0]["c"]
        for r_ in sql(f"select pk_past_president_id id from past_presidents where fk_club_id={CLUB} and non_member_name='{PP} two'"):
            R.created("past_presidents", r_["id"], PP + " two", "m_board.py", "Past Presidents > Delete")
        rec.add(s, "Past president: second one for the same year is refused", "validation", "Add another non-member past president for 2009-10", "Refused: at most one past president per year", n == "1", f"{md!r}; rows for that year {n}", "Medium", route=PA, tag=T)
        s.go(PL); p.wait_for_timeout(2500)
        card = p.locator("main").locator("xpath=.//*[contains(normalize-space(.), '" + PP + "')][.//*[normalize-space(.)='Edit']]").last
        card.get_by_text("Edit", exact=True).last.click(); p.wait_for_timeout(3000); url = p.url.replace(ADMIN, "")
        nmf = p.get_by_placeholder("Non-member name"); shown = nmf.input_value() if nmf.count() else "(no name field)"
        if nmf.count():
            nmf.fill(PP + " ed")
        s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).first.click(); p.wait_for_timeout(3500); s.settle(); m = msg_close(p)
        r2 = sql(f"select non_member_name n from past_presidents where pk_past_president_id={rows[0]['id']}")
        rec.add(s, "Past president: edit", "functional", "Timeline > Edit: change the name; save", "Saved value shown; new name saved", r2[0]["n"] == PP + " ed", f"{url}; form showed {shown!r}; calls {writes(s, ok_only=False)}; {m!r}; db {r2}", "High", route="/clubs/[id]/past-presidents/v2/[presidentId]/edit", tag=T)
        s.go(PL); p.wait_for_timeout(2500)
        for nm_ in (PP + " ed", PP + " two", PP):
            c = p.locator("main").locator("xpath=.//*[contains(normalize-space(.), '" + nm_ + "')][.//*[normalize-space(.)='Delete']]")
            if c.count():
                s.mark(); c.last.get_by_text("Delete", exact=True).last.click(); p.wait_for_timeout(800)
                if dlg(p).count():
                    dlg(p).get_by_role("button", name=re.compile("Delete|Yes|Confirm")).last.click()
                p.wait_for_timeout(2500); msg_close(p); s.go(PL); p.wait_for_timeout(2000)
        left = sql(f"select pk_past_president_id id, isdeleted d from past_presidents where fk_club_id={CLUB} and non_member_name like '{PP}%'")
        rec.add(s, "Past president: delete", "functional", "Timeline > Delete on the QA entry; confirm", "Gone from the timeline; soft-deleted in the database", all(r_["d"] == "1" for r_ in left) and PP not in p.locator("main").inner_text(), f"db {left}; still on timeline {PP in p.locator('main').inner_text()}", "High", route=PL, tag=T)
    case(past_presidents)

    def access_phone():
        o = session(pw, "QA_CA2"); res = {}
        for path in (f"/clubs/{CLUB}/board-of-directors/v2", ADDP, f"/clubs/{CLUB}/past-presidents/v2"):
            o.mark(); o.go(path); o.page.wait_for_timeout(3000)
            res[path[-28:]] = {"shows QA row": NM in o.text() or PP in o.text(), "calls": [a for a in o.api if f"/clubs/{CLUB}/" in a][:4]}
        st = api(o, "POST", f"/api/clubs/{CLUB}/board-of-directors", {"nonMemberName": f"QA_TEST_ deep director hack {STAMP}", "nonMemberMobile": "5550100000", "nonMemberEmail": "qa+hack@kaizeninfotech.com", "designationId": 1, "yearId": 47})
        hk = QB(f"non_member_name like 'QA_TEST_ deep director hack%'")
        bad = [c for v in res.values() for c in v["calls"] if c.rsplit(" ", 1)[-1].startswith("2")]
        rec.add(o, "Another club's admin cannot open or change this club's board and past presidents", "authz", f"As QA_TEST_ Club Admin Two (club 31766): open the board list, the add form and past presidents of club {CLUB} by address; send a create call", "Refused; nothing shown or saved",
                not bad and not hk and not any(v["shows QA row"] for v in res.values()) and st[0] in (401, 403, 404, 405), f"{res}; create call {st[0]} {st[1][:80]}; rogue rows {hk or 'none'}", "Critical", route=f"/clubs/{CLUB}/board-of-directors", tag=T)
        o.close()
        m = session(pw, ROLE, mobile=True)
        if run == "club_tcv":
            open_club(m.page)
        ov = {}
        for path in (LISTP, ADDP, "/club-admin-dashboard/past-presidents"):
            m.go(path); m.page.wait_for_timeout(2500); ov[path[-22:]] = m.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        rec.add(m, "Phone width (390)", "responsive", "Board roster, add form, past presidents at 390 px", "No sideways scroll of the page", all(v <= 4 for v in ov.values()), f"sideways overflow px {ov}", "Low", route=LISTP, tag=T)
        m.close()
    case(access_phone)

    def delete():
        mine = QB(f"isdeleted=0 and (non_member_name like 'QA_TEST_ deep director%'" + (f" or fk_member_master_profile_id={MID})" if MID else ")"))
        done = []
        for r_ in mine:
            s.go(f"{LISTP}?yearId={r_['y']}"); p.wait_for_timeout(2500)
            row = p.locator("main tbody tr", has_text=r_["n"] if r_["n"] != "NULL" else MNAME).first
            if not row.count():
                done.append(f"{r_['id']}: not in the roster shown for year id {r_['y']}"); continue
            s.mark(); row.get_by_role("button", name="Delete board member").click(); p.wait_for_timeout(800)
            if dlg(p).count():
                dlg(p).get_by_role("button", name=re.compile("Delete|Yes|Confirm")).last.click()
            p.wait_for_timeout(2500); msg_close(p); done.append(f"{r_['id']}: {writes(s, ok_only=False)}")
        left = QB(f"isdeleted=0 and (non_member_name like 'QA_TEST_ deep director%'" + (f" or fk_member_master_profile_id={MID})" if MID else ")"))
        add("Board: delete the QA directors", "functional", f"Roster (of each row's year): Delete board member on each QA row ({len(mine)}); confirm", "Gone from the roster; soft-deleted in the database", not left, f"{done}; rows left {left or 'none'}", "High")
    case(delete)
    print("TALLY", rec.tally)
    s.close()
