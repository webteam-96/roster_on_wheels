"""Priority 3e: approved story withdrawn by the club admin (DEEP-COM-STO-14); script in an event description is cleaned on the
public read (BUG-009 / SEC-XSS-001), on one event row planted by SQL. Local API only."""
import lib, json
from lib import call, rec, sql, short
t = lib.tokens(); ca = t["CA"]
C = 31753
made = {}
S = f"/api/club-stories/{C}"
st, b = call("POST", S, ca, {"title": "QA_TEST_ story", "body": "QA_TEST_ replay: our club planted forty trees on Saturday."})
sid = b.get("id") if isinstance(b, dict) else None; made["story"] = sid
json.dump(made, open(lib.HERE / "made_p3e.json", "w"))
rec("STO-1 send a story to the club", f"POST {S} {{title:'QA_TEST_ story', body}}", "200 with id", f"{st} {short(b,120)}", st == 200 and sid)
st, b = call("PUT", f"{S}/{sid}", ca, {"title": "QA_TEST_ story edited", "body": "QA_TEST_ replay: our club planted fifty trees on Saturday."})
rec("STO-2 edit it while it waits", f"PUT {S}/{{id}}", "200", f"{st} {short(b,100)}", st == 200)
st, b = call("POST", f"{S}/{sid}/review", ca, {"decision": "approve", "note": None})
stt = sql(f"select status from club_stories where pk_story_id={sid}")
rec("STO-3 the club admin approves it", f"POST {S}/{{id}}/review {{decision:'approve'}}", "200, status Approved", f"{st} {short(b,80)}; status {stt}", st == 200 and stt == "Approved")
st, b = call("DELETE", f"{S}/{sid}", ca)
row = sql(f"select status,isdeleted from club_stories where pk_story_id={sid}")
rec("STO-4 the club admin withdraws the approved story (DEEP-COM-STO-14)", f"DELETE {S}/{{id}} (approved)", "200, story removed", f"{st} {short(b,80)}; row (status, isdeleted) {row!r}", st == 200 and row.endswith("1"))
st, b = call("DELETE", f"{S}/{sid}", ca)
rec("STO-5 withdraw again", f"DELETE {S}/{{id}} again", "404", f"{st} {short(b,80)}", st == 404)

# event with markup in its description, planted (rows saved before the fix); read through the public feed
desc = "QA_TEST_ <b>bold</b><script>alert(1)</script><img src=x onerror=alert(2)><a href=\"javascript:alert(3)\">x</a>"
r = sql("insert into upcoming_events (fk_club_id,Title,Description,EventVenue,EventDate,PublishDate,ExpiryDate,created_by,isdeleted) values "
        f"({C},'QA_TEST_ event','{desc.replace(chr(39), chr(39)*2)}','QA_TEST_ hall',date_add(curdate(), interval 20 day),date_sub(now(), interval 1 day),date_add(now(), interval 25 day),1,0)")
r2 = sql("insert into upcoming_events (fk_club_id,Title,Description,EventVenue,EventDate,PublishDate,ExpiryDate,created_by,isdeleted) values "
         f"({C},'QA_TEST_ event plain','QA_TEST_ plain text, 5 < 6 & fine','QA_TEST_ hall',date_add(curdate(), interval 21 day),date_sub(now(), interval 1 day),date_add(now(), interval 25 day),1,0)")
print("plant:", r or "ok", r2 or "ok")
st, b = call("GET", f"/api/public/club/{C}/upcoming-events?limit=50")
mine = [e for e in (b if isinstance(b, list) else []) if str(e.get("title", "")).startswith("QA_TEST_ event")]
d1 = next((e.get("description") for e in mine if e["title"] == "QA_TEST_ event"), None)
d2 = next((e.get("description") for e in mine if e["title"] == "QA_TEST_ event plain"), None)
low = (d1 or "").lower()
rec("XSS-1 script in an event description is cleaned on the public read (BUG-009 / SEC-XSS-001)", f"GET /api/public/club/{C}/upcoming-events?limit=50 (no sign-in), event planted with <script>, onerror and a javascript: link",
    "200; no <script>, no onerror, no javascript:; the harmless <b> stays", f"{st} description sent: {d1!r}", st == 200 and d1 is not None and "<script" not in low and "onerror" not in low and "javascript:" not in low and "<b>bold</b>" in low)
rec("XSS-2 plain text in an event description is left as typed", "same call, second planted event with the text '5 < 6 & fine'", "description unchanged or only its '<' handled, no text lost", f"description sent: {d2!r}", d2 is not None and "fine" in d2 and "QA_TEST_ plain text" in d2,
    "" if d2 == "QA_TEST_ plain text, 5 < 6 & fine" else "the text holds a '<', so it went through the cleaner: compare with what was typed")
print("events removed:", sql(f"delete from upcoming_events where fk_club_id={C} and Title like 'QA\\\\_TEST\\\\_ event%' and EventVenue='QA_TEST_ hall'; select row_count()"))
print("story removed:", sql(f"delete from club_stories where pk_story_id={sid}; select row_count()"))
