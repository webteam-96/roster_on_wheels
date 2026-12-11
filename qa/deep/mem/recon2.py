import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
from ui import Session, sync_playwright
def dump(s, n=900):
    d = s.form_dump()
    for i in d["inputs"]:
        print("  IN", json.dumps({k: v for k, v in i.items() if v not in (None, "", False)}, ensure_ascii=False)[:200])
    print("  BTN", d["buttons"][:80])
    print("  TXT", " | ".join(l.strip() for l in s.text().splitlines() if l.strip())[:n])
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    s.go("/members/new-v2?clubId=31753")
    p.get_by_placeholder("Search by mobile number").fill("qa+deep+nobody@kaizeninfotech.com")
    s.mark(); p.get_by_role("button", name="Search").click(); p.wait_for_timeout(3000)
    print("== search-first", s.calls(False)); dump(s, 600)
    s.mark(); s.go("/members/edit-v2/2219?clubId=31753"); p.wait_for_timeout(2000)
    print("== edit-v2", sorted(set(s.api))); dump(s, 1500)
    tabs = p.locator('[role=tab]').all_inner_texts(); print("TABS", tabs)
    s.mark(); s.go("/members/edit/2219?clubId=31753"); p.wait_for_timeout(2000)
    print("== edit v1", sorted(set(s.api))); print("TABS", p.locator('[role=tab]').all_inner_texts()); print("  BTN", s.form_dump()["buttons"])
    s.go("/club-admin-dashboard/membership"); p.wait_for_timeout(2000)
    print("== membership"); dump(s, 1500); print("TABS", p.locator('[role=tab]').all_inner_texts())
    s.close()
