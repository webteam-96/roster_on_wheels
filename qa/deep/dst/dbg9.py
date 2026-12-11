from common import *
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main")
    s.go("/district-admin-dashboard/district-committee"); p.wait_for_timeout(2500); s.mark(); main.get_by_role("button", name="Add Group").click(); p.wait_for_timeout(2500); f = s.form_dump()
    t = main.inner_text(); print("URL", p.url.split("/admin")[-1]); print("TEXT", t[:900].replace("\n", " / ")); print("INPUTS", [(i["tag"][:3], i["type"], i["ph"] or i["label"] or i["name"]) for i in f["inputs"]][:25]); print("BTN", f["buttons"][:40]); print("API", [a for a in s.api if "/api/" in a and "dashboard" not in a][-6:])
    s.close()
