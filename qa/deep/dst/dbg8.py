from common import *
import json, re
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page; main = p.locator("main")
    s.go("/clubs/31753/club-monthly-report/v3/47/8"); p.wait_for_timeout(4000); t = main.inner_text(); f = s.form_dump()
    print("LEN", len(t)); print("TEXT", t[:2600].replace("\n", " / "))
    print("BUTTONS", [b for b in f["buttons"] if b][:70])
    print("INPUTS", [(i["tag"][:3], i["type"], (i["ph"] or i["label"] or i["name"] or "")[:28]) for i in f["inputs"]][:60])
    print("API", sorted(set(a for a in s.api if "/api/" in a and "dashboard" not in a))[:25])
    s.go("/clubs/31753/ocv-gov/v2/static_documents?yearId=47"); p.wait_for_timeout(2500); dismiss(s)
    print("OCV SELECTS", p.locator("main select").evaluate_all("els => els.map(e => [e.value, e.disabled, [...e.options].map(o => o.value + '=' + o.text + (o.disabled ? ' (disabled)' : '')).join('|')])"))
    s.close()
