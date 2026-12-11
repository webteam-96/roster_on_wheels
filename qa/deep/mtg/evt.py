"""Calendar extras: event types, save as template, new from template, recurring events (weekly x4, delete this one / this and later).
usage: python evt.py ca | tcv     (ca = ROW Test Club as club admin; tcv = Thane City View through Super Admin > Global Search > Open)
Publish dates are 25+ days ahead and 'Notify members via Email' is never ticked, so nothing reaches members before the rows are deleted."""
from common import *
run = sys.argv[1]
CLUB = 31753 if run == "ca" else 1
ROLE = "club_admin" if run == "ca" else "super_admin"
VIA = "" if run == "ca" else "Thane City View opened as Super Admin through Global Search > Open. "
rec = Rec("EVT" if run == "ca" else "EVC", "upcoming-events", ROLE, VIA)
LIST, ADD = f"/clubs/{CLUB}/upcoming-events/v2", f"/clubs/{CLUB}/upcoming-events/v2/add"
IMG = str(STATE / "QA_TEST_img.png")
TYPE, TPL, TITLE, TITLE2 = f"QA_TEST_ deep type {STAMP}", f"QA_TEST_ deep tpl {STAMP}", f"QA_TEST_ deep ev {STAMP}", f"QA_TEST_ deep evT {STAMP}"
dt = lambda off, hm="10:00": time.strftime("%Y-%m-%dT", time.localtime(time.time() + off * 86400)) + hm
qt = f"select pk_event_type_id id, name, isdeleted from upcoming_event_types where fk_club_id={CLUB} and name like 'QA_TEST_ deep type {STAMP}%'"
qp = f"select pk_template_id id, name, title, venue, registration_link link, fk_event_type_id type, start_time, image_path from upcoming_event_templates where fk_club_id={CLUB} and name like 'QA_TEST_ deep tpl {STAMP}%'"
qe = f"select pk_upcoming_event_id id, Title, EventDate, PublishDate, EventVenue, fk_event_type_id type, series_id, IsSendEmail mail, isdeleted from upcoming_events where fk_club_id={CLUB} and Title like 'QA_TEST_ deep ev {STAMP}%' order by EventDate"
live = lambda: [x for x in sqlrows(qe) if x["isdeleted"] == "0"]

with sync_playwright() as pw:
    s = S(pw, ROLE); p = s.page; hook_bodies(s)
    if run == "tcv":
        open_club(p)
    try:
        def types():
            s.go(LIST); p.wait_for_timeout(1000)
            box = p.get_by_label("New event type"); addb = box.locator("xpath=following-sibling::button").first
            onmenu = p.locator("nav, aside").get_by_text(re.compile("Upcoming Events|Calendar")).count()
            rec.add(s, "Open the events list with the Event types and Event templates panels", "functional", f"Open {LIST} by address (the Communication page list is the one on the menu; this list holds the type and template panels)", "Both panels show", box.count() == 1 and p.get_by_text("Event templates").count() >= 1,
                    f"type box {box.count()}; templates panel {p.get_by_text('Event templates').count()}; menu entries naming it: {onmenu}", route=LIST)
            rec.add(s, "Empty type name is refused", "validation", "Event types: Add with an empty name", "Add is disabled", addb.is_disabled(), f"Add disabled: {addb.is_disabled()}", "Medium", route=LIST)
            box.fill("T" * 200); n = len(box.input_value())
            rec.add(s, "Type name length limit", "validation", "Paste 200 characters", "Stops at 60", n <= 60, f"field holds {n}", "Low", route=LIST)
            box.fill(TYPE); s.mark(); addb.dblclick(); p.wait_for_timeout(2000); dlgok(p)
            box.fill(TYPE); p.wait_for_timeout(200)
            if not addb.is_disabled():
                addb.click(); p.wait_for_timeout(1500)
            dup = dlgok(p)
            box.fill(f"{TYPE} {XSS}"[:60]); addb.click(); p.wait_for_timeout(1500); dlgok(p)
            r = [x for x in sqlrows(qt) if x["isdeleted"] == "0"]
            for x in r:
                R.created("upcoming_event_types", x["id"], x["name"], f"evt.py {run}", "removed in the same run")
            plain = [x for x in r if x["name"] == TYPE]
            rec.add(s, "Add an event type; double click and a second Add of the same name keep one", "functional", f"Type '{TYPE}': double-click Add, then Add the same name again; then a second type with script text in the name", "One row per name; script text inert",
                    len(plain) == 1 and len(r) == 2 and not s.dialogs, f"SQL {r}; message on the repeat: '{dup}'; dialogs {s.dialogs}", "Medium", TYPE, route=LIST)
            li = p.locator("li").filter(has_text=TYPE).first
            acts = [b.get_attribute("aria-label") or b.inner_text() for b in li.get_by_role("button").all()]
            rec.add(s, "Rename an event type", "functional", "Look for an edit / rename action on a type row", "A type can be renamed (CRUD)", any(re.search("dit|ename", a) for a in acts), f"actions on a type row: {acts}", "Medium", route=LIST)
        tryit(rec, s, "Event types", types, LIST)

        def fill(title, with_type=True):
            p.get_by_placeholder("Event title").fill(title)
            p.get_by_placeholder(re.compile("Describe the event")).fill(f"QA_TEST_ body {XSS}")
            d = p.locator('input[type="datetime-local"]')
            for i, v in enumerate((dt(30), dt(25), dt(31))):
                d.nth(i).fill(v)
            p.get_by_placeholder("Venue name or address").fill("QA_TEST_ venue hall 5")
            p.get_by_placeholder("https://www.google.com/").fill("https://example.org/QA_TEST_reg")
            if with_type:
                p.locator("main select").filter(has=p.locator("option", has_text="No type")).select_option(label=TYPE)
            for c in p.get_by_label(re.compile("Notify members via Email")).all():
                if c.is_checked():
                    c.uncheck()

        def recurring():
            s.go(ADD); p.wait_for_timeout(800); fill(TITLE)
            p.locator("main input[type=file]").first.set_input_files(IMG); p.wait_for_timeout(1500)
            crop = p.locator("[role=dialog]").filter(has_text="Crop Event Image")
            if crop.count():
                crop.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2000)
            tn = p.get_by_label("Template name"); tb = p.get_by_role("button", name="Save template")
            rec.add(s, "Template without a name is refused", "validation", "Save as template with an empty name", "Save template is disabled", tb.is_disabled(), f"disabled: {tb.is_disabled()}", "Medium", route=ADD)
            tn.fill(TPL); s.mark(); tb.dblclick(); p.wait_for_timeout(2500); m = dlgok(p)
            r = sqlrows(qp)
            for x in r:
                R.created("upcoming_event_templates", x["id"], TPL, f"evt.py {run}", "deleted in the same run")
            ok = len(r) == 1 and r[0]["title"] == TITLE and "venue hall 5" in r[0]["venue"] and "example.org" in r[0]["link"] and r[0]["type"] != "NULL" and r[0]["start_time"].startswith("10:00")
            rec.add(s, "Save as template keeps title, venue, link, type, start time and image", "functional", "Fill the event form (type, title, description, dates, venue, link, image); Template name; double-click Save template", "One template row with those values",
                    ok and r[0]["image_path"] != "NULL", f"message '{m}'; SQL {r}", "High", TPL, route=ADD)
            rep = p.get_by_label("Repeats"); rep.select_option(label="Every week"); p.wait_for_timeout(300)
            cnt = p.get_by_label("Number of events"); cnt.fill("99"); s.mark(); p.get_by_role("button", name="Save Event").click(); p.wait_for_timeout(2500); m = dlgok(p)
            n99 = len(live())
            rec.add(s, "99 repeats are refused (2 to 26)", "validation", "Repeats = Every week, Number of events = 99, Save Event", "Refused, nothing saved", n99 == 0, f"message '{m}'; rows saved {n99}", "High", route=ADD)
            if n99:
                return
            if "/add" not in p.url:
                s.go(ADD); fill(TITLE); p.get_by_label("Repeats").select_option(label="Every week")
            p.get_by_label("Number of events").fill("4")
            s.mark(); p.get_by_role("button", name="Save Event").dblclick(); p.wait_for_timeout(4000); s.settle(8000); m = dlgok(p)
            r = live()
            for x in r:
                R.created("upcoming_events", x["id"], TITLE, f"evt.py {run}", "deleted in the same run")
            days = [x["EventDate"][:10] for x in r]
            gaps = [(time.mktime(time.strptime(b, "%Y-%m-%d")) - time.mktime(time.strptime(a, "%Y-%m-%d"))) / 86400 for a, b in zip(days, days[1:])]
            ok = len(r) == 4 and len({x["series_id"] for x in r}) == 1 and r[0]["series_id"] != "NULL" and all(round(g) == 7 for g in gaps) and all(x["type"] != "NULL" and x["mail"] == "0" for x in r)
            rec.add(s, "Weekly repeat x4 saves four events one week apart (double click on Save)", "functional", "Repeats = Every week, Number of events = 4; double-click Save Event", "4 rows, one series, 7 days apart, each with the type, email off",
                    ok, f"message '{m}'; dates {days}; gaps {gaps}; series {[x['series_id'] for x in r]}; POSTs {len(wsucc(s, 'upcoming-events', 'POST'))}", "High", TITLE, route=ADD)
        tryit(rec, s, "Template + recurring", recurring, ADD)

        def from_template():
            s.go(ADD); p.wait_for_timeout(1000)
            sel = p.get_by_label("Start from a template")
            if not sel.count():
                rec.add(s, "New from template", "functional", "Open the add form after saving a template", "A 'Start from a template' choice shows", False, "no template choice on the form", "High", route=ADD); return
            sel.select_option(label=TPL); p.wait_for_timeout(800)
            got = dict(title=p.get_by_placeholder("Event title").input_value(), venue=p.get_by_placeholder("Venue name or address").input_value(), link=p.get_by_placeholder("https://www.google.com/").input_value(),
                       type=p.locator("main select").filter(has=p.locator("option", has_text="No type")).evaluate("e => e.options[e.selectedIndex].text"), date=p.locator('input[type="datetime-local"]').first.input_value())
            ok = got["title"] == TITLE and "venue hall 5" in got["venue"] and "example.org" in got["link"] and got["type"] == TYPE
            rec.add(s, "New from template fills the form", "functional", f"Add form > Start from a template = {TPL}", "Title, venue, link and type come from the template", ok, str(got), "High", route=ADD)
            p.get_by_placeholder("Event title").fill(TITLE2)
            d = p.locator('input[type="datetime-local"]')
            for i, v in enumerate((dt(40), dt(35), dt(41))):
                d.nth(i).fill(v)
            for c in p.get_by_label(re.compile("Notify members via Email")).all():
                if c.is_checked():
                    c.uncheck()
            s.mark(); p.get_by_role("button", name="Save Event").click(); p.wait_for_timeout(3500); s.settle(8000); m = dlgok(p)
            r = sqlrows(f"select pk_upcoming_event_id id, Title, EventVenue, RegistrationLink, fk_event_type_id type, ImagePath, series_id, isdeleted from upcoming_events where fk_club_id={CLUB} and Title='{TITLE2}'")
            for x in r:
                R.created("upcoming_events", x["id"], TITLE2, f"evt.py {run}", "deleted in the same run")
            rec.add(s, "Event made from a template is saved with the template's venue, link, type and image", "functional", "Change title and dates, Save Event", "One row, no series, venue/link/type/image from the template",
                    len(r) == 1 and "venue hall 5" in r[0]["EventVenue"] and r[0]["type"] != "NULL" and r[0]["series_id"] == "NULL" and r[0]["ImagePath"] not in ("NULL", ""), f"message '{m}'; SQL {r}", "High", TITLE2, route=ADD)
        tryit(rec, s, "New from template", from_template, ADD)

        def rows(title):
            s.go(LIST); p.wait_for_timeout(800); b = p.get_by_placeholder("Search title…"); b.fill(title); p.keyboard.press("Enter"); p.wait_for_timeout(1800); s.settle(5000)
            return p.locator("main tr").filter(has_text=title)

        def series_delete():
            rr = rows(TITLE); n = rr.count(); before = live()
            rec.add(s, "The four events are listed", "functional", "Events list, search the title", "4 rows", n == 4, f"{n} rows on screen, {len(before)} live in SQL", "High", route=LIST)
            if len(before) < 3:
                return
            # edit one occurrence only
            rr.first.get_by_role("button", name="Edit").or_(rr.first.get_by_role("link", name="Edit")).first.click(); p.wait_for_url(lambda u: "/edit" in u, timeout=20000); s.settle(); p.wait_for_timeout(1200)
            t = p.get_by_placeholder("Event title"); t.fill(TITLE + " one"); s.mark(); p.get_by_role("button", name=re.compile("Save|Update")).last.click(); p.wait_for_timeout(3000); s.settle(6000); dlgok(p)
            after = live(); changed = [x for x in after if x["Title"].endswith(" one")]
            rec.add(s, "Editing one event of a repeat changes only that one", "functional", "List > Edit on one of the four; change the title; save", "1 row renamed, 3 untouched", len(changed) == 1 and len(after) == 4, f"titles now {[x['Title'][-12:] for x in after]}", "High", route=f"/clubs/[id]/upcoming-events/v2/[eventId]/edit")
            # this one
            rr = rows(TITLE); s.mark(); rr.nth(0).get_by_role("button", name="Delete").click(); p.wait_for_timeout(700)
            dlg = p.locator("[role=alertdialog], [role=dialog]").last; cb = dlg.get_by_label(re.compile("Also delete the later events"))
            had = cb.count() == 1 and not cb.is_checked()
            dlg.get_by_role("button", name="Delete", exact=True).click(); p.wait_for_timeout(2500); m = dlgok(p)
            a1 = live()
            rec.add(s, "Delete 'this one' removes one event of the repeat", "functional", "List > Delete on one event; leave 'Also delete the later events of this repeat' unticked; Delete", "3 events left", had and len(a1) == 3, f"tick box offered and off: {had}; message '{m}'; live rows {len(a1)}", "High", route=LIST)
            # this and later: the middle one of what is left
            rr = rows(TITLE); target_txt = " ".join(rr.nth(1).inner_text().split())[:120]
            s.mark(); rr.nth(1).get_by_role("button", name="Delete").click(); p.wait_for_timeout(700)
            dlg = p.locator("[role=alertdialog], [role=dialog]").last; dlg.get_by_label(re.compile("Also delete the later events")).check()
            dlg.get_by_role("button", name="Delete", exact=True).click(); p.wait_for_timeout(2500); m = dlgok(p)
            a2 = live(); gone = [x for x in a1 if x["id"] not in {y["id"] for y in a2}]
            ok = bool(gone) and bool(a2) and len(gone) >= 1 and max(x["EventDate"] for x in a2) < min(x["EventDate"] for x in gone) if a2 and gone else False
            rec.add(s, "Delete 'this and later' removes that event and every later one, keeps the earlier", "functional", f"List > Delete on the row '{target_txt}'; tick 'Also delete the later events of this repeat'; Delete", "That event and the later ones gone; earlier ones stay",
                    ok and len(gone) in (1, 2), f"message '{m}'; removed dates {[x['EventDate'][:10] for x in gone]}; kept dates {[x['EventDate'][:10] for x in a2]}; calls {s.calls()}", "High", route=LIST)
            body = s.bodies.get(f"POST clubs/{CLUB}/upcoming-events") or {}
            if run == "ca" and a2:
                refused(rec, "Delete another club's event (this and later)", "DELETE", f"/api/clubs/{CLUB}/upcoming-events/{a2[0]['id']}?andLater=true", None, ("QA_CA2", "QA_AG2", "QA_MEM1"), route="DELETE /api/clubs/[id]/upcoming-events/[id]")
            # the rest
            for title in (TITLE, TITLE2):
                for _ in range(4):
                    rr = rows(title)
                    if not rr.count():
                        break
                    rr.first.get_by_role("button", name="Delete").click(); p.wait_for_timeout(700)
                    p.locator("[role=alertdialog], [role=dialog]").last.get_by_role("button", name="Delete", exact=True).click(); p.wait_for_timeout(2200); dlgok(p)
            left = live() + [x for x in sqlrows(f"select pk_upcoming_event_id id from upcoming_events where fk_club_id={CLUB} and Title='{TITLE2}' and isdeleted=0")]
            rec.add(s, "Delete the remaining QA events", "functional", "List > Delete on each remaining QA event", "None left live", not left, f"live rows left {len(left)}", "High", route=LIST)
        tryit(rec, s, "Series delete", series_delete, LIST)

        def panel_cleanup():
            s.go(LIST); p.wait_for_timeout(1200)
            if run == "ca":
                keys = [k for k in s.bodies if "event-t" in k]
                refused(rec, "Add an event type in another club", "POST", f"/api/clubs/{CLUB}/event-types", {"name": "QA_TEST_ deep type authz"}, ("QA_CA2", "QA_AG2", "QA_MEM1"), route="POST /api/clubs/[id]/event-types")
                tp = sqlrows(qp)
                if tp:
                    refused(rec, "Delete another club's event template", "DELETE", f"/api/clubs/{CLUB}/event-templates/{tp[0]['id']}", None, ("QA_CA2", "QA_MEM1"), route="DELETE /api/clubs/[id]/event-templates/[id]")
            s.mark(); b = p.get_by_role("button", name=f"Delete template {TPL}"); found = b.count()
            if found:
                b.first.click(); confirm(p); p.wait_for_timeout(1500); dlgok(p)
            r = sqlrows(qp)
            rec.add(s, "Delete the template", "functional", "Event templates panel > delete on the QA template", "Row gone", not r, f"button found {found}; SQL rows left {len(r)}; calls {s.calls()}", "High", route=LIST)
            for x in [y for y in sqlrows(qt) if y["isdeleted"] == "0"]:
                b = p.get_by_role("button", name="Remove type " + x["name"], exact=True)
                if b.count():
                    b.first.click(); confirm(p); p.wait_for_timeout(1500); dlgok(p)
            r = [y for y in sqlrows(qt) if y["isdeleted"] == "0"]
            rec.add(s, "Remove the event types", "functional", "Event types panel > remove on both QA types", "Soft-deleted in SQL, gone from the panel", not r and p.get_by_text(TYPE).count() == 0, f"live rows left {len(r)}; still on screen {p.get_by_text(TYPE).count()}", "High", route=LIST)
            if run == "ca":
                s.mobile(); res = {}
                for path in (LIST, ADD):
                    s.go(path); p.wait_for_timeout(800); res[path] = s.overflow()
                rec.add(s, "Phone width 390", "responsive", "Events list (with panels) and add form at 390 wide", "No sideways overflow", all(v <= 4 for v in res.values()), f"px wider than the screen: {res}", "Low", route=LIST); s.mobile(False)
        tryit(rec, s, "Panels cleanup", panel_cleanup, LIST)
    finally:
        for x in sqlrows(f"select pk_upcoming_event_id id from upcoming_events where fk_club_id={CLUB} and Title like 'QA_TEST_ deep ev%' and isdeleted=0"):
            print("cleanup event", x, api("DELETE", f"/api/clubs/{CLUB}/upcoming-events/{x['id']}", ROLE)[0])
        for x in sqlrows(f"select pk_template_id id from upcoming_event_templates where fk_club_id={CLUB} and name like 'QA_TEST_ deep tpl%'"):
            print("cleanup template", x, api("DELETE", f"/api/clubs/{CLUB}/event-templates/{x['id']}", ROLE)[0])
        for x in sqlrows(f"select pk_event_type_id id from upcoming_event_types where fk_club_id={CLUB} and name like 'QA_TEST_ deep type%' and isdeleted=0"):
            print("cleanup type", x, api("DELETE", f"/api/clubs/{CLUB}/event-types/{x['id']}", ROLE)[0])
        s.close()
