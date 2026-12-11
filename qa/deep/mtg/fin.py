"""Last pass: attendance QR switch (super admin), survey draft edit re-check, leftover sweep."""
from common import *
CLUB = 31753
Q = "/api/settings/attendance-qr"

with sync_playwright() as pw:
    s = S(pw, "super_admin"); p = s.page
    rec = Rec("ATQ", "attendance", "super_admin")
    try:
        st, before = api("GET", Q, "super_admin"); bs = json.dumps(before)
        print("qr settings:", bs[:700])
        clubs = before.get("clubs") or before.get("overrides") or [] if isinstance(before, dict) else []
        mine = [c for c in clubs if str(c.get("clubId") or c.get("id")) == str(CLUB)]
        st1, q1 = api("GET", "/api/mobile/attendance/qr-status", "QA_MEM1")
        s.go("/settings/attendance-qr"); p.wait_for_timeout(2000); t = " ".join(p.locator("main").inner_text().split())[:300]
        rec.add(s, "Attendance QR check-in switch screen opens", "functional", "Super Admin > /settings/attendance-qr (by address)", "Global switch and per-club overrides shown", st == 200 and len(t) > 40, f"API HTTP {st}; page: {t}", "High", route="/settings/attendance-qr")
        refused(rec, "Read / change the QR switch as a non super admin", "GET", Q, None, ("club_admin", "district_admin", "QA_MEM1"), route=f"GET {Q}")
        refused(rec, "Set a club's QR switch as a club admin", "PUT", f"{Q}/club/{CLUB}", {"isEnabled": True}, ("club_admin", "district_admin"), route=f"PUT {Q}/club/[id]")
        if st == 200 and not mine:
            cur = (q1 or {}).get("enabled", (q1 or {}).get("isEnabled")) if isinstance(q1, dict) else None
            new = not bool(cur)
            st2, b2 = api("PUT", f"{Q}/club/{CLUB}", "super_admin", {"isEnabled": new}); st3, q3 = api("GET", "/api/mobile/attendance/qr-status", "QA_MEM1")
            st4, k4 = api("GET", "/api/mobile/attendance/qr-key", "QA_MEM1")
            st5, b5 = api("DELETE", f"{Q}/club/{CLUB}", "super_admin"); st6, q6 = api("GET", "/api/mobile/attendance/qr-status", "QA_MEM1"); st7, after = api("GET", Q, "super_admin")
            rec.add(s, "QR check-in for one club: switch, member app follows, switch back", "functional", f"PUT {Q}/club/{CLUB} isEnabled={new} (ROW Test Club had no setting of its own); member's qr-status; DELETE the club setting",
                    "Member app status follows the club setting, and returns to the global value after the setting is removed; settings equal to before", st2 in (200, 204) and st5 in (200, 204) and q3 != q1 and q6 == q1 and json.dumps(after) == bs,
                    f"before {q1}; set HTTP {st2} -> {q3}; qr-key HTTP {st4} {('key returned' if st4 == 200 else str(k4)[:60])}; removed HTTP {st5} -> {q6}; settings same as before {json.dumps(after) == bs}", "High", route=f"PUT {Q}/club/[id]")
        else:
            rec.add(s, "QR check-in for one club", "functional", "Per-club setting", "Switch and restore", False, "", blocked=f"ROW Test Club already has its own setting ({mine}); not touched", route=Q)
        rec.add(s, "Global QR switch (all clubs)", "functional", f"PUT {Q}/all", "All clubs follow", False, "", blocked="Global feature switch: the brief forbids flipping it on the shared database", route=f"PUT {Q}/all")
        rec.add(s, "Scan the meeting QR in the app to check in", "functional", "Member scans the QR shown at the meeting", "Attendance marked", False, "", blocked="Needs the phone app camera; the admin site has no check-in screen of its own (only the switch). The app's qr-status / qr-key calls were checked.", route="/api/mobile/attendance/qr-key")
        s.mobile(); s.go("/settings/attendance-qr"); p.wait_for_timeout(900)
        rec.add(s, "Phone width 390", "responsive", "QR switch screen at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px", "Low", route="/settings/attendance-qr"); s.mobile(False)
    finally:
        s.close()

# survey draft edit: does it also fail when the audience is all members? (draft only, never published)
import datetime as dt
SA = f"/api/clubs/{CLUB}/surveys"; now = dt.datetime.now(dt.timezone.utc)
body = {"title": "QA_TEST_ deep survey recheck", "description": "x", "subGroupId": None, "isAnonymous": False, "showResults": False, "opensAt": (now + dt.timedelta(days=20)).isoformat(), "closesAt": (now + dt.timedelta(days=25)).isoformat(),
        "questions": [{"text": "q1", "type": "text", "required": False, "options": None}]}
st, a = api("POST", SA, "club_admin", body)
if st == 200:
    print("draft for all members: PUT ->", api("PUT", f"{SA}/{a['id']}", "club_admin", dict(body, title="QA_TEST_ deep survey recheck edited")))
    print("delete", api("DELETE", f"{SA}/{a['id']}", "club_admin")[0])

print("--- leftovers (live rows named QA_TEST_ deep) ---")
for name, q in {
    "volunteer_sheets": "select count(*) n from volunteer_sheets where title like 'QA_TEST_ deep%'",
    "club_attendance live": "select count(*) n from club_attendance where EventName like 'QA_TEST_ deep%' and (isdeleted=0 or isdeleted is null)",
    "club_speakers": "select count(*) n from club_speakers where name like 'QA_TEST_ deep%'",
    "meeting_duties": "select count(*) n from meeting_duties where duty like 'QA_TEST_%' or notes like 'QA_TEST_ deep%'",
    "participation_point_awards": "select count(*) n from participation_point_awards where reason like 'QA_TEST_%'",
    "service_hours": "select count(*) n from service_hours where description like 'QA_TEST_%'",
    "service_contributions": "select count(*) n from service_contributions where description like 'QA_TEST_%'",
    "speaker_bureau_entries": "select count(*) n from speaker_bureau_entries where name like 'QA_TEST_ deep%'",
    "speaker_bureau_talks": "select count(*) n from speaker_bureau_talks",
    "job_board_posts not removed": "select count(*) n from job_board_posts where title like 'QA_TEST_ deep%' and status<>'removed'",
    "job_board_posts removed (kept by design)": "select count(*) n from job_board_posts where title like 'QA_TEST_ deep%'",
    "youth_officers 31753": "select count(*) n from youth_officers where fk_club_id=31753",
    "youth_participants": "select concat(count(*),' ',ifnull(group_concat(status),'')) n from youth_participants where full_name like 'QA_TEST_ deep%'",
    "sub_groups live": "select count(*) n from sub_groups where GroupName like 'QA_TEST_ deep%' and (isdeleted=0 or isdeleted is null)",
    "surveys": "select count(*) n from surveys where title like 'QA_TEST_ deep%'",
    "committee_documents": "select count(*) n from committee_documents where title like 'QA_TEST_ deep%'",
    "committee_messages (kept: no delete)": "select count(*) n from committee_messages where subject like 'QA_TEST_ deep%'",
    "rotary_projects live": "select count(*) n from rotary_projects where title like 'QA_TEST_ deep%' and (isdeleted=0 or isdeleted is null)",
}.items():
    try:
        print(f"{name}: {sqlrows(q)[0]['n']}")
    except Exception as e:
        print(f"{name}: query failed ({str(e)[:80]})")
print("escalation:", api("GET", "/api/districts/1/escalation/settings", "district_admin")[1])
print("meeting rule:", {k: v for k, v in api("GET", "/api/districts/1/meeting-compliance", "district_admin")[1].items() if k != "clubs"})
print("engagement:", api("GET", "/api/districts/1/engagement/settings", "district_admin")[1])
print("attendance settings:", sql("select * from club_attendance_settings where fk_club_id=31753"))
