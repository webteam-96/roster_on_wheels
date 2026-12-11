"""Prospective members: notification settings (QA accounts only), prospect create / validate / edit / stage / owner, follow-up task for a QA member, delete.
usage: python m_prospects.py club_admin | club_tcv      (club_tcv: Thane City View as Super Admin; there no notification setting is changed and no task is assigned)"""
import sys, re, json, time, traceback
from common import *

run = sys.argv[1]
CLUB = 1 if run == "club_tcv" else 31753
T = "T" if run == "club_tcv" else ""
ROLE = "super_admin" if run == "club_tcv" else "club_admin"
VIA = "Thane City View opened as Super Admin through Global Search > Open. " if run == "club_tcv" else "Signed in as the ROW Test Club admin. "
BASEP = f"/clubs/{CLUB}/rotary-network/potential-members/v2"
NAME = f"QA_TEST_ deep prospect {STAMP}"
MAIL = f"qa+deep+prospect+{STAMP}@kaizeninfotech.com"
QA_MEMBER = "QA_TEST_ Member One"   # member 2219, a QA account
rec = Rec("PRO", "rotary-network", ROLE, VIA)
Q = lambda where: sql(f"select pk_potential_member_id id, name, email, mobile_number, left(reference_details,60) ref, stage, fk_owner_member_id owner, left(notes,60) notes, isdeleted, fk_converted_member_id conv from potential_members where fk_club_id={CLUB} and {where}")


def dlg(p):
    return p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name=re.compile("^(OK|Ok|Close)$"))
        if ok.count():
            ok.last.click(); p.wait_for_timeout(500); return t
    return ""


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:400]); traceback.print_exc(limit=1)
        for _ in range(2):
            msg_close(s.page); s.page.keyboard.press("Escape")


def dump(p, n=900):
    print("DUMP", p.url[-60:], "|", p.locator("main").inner_text()[:n].replace(chr(10), " | "))
    print("  BTN", [b for b in p.locator("main button, main a").all_inner_texts() if b.strip()][:40])
    print("  IN", p.evaluate("""() => [...document.querySelectorAll('main input, main select, main textarea')].filter(e => e.offsetWidth).map(e => e.tagName + ':' + e.type + ':' + (e.getAttribute('aria-label') || e.placeholder || (e.closest('label')||{}).innerText || (e.id && (document.querySelector('label[for="' + e.id + '"]')||{}).innerText) || '').slice(0, 30))"""))


with sync_playwright() as pw:
    s = session(pw, ROLE); p = s.page
    if run == "club_tcv":
        open_club(p)
    R.remove(f"DEEP-MEM-PRO{T}-")
    add = lambda *a, **k: rec.add(s, *a, tag=T, route=k.pop("route", BASEP), **k)
    prev = {}

    def boxes_of(p):
        """The settings checkboxes with the first line of the text next to each (they carry no usable label)."""
        names = p.evaluate("() => [...document.querySelectorAll('main input[type=checkbox]')].map(e => ((e.closest('label') || e.parentElement.parentElement).innerText || '').split(String.fromCharCode(10))[0].trim())")
        cbs = p.locator('main input[type=checkbox]')
        return names, cbs

    def setcb(el, want):
        if el.is_checked() != want:
            el.evaluate("e => e.click()")

    def settings():
        s.go(BASEP + "/follow-ups"); p.wait_for_timeout(2500)
        names, cbs = boxes_of(p)
        state = {n_: cbs.nth(i).is_checked() for i, n_ in enumerate(names)}
        prev.update(state)
        for i, n_ in enumerate(names):
            setcb(cbs.nth(i), n_.startswith("In the app") or n_ == QA_MEMBER)
        s.mark(); p.get_by_role("button", name="Save settings").click(); p.wait_for_timeout(2500); m = msg_close(p)
        st = sql(f"select to_president, to_membership_chair, by_in_app, by_email from prospect_notify_settings where fk_club_id={CLUB}")
        mem = sql(f"select fk_member_id from prospect_notify_members where fk_club_id={CLUB}")
        s.go(BASEP + "/follow-ups"); p.wait_for_timeout(2500); names2, cbs2 = boxes_of(p); again = {n_: cbs2.nth(i).is_checked() for i, n_ in enumerate(names2)}
        want = {n_: (n_.startswith("In the app") or n_ == QA_MEMBER) for n_ in names}
        add("New prospect notifications: settings", "functional", f"Follow-ups and notifications: untick Club President, Membership Chair and Email; keep In the app; tick only {QA_MEMBER}; Save settings; reload", "Settings saved and shown again after reload",
            bool(st) and st[0]["by_email"] == "0" and st[0]["to_president"] == "0" and [x["fk_member_id"] for x in mem] == ["2219"] and again == want, f"before: {state}; calls {writes(s, ok_only=False)}; {m!r}; db {st} members {mem}; shown again as saved: {again == want}", "High", route=BASEP + "/follow-ups")
    if run == "club_admin":
        case(settings)

    def validate():
        s.go(BASEP + "/add"); p.wait_for_timeout(2000)
        s.mark(); p.get_by_role("button", name="Add Potential Member").click(); p.wait_for_timeout(1500); m0 = msg_close(p); e0 = [x for x in p.locator("main [class*=rose], main [class*=error], main [role=alert]").all_inner_texts() if x.strip()][:4]; w0 = writes(s)
        p.get_by_placeholder("Full name").fill("P" * 400); ln = len(p.get_by_placeholder("Full name").input_value())
        p.get_by_placeholder("email@example.com").fill("not-an-email"); p.get_by_placeholder("+1 555 123 4567").fill("abc-phone-" + "9" * 40); ph = p.get_by_placeholder("+1 555 123 4567").input_value()
        p.get_by_placeholder("Full name").fill(f"QA_TEST_ deep prospect bad {STAMP}")
        s.mark(); p.get_by_role("button", name="Add Potential Member").click(); p.wait_for_timeout(2000); m1 = msg_close(p); e1 = [x for x in p.locator("main [class*=rose], main [class*=error], main [role=alert]").all_inner_texts() if x.strip()][:4]
        bad = Q(f"name='QA_TEST_ deep prospect bad {STAMP}'")
        if bad:
            R.created("potential_members", bad[0]["id"], bad[0]["name"], "m_prospects.py validation", "deleted at the end")
        add("Prospect: empty form, long name, wrong email and phone", "validation", "Add Potential Member with nothing filled; then a 400-character name; email 'not-an-email'; phone 'abc-phone-' + 40 digits", "Empty form refused; name has a length limit; wrong email and phone refused",
            not w0 and ln <= 200 and not bad, f"empty: writes {w0 or 'none'} messages {e0} {m0!r}; name kept {ln} chars; phone field kept {ph[:20]!r} ({len(ph)}); bad save: {writes(s, ok_only=False)} {e1} {m1!r}; saved row {bad or 'none'}", "Medium", route=BASEP + "/add")
    case(validate)

    def create():
        s.go(BASEP + "/add"); p.wait_for_timeout(2000)
        p.get_by_placeholder("Full name").fill(NAME); p.get_by_placeholder("email@example.com").fill(MAIL); p.get_by_placeholder("+1 555 123 4567").fill("+15550107021")
        p.get_by_placeholder(re.compile("Who referred")).fill("QA_TEST_ referred by " + XSS)
        sel = p.locator("main select"); sel.nth(0).select_option(label="Contacted")
        owners = sel.nth(1).locator("option").all_inner_texts()
        if run == "club_admin":
            sel.nth(1).select_option(label=QA_MEMBER)
        p.get_by_placeholder(re.compile("Conversations")).fill("QA_TEST_ notes " + XSS + " Ünïcödé 日本語")
        s.mark(); p.get_by_role("button", name="Add Potential Member").dblclick(); p.wait_for_timeout(4000); s.settle(); m = msg_close(p)
        rows = Q(f"name='{NAME}'")
        for r_ in rows:
            R.created("potential_members", r_["id"], NAME, "m_prospects.py", "Potential Members > Delete")
        posts = [a for a in writes(s) if a.startswith("POST")]
        s.go(BASEP); p.wait_for_timeout(2500); main = p.locator("main").inner_text()
        ok = len(rows) == 1 and rows[0]["email"] == MAIL and rows[0]["stage"].lower() == "contacted" and XSS in rows[0]["ref"] and (run != "club_admin" or rows[0]["owner"] == "2219") and NAME in main and "<img" in main
        add("Create a prospect with every field", "functional", "Add Potential Member: name, email, mobile, reference and notes with script text, stage Contacted, owner " + (QA_MEMBER if run == "club_admin" else "left empty (real members)") + "; double-click the button", "One row saved with the typed values; listed; script text shown as text",
            ok, f"posts {posts}; {m!r}; db {rows}; owners offered {owners[:12]}; in list {NAME in main}; script as text {'<img' in main}", "High", NAME, route=BASEP + "/add")
        add("Double click on Add Potential Member", "validation", "Same form: double-click the button", "One prospect only", len(rows) == 1, f"{len(posts)} create calls; {len(rows)} rows", "High", route=BASEP + "/add")
        if run == "club_admin" and rows:
            time.sleep(3)
            nt = sql(f"select fk_member_id, kind, title, in_app, email_status from prospect_notifications where fk_potential_member_id={rows[0]['id']}")
            add("New prospect notification goes only to the chosen QA member", "functional", "After the prospect is added: read the notifications written for it", f"One in-app notification for {QA_MEMBER} (2219) and, as owner, at most an owner notice to the same member; no email; nobody else",
                bool(nt) and all(n_["fk_member_id"] == "2219" for n_ in nt) and all(n_["email_status"] in ("NULL", "none", "skipped", "off", "") or "sent" not in n_["email_status"].lower() for n_ in nt), f"notification rows: {nt or 'none written (a prospect added by the admin does not notify)'}", "Medium")
    case(create)

    def edit_and_tasks():
        rows = Q(f"name='{NAME}'"); pid = rows[0]["id"]
        s.go(BASEP); p.wait_for_timeout(2000)
        srch = p.get_by_placeholder(re.compile("Search name, email")); srch.fill(MAIL); p.get_by_role("button", name="Search", exact=True).click(); p.wait_for_timeout(2500); n1 = p.locator("main tbody tr").count(); f1 = NAME in p.locator("main").inner_text()
        s.go(f"{BASEP}/{pid}/edit"); p.wait_for_timeout(2500); dump(p, 700)
        back = {"name": p.get_by_placeholder("Full name").input_value(), "email": p.get_by_placeholder("email@example.com").input_value(), "stage": p.locator("main select").nth(0).evaluate("e => e.options[e.selectedIndex].text"), "ref": p.get_by_placeholder(re.compile("Who referred")).input_value()[:40]}
        p.get_by_placeholder("+1 555 123 4567").fill("+15550107022"); p.locator("main select").nth(0).select_option(label="Attended"); p.get_by_placeholder(re.compile("Conversations")).fill("QA_TEST_ notes edited"); p.get_by_placeholder(re.compile("Who referred")).fill("QA_TEST_ ref edited")
        s.mark(); p.get_by_role("button", name=re.compile("^(Save|Update)")).first.click(); p.wait_for_timeout(3500); s.settle(); m = msg_close(p)
        r2 = Q(f"pk_potential_member_id={pid}")
        add("Search and edit a prospect", "functional", "List: search by email; open Edit: the saved values are shown; change mobile, stage to Attended, reference, notes; save", "Search finds it; saved values shown; new values saved",
            f1 and n1 == 1 and back["name"] == NAME and back["stage"] == "Contacted" and r2[0]["mobile_number"].endswith("0107022") and r2[0]["stage"].lower() == "attended" and r2[0]["notes"] == "QA_TEST_ notes edited", f"search rows {n1} found {f1}; form showed {back}; calls {writes(s, ok_only=False)}; {m!r}; db {r2}", "High", route=BASEP + "/[potentialId]/edit")
        s.go(BASEP); p.wait_for_timeout(2000)
        fs = p.locator("main select").first; fs.select_option(label="Inquiry"); p.wait_for_timeout(2000); hid = NAME not in p.locator("main").inner_text(); fs.select_option(label="Attended"); p.wait_for_timeout(2000); shw = NAME in p.locator("main").inner_text()
        add("Stage filter", "functional", "List: stage Inquiry, then Attended", "Hidden under Inquiry, shown under Attended", hid and shw, f"hidden under Inquiry {hid}; shown under Attended {shw}", "Medium")
        if run != "club_admin":
            rec.add(s, "Follow-up task assigned to a member", "functional", "Not done in Thane City View", "", False, "", route=BASEP, blocked="a task notifies the assignee and this club's members are real people; done in ROW Test Club with the QA member", tag=T); return
        s.go(f"{BASEP}/{pid}/edit"); p.wait_for_timeout(2500)
        has = p.get_by_text("New task").count()
        if not has:
            s.go(BASEP + "/follow-ups"); p.wait_for_timeout(2500); has = p.get_by_text("New task").count(); dump(p, 500)
        where = p.url.replace(ADMIN, "")
        if not has:
            add("Follow-up task assigned to a member", "functional", "Look for 'New task' on the prospect's edit page and on Follow-ups", "A task can be created and assigned to a member", False, f"no 'New task' form on the edit page or on {where}", "High"); return
        box = p.locator("main").locator("xpath=.//*[normalize-space(text())='New task']/ancestor::*[.//button][1]")
        p.get_by_placeholder(re.compile("invite to the next meeting")).fill(f"QA_TEST_ deep task {STAMP} " + XSS)
        asel = p.locator("main select").filter(has=p.locator("option", has_text="Choose a member")).first; asel.select_option(label=QA_MEMBER)
        due = time.strftime("%Y-%m-%d", time.localtime(time.time() + 9 * 86400))
        d_ = p.locator('main input[type=date]')
        if d_.count():
            d_.last.fill(due)
        else:
            dd = p.locator('main input[placeholder="dd/mm/yyyy"]').last; dd.click(); p.keyboard.press("Control+A"); dd.type(time.strftime("%d%m%Y", time.localtime(time.time() + 9 * 86400)), delay=30); p.keyboard.press("Tab")
        s.mark(); p.get_by_role("button", name=re.compile("^(Add task|Create task|Save task|Add)$")).last.dblclick(); p.wait_for_timeout(3500); m = msg_close(p)
        tk = sql(f"select pk_task_id id, title, fk_assignee_member_id a, due_date, remind_days_before r, status from prospect_tasks where fk_potential_member_id={pid}")
        nt = sql(f"select fk_member_id, kind, in_app, email_status from prospect_notifications where fk_task_id in (select pk_task_id from prospect_tasks where fk_potential_member_id={pid})")
        for t_ in tk:
            R.created("prospect_tasks", t_["id"], t_["title"][:40], "m_prospects.py", "Follow-ups > Delete task")
        shown = "QA_TEST_ deep task" in p.locator("main").inner_text() and "<img" in p.locator("main").inner_text()
        add("Follow-up task assigned to a QA member", "functional", f"{where}: New task with script text in the title, assign to {QA_MEMBER}, due in 9 days; double-click the add button", "One task saved for member 2219 with the due date; listed as text; the assignee (only) is notified",
            len(tk) == 1 and tk[0]["a"] == "2219" and tk[0]["due_date"].startswith(due) and shown and all(n_["fk_member_id"] == "2219" for n_ in nt), f"calls {writes(s, ok_only=False)}; {m!r}; tasks {tk}; notifications {nt}; listed as text {shown}", "High", route=where)
        # the member sees it through the app API
        try:
            from qaenv import creds
            em, pwd = creds("QA_MEM1")
            tok = p.evaluate("""async ([u, e, w]) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: e, emailId: e, password: w})}); const j = await r.json().catch(() => ({})); return [r.status, j.token || j.accessToken || (j.data || {}).token || '']; }""", [BASE + "/api/mobile/auth/login", em, pwd])
            mine = p.evaluate("""async ([b, t, paths]) => { const out = {}; for (const x of paths) { const r = await fetch(b + x, {headers: {Authorization: 'Bearer ' + t}}); out[x] = [r.status, (await r.text()).slice(0, 300)]; } return out; }""", [BASE, tok[1], ["/api/mobile/prospect-tasks", "/api/prospect-tasks/mine", "/api/mobile/prospects/tasks", f"/api/clubs/{CLUB}/prospect-tasks/mine"]]) if tok[1] else {}
            seen = {k: v[0] for k, v in mine.items()}; hit = [k for k, v in mine.items() if "QA_TEST_ deep task" in v[1]]
            add("The assigned member sees the task (app API)", "functional", f"Sign in as {QA_MEMBER} through the app login; read 'my prospect tasks'", "The task is in the member's list", bool(hit), f"app login {tok[0]}; endpoints tried {seen}; task found at {hit or 'none'}", "Medium", blocked="" if hit or tok[0] != 200 else "could not find the member-side endpoint by guessing; needs the app to confirm")
        except Exception as e:
            print("member check error", str(e)[:200])
        s.go(BASEP + "/follow-ups"); p.wait_for_timeout(2500); lst = "QA_TEST_ deep task" in p.locator("main").inner_text()
        b = p.get_by_role("button", name=re.compile("^Delete task QA_TEST_ deep task"))
        btns = [x for x in p.locator("main tbody tr", has_text="QA_TEST_ deep task").first.locator("button").all_inner_texts()] if lst else []
        s.mark(); b.first.click(); p.wait_for_timeout(800)
        if dlg(p).count():
            dlg(p).get_by_role("button", name=re.compile("Delete|Yes|Confirm")).last.click()
        p.wait_for_timeout(2500); msg_close(p)
        left = sql(f"select count(*) c from prospect_tasks where fk_potential_member_id={pid}")[0]["c"]
        add("Follow-ups list shows the task; delete it", "functional", "Follow-ups and notifications: the task is listed with prospect, assignee, due date; Delete task", "Listed; deleted from the database", lst and left == "0", f"listed {lst}; row buttons {btns}; calls {writes(s, ok_only=False)}; tasks left {left}", "High", route=BASEP + "/follow-ups")
    case(edit_and_tasks)

    def access_phone():
        rows = Q(f"name='{NAME}'"); pid = rows[0]["id"]
        o = session(pw, "QA_CA2")
        c = {"list": api(o, "GET", f"/api/clubs/{CLUB}/potential-members"), "tasks": api(o, "GET", f"/api/clubs/{CLUB}/prospect-tasks"), "settings": api(o, "GET", f"/api/clubs/{CLUB}/prospect-notify-settings")}
        o.go(f"{BASEP}/{pid}/edit"); o.page.wait_for_timeout(3000); shown = MAIL in o.page.content() or NAME in o.text()
        o.mark(); o.go(BASEP); o.page.wait_for_timeout(3000); lst = NAME in o.text(); apis = [a for a in o.api if "potential" in a.lower() or "prospect" in a.lower()]
        still = Q(f"pk_potential_member_id={pid}")
        rec.add(o, "Another club's admin cannot see this club's prospects", "authz", f"As QA_TEST_ Club Admin Two (club 31766): open the prospect list and the edit page of club {CLUB} by address; call the list API", "Refused; the prospect's name and email are not shown",
                not shown and not lst and all(a.rsplit(' ', 1)[-1] in ('401', '403', '404') for a in apis) and still[0]["name"] == NAME, f"edit page shows the prospect {shown}; list shows it {lst}; page calls {apis[:6]}; guessed API paths {dict((k, v[0]) for k, v in c.items())}", "Critical", route=BASEP, tag=T)
        o.close()
        m = session(pw, ROLE, mobile=True)
        if run == "club_tcv":
            open_club(m.page)
        ov = {}
        for path in (BASEP, BASEP + "/add"):
            m.go(path); m.page.wait_for_timeout(2500); ov[path[-8:]] = m.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        rec.add(m, "Phone width (390)", "responsive", "Prospect list and add form at 390 px", "No sideways scroll of the page", all(v <= 4 for v in ov.values()), f"sideways overflow px {ov}", "Low", route=BASEP, tag=T)
        m.close()
    case(access_phone)

    def delete():
        s.go(BASEP); p.wait_for_timeout(2500)
        for r_ in Q(f"name like 'QA_TEST_ deep prospect%{STAMP}' and isdeleted=0"):
            row = p.locator("main tbody tr", has_text=r_["name"]).first
            mk = row.get_by_role("button", name="Make member").count()
            s.mark(); row.get_by_role("button", name="Delete potential member").click(); p.wait_for_timeout(800); t = dlg(p).inner_text().replace(chr(10), " | "); dlg(p).get_by_role("button", name=re.compile("Delete|Yes|Confirm")).last.click(); p.wait_for_timeout(2500); msg_close(p)
        left = Q(f"name like 'QA_TEST_ deep prospect%{STAMP}'"); ui = NAME in p.locator("main").inner_text()
        add("Delete the prospect", "functional", "List: Delete potential member; confirm", "Gone from the list; soft-deleted in the database", not ui and all(r_["isdeleted"] == "1" for r_ in left), f"confirm {t[:140]!r}; calls {writes(s, ok_only=False)}; Make member offered on the row: {bool(mk)}; db {left}; still listed {ui}", "High")
        if run == "club_admin" and prev:
            s.go(BASEP + "/follow-ups"); p.wait_for_timeout(2500); names, cbs = boxes_of(p)
            for i, n_ in enumerate(names):
                if n_ in prev:
                    setcb(cbs.nth(i), prev[n_])
            p.get_by_role("button", name="Save settings").click(); p.wait_for_timeout(2500); msg_close(p)
            print("settings restored to", {k: v for k, v in prev.items() if v}, "->", sql(f"select to_president, to_membership_chair, by_in_app, by_email from prospect_notify_settings where fk_club_id={CLUB}"), sql(f"select fk_member_id from prospect_notify_members where fk_club_id={CLUB}"))
    case(delete)
    print("TALLY", rec.tally)
    s.close()
