from common import *
with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    for body in ({"memberType": "honorary"}, {"memberType": "active"}, {}, {"memberType": "honorary", "tagIds": []}):
        st, b = api(s, "POST", "/api/clubs/31753/smart-lists/preview", body); print(body, st, b[:160])
    for path in ("/club-admin-dashboard/member-insights", "/club-admin-dashboard/member-map", "/club-admin-dashboard/business-directory", "/club-admin-dashboard/past-presidents"):
        s.mark(); s.go(path); p.wait_for_timeout(3000)
        print("==", path, [a for a in sorted(set(s.api)) if "dashboard/" not in a and "features" not in a and "i18n" not in a][:14])
        print(p.locator("main").inner_text()[:900].replace(chr(10), " | "))
        print("BTN", [b for b in p.locator("main button, main a").all_inner_texts() if b.strip()][:30])
    s.close()
