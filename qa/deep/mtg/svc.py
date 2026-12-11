"""Service hours (member logs in the app API as the QA member, club admin reviews, contributions, reports) and engagement spotlight settings.
One request stream, steps in sequence. Nothing is sent to real members: the only member involved is QA_TEST_ Member One."""
from common import *
from qaenv import BASE
CLUB, ROLE = 31753, "club_admin"
PAGE = "/club-admin-dashboard/service-hours"
API = f"/api/clubs/{CLUB}/service-hours"
MINE = "/api/mobile/service-hours"
QM, QMID = "QA_TEST_ Member One", "2219"
OTHER = f"QA_TEST_ deep service {STAMP}"
day = lambda off: time.strftime("%Y-%m-%d", time.localtime(time.time() + off * 86400))
q = f"select pk_service_hours_id id, fk_member_id m, fk_project_id proj, left(other_service,60) other, service_date, hours, status, left(review_note,40) rnote, photo_path from service_hours where fk_club_id={CLUB} and other_service like 'QA_TEST_ deep service {STAMP}%' order by 1"
qc = f"select pk_contribution_id id, fk_project_id proj, kind, amount, currency, contributor, left(description,50) d, contribution_date from service_contributions where fk_club_id={CLUB} and contributor like 'QA_TEST_ deep donor {STAMP}%'"
which = sys.argv[1:] or ["hrs", "eng"]

with sync_playwright() as pw:
    try:
        if "hrs" in which:
            rec = Rec("SVH", "service-hours", ROLE)
            s = S(pw, ROLE); p = s.page; hook_bodies(s)

            def logging():
                base = {"clubId": CLUB, "projectId": None, "otherService": f"{OTHER} A {XSS}", "serviceDate": day(-1), "hours": 2.5, "note": "QA_TEST_ note"}
                res = {}
                for k, b in (("0 hours", dict(base, hours=0)), ("-2 hours", dict(base, hours=-2)), ("30 hours in a day", dict(base, hours=30)), ("date 10 days ahead", dict(base, serviceDate=day(10))),
                             ("no project and no description", dict(base, otherService="")), ("320 character description", dict(base, otherService=OTHER + LONG))):
                    st, b_ = api("POST", MINE, "QA_MEM1", b); res[k] = f"{st} {str(b_)[:70]}"
                bad = sqlrows(q)
                rec.add(None, "Logging hours refuses 0, negative, over 24, a future date, an empty and an over-long description", "validation", f"POST {MINE} as {QM} with each wrong value", "400 for each; nothing saved", all(v.startswith("4") for v in res.values()) and not bad, f"{res}; rows saved {len(bad)}", "High", route=f"POST {MINE}", role="QA_MEM1")
                st, b_ = api("POST", MINE, "QA_MEM1", dict(base, clubId=1))
                rec.add(None, "A member cannot log hours for a club he is not in", "authz", f"POST {MINE} as {QM} with clubId 1", "403", st in (401, 403), f"HTTP {st} {str(b_)[:100]}", "High", route=f"POST {MINE}", role="QA_MEM1")
                st, a = api("POST", MINE, "QA_MEM1", base)
                st2, b2 = api("POST", MINE, "QA_MEM1", dict(base, otherService=f"{OTHER} B", hours=1.25, serviceDate=day(-2)))
                r = sqlrows(q)
                for x in r:
                    R.created("service_hours", x["id"], OTHER, "svc.py (app API as QA member)", "set back to not approved and deleted by the member in the same run")
                rec.add(None, "A member logs two entries in the app", "functional", f"POST {MINE} as {QM}: 2.5 hours yesterday (other service, script text) and 1.25 hours the day before", "Two pending rows", st == 200 and st2 == 200 and len(r) == 2 and all(x["status"] == "pending" for x in r) and r[0]["hours"].startswith("2.5"), f"HTTP {st}/{st2}; SQL {r}", "High", OTHER, route=f"POST {MINE}", role="QA_MEM1")
                if len(r) == 2:
                    resp = s.ctx.request.post(f"{BASE}{MINE}/{r[0]['id']}/photo", headers={"Authorization": "Bearer " + A.token("QA_MEM1")}, multipart={"file": {"name": "QA_TEST_img.png", "mimeType": "image/png", "buffer": open(STATE / "QA_TEST_img.png", "rb").read()}})
                    resp2 = s.ctx.request.post(f"{BASE}{MINE}/{r[1]['id']}/photo", headers={"Authorization": "Bearer " + A.token("QA_MEM1")}, multipart={"file": {"name": "QA_TEST_doc.pdf", "mimeType": "application/pdf", "buffer": open(STATE / "QA_TEST_doc.pdf", "rb").read()}})
                    r2 = sqlrows(q)
                    rec.add(None, "Photo on an entry: PNG accepted, PDF refused", "functional", "POST the photo for entry A (PNG) and for entry B (PDF)", "PNG saved with a path; PDF refused", resp.status == 200 and r2[0]["photo_path"] != "NULL" and resp2.status >= 400 and r2[1]["photo_path"] == "NULL",
                            f"PNG HTTP {resp.status}; PDF HTTP {resp2.status} {resp2.text()[:80]}; paths {[x['photo_path'] for x in r2]}", "Medium", route=f"POST {MINE}/[id]/photo", role="QA_MEM1")
                return r
            r = logging()
            if len(r) == 2:
                IDA, IDB = r[0]["id"], r[1]["id"]

                def review():
                    s.go(PAGE); p.wait_for_timeout(1500); bt = s.text()
                    rows = p.locator("main tr, main li, main article").filter(has_text=OTHER)
                    rec.add(s, "Pending entries wait under To review, script text inert", "functional", "Open Service Hours (by address; say if it is on the menu) > To review", "Both QA entries listed with member, hours and photo; no script dialog", rows.count() >= 2 and not s.dialogs,
                            f"rows {rows.count()}; dialogs {s.dialogs}; menu shows Service Hours: {p.locator('nav, aside').get_by_text('Service Hours').count()}; KPI text: {' '.join(bt.split())[:160]}", "High", route=PAGE)
                    ra = rows.filter(has_text=f"{OTHER} A").first
                    s.mark(); ra.get_by_role("button", name="Approve").dblclick(); p.wait_for_timeout(2500); dlgok(p)
                    x = sqlrows(q)
                    rec.add(s, "Approve an entry (double click)", "functional", "To review > Approve on entry A, double-click", "Status approved, reviewer recorded, one review call effect", x[0]["status"] == "approved", f"SQL {x[0]}; calls {s.calls()}", "High", route=PAGE)
                    s.go(PAGE); p.wait_for_timeout(1500)
                    rb = p.locator("main tr, main li, main article").filter(has_text=f"{OTHER} B").first
                    n = rb.get_by_label(re.compile("Note for")); n.fill(f"QA_TEST_ not enough detail {XSS}") if n.count() else None
                    s.mark(); rb.get_by_role("button", name="Reject").click(); confirm(p); p.wait_for_timeout(2500); dlgok(p)
                    x = sqlrows(q)
                    rec.add(s, "Reject an entry with a note", "functional", "To review > note, Reject on entry B", "Status rejected with the note", x[1]["status"] == "rejected" and "not enough" in x[1]["rnote"], f"SQL {x[1]}; note box found {n.count()}", "High", route=PAGE)
                    st, mine = api("GET", MINE, "QA_MEM1")
                    rec.add(s, "The member sees the decision and the note in the app", "functional", f"GET {MINE} as {QM}", "Entry A approved, entry B rejected with the note", st == 200 and "not enough detail" in str(mine) and "approved" in str(mine), f"HTTP {st}; has note {'not enough detail' in str(mine)}", "High", route=f"GET {MINE}", role="QA_MEM1")
                    s.go(PAGE); p.wait_for_timeout(1200); res = {}
                    show = p.locator("main select").filter(has=p.locator("option", has_text="Rejected")).first
                    for lab in ("Approved", "Rejected", "All entries"):
                        show.select_option(label=lab); p.wait_for_timeout(1500); res[lab] = p.locator("main tr, main li, main article").filter(has_text=OTHER).count()
                    kp = " ".join(p.locator("main").inner_text().split())[:200]
                    rec.add(s, "Filter by status; totals count approved hours only", "functional", "Show = Approved, Rejected, All entries", "1, 1 and 2 QA rows; Service hours total 2.5", res == {"Approved": 1, "Rejected": 1, "All entries": 2} and "2.5" in kp, f"rows per filter {res}; header: {kp}", "Medium", route=PAGE)
                    tabc(p, "Report"); p.wait_for_timeout(1200); rt = " ".join(p.locator("main").inner_text().split())
                    fn, txt = download(s, lambda: p.get_by_role("button", name="Excel").click())
                    rec.add(s, "Report tab and Excel export", "functional", "Report tab; Excel", "Approved hours 2.5 shown; an .xlsx downloads", "2.5" in rt and bool(fn) and fn.endswith(".xlsx") and (txt or "").startswith("PK"), f"file {fn} ({len(txt or '')} bytes); report text: {rt[rt.find('Hours by project'):][:220]}", "Medium", route=PAGE)
                    st, lb = api("GET", f"/api/clubs/{CLUB}/participation-points", ROLE)
                    me = next((x for x in (lb if isinstance(lb, list) else lb.get("rows", lb.get("leaderboard", [])) if isinstance(lb, (list, dict)) else []) if str(x.get("memberId")) == QMID), None)
                    rec.add(s, "Approved hours reach the participation leaderboard", "functional", "GET the club's participation points after the approval", "The QA member shows 2.5 service hours", bool(me) and "2.5" in json.dumps(me), f"{me}", "Medium", route="/api/clubs/[id]/participation-points")
                    dst, drep = api("GET", "/api/districts/1/service-hours/report", "district_admin")
                    rec.add(s, "District report counts the club's approved hours", "functional", "GET /api/districts/1/service-hours/report as the district admin", "ROW Test Club with 2.5 approved hours", dst == 200 and "ROW Test Club" in str(drep) and "2.5" in str(drep), f"HTTP {dst}; {str(drep)[:260]}", "Medium", route="/api/districts/[id]/service-hours/report", role="district_admin")
                tryit(rec, s, "Review / report", review, PAGE)
                refused(rec, "Review another club's entry", "POST", f"{API}/{IDB}/review", {"approve": True, "note": "x"}, ("QA_CA2", "QA_AG2", "QA_MEM1"), route=f"POST {API}/[id]/review")
                refused(rec, "Read another club's logged hours", "GET", API, None, ("QA_CA2", "QA_MEM1"), route=f"GET {API}")
                refused(rec, "Read another district's service hours report", "GET", "/api/districts/1/service-hours/report", None, ("QA_DA2", "QA_CA2"), route="/api/districts/[id]/service-hours/report")
                st, b_ = api("DELETE", f"{MINE}/{IDA}", "QA_MEM1")
                rec.add(None, "A member cannot remove an approved entry", "validation", f"DELETE {MINE}/{IDA} as {QM} while approved", "404 / refused", st >= 400, f"HTTP {st} {str(b_)[:100]}", "Medium", route=f"DELETE {MINE}/[id]", role="QA_MEM1")

            def contributions():
                s.go(PAGE); tabc(p, "Contributions"); p.wait_for_timeout(1000)
                s.mark(); p.get_by_role("button", name="Record", exact=True).click(); p.wait_for_timeout(1200); m = dlgok(p)
                rec.add(s, "Empty contribution is refused", "validation", "Contributions > Record with nothing chosen", "Not saved", not wsucc(s, "contributions"), f"refused {m}" if not wsucc(s, "contributions") else str(wsucc(s, "contributions")), "High", route=PAGE)
                sel = p.locator("main select"); opts = [o for o in sel.nth(1).locator("option").all_inner_texts() if o.strip() and "Choose" not in o]
                proj = next((o for o in opts if o.startswith("ClubService")), opts[0])
                res = {}
                for bad in ("-5", "abc", "0"):
                    sel.nth(1).select_option(label=proj); p.get_by_label("Amount").fill(bad); p.get_by_label("Given by").fill(f"QA_TEST_ deep donor {STAMP} bad")
                    s.mark(); p.get_by_role("button", name="Record", exact=True).click(); p.wait_for_timeout(1500); res[bad] = ("SAVED" if wsucc(s, "contributions") else "refused") + " " + dlgok(p)[:60]
                rec.add(s, "Amount -5, abc and 0 are refused", "validation", "Contributions: amount -5, abc, 0", "Refused each time", all(v.startswith("refused") for v in res.values()), str(res), "Medium", route=PAGE)
                sel.nth(1).select_option(label=proj); sel.nth(2).select_option(label="In kind (estimated value)"); p.get_by_label("Amount").fill("150.50")
                p.get_by_label("Given by").fill(f"QA_TEST_ deep donor {STAMP}"); p.locator('main input[maxlength="300"]').fill(f"QA_TEST_ 20 chairs {XSS}")
                s.mark(); p.get_by_role("button", name="Record", exact=True).dblclick(); p.wait_for_timeout(2500); m = dlgok(p)
                r = [x for x in sqlrows(qc) if not x["contributor"].endswith("bad")]; allr = sqlrows(qc)
                for x in allr:
                    R.created("service_contributions", x["id"], x["contributor"], "svc.py", "removed in the same run")
                rec.add(s, "Record an in-kind contribution on a project (double click saves one)", "functional", f"Project '{proj}' (an existing ROW Test Club test project), In kind, 150.50, today, given by, description with script text; double-click Record", "One row with the typed values",
                        len(r) == 1 and r[0]["kind"] == "in_kind" and r[0]["amount"].startswith("150.5") and day(0) in r[0]["contribution_date"] and not s.dialogs, f"message '{m}'; SQL {allr}; dialogs {s.dialogs}", "High", route=PAGE)
                refused(rec, "Record a contribution in another club", "POST", f"{API}/contributions", s.bodies.get(f"POST clubs/{CLUB}/service-hours/contributions") or {"projectId": 1, "yearId": 47, "kind": "cash", "amount": 5, "contributionDate": day(0)}, ("QA_CA2", "QA_MEM1"), route=f"POST {API}/contributions")
                tabc(p, "Report"); p.wait_for_timeout(1200); rt = " ".join(p.locator("main").inner_text().split())
                rec.add(s, "The contribution shows in the report", "functional", "Report tab after the contribution", "In kind 150.5 under the year's figures", "150.5" in rt, rt[rt.find("The year in figures"):][:220], "Medium", route=PAGE)
                tabc(p, "Contributions"); p.wait_for_timeout(1000)
                for _ in allr:
                    row = p.locator("main tr").filter(has_text=f"QA_TEST_ deep donor {STAMP}").first
                    s.mark(); row.get_by_role("button", name="Remove contribution").click(); confirm(p); p.wait_for_timeout(2000); dlgok(p)
                left = sqlrows(qc)
                rec.add(s, "Remove the contribution", "functional", "Contributions this year > remove on the QA row, confirm", "Row gone", not left, f"rows left {len(left)}", "High", route=PAGE)
                s.mobile(); s.go(PAGE); p.wait_for_timeout(800)
                rec.add(s, "Phone width 390", "responsive", "Service Hours at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px wider than the screen", "Low", route=PAGE); s.mobile(False)
            tryit(rec, s, "Contributions", contributions, PAGE)
            s.close()

        if "eng" in which:
            rec = Rec("ENG", "engagement", "district_admin")
            s = S(pw, "district_admin"); p = s.page; hook_bodies(s)
            EP = "/district-admin-dashboard/engagement"; EAPI = "/api/districts/1/engagement/settings"

            def engagement():
                st0, before = api("GET", EAPI, "district_admin")
                s.go(EP); p.wait_for_timeout(1200)
                yrs = p.get_by_label("Years of membership to congratulate"); msg = p.get_by_label(re.compile("Governor message")); oy, om = yrs.input_value(), msg.input_value()
                res = {}
                for bad in ("abc", "-1, 5", "0", "1, 3, 500"):
                    yrs.fill(bad); p.wait_for_timeout(400); sb = p.get_by_role("button", name="Save", exact=True)
                    if sb.is_disabled():
                        res[bad] = "refused (Save disabled, hint shown)"; continue
                    s.mark(); sb.click(); p.wait_for_timeout(1500); res[bad] = ("SAVED" if wsucc(s, "engagement/settings") else "refused") + " " + dlgok(p)[:60]
                st1, mid = api("GET", EAPI, "district_admin")
                rec.add(s, "Milestone years refuse text, negatives, 0 and 500", "validation", "Years of membership: abc; -1, 5; 0; 1, 3, 500; Save each", "Refused each time; setting unchanged", all(v.startswith("refused") for v in res.values()) and mid == before, f"{res}; setting before {before}; now {mid}", "Medium", route=EP)
                yrs.fill("2, 4, 6"); msg.fill(f"QA_TEST_ deep governor message {STAMP} {{name}} {{years}} {XSS}")
                s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2000); m = dlgok(p)
                st2, now = api("GET", EAPI, "district_admin"); s.go(EP); p.wait_for_timeout(1200); head = " ".join(p.locator("main").inner_text().split())[:140]
                rec.add(s, "Change the milestone years and the governor message", "functional", "Years = 2, 4, 6; message with placeholders and script text; Save; reload", "Saved and shown in the header card", "2" in str(now) and "QA_TEST_ deep governor" in str(now) and "2, 4, 6" in head and not s.dialogs, f"message '{m}'; API now {str(now)[:200]}; header {head}", "High", route=EP)
                yrs = p.get_by_label("Years of membership to congratulate"); msg = p.get_by_label(re.compile("Governor message"))
                yrs.fill(oy); msg.fill(om); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2000); dlgok(p)
                st3, end = api("GET", EAPI, "district_admin")
                rec.add(s, "Settings put back", "functional", f"Restore years '{oy}' and the earlier message; Save", "Same as before the test", end == before, f"before {str(before)[:160]}; now {str(end)[:160]}", "High", route=EP)
                res = {}
                for b in ("Approved", "Rejected", "All cards", "Waiting for approval"):
                    s.mark(); tabc(p, b); res[b] = [a for a in s.api if "engagement/cards" in a][-1:]
                rec.add(s, "Spotlight card filters", "functional", "Waiting / Approved / Rejected / All cards", "Each loads its list", all(v and v[0].endswith("200") for v in res.values()), str(res), "Medium", route=EP)
                refused(rec, "Change another district's engagement settings", "PUT", EAPI, s.bodies.get("PUT districts/1/engagement/settings") or {"anniversaryYears": [9]}, ("QA_DA2", "club_admin", "QA_AG1"), route=f"PUT {EAPI}")
                refused(rec, "Start the engagement job by hand", "POST", "/api/engagement/run", None, ("QA_CA2", "QA_MEM1"), route="POST /api/engagement/run")
                rec.add(s, "Approve / reject a spotlight card; run the card job", "functional", "Needs a card waiting for approval", "Card approved and shown to members", False, "", blocked="No card is waiting in district 5656 or ROW Test Club. Cards are made only by the hourly job for real members (anniversary, Paul Harris, target reached) and an approval shows the card to members and writes to the District Governor; starting the job by hand would do that for real people. Not run.", route=EP)
                s.mobile(); s.go(EP); p.wait_for_timeout(800)
                rec.add(s, "Phone width 390", "responsive", "District Engagement at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px wider than the screen", "Low", route=EP); s.mobile(False)
            tryit(rec, s, "Engagement", engagement, EP)
            s.close()
    finally:
        for x in sqlrows(f"select pk_service_hours_id id, status from service_hours where fk_club_id={CLUB} and other_service like 'QA_TEST_ deep service%'"):
            if x["status"] == "approved":
                api("POST", f"{API}/{x['id']}/review", "club_admin", {"approve": False, "note": "QA cleanup"})
            print("cleanup hours", x, api("DELETE", f"{MINE}/{x['id']}", "QA_MEM1")[0])
        for x in sqlrows(f"select pk_contribution_id id from service_contributions where fk_club_id={CLUB} and contributor like 'QA_TEST_ deep donor%'"):
            print("cleanup contribution", x, api("DELETE", f"{API}/contributions/{x['id']}", "club_admin")[0])
