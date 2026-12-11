import re
from common import *
with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    print(api(s, "GET", "/api/clubs/31753/contacts?search=zz-none-zz")[1][:150])
    print(api(s, "GET", "/api/clubs/31753/contacts")[1][:300])
    s.go("/club-admin-dashboard/contacts"); p.wait_for_timeout(2500)
    box = p.get_by_label("Search contacts by name, email, phone or organisation"); print("boxes", box.count())
    s.mark(); box.first.click(); box.first.type("zz-none-zz", delay=40); p.wait_for_timeout(2500); print("after type:", s.calls(False), "| rows", p.locator("main tbody tr").count())
    s.mark(); box.first.press("Enter"); p.wait_for_timeout(2500); print("after enter:", s.calls(False), "| rows", p.locator("main tbody tr").count(), p.locator("main").inner_text()[300:520].replace(chr(10), " | "))
    print("group btns", [b.get_attribute("aria-label") for b in p.locator('button[aria-label*="QA_TEST_ deep group"]').all()])
    s.close()
