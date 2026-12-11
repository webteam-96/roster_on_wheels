from common import *
def fx(rows):
    for r in rows:
        if r["case_id"] in ("DEEP-MTG-EVQ-03", "DEEP-MTG-EVQ-04"):
            r["notes"] = "Events and QR is not switched on for ROW Test Club ('Events and QR is not switched on for this district or club' on /events/org; /events sends the club admin back to the dashboard). Module switch not flipped (brief). " + r["notes"][:200]
    return rows
R.rewrite(fx)
for name, q in {
 "volunteer_sheets": "select count(*) n from volunteer_sheets where title like 'QA_TEST_ deep%'",
 "club_attendance live": "select count(*) n from club_attendance where EventName like 'QA_TEST_ deep%' and (isdeleted=0 or isdeleted is null)",
 "service_hours": "select count(*) n from service_hours where other_service like 'QA_TEST_ deep%'",
 "speaker_bureau_entries": "select count(*) n from speaker_bureau_entries where name like 'QA_TEST_ deep%'",
 "speaker_bureau_talks": "select count(*) n from speaker_bureau_talks",
 "club_speakers": "select count(*) n from club_speakers where name like 'QA_TEST_ deep%'",
 "surveys": "select count(*) n from surveys where title like 'QA_TEST_ deep%'",
 "sub_groups live": "select count(*) n from sub_groups where GroupName like 'QA_TEST_ deep%' and (isdeleted=0 or isdeleted is null)",
 "projects live 2026-27": "select count(*) n from rotary_projects_2026_27 where fk_club_id=31753 and title like 'QA_TEST_%' and (isdeleted=0 or isdeleted is null)",
 "youth_officers 31753": "select count(*) n from youth_officers where fk_club_id=31753",
}.items():
    print(name, sqlrows(q)[0]["n"])
print("meeting rule", {k: v for k, v in api("GET", "/api/districts/1/meeting-compliance", "district_admin")[1].items() if k != "clubs"})
print("engagement", api("GET", "/api/districts/1/engagement/settings", "district_admin")[1])
print("escalation", api("GET", "/api/districts/1/escalation/settings", "district_admin")[1])
print("cmr dec", str(api("GET", "/api/clubs/31753/monthly-reports/meetings/47/12", "club_admin")[1])[:80])
