from common import *
C = 31753
for g in sqlrows("select g.pk_signup_id id from volunteer_signups g join volunteer_slots s on s.pk_slot_id=g.fk_slot_id where s.fk_sheet_id=3"):
    print("signup", g, api("DELETE", f"/api/clubs/{C}/volunteer-sheets/3/signups/{g['id']}", "club_admin"))
print("sheet", api("DELETE", f"/api/clubs/{C}/volunteer-sheets/3", "club_admin"))
print("get settings", api("GET", f"/api/clubs/{C}/attendance/settings", "club_admin"))
print("put", api("PUT", f"/api/clubs/{C}/attendance/settings", "club_admin", {"makeupWindowDays": 14}))
print(sql(f"select (select makeup_window_days from club_attendance_settings where fk_club_id={C}) win, (select count(*) from volunteer_sheets where title like 'QA_TEST_ deep%') sheets"))
