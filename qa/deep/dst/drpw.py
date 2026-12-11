from common import *
import re
P = "/districts/1/district-report"
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); out = {}
    for tag, (a, b) in (("15 days", ("01/11/2026", "15/11/2026")), ("6 months", ("01/07/2026", "31/12/2026"))):
        s.go(P); p.wait_for_timeout(4000); wb = main.get_by_role("button", name="Word", exact=True).first; box = wb.locator("xpath=ancestor::*[.//input][1]"); ins = box.locator("input[placeholder='dd/mm/yyyy']")
        ins.nth(0).click(); ins.nth(0).fill(a); p.keyboard.press("Enter"); p.keyboard.press("Escape"); ins.nth(1).click(); ins.nth(1).fill(b); p.keyboard.press("Enter"); p.keyboard.press("Escape"); p.wait_for_timeout(500)
        vals = [ins.nth(0).input_value(), ins.nth(1).input_value()]; dis = wb.is_disabled(); txt = box.inner_text()[:260].replace("\n", " / ")
        r = {} if dis else try_download(s, wb, wait=40000, name_hint="drpw"); m = dismiss(s)
        out[tag] = dict(dates=vals, disabled=dis, file=r.get("file"), size=r.get("size"), head=r.get("head"), hits=(r.get("hits") or [])[-2:], msg=m, card=txt); print(tag, out[tag])
    a, b = out["15 days"], out["6 months"]
    rec(s, "DEEP-DST-DRP-09", "district-report", "Word export: Avenue of Service (Word)", P, "district_admin", "functional", "District admin > District Report > Avenue of Service (Word): dates 01/11/2026 to 15/11/2026, press Word; then 01/07/2026 to 31/12/2026 (over the 31 day limit)",
        "A real Word file for the 15 day range; the 6 month range refused with a clear message", (a["size"] or 0) > 1000 and not (b["size"] or 0) > 1000 and (b["disabled"] or bool(b["msg"]) or "31" in b["card"]), f"15 days: {a}; 6 months: {b}"[:1500], "High", shot=True)
    s.close()
