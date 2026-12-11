from common import *
with sync_playwright() as pw:
    s = session(pw, "club_admin")
    print("delete draft 772", api(s, "DELETE", "/api/clubs/31753/mass-emails/772"))
    print(sql("select pk_mass_email_id id, status, isdeleted from club_mass_emails where pk_mass_email_id=772"))
    s.close()
