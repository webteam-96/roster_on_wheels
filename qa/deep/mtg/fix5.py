from common import *
for r in sqlrows("select pk_sub_group_id id, GroupName n, fk_club_id c from sub_groups where GroupName like 'QA_TEST_ deep%' and (isdeleted=0 or isdeleted is null)"):
    print("delete sub group", r, api("DELETE", f"/api/clubs/31753/sub-groups/{r['id']}", "club_admin")[0])
print(sql("select count(*) live_groups from sub_groups where GroupName like 'QA_TEST_ deep%' and (isdeleted=0 or isdeleted is null)"))
print(sql("select * from committee_documents where title like 'QA_TEST_ deep%'")[:700])
print(sql("select * from meeting_duties where fk_club_id=31753 order by 1 desc limit 3")[:900])
print(sql("select * from service_hours where fk_club_id=31753 order by 1 desc limit 3")[:900])
def fx(rows):
    for r in rows:
        c = r["case_id"]
        if c == "DEEP-MTG-VOL-17":
            r["status"], r["severity"] = "PASS", ""; r["notes"] = "Re-checked by hand: the email-coordinators call returned 200 and went to the single QA coordinator; the notice is inline, the script looked for a dialog (tester error)."
        if c == "DEEP-MTG-VOL-12":
            r["notes"] = "Re-check: the refusal seen was 'email already signed up', so the full-slot rule itself was not proven by this case."
        if c == "DEEP-MTG-SUR-20":
            r["status"], r["severity"] = "PASS", ""; r["actual"] = "HTTP 200, but the server keeps the published questions, audience and anonymity and ignores the ones sent (SurveyService.UpdateAsync); results afterwards still had the 4 questions. " + r["actual"][:200]
        if c == "DEEP-MTG-SUR-06":
            r["notes"] = "Re-checked by hand through the API: PUT on a draft aimed at a sub group always answers 400 'The transaction associated with this command is not the connection's active transaction'; the same PUT on a draft for all members answers 200. Publish on the screen saves first, so a sub-group survey cannot be published from the screen either (SUR-07 was published by API)."
        if c == "DEEP-MTG-SUR-07":
            r["status"], r["severity"] = "FAIL", "High"; r["notes"] = "Publish on the screen did nothing (it saves first and the save fails, see SUR-06); the survey was published by the API call to continue the test."
    return rows
R.rewrite(fx)
rec = Rec("PRX", "service-projects", "club_admin")
rec.add(None, "Project save call accepts a module that does not exist", "validation", "POST /api/clubs/31753/projects with the form's own body and moduleId 999999", "400", False, "HTTP 200 {'id': 488}: a project row was created under module 999999, which no screen lists (found only by id; deleted by id afterwards)", "Medium", route="POST /api/clubs/31753/projects")
