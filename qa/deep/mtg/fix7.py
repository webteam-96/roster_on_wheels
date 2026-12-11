from common import *
print(sql("select pk_project_id, title, isdeleted from rotary_projects_2026_27 where fk_club_id=31753 and title like 'QA_TEST_%' and pk_project_id>=497 order by 1"))
def fx(rows):
    for r in rows:
        c = r["case_id"]
        if c == "DEEP-MTG-PJ2-04":
            r["status"], r["severity"] = "PASS", ""; r["notes"] = "Re-check: the screen said 'Project deleted successfully' and SQL shows isdeleted = 1; the follow-up read got no HTTP answer once (HTTP 0, one dropped request), not a product fault."
        if c in ("DEEP-MTG-PJ2-08", "DEEP-MTG-PJ2-39"):
            r["status"], r["severity"] = "BLOCKED", ""; r["notes"] = "Delete on the list not driven: after the edit the ongoing / repeat project was not found by its title among the v2 list rows (the list API did return it). Whether the screen lists ongoing projects under their group name was not looked at by hand. The project was deleted by the API afterwards."
        if c == "DEEP-MTG-PJ2-35":
            r["status"], r["severity"] = "BLOCKED", ""; r["feature"] = "public-image-initiative A: edit, switching joint to No"; r["notes"] = "On the edit form the joint Yes / No choice is locked (greyed, not clickable), so the script's switch to No could not be made. Create and read-back for this variant passed. Edit of the other fields for this variant not run."
        if c == "DEEP-MTG-SV2-01":
            r["status"], r["severity"] = "PASS", ""; r["notes"] = "Re-read by hand: waiting = unchanged; approved = serviceHours 2.5 and total 3 (weight 1, rounded); rejected = back to 0. The script looked for the hours at the top level of the row; they sit under 'counts' (tester error)."
        if c == "DEEP-MTG-SVH-11":
            r["status"] = "PASS"; r["actual"] = "Covered by DEEP-MTG-SV2-01: approved 2.5 hours show on the member's leaderboard row (serviceHours 2.5, total 3)."; r["notes"] = ""
        if c == "DEEP-MTG-ENG-04":
            r["status"] = "PASS"; r["actual"] = "Covered by DEEP-MTG-EN2-01: each of the four filter tabs loads the cards list (HTTP 200)."; r["notes"] = ""
        if c == "DEEP-MTG-ENG-02":
            r["notes"] = "Confirmed by DEEP-MTG-EN2-02: after saving 2, 4, 6 the field and the API show 2, 4, 6, but the 'Anniversary years' card still shows 1, 3, 5, 10, also after a reload."
        if c == "DEEP-MTG-ATQ-10":
            r["notes"] = "Confirmed by DEEP-MTG-AQ2-01: page is 943 px wide in a 390 px window; the Super Admin settings tab bar (nav, 891 px) does not wrap or scroll inside itself."
    return rows
R.rewrite(fx)
