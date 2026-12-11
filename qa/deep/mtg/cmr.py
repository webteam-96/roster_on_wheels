"""Club monthly report (December 2026, ROW Test Club): figures against a recorded attendance meeting and a club-service meeting.
Never pressed: Upload to District, Send report email, Sync from Rotary.org."""
import sys
_argv = sys.argv; sys.argv = [sys.argv[0], "__none__"]
exec(open("prj.py", encoding="utf-8").read().split("with sync_playwright() as pw:")[0])
sys.argv = _argv
MR = f"/api/clubs/{CLUB}/monthly-reports"; PG = f"/clubs/{CLUB}/club-monthly-report/v3/{YEAR}/12"; AT = f"/api/clubs/{CLUB}/attendance"
T = f"QA_TEST_ deep CMR {STAMP}"


def snap():
    st, m = api("GET", f"{MR}/meetings/{YEAR}/12", "club_admin"); st2, d = api("GET", f"{MR}/detail/{YEAR}/12", "club_admin"); st3, ms = api("GET", f"{MR}/member-stats/{YEAR}/12", "club_admin")
    ml = m if isinstance(m, list) else (m.get("meetings") or m.get("items") or []) if isinstance(m, dict) else []
    return ml, d, ms, (st, st2, st3)


with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page; hook_bodies(s); p.route("**/api/clubs/*/projects**", guard)
    rec = Rec("CMR", "club-monthly-report", "club_admin")
    try:
        m0, d0, ms0, sts = snap()
        act = sqlrows(f"select count(*) n from club_members where fk_club_id={CLUB} and (isdeleted=0 or isdeleted is null)")
        s.go(PG); p.wait_for_timeout(2500); t0 = " ".join(p.locator("main").inner_text().split())[:330]
        rec.add(s, "December report opens with its summary", "functional", f"Club Monthly Reports > December 2026 > Edit ({PG})", "Summary cards: members, meetings, foundation, projects, membership", sts == (200, 200, 200) and "Meetings" in t0, f"API {sts}; meetings in the report {len(m0)}; member stats {str(ms0)[:200]}; page: {t0}", "High", route=PG)
        # 1. a meeting recorded in Attendance
        st, a = api("POST", AT, "club_admin", {"eventName": T + " attendance", "description": "QA_TEST_", "eventDateTime": "2026-12-08T10:00:00", "meetingMode": "Hybrid", "meetingLink": "https://example.org/qa", "memberIds": [2219, 2059]})
        arow = sqlrows(f"select pk_attendance_id id from club_attendance where fk_club_id={CLUB} and EventName='{T} attendance' and (isdeleted=0 or isdeleted is null)")
        m1, d1, ms1, _ = snap()
        s.go(PG); p.wait_for_timeout(2500); t1 = " ".join(p.locator("main").inner_text().split())[:330]
        rec.add(s, "A meeting recorded in Attendance reaches the month's report", "functional", f"Attendance: record a meeting on 8 Dec with 2 members present (POST {AT}); reopen the December report", "The report's Meetings count and attendance figure include it (competitor feature: monthly report to district from recorded attendance)",
                bool(arow) and (len(m1) == len(m0) + 1 or T in json.dumps(m1) or d1 != d0), f"attendance saved HTTP {st} rows {arow}; report meetings before {len(m0)}, after {len(m1)}; detail changed {d1 != d0}; page: {t1[:200]}", "Medium", T, route=PG)
        for r in arow:
            print("cleanup attendance", api("DELETE", f"{AT}/{r['id']}", "club_admin")[0])
        # 2. a club-service meeting added from the report
        s.go(PG); p.wait_for_timeout(2000); p.wait_for_timeout(2000); p.locator("main").get_by_text("Add Meeting", exact=True).first.click(); p.wait_for_timeout(2500); addurl = p.url.split("/admin")[-1]
        filled, nf, ticked = fill_form(p, T)
        mt = p.locator("main input[type=number]")
        if mt.count():
            mt.first.fill("7"); p.wait_for_timeout(500)
        pct = mt.nth(1).input_value() if mt.count() > 1 else ""
        if not ticked:
            s.mark(); p.locator("main").get_by_role("button", name=re.compile("^Save")).last.click(); p.wait_for_timeout(5000); msg = dlgok(p)
        mine = find_mine(12, T); m2, d2, ms2, _ = snap(); row = next((x for x in m2 if T in json.dumps(x)), None)
        for x in mine:
            R.created("rotary_projects", x["id"], T, "cmr.py", "deleted in the same run")
        s.go(PG); p.wait_for_timeout(2500); t2 = " ".join(p.locator("main").inner_text().split()); onpage = T in t2
        rec.add(s, "Add Meeting from the report: the meeting and its attendance show in the report", "functional", f"December report > Add Meeting (opens {addurl}) > title, description, date 9 Dec, type, attendance 7 of 10, photo > Save; back to the report",
                "Meetings count +1; the row shows attendance 7 and 70%", len(mine) == 1 and len(m2) == len(m0) + 1 and onpage and bool(row) and "7" in json.dumps(row), f"percent the form worked out: '{pct}'; saved {len(mine)}; report meetings {len(m0)} -> {len(m2)}; row {json.dumps(row)[:260] if row else None}; on the page {onpage}; summary: {t2[:200]}", "High", T, route=PG)
        # walk the steps
        steps = []
        for _ in range(6):
            nb = p.locator("main").get_by_role("button", name=re.compile("^Next"))
            if not nb.count():
                break
            lab = nb.first.inner_text().strip(); nb.first.click(); p.wait_for_timeout(2000)
            steps.append(lab + " -> buttons " + str([b.strip()[:28] for b in p.locator("main button").all_inner_texts() if b.strip()][-7:]))
        last = " ".join(p.locator("main").inner_text().split())[-380:]
        rec.add(s, "Walk the report steps to the last one (nothing uploaded)", "functional", "Next through Meetings > Foundation > Projects > Membership > final step; read the buttons; do not press the upload", "Each step opens; the last step offers preview and upload", len(steps) >= 3 and not s.dialogs, f"{steps}; last step text: {last}", "Medium", route=PG)
        st, pv = api("GET", f"{MR}/preview/{YEAR}/12?live=true", "club_admin")
        rec.add(None, "Live preview carries the QA meeting", "functional", f"GET {MR}/preview/{YEAR}/12?live=true", "Preview has the meeting with attendance 7", st == 200 and T in json.dumps(pv), f"HTTP {st}; has the meeting {T in json.dumps(pv)}; keys {list(pv.keys())[:14] if isinstance(pv, dict) else type(pv)}", "Medium", route=f"GET {MR}/preview")
        st, w = api("GET", f"{MR}/word/{YEAR}/12", "club_admin")
        rec.add(None, "Word / PDF download before the upload", "functional", f"GET {MR}/word/{YEAR}/12 for a month not uploaded", "Refused with a clear message (only the uploaded copy can be downloaded)", st == 400 and "not uploaded" in str(w), f"HTTP {st} {str(w)[:140]}", "Low", route=f"GET {MR}/word")
        refused(rec, "Read another club's monthly report", "GET", f"{MR}/detail/{YEAR}/12", None, ("QA_CA2", "QA_MEM2"), route=f"GET {MR}/detail")
        rid = (d2.get("id") or d2.get("reportId") or 0) if isinstance(d2, dict) else 0
        if rid:
            refused(rec, "Upload another club's report to the district", "POST", f"{MR}/upload-to-district/{rid}", None, ("QA_CA2", "QA_MEM1"), route=f"POST {MR}/upload-to-district/[id]")
        rec.add(None, "Upload to District / Send report email / Sync from Rotary.org", "functional", "Final step buttons", "Report reaches the district", False, "", blocked="Not pressed. 'Upload to District' fixes the month's copy that the real district 5656 team and the AG read (no un-upload); 'send-report-email' mails it; 'Sync from Rotary.org' calls Rotary.org. All three act outside QA data.", route=PG)
        # delete the meeting -> report back
        for x in find_mine(12, T):
            api("DELETE", f"{PA}/{YEAR}/{x['id']}", "club_admin")
        m3, d3, ms3, _ = snap()
        rec.add(None, "Deleting the meeting takes it out of the report", "functional", "Delete the QA meeting; read the report again", "Meetings back to the earlier count", len(m3) == len(m0), f"meetings {len(m2)} -> {len(m3)} (start {len(m0)})", "High", route=PG)
        s.mobile(); s.go(PG); p.wait_for_timeout(1200); ov = s.overflow(); s.mobile(False)
        rec.add(s, "Phone width 390", "responsive", "December report at 390 wide", "No sideways overflow", ov <= 4, f"{ov} px", "Low", route=PG)
    except Exception as e:
        rec.add(s, "Monthly report (script could not drive the screen)", "functional", "see script", "driven", False, "ERROR " + str(e)[:400], "Medium")
    finally:
        for r in sqlrows(f"select pk_attendance_id id from club_attendance where fk_club_id={CLUB} and EventName like 'QA_TEST_ deep CMR%' and (isdeleted=0 or isdeleted is null)"):
            print("cleanup attendance", api("DELETE", f"{AT}/{r['id']}", "club_admin")[0])
        for x in find_mine(12, "QA_TEST_ deep CMR"):
            print("cleanup meeting", api("DELETE", f"{PA}/{YEAR}/{x['id']}", "club_admin")[0])
        s.close()
