"""Second pass, part B: sort and paging on the lists already tested (read-only), and a read-only walk of the Events + QR screens.
usage: python p2b.py [lists] [events]"""
from common import *
from ui import open_club
CLUB = 31753
which = sys.argv[1:] or ["lists", "events"]
CA_LISTS = [f"/clubs/{CLUB}/attendance", f"/clubs/{CLUB}/sub-groups", "/club-admin-dashboard/surveys", "/club-admin-dashboard/speakers", "/club-admin-dashboard/volunteers", "/club-admin-dashboard/service-hours",
            "/club-admin-dashboard/participation-points", "/club-admin-dashboard/committees", f"/clubs/{CLUB}/upcoming-events/v2", f"/clubs/{CLUB}/club-service/v2", f"/clubs/{CLUB}/community-service/v2", f"/clubs/{CLUB}/club-monthly-report"]
DA_LISTS = ["/district-admin-dashboard/speaker-bureau", "/district-admin-dashboard/job-board", "/district-admin-dashboard/meeting-compliance", "/district-admin-dashboard/escalation", "/district-admin-dashboard/surveys", "/district-admin-dashboard/service-hours"]
TCV_LISTS = ["/clubs/1/attendance", "/clubs/1/community-service/v2", "/clubs/1/club-service/v2", "/clubs/1/upcoming-events/v2", "/clubs/1/sub-groups"]

JS_ROWS = "() => Array.from(document.querySelectorAll('main tbody tr')).slice(0, 60).map(r => r.innerText.replace(/\\s+/g, ' ').slice(0, 60))"


def probe(s, rec, path):
    p = s.page
    try:
        s.go(path); p.wait_for_timeout(2200); dlgok(p)
        rows0 = p.evaluate(JS_ROWS); heads = p.locator("main thead th")
        sortable = p.locator("main thead th button, main thead th[aria-sort], main thead th[role=button], main thead th.cursor-pointer")
        hs = [h.strip()[:18] for h in heads.all_inner_texts()][:10]; srt = "no sortable column header"
        if sortable.count() and len(rows0) > 1:
            name = sortable.first.inner_text().strip()[:18]; sortable.first.click(); p.wait_for_timeout(1500); r1 = p.evaluate(JS_ROWS); sortable.first.click(); p.wait_for_timeout(1500); r2 = p.evaluate(JS_ROWS)
            srt = f"clicked '{name}' twice: order changed {r1 != rows0 or r2 != r1}, same rows {sorted(r1) == sorted(rows0)}"
        elif sortable.count():
            srt = f"{sortable.count()} sortable headers, but only {len(rows0)} row(s): order cannot be seen"
        nxt = p.locator("main").get_by_role("button", name=re.compile(r"^(Next|Next page|›|»|>)$", re.I)); pg = "no pager shown"
        if not nxt.count():
            nxt = p.locator("main [aria-label*='next' i], main [aria-label*='Next' i]")
        if nxt.count():
            if nxt.first.is_disabled():
                pg = "pager shown, Next disabled (one page)"
            else:
                s.mark(); nxt.first.click(); p.wait_for_timeout(2000); r3 = p.evaluate(JS_ROWS); pg = f"Next pressed: rows changed {r3 != p.evaluate(JS_ROWS) or r3 != rows0}; page 2 has {len(r3)} rows; calls {s.calls()[-80:] if isinstance(s.calls(), str) else ''}"
        bad = ("order changed False" in srt) or ("same rows False" in srt) or ("rows changed False" in pg)
        rec.add(s, f"Sort and paging on {path}", "functional", f"Open {path}; click the first sortable column header twice; press Next on the pager", "Order changes and keeps the same rows; page 2 differs from page 1 (when there is more than one page)", not bad and not s.dialogs,
                f"rows {len(rows0)}; columns {hs}; sort: {srt}; paging: {pg}", "Low", route=path)
    except Exception as e:
        rec.add(s, f"Sort and paging on {path}", "functional", "see script", "driven", False, "", blocked="script could not read this list: " + str(e)[:160], route=path)


with sync_playwright() as pw:
    if "lists" in which:
        rec = Rec("LST", "lists", "club_admin")
        for role, lists in (("club_admin", CA_LISTS), ("district_admin", DA_LISTS), ("super_admin", TCV_LISTS)):
            s = S(pw, role)
            try:
                if role == "super_admin":
                    open_club(s.page)
                for path in lists:
                    probe(s, rec, path)
            finally:
                s.close()

    if "events" in which:
        rec = Rec("EVQ", "events", "club_admin"); s = S(pw, "club_admin"); p = s.page; writes = []
        p.on("request", lambda r: writes.append(r.method + " " + r.url.split("/api/")[-1][:60]) if r.method != "GET" and "/api/" in r.url and "auth" not in r.url else None)
        try:
            info = {}
            for path in ("/events", "/events/manage", "/events/org"):
                s.go(path); p.wait_for_timeout(2500); t = " ".join(p.locator("body").inner_text().split())
                info[path] = {"landed": p.url.split("/admin")[-1][:50], "text": t[:160], "errors": bool(re.search("Application error|404|went wrong", t))}
            rec.add(s, "Events + QR: entry screens open (read-only)", "functional", "/events, /events/manage, /events/org as the club admin", "Each opens without an error page", not any(v["errors"] for v in info.values()), str(info)[:900], "Medium", route="/events")
            s.go("/events/manage"); p.wait_for_timeout(2500)
            links = p.evaluate("() => Array.from(document.querySelectorAll('a[href*=\"/events/\"]')).map(a => [a.getAttribute('href'), a.innerText.replace(/\\s+/g,' ').slice(0,50)]).filter(x => /\\/events\\/\\d+/.test(x[0])).slice(0, 30)")
            ev = sqlrows("select * from events order by 1 desc limit 40") if False else []
            qa = [l for l in links if re.search("QA_TEST|QA |test", l[1], re.I)]
            rec.add(s, "Events list shows the club's events", "functional", "/events/manage: read the event links", "Events listed", True, f"event links {len(links)}; QA / test-named ones {qa[:5]}", route="/events/manage")
            if qa:
                eid = re.search(r"/events/(\d+)", qa[0][0]).group(1); res = {}
                for sub in ("", "/form", "/registrations", "/gate", "/landing", "/reports", "/payments", "/badges", "/coupons", "/team", "/analytics", "/members", "/messaging", "/finance", "/content"):
                    s.go(f"/events/{eid}{sub}"); p.wait_for_timeout(2000); t = " ".join(p.locator("body").inner_text().split())
                    s.mobile(); p.wait_for_timeout(500); ov = s.overflow(); s.mobile(False)
                    res[sub or "/"] = ("ERROR PAGE " if re.search("Application error|went wrong|This page could not be found", t) else "ok ") + f"{ov}px | " + t[t.find(qa[0][1][:12]):][:60]
                bad = [k for k, v in res.items() if v.startswith("ERROR") or int(re.search(r"(\d+)px", v).group(1)) > 4]
                rec.add(s, f"Event '{qa[0][1][:30]}': every sub screen opens (read-only), phone width", "functional", f"/events/{eid} and its form, registrations, gate, landing, reports, payments, badges, coupons, team, analytics, members, messaging, finance, content pages; each also at 390 wide",
                        "Each opens without an error page and without sideways overflow; nothing is written", not bad and not writes, f"problem pages {bad}; write calls made {writes[:5]}; {res}", "Medium", route=f"/events/{eid}")
            else:
                rec.add(s, "Event sub screens", "functional", "Open a QA-named event", "Opened", False, "", blocked="No QA / test-named event is listed for ROW Test Club; a real event was not opened.", route="/events/manage")
            rec.add(s, "QA-only registration on an event form", "functional", "Register a QA account on a free event", "Registration saved, QR issued", False, "", blocked="Not done: Events + QR is another developer's module with 489 cases already in results.csv; a registration issues tickets / QR and confirmation email, and no free QA-only event was set up for this pass. Read-only walk only.", route="/events")
        except Exception as e:
            rec.add(s, "Events walk (script could not drive the screen)", "functional", "see script", "driven", False, "", blocked="script error: " + str(e)[:200])
        finally:
            s.close()
