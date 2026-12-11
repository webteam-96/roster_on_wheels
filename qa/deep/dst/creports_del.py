"""Report builder: delete a saved report on the screen (report made through the API with the same body the Save button sends)."""
import re
from common import *
R.remove("DEEP-DST-CRP-10"); PATH = "/club-admin-dashboard/custom-reports"; NAME = f"QA_TEST_ deep report {STAMP} del"
print(A.call("POST", "/api/clubs/31753/custom-reports", role="club_admin", body={"name": NAME, "definition": {"source": "members", "columns": ["name", "club"], "filters": [], "sortBy": None, "sortDesc": False, "groupBy": None, "sumFields": [], "yearId": None}, "scheduleMonthly": False, "scheduleDay": 1, "scheduleFormat": "xlsx"})[:2])
rows = lambda: sql(f"select pk_report_id id, isdeleted d from custom_reports where name='{NAME}'")
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page; main = p.locator("main")
    s.go(PATH); p.wait_for_timeout(1500); s.mark()
    main.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep report")).first.click(); p.wait_for_timeout(800)
    main.get_by_role("button", name="Confirm delete").click(); p.wait_for_timeout(2500); msg = dismiss(s)
    r = rows(); gone = "QA_TEST_ deep report" not in main.inner_text()
    rec(s, "DEEP-DST-CRP-10", "custom-reports", "Delete the saved report", PATH, "club_admin", "functional", "Club admin (ROW Test Club) > Report Builder > Saved reports: press the bin on the QA report, then 'Confirm delete'; select", "Gone from the list; isdeleted=1", gone and r and r[0]["d"] == "1", f"SQL={r}; gone from list={gone}; calls={s.calls()}; message={msg!r}")
    for x in r:
        if x["d"] == "0": print("api cleanup", A.call("DELETE", f"/api/clubs/31753/custom-reports/{x['id']}", role="club_admin")[:2])
    s.close()
print(sql("select pk_report_id, name, isdeleted from custom_reports where name like 'QA_TEST_ deep%'"))
