"""Corrects three rows of p2b whose check (not the API) was wrong, and re-runs the survey publish step reading the right field.
- survey DTO carries `state` (draft / scheduled / open / closed), not `status`
- the public page read answers 204, not 404, when no page is published (written decision in WebsitePagesController.Public)"""
import lib, json, datetime
from lib import call, rec, sql, short
t = lib.tokens(); ca = t["CA"]
C, Y = 31753, 47
rows = [json.loads(l) for l in lib.RESULTS.read_text(encoding="utf-8").splitlines() if l.strip()]
out = []
for r in rows:
    if r["case"].startswith(("SUR-4", "SUR-5")): continue          # re-run below
    if r["case"].startswith(("WPG-C4", "WPG-D4")):
        r["expected"] = "200, then 204 (no published page: 204 by design, not 404)"; r["ok"] = r["actual"].startswith("200") and r["actual"].endswith("public 204")
        r["note"] = "first run expected 404; the controller answers 204 on purpose so a visitor's browser logs no error"
    out.append(r)
lib.RESULTS.write_text("\n".join(json.dumps(r) for r in out) + "\n", encoding="utf-8")
st, mem = call("GET", f"/api/clubs/{C}/sub-groups/club-members", ca)
st, b = call("POST", f"/api/clubs/{C}/sub-groups", ca, {"yearId": Y, "groupName": "QA_TEST_ Committee 2", "memberIds": [m["memberId"] for m in mem[:2]]})
sg = b["id"]
now = datetime.datetime.now(datetime.timezone.utc); iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")
st, b = call("POST", f"/api/clubs/{C}/surveys", ca, {"title": "QA_TEST_ survey 2", "description": "", "subGroupId": sg, "isAnonymous": False, "showResults": True, "opensAt": iso(now + datetime.timedelta(days=1)), "closesAt": iso(now + datetime.timedelta(days=3)),
                                                     "questions": [{"id": 0, "text": "Which day suits you?", "type": "single", "required": True, "options": ["Saturday", "Sunday"]}]})
sid = b["id"]
json.dump({"survey": sid, "sub_group": sg}, open(lib.HERE / "made_p2c.json", "w"))
st, b = call("POST", f"/api/clubs/{C}/surveys/{sid}/publish", ca)
nq = sql(f"select count(*) from survey_notifications where fk_survey_id={sid}")
rec("SUR-4 publish the draft (in-app notices only, shown from tomorrow; no email)", f"POST /api/clubs/{C}/surveys/{{id}}/publish", "200, state scheduled (opens tomorrow), one in-app notice per sub group member",
    f"{st} state={(b or {}).get('state')!r} audienceCount={(b or {}).get('audienceCount')}; queued in-app notices {nq}", st == 200 and b.get("state") == "scheduled" and nq == "2")
st, b = call("POST", f"/api/clubs/{C}/surveys/{sid}/publish", ca)
rec("SUR-4b publish twice is refused", f"POST /api/clubs/{C}/surveys/{{id}}/publish again", "400", f"{st} {short(b,120)}", st == 400)
st, b = call("POST", f"/api/clubs/{C}/surveys/{sid}/close", ca)
rec("SUR-5 close the survey", f"POST /api/clubs/{C}/surveys/{{id}}/close", "200, state closed", f"{st} state={(b or {}).get('state')!r}", st == 200 and b.get("state") == "closed")
print("delete survey", call("DELETE", f"/api/clubs/{C}/surveys/{sid}", ca)[0], "delete sub group", call("DELETE", f"/api/clubs/{C}/sub-groups/{sg}", ca)[0])
