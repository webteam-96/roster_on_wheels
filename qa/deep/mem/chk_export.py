import json
from common import *
with sync_playwright() as pw:
    s = session(pw, "super_admin"); p = s.page; open_club(p)
    c = api(s, "POST", "/api/clubs/1/board-of-directors", {"nonMemberName": f"QA_TEST_ deep director chk {STAMP}", "nonMemberMobile": "5550107099", "nonMemberEmail": "qa+deep+dirchk@kaizeninfotech.com", "designationId": 12, "yearId": 47}); print("create", c)
    did = json.loads(c[1]).get("id")
    try:
        s.go("/club-admin-dashboard/board-of-directors"); p.wait_for_timeout(5000)
        print("ROWS", [x[:90].replace(chr(10), " ") for x in p.locator("main tbody tr").all_inner_texts()][:5])
        with p.expect_download(timeout=30000) as d:
            p.get_by_role("button", name="Export CSV").click()
        f = DL / ("chk-" + d.value.suggested_filename); d.value.save_as(f); print("CSV", repr(open(f, encoding="utf-8-sig").read()[:400]))
    finally:
        print("delete", api(s, "DELETE", f"/api/clubs/1/board-of-directors/{did}"), sql(f"select isdeleted from board_of_directors where pk_board_director_id={did}"))
    s.close()
