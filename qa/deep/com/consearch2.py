import json
from common import *
NAME = f"QA_TEST_ deep contact {STAMP}"; c = A.call("POST", "/api/clubs/31753/contacts", role="club_admin", body={"name": NAME, "email": f"qa+contact+{STAMP}@kaizeninfotech.com", "contactType": "guest"}); cid = c[1]["id"]
for q in ("zzzz-no-such-contact", f"contact%20{STAMP}", ""):
    r = A.call("GET", f"/api/clubs/31753/contacts?search={q}", role="club_admin"); print(q, r[0], json.dumps(r[1])[:260])
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page; s.go("/club-admin-dashboard/contacts"); p.wait_for_timeout(3000); sb = p.get_by_label("Search contacts by name", exact=False).first; print("boxes", p.get_by_role("searchbox").count(), sb.count())
    s.mark(); sb.click(); p.keyboard.type("zzzz-no-such-contact"); p.keyboard.press("Enter"); p.wait_for_timeout(3000); print([a for a in s.api if "contacts" in a]); t = " ".join(p.inner_text("main").split()); print(NAME in t, t[t.find("Find duplicates"):][:300]); s.close()
print(A.call("DELETE", f"/api/clubs/31753/contacts/{cid}", role="club_admin")[0])
