# compact learning dump: scan.py <role> <path[::Button]>...
from common import *
import sys, json
role = sys.argv[1]
with sync_playwright() as pw:
    s = Session(pw, role); p = s.page; main = p.locator("main")
    for a in sys.argv[2:]:
        path, _, btn = a.partition("::")
        try:
            s.mark(); s.go(path); p.wait_for_timeout(2200)
            if btn: p.get_by_role("button", name=btn).first.click(); p.wait_for_timeout(1800)
            f = s.form_dump(); d = p.locator("[role=dialog]")
            print("=====", a, "| url", p.url.split("/admin")[-1])
            print("TEXT", main.inner_text()[:700].replace("\n", " / "))
            if d.count(): print("DIALOG", d.last.inner_text()[:600].replace("\n", " / "))
            print("INPUTS", [(i["tag"][:3], i["type"], i["ph"] or i["label"] or i["name"]) for i in f["inputs"]][:30])
            print("BUTTONS", [b for b in f["buttons"] if b][:45])
            print("API", [x for x in s.api if "/api/" in x][-14:])
        except Exception as e: print("ERR", a, str(e)[:200])
    s.close()
