from common import *
import json
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    s.go("/clubs/31753/club-monthly-report/v3/47/8"); p.wait_for_timeout(1500)
    for step in ("Foundation", "Projects", "Membership"):
        s.mark(); p.locator("main button").filter(has_text=step).first.click(); p.wait_for_timeout(2500)
        t = p.locator("main").inner_text(); i = t.find("this month\n")
        print("=== STEP", step, p.url.replace(ADMIN, "")[-40:]); print(t[i:i + 1300].replace("\n", " / "))
        f = s.form_dump(); print("INPUTS", json.dumps(f["inputs"])[:1200]); print("BUTTONS", f["buttons"][5:40]); print("API", sorted(set(a for a in s.api))[:14])
    s.go("/clubs/31753/club-service/v2/add?returnTo=%2Fclubs%2F31753%2Fclub-monthly-report%2Fv3%2F47%2F8%3Fstep%3Dmeetings&frozenMonth=8&frozenYearId=47"); p.wait_for_timeout(2000)
    print("=== ADD MEETING"); print(p.locator("main").inner_text()[:1200].replace("\n", " / ")); f = s.form_dump(); print("INPUTS", json.dumps(f["inputs"])[:2500]); print("BUTTONS", f["buttons"][:30])
    s.close()
