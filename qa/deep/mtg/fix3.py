from common import *
P = "/api/districts/1/meeting-compliance"
print("restore district rule to 2:", api("PUT", P + "/rule", "district_admin", {"clubId": None, "meetingsPerMonth": 2}))
st, b = api("GET", P, "district_admin")
print(st, str(b)[:900])
print("youth officers 31753:", sqlrows("select * from youth_officers where fk_club_id=31753"))
print("youth participants QA:", sqlrows("select pk_participant_id id, status from youth_participants where full_name like 'QA_TEST_ deep youth%'"))
