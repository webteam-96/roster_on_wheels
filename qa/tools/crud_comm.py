"""Hand-written browser cases: Announcements and Upcoming Events (Communication). Create, validate, edit, delete own QA_TEST_ record.

usage: python qa/tools/crud_comm.py club_admin | club_tcv
club_admin = web@ on ROW Test Club (31753); club_tcv = Thane City View (club 1) through Super Admin > Global Search > Open.
"Notify members via Email" is never ticked: real people are members of these clubs.
"""
import re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from ui import Session, sync_playwright, ADMIN, open_club
import results as R

run = sys.argv[1]
CLUB = "1" if run == "club_tcv" else "31753"
TAG = {"club_tcv": "TC", "district_admin": "DA"}.get(run, "CA")
VIA = {"club_tcv": "Thane City View opened as Super Admin through Global Search > Open. ", "district_admin": "Signed in as District Admin of 5656. "}.get(run, "Signed in as the ROW Test Club admin. ")
BASE_ = "/districts/1" if run == "district_admin" else f"/clubs/{CLUB}"
LIST = "/district-admin-dashboard/communication" if run == "district_admin" else "/club-admin-dashboard/communication"
ROLE = "district_admin" if run == "district_admin" else "club_admin"
STAMP = time.strftime("%H%M%S")
XSS = "<img src=x onerror=alert(1)>"
FORMS = {
    "announcements": dict(module="announcements", save="Save Announcement", tab="announcements", title_ph="Announcement title", desc_ph="Describe the announcement"),
    "upcoming-events": dict(module="upcoming-events", save="Save Event", tab="events", title_ph="Event title", desc_ph="Describe the event"),
    "newsletters": dict(module="newsletters", save="Save Newsletter", tab="newsletters", title_ph="Newsletter title", desc_ph=None, expiry=False),
    "documents": dict(module="documents", save="Save Document", tab="documents", title_ph="Document title", desc_ph=None),
}


def add(s, f, n, feature, category, steps, expected, ok, actual, sev="Medium", data="", writes=True):
    cid = f"CRUD-{TAG}-{f['module'][:3].upper()}-{n:02d}"
    R.add(case_id=cid, module=f["module"], feature=feature, route=(f"/districts/[id]/{f['module']}/v2/add" if run == "district_admin" else f"/clubs/[id]/{f['module']}/v2/add") if n < 7 else LIST, role=ROLE, category=category,
          steps=VIA + steps, test_data=data, expected=expected, actual=actual[:400], status="PASS" if ok else "FAIL", severity="" if ok else sev,
          api_calls=s.calls(writes_only=writes) or "no write call", screenshot=s.shot(f["module"], cid))


def writes(s, frag):
    return [a for a in s.api if not a.startswith("GET") and frag in a and a.rsplit(" ", 1)[-1].startswith("2")]


def fill_dates(p, kind):
    future = time.strftime("%Y-%m-%dT10:00", time.localtime(time.time() + 20 * 86400))
    later = time.strftime("%Y-%m-%dT10:00", time.localtime(time.time() + 25 * 86400))
    now = time.strftime("%Y-%m-%dT10:00", time.localtime(time.time() + 86400))  # publish tomorrow: the app refuses a publish time in the past
    if kind == "upcoming-events":
        dl = p.locator('input[type="datetime-local"]')
        for i, v in enumerate((future, now, later)):
            dl.nth(i).fill(v)
    else:
        d = p.locator('input[placeholder="dd/mm/yyyy"]')
        for i, off in list(enumerate((1, 25)))[:d.count()]:
            if True:
                d.nth(i).click(); p.keyboard.press("Control+A"); d.nth(i).type(time.strftime("%d%m%Y", time.localtime(time.time() + off * 86400)), delay=30); p.keyboard.press("Tab")
        t = p.locator('input[type="time"]')
        for i in range(t.count()):
            if not t.nth(i).input_value():
                t.nth(i).fill("10:00")


def extras(p, kind):
    if kind == "newsletters":
        p.locator('input[type="url"]').fill("https://example.org/QA_TEST_newsletter")
    if kind == "documents":
        p.locator('input[type="file"]').first.set_input_files(str(Path(__file__).resolve().parents[1] / "tmp" / "QA_TEST_doc.pdf"))
        p.wait_for_timeout(2500)


def run_module(s, kind):
    f, p = FORMS[kind], s.page
    url = f"{BASE_}/{kind}/v2/add"
    api = f"/{kind}" if kind != "upcoming-events" else "vent"
    title = f"QA_TEST_ {kind[:5]} {TAG} {STAMP}"
    dtitle = f"QA_TEST_ {kind[:5]} {TAG} dates"
    save = lambda: p.get_by_role("button", name=f["save"]).click()

    # 1 empty submit
    s.go(url); s.mark(); save(); p.wait_for_timeout(1500)
    w = writes(s, "/api/")
    add(s, f, 1, "Empty form is refused", "validation", f"Open {url}; click '{f['save']}' with nothing filled", "Not saved; Title is marked required", not w and "/add" in p.url,
        ("nothing saved; " if not w else "SAVED: " + str(w)) + "messages: " + " | ".join(t.strip() for t in p.locator('[role=alert], .text-error, [class*=error]').all_inner_texts()[:4] if t.strip())[:200], "High", "(empty)")

    # 2 max length
    s.go(url); t = p.get_by_placeholder(f["title_ph"]); t.fill("A" * 120)
    got = len(t.input_value())
    add(s, f, 2, "Title length limit", "validation", f"Open {url}; paste 120 characters in Title", "Stops at 50 characters", got <= 50, f"field holds {got} characters", "Low", "120 x 'A'", writes=False)

    # 3 expiry before publish (events: expiry before event date)
    if f.get("expiry", True):
      s.go(url); p.get_by_placeholder(f["title_ph"]).fill(dtitle); fill_dates(p, kind); extras(p, kind)
      if kind == "upcoming-events":
          p.locator('input[type="datetime-local"]').nth(2).fill(time.strftime("%Y-%m-%dT10:00", time.localtime(time.time() - 5 * 86400)))
      else:
          d = p.locator('input[placeholder="dd/mm/yyyy"]').nth(1); d.click(); p.keyboard.press("Control+A"); d.type(time.strftime("%d%m%Y", time.localtime(time.time() - 5 * 86400)), delay=30); p.keyboard.press("Tab")
      s.mark(); save(); p.wait_for_timeout(2000); s.settle(6000)
      w = writes(s, "/api/")
      add(s, f, 3, "Expiry before publish date is refused", "validation", f"Open {url}; fill Title; set Expiry 5 days in the past; save", "Not saved; message about the dates", not w,
          "refused" if not w else "SAVED with expiry before publish: " + "; ".join(w), "Medium", "expiry = today - 5 days")
      if w:
          R.created(kind, "; ".join(w), dtitle, f"crud_comm.py {run} case 3", "delete in Communication list (title starts QA_TEST_)")

    # 4 happy path + script text + 5 double click
    s.go(url); p.get_by_placeholder(f["title_ph"]).fill(title)
    if f["desc_ph"]:
        p.get_by_placeholder(re.compile(f["desc_ph"])).fill(f"QA_TEST_ body. {XSS} Ünïcödé 日本語 ' \" & <b>bold</b>")
    fill_dates(p, kind)
    extras(p, kind)
    for c in p.get_by_label(re.compile("Notify members via Email")).all():
        if c.is_checked():
            c.uncheck()
    s.mark(); dlg = []
    p.on("dialog", lambda d: dlg.append(d.message))
    b = p.get_by_role("button", name=f["save"])
    b.dblclick(); p.wait_for_timeout(2500); s.settle(10000)
    w = writes(s, "/api/")
    posts = [a for a in w if a.startswith("POST") and "upload" not in a.lower()]
    saved = bool(posts)
    add(s, f, 4, "Create with valid data", "happy path", f"Open {url}; fill Title, Description (with special characters and a script tag), dates; leave email off; save", "Saved; returns to the list; success message", saved,
        f"write calls: {w or 'none'}; now at {p.url.replace(ADMIN, '')[:90]}", "High", title)
    add(s, f, 5, "Double click on Save", "state", "Same form: double-click the Save button", "One record only", len(posts) <= 1, f"{len(posts)} create calls sent: {posts}", "Medium", title)
    if saved:
        R.created(kind, "; ".join(posts), title, f"crud_comm.py {run}", "deleted by case 9 of the same run; if still present delete in Communication list")
    if not saved:
        return

    # 6 shows in list, script text inert
    s.go(f"{LIST}?tab={f['tab']}&status=all"); p.wait_for_timeout(1500)
    box = p.locator('main input[type=search]:visible, main input[placeholder*="earch"]:visible').first
    if box.count():
        box.fill(title); p.wait_for_timeout(1500); s.settle(6000)
    n = p.get_by_text(title, exact=False).count()
    add(s, f, 6, "New record shows in the list", "cross-module", f"Open Communication > {f['tab']}; search the title", "Listed once (twice would mean the double click saved two)", n >= 1 and not dlg,
        f"{n} matches on screen; script dialog: {dlg or 'none'}", "High" if dlg else "Medium", title, writes=False)

    # 7 edit
    try:
        row = p.locator("main li").filter(has_text=title).first
        row.get_by_role("button", name="Row actions").click(); p.wait_for_timeout(600)
        p.locator("[role=dialog], [role=menu]").get_by_text("Edit", exact=True).click()
        p.wait_for_url(lambda u: "/edit" in u, timeout=15000); s.settle(8000)
        t = p.get_by_placeholder(f["title_ph"]); kept = t.input_value()
        t.fill(title + " ed"); s.mark()
        p.locator("main").get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(2500); s.settle(8000)
        w = writes(s, "/api/")
        add(s, f, 7, "Edit own record", "CRUD", "Row actions > Edit; change the Title; save", "Form opens with the saved values; the change is saved", kept == title and bool(w), f"title loaded in edit form: '{kept}'; write calls: {w or 'none'}", "High", title + " ed")
        title2 = title + " ed" if w else title
    except Exception as ex:
        add(s, f, 7, "Edit own record", "CRUD", "Row actions > Edit", "Edit form opens", False, "could not reach the edit form: " + str(ex)[:200], "Medium")
        title2 = title

    # 8 delete (cancel, then confirm)
    try:
        s.go(f"{LIST}?tab={f['tab']}&status=all"); p.wait_for_timeout(1500)
        box = p.locator('main input[type=search]:visible, main input[placeholder*="earch"]:visible').first
        if box.count():
            box.fill(title); p.wait_for_timeout(1500); s.settle(6000)
        seen = p.get_by_text(title2, exact=False).count()
        deleted = 0
        base = f"QA_TEST_ {kind[:5]} {TAG}"  # also clears leftovers of earlier runs and a duplicate from the double click
        if box.count():
            box.fill(base); p.wait_for_timeout(1500); s.settle(6000)
        for _ in range(8):
            row = p.locator("main li").filter(has_text=base).first
            if not row.count():
                break
            row.get_by_role("button", name="Row actions").click(); p.wait_for_timeout(600)
            s.mark(); p.locator("[role=dialog], [role=menu]").get_by_text("Delete", exact=True).click(); p.wait_for_timeout(800)
            c = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last
            if c.count():
                c.click()
            p.wait_for_timeout(2000); s.settle(8000)
            deleted += bool([a for a in s.api if a.startswith("DELETE") and a.rsplit(" ", 1)[-1].startswith("2")])
        left = p.locator("main li").filter(has_text=base).count()
        add(s, f, 8, "Delete own record", "CRUD", "Row actions > Delete; confirm", "Asks to confirm; record leaves the list", deleted >= 1 and left == 0, f"edited title shown before delete: {seen >= 1}; {deleted} deleted; {left} still listed", "Medium", title2)
    except Exception as ex:
        add(s, f, 8, "Delete own record", "CRUD", "Row actions > Delete", "Deleted", False, "could not delete through the screen: " + str(ex)[:200] + " (record left in place, logged in created-records.json)", "Medium")


for _k in sys.argv[2:] or list(FORMS):
    R.remove(f"CRUD-{TAG}-{FORMS[_k]['module'][:3].upper()}-")
with sync_playwright() as pw:
    s = Session(pw, "super_admin" if run == "club_tcv" else ROLE)
    if run == "club_tcv":
        open_club(s.page)
    for k in sys.argv[2:] or list(FORMS):
        try:
            run_module(s, k)
        except Exception as ex:
            print("ERR", k, str(ex)[:300], flush=True)
    s.close()
