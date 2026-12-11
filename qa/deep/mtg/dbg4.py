from common import *
st, lb = api("GET", "/api/clubs/31753/participation-points", "club_admin")
print(type(lb), str(lb)[:700])
print(sql("select pk_service_hours_id id, status, other_service from service_hours where fk_club_id=31753 order by 1 desc limit 3"))
