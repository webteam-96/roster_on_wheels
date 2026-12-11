from common import *
C = "31753"
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    allr = []
    s.ctx.on("response", lambda r: ("/_next/" not in r.url) and allr.append(f"{r.request.method} {r.url.replace(BASE,'')[:140]} {r.status}"))
    dl = []; p.on("download", lambda d: dl.append(d.suggested_filename))
    s.go(f"/clubs/{C}/ocv-gov/v2/live-documents?yearId=47"); p.wait_for_timeout(1500); allr.clear()
    b = p.get_by_role("button", name="Download", exact=True)
    print("count", b.count(), "disabled", [b.nth(i).is_disabled() for i in range(3)])
    b.nth(0).click(); 
    for t in range(6):
        p.wait_for_timeout(2500); print(t, "dl", dl, "resp", allr[-3:], "btn texts", p.locator("main button").all_inner_texts()[2:6], "disabled", [p.locator("main button").nth(i).is_disabled() for i in range(2, 6)])
    p.screenshot(path=str(TMP / "dst_live.png"))
    b2 = p.get_by_role("button", name="Download", exact=True); print("download buttons now", b2.count())
    if b2.count() > 6:
        allr.clear(); b2.nth(6).click(timeout=5000); p.wait_for_timeout(8000); print("7th", dl, allr[-3:])
    s.close()
