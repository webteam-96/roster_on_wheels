"""Known gap of crud_comm.py: an expiry date BEFORE the publish date, really typed into the form, must be refused. Announcements and upcoming events, ROW Test Club. Also the Email log status filter and Excel export."""
import re, time
from common import *
CLUB = 31753; LIST = "/club-admin-dashboard/communication"
rec = Rec("EXP", "announcements", "club_admin", "Signed in as the ROW Test Club admin. ")
day = lambda off, f="%d%m%Y": time.strftime(f, time.localtime(time.time() + off * 86400))


def cleanup(s, tab, title):
    p = s.page; s.go(f"{LIST}?tab={tab}&status=all"); p.wait_for_timeout(2000); n = 0
    for _ in range(3):
        row = p.locator("main li").filter(has_text=title).first
        if not row.count(): break
        row.get_by_role("button", name="Row actions").click(); p.wait_for_timeout(600)
        p.locator("[role=dialog], [role=menu]").get_by_text("Delete", exact=True).click(); p.wait_for_timeout(800)
        c = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last
        if c.count(): c.click()
        p.wait_for_timeout(2500); n += 1
    return n, p.locator("main li").filter(has_text=title).count()


with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    for kind, tab, ph, save, cases in (("announcements", "announcements", "Announcement title", "Save Announcement", ((10, 5, "expiry 5 days after today but 5 days before the publish date"), (1, -5, "expiry 5 days in the past"))),):
        for pub, exp, what in cases:
            title = f"QA_TEST_ deep expiry {STAMP} {pub}{exp}"
            s.go(f"/clubs/{CLUB}/{kind}/v2/add"); p.wait_for_timeout(2000)
            p.get_by_placeholder(ph).fill(title); p.get_by_placeholder(re.compile("Describe")).fill("QA_TEST_ deep expiry check")
            d = p.locator('input[placeholder="dd/mm/yyyy"]')
            for i, off in ((0, pub), (1, exp)):
                d.nth(i).click(); p.keyboard.press("Control+A"); d.nth(i).type(day(off), delay=40); p.keyboard.press("Tab")
            t = p.locator('input[type="time"]')
            for i in range(t.count()):
                if not t.nth(i).input_value(): t.nth(i).fill("10:00")
            typed = [d.nth(i).input_value() for i in range(d.count())]
            for c in p.get_by_label(re.compile("Notify members via Email")).all():
                if c.is_checked(): c.uncheck()
            s.mark(); p.get_by_role("button", name=save).click(); p.wait_for_timeout(3000); msg = okbox(p) or alerts(p)[:200]
            w = [a for a in writes(s, "/api/") if ok2(a) and "upload" not in a.lower()]
            ok = not w and typed[0] == day(pub, "%d/%m/%Y") and typed[1] == day(exp, "%d/%m/%Y")
            rec.add(s, f"Announcement: {what} is refused", "validation", f"/clubs/[id]/{kind}/v2/add", f"Add announcement; type publish date {day(pub, '%d/%m/%Y')} and expiry date {day(exp, '%d/%m/%Y')} with the keyboard (fields then read {typed}); email notice off; {save}", "Not saved; a message says the expiry must be after the publish date", ok,
                    (f"refused; message: {msg}" if not w else f"SAVED with the expiry before the publish date: {w}") + (f"; the date fields did not take the typed dates: {typed}" if typed[:2] != [day(pub, '%d/%m/%Y'), day(exp, '%d/%m/%Y')] else ""), "Medium", f"publish {typed[0]}, expiry {typed[1] if len(typed) > 1 else '?'}")
            if w:
                R.created(kind, str(w), title, "expiry_gap.py", "deleted by the same run"); print("cleanup", cleanup(s, tab, title), flush=True)
    # upcoming event: expiry before the event date / before publish
    title = f"QA_TEST_ deep expiry event {STAMP}"
    s.go(f"/clubs/{CLUB}/upcoming-events/v2/add"); p.wait_for_timeout(2000)
    p.get_by_placeholder("Event title").fill(title); p.get_by_placeholder(re.compile("Describe")).fill("QA_TEST_ deep expiry check")
    dl = p.locator('input[type="datetime-local"]'); vals = (day(20, "%Y-%m-%dT10:00"), day(10, "%Y-%m-%dT10:00"), day(5, "%Y-%m-%dT10:00"))
    for i, v in enumerate(vals): dl.nth(i).fill(v)
    typed = [dl.nth(i).input_value() for i in range(dl.count())]
    for c in p.get_by_label(re.compile("Notify members via Email")).all():
        if c.is_checked(): c.uncheck()
    s.mark(); p.get_by_role("button", name="Save Event").click(); p.wait_for_timeout(3000); msg = okbox(p) or alerts(p)[:200]
    w = [a for a in writes(s, "/api/") if ok2(a) and "upload" not in a.lower()]
    rec.add(s, "Upcoming event: expiry before the publish date is refused", "validation", "/clubs/[id]/upcoming-events/v2/add", f"Add event; event date +20 days, publish +10 days, expiry +5 days (fields read {typed}); email notice off; Save Event", "Not saved; message about the dates", not w, f"refused; message: {msg}" if not w else f"SAVED with the expiry before the publish date: {w}", "Medium", str(typed))
    if w:
        R.created("upcoming-events", str(w), title, "expiry_gap.py", "deleted by the same run"); print("cleanup", cleanup(s, "events", title), flush=True)
    # email log: status filter + export (retest of DEEP-COM-MAS-31)
    drop("MAS", 31, 31); rm = Rec("MAS", "mass-emails", "club_admin", "Signed in as the ROW Test Club admin. ", start=30)
    LOG = "/club-admin-dashboard/email-log"; s.go(LOG); p.wait_for_timeout(2500)
    try:
        p.locator("main button").filter(has_text=re.compile("^\\s*All\\s*$")).first.click(); p.get_by_role("option", name="Failed", exact=True).click(); p.get_by_role("button", name="Search").click(); p.wait_for_timeout(2500)
        lines = [l for l in p.inner_text("main").splitlines() if "@" in l]
        dbf = rows(f"select count(*) n from email_log where fk_club_id={CLUB} and status='Failed'")[0]["n"]
        p.get_by_role("button", name="Reset").click(); p.wait_for_timeout(2000)
        with p.expect_download(timeout=40000) as dlo: p.get_by_role("button", name="Export to Excel").click()
        import openpyxl
        ws = openpyxl.load_workbook(dlo.value.path()).active; hdr = [c.value for c in ws[1]]; dbn = rows(f"select count(*) n from email_log where fk_club_id={CLUB}")[0]["n"]
        rm.add(s, "Email log: status filter and Export to Excel", "functional", LOG, "Status = Failed; Search; Reset; Export to Excel; open the file", "Only failed rows listed; the file has a header and the club's log rows", all("Failed" in l for l in lines) and ws.max_row - 1 > 0, f"failed filter: {len(lines)} rows on the first page, all Failed: {all('Failed' in l for l in lines)} (db failed rows: {dbf}); file {dlo.value.suggested_filename}: {ws.max_row - 1} rows, header {hdr}; db rows for the club: {dbn}", "Medium")
    except Exception as ex:
        rm.add(s, "Email log: status filter and Export to Excel", "functional", LOG, "Filter and export", "Work", False, "stopped: " + str(ex)[:300], "Medium")
    s.close()
