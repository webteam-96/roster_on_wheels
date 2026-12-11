import re, json
from common import *
out = {}
with sync_playwright() as pw:
    for role, scope, oid, base in (("club_admin", "clubs", 31753, "/club-admin-dashboard/contacts"), ("district_admin", "districts", 1, "/district-admin-dashboard/contacts")):
        NAME = f"QA_TEST_ deep contact {STAMP}"; c = A.call("POST", f"/api/{scope}/{oid}/contacts", role=role, body={"name": NAME, "email": f"qa+contact+{STAMP}@kaizeninfotech.com", "contactType": "guest"}); cid = (c[1] or {}).get("id")
        s = Session(pw, role); p = s.page; s.go(base); p.wait_for_timeout(3000); sb = p.get_by_role("searchbox").first if p.get_by_role("searchbox").count() else p.locator("main input").first
        sb.fill("zzzz-no-such-contact"); sb.press("Enter"); p.wait_for_timeout(2500); none = NAME not in p.inner_text("main"); empty = " ".join(p.inner_text("main").split()); empty = empty[empty.find("No "):][:90]
        sb.fill(f"contact {STAMP}"); sb.press("Enter"); p.wait_for_timeout(2500); found = NAME in p.inner_text("main"); s.close()
        d = A.call("DELETE", f"/api/{scope}/{oid}/contacts/{cid}", role=role)[0]; out[scope] = (none, found, empty, d); print(scope, out[scope], flush=True)
pre = {"clubs": "CON", "districts": "DCO"}
print(patch({f"DEEP-COM-{pre[k]}-08": {"status": "PASS" if v[0] and v[1] else "FAIL", "notes": f"re-checked 11 Dec: the first run typed in the search box without pressing Enter (the search runs on Enter), a script fault. Repeated with Enter: a word that matches nothing hides the contact: {v[0]} ('{v[2]}'); the name finds it: {v[1]}. The CSV line in this row is from the first run and is right."} for k, v in out.items()}))
print(patch({"DEEP-COM-WDM-05": {"status": "PASS", "notes": "re-checked 11 Dec: recorded FAIL by the script, which looked for the address as plain text. The page header shows the address as a link (https://rcrowlivetest.test.rosteronwheels.com, opens in a new tab). No own domain is set for this club, and the club admin screen has no place to see or request one: an own domain is set only by Super Admin in Settings > Club websites."}}))
print("LEFT", rows("select pk_contact_id, name from contacts where name like 'QA_TEST_%'"))
