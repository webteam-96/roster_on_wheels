import re, sys
from common import *
MID = 2221
with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    for q in ("qa+deep+mem+014356@kaizeninfotech.com", "990014356", "QA TEST deep", "5550114356", "qa%2Bdeep%2Bmem%2B014356"):
        st, b = api(s, "GET", f"/api/clubs/31753/members?page=1&pageSize=20&search={q}")
        print("search", q, st, re.findall(r'"total(?:Count|Items)?":\d+', b), b[:90])
    s.go("/clubs/31753/members"); p.wait_for_timeout(2500)
    s.mark(); p.get_by_role("button", name="Export to Excel").click(); p.wait_for_timeout(15000)
    print("export calls", s.calls(False)); print("dialog:", p.locator('[role=alertdialog],[role=dialog],[role=status]').all_inner_texts()[:3]); print("console", s.console[:3])
    print("toast?", [t for t in s.text().splitlines() if re.search("export|download|fail|error|only", t, re.I)][:6])
    p.get_by_role("button", name="Print").click(); p.wait_for_timeout(800); print("menu", p.get_by_role("menuitem").all_inner_texts()); p.keyboard.press("Escape")
    s.go(f"/members/edit-v2/{MID}?clubId=31753"); p.wait_for_timeout(3000)
    print(p.evaluate("""() => [...document.querySelectorAll('label')].filter(l => /Date reached|Notes|Designation/.test(l.innerText)).map(l => l.outerHTML.slice(0,160) + ' || ' + (l.parentElement.innerHTML.slice(0,400)))"""))
    s.close()
