"""Hand re-check of DEEP-MEM-LST-17 on the screen: Member Lists with Member type = Honorary (ROW Test Club has no honorary member)."""
import re
from common import *
with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    s.go("/club-admin-dashboard/member-lists"); p.wait_for_timeout(4000)
    print("BTN", [b for b in p.locator("main button").all_inner_texts() if b.strip()][:30])
    before = p.locator("main tbody tr").count()
    s.mark(); p.locator("main").get_by_role("button", name=re.compile("All members")).first.click(); p.wait_for_timeout(500); p.get_by_role("option", name="Honorary", exact=True).click(); p.wait_for_timeout(1500)
    b = p.locator("main").get_by_role("button", name=re.compile("^(Preview|Apply|Show|Search|Filter)"))
    print("apply buttons", b.all_inner_texts())
    if b.count():
        b.first.click()
    p.wait_for_timeout(3500)
    rows = [t[:60].replace(chr(10), " ") for t in p.locator("main tbody tr").all_inner_texts()]
    print("rows before", before, "after", len(rows), rows[:4]); print("calls", [c for c in s.api if "smart-lists" in c][-3:])
    print("TEXT", [l for l in p.locator("main").inner_text().splitlines() if re.search("match|member", l, re.I)][:6])
    s.shot("member-lists", "DEEP-MEM-LST-17-recheck"); s.close()
