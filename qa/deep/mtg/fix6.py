from common import *
def fx(rows):
    for r in rows:
        c = r["case_id"]
        if c == "DEEP-MTG-BUR-23":
            r["status"], r["severity"] = "PASS", ""; r["notes"] = "Re-check: 400 'A rated talk stays on record' is the intended rule (SpeakerBureauService.CancelBookingAsync); the script expected a rated talk to be cancellable (tester error). Cancelling an unrated booking was not exercised."
        if c == "DEEP-MTG-SVH-11":
            r["status"], r["severity"] = "BLOCKED", ""; r["notes"] = "Not verified: the script did not read the leaderboard (no value captured). Not a product finding."
        if c == "DEEP-MTG-ENG-04":
            r["status"], r["severity"] = "BLOCKED", ""; r["notes"] = "Not verified: the script could not find the 'Approved' filter tab (script problem); the card filter tabs were not exercised."
        if c == "DEEP-MTG-ENG-02":
            r["severity"] = "Low"; r["notes"] = "Re-check: the save itself worked (PUT 200, API returns 2, 4, 6 and the message). What failed is the 'Anniversary years' card at the top, which still showed 1, 3, 5, 10 right after the save. Seen once; settings were put back to 1, 3, 5, 10 and an empty message."
    return rows
R.rewrite(fx)
print(sql("select pk_id, isdeleted from committee_documents where title like 'QA_TEST_ deep%'"))
