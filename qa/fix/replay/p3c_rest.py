"""Priority 3c: youth participant delete (409 path), monthly report preview 404, meeting duty date window and edit, own-domain check,
public feeds never send an unsafe link, Server header, a larger upload, and district admin's own goal entry / survey / payment link. Local API only."""
import lib, json, datetime, zlib, struct, os, urllib.request
from lib import call, rec, sql, short
t = lib.tokens(); sa, ca, da = t["SA"], t["CA"], t["DA"]
C, D, Y = 31753, 1, 47
made = {}
def save(): json.dump(made, open(lib.HERE / "made_p3c.json", "w"))

# ---------- youth participant delete: 204 before approval, 409 once approved (DEEP-MTG-YTH-12)
YC, YD = f"/api/youth/clubs/{C}", f"/api/youth/districts/{D}"
st, offs = call("GET", f"{YC}/officers", ca); club_off = {o.get("memberId") for o in offs} if isinstance(offs, list) else set()
st, doffs = call("GET", f"{YD}/officers", da); dist_off = {o.get("memberId") for o in doffs} if isinstance(doffs, list) else set()
print("youth officers club", club_off, "district", dist_off)
if 2059 not in club_off: made["youth_club_officer_added"] = True; print("appoint club youth officer", call("POST", f"{YC}/officers", ca, {"memberId": 2059})[0])
if 2058 not in dist_off: made["youth_chair_added"] = True; print("appoint district youth chair", call("POST", f"{YD}/officers", da, {"memberId": 2058})[0])
save()
P = {"program": "ryla", "yearId": Y, "fullName": "QA_TEST_ Participant", "contactEmail": "qa_test@example.com"}
st, b = call("POST", f"{YC}/participants", ca, P); p1 = b.get("id") if isinstance(b, dict) else None; made["participant1"] = p1; save()
rec("YTH-1 club youth officer adds a participant", f"POST {YC}/participants {{program:'ryla', yearId:47, fullName:'QA_TEST_ Participant', contactEmail}}", "200 with id, status applied", f"{st} {short(b,200)}", st == 200 and p1 and b.get("status") == "applied")
st, b = call("DELETE", f"{YC}/participants/{p1}", ca)
st2, b2 = call("DELETE", f"{YC}/participants/{p1}", ca)
rec("YTH-2 delete an applied participant, then again", f"DELETE {YC}/participants/{{id}} twice", "204, then 404", f"{st}; {st2} {short(b2,80)}", st == 204 and st2 == 404)
st, b = call("POST", f"{YC}/participants", ca, dict(P, fullName="QA_TEST_ Participant approved")); p2 = b.get("id") if isinstance(b, dict) else None; made["participant2"] = p2; save()
st, b = call("PUT", f"{YD}/participants/{p2}/status", da, {"status": "approved"})
rec("YTH-3 district youth chair approves the participant", f"PUT {YD}/participants/{{id}}/status {{status:'approved'}}", "200, status approved", f"{st} {short(b,160)}", st == 200 and isinstance(b, dict) and b.get("status") == "approved")
st, b = call("DELETE", f"{YC}/participants/{p2}", ca)
still = sql(f"select count(*) from information_schema.tables where table_schema='row_prod_copy' and table_name='youth_participants'")
rec("YTH-4 delete an approved participant is refused (the 409 path)", f"DELETE {YC}/participants/{{id}} (approved)", '409 "An approved or attended participant cannot be removed. Withdraw it instead."', f"{st} {short(b,160)}", st == 409)
st, b = call("PUT", f"{YC}/participants/{p2}/status", ca, {"status": "withdrawn"})
st2, b2 = call("DELETE", f"{YC}/participants/{p2}", ca)
rec("YTH-5 withdraw it, then delete", f"PUT {YC}/participants/{{id}}/status {{status:'withdrawn'}}, then DELETE", "200, then 204", f"{st} {short(b,80)}; {st2}", st == 200 and st2 == 204)
if made.get("youth_club_officer_added"): print("remove club youth officer", call("DELETE", f"{YC}/officers/2059", ca)[0])
if made.get("youth_chair_added"): print("remove district youth chair", call("DELETE", f"{YD}/officers/2058", da)[0])

# ---------- club monthly report preview: month with no report -> 404 (was 500)
found = {}
for month in range(1, 13):
    st, b = call("GET", f"/api/clubs/{C}/monthly-reports/preview/{Y}/{month}", ca)
    found.setdefault(st, []).append(month)
print("preview status by month:", found)
m404 = (found.get(404) or [None])[0]; m200 = (found.get(200) or [None])[0]
st, b = call("GET", f"/api/clubs/{C}/monthly-reports/preview/{Y}/{m404 or 1}", ca)
rec("CMR-1 preview of a month with no report", f"GET /api/clubs/{C}/monthly-reports/preview/{Y}/{m404 or 1}", '404 "There is no report for this month yet." (was 500)', f"{st} {short(b,140)}; statuses over the 12 months: { {k: len(v) for k, v in found.items()} }", st == 404 and 500 not in found)
if m200:
    st, b = call("GET", f"/api/clubs/{C}/monthly-reports/preview/{Y}/{m200}", ca)
    rec("CMR-2 preview of a month that has a report still opens", f"GET /api/clubs/{C}/monthly-reports/preview/{Y}/{m200}", "200", f"{st} keys {list(b.keys())[:6] if isinstance(b, dict) else short(b,80)}", st == 200)

# ---------- meeting duties (DEEP-MTG-DUT-05 date window, DUT-12 edit)
DU = f"/api/clubs/{C}/meeting-duties"
import re
src = open(lib.HERE.parents[2] / "row" / "api" / "Controllers" / "SpeakersController.cs", encoding="utf-8").read()
mm = re.search(r'const string Duties\s*=\s*"([^"]+)"', src); DU = "/" + mm.group(1).replace("{clubId:int}", str(C)).replace("{clubId}", str(C)) if mm else DU
today = datetime.date.today()
d = lambda days: (today + datetime.timedelta(days=days)).isoformat() + "T00:00:00"
st, b = call("POST", DU, ca, {"meetingDate": d(7), "duty": "QA_TEST_ Greeter", "memberId": 2059, "note": "QA_TEST_"})
did = b.get("id") if isinstance(b, dict) else None; made["duty"] = did; save()
rec("DUT-1 add a meeting duty next week", f"POST {DU} {{meetingDate: +7 days, duty:'QA_TEST_ Greeter', memberId, note}}", "200 with id", f"{st} {short(b,160)}", st == 200 and did)
st, b = call("POST", DU, ca, {"meetingDate": d(-400), "duty": "QA_TEST_ Greeter old", "memberId": 2059, "note": ""})
if st == 200 and isinstance(b, dict): made["duty_old"] = b.get("id"); save()
rec("DUT-2 a duty 400 days back is refused (DEEP-MTG-DUT-05)", f"POST {DU} {{meetingDate: -400 days}}", '400 "Pick a meeting date from the last 31 days or the next two years."', f"{st} {short(b,140)}", st == 400)
st, b = call("POST", DU, ca, {"meetingDate": d(800), "duty": "QA_TEST_ Greeter far", "memberId": 2059, "note": ""})
if st == 200 and isinstance(b, dict): made["duty_far"] = b.get("id"); save()
rec("DUT-3 a duty 800 days ahead is refused", f"POST {DU} {{meetingDate: +800 days}}", "400", f"{st} {short(b,140)}", st == 400)
st, b = call("POST", DU, ca, {"meetingDate": d(-20), "duty": "QA_TEST_ Greeter recent", "memberId": 2059, "note": ""})
if st == 200 and isinstance(b, dict): made["duty_recent"] = b.get("id"); save()
rec("DUT-4 a duty 20 days back is accepted (inside the window)", f"POST {DU} {{meetingDate: -20 days}}", "200", f"{st} {short(b,100)}", st == 200)
if did:
    st, b = call("PUT", f"{DU}/{did}", ca, {"meetingDate": d(7), "duty": "QA_TEST_ Greeter edited", "memberId": 2059, "note": "QA_TEST_ edited"})
    rec("DUT-5 edit the duty (DEEP-MTG-DUT-12)", f"PUT {DU}/{{id}} (duty text and note changed, same date)", "200, saved", f"{st} {short(b,160)}", st == 200 and "edited" in str(b))
    st, b = call("PUT", f"{DU}/{did}", ca, {"meetingDate": d(-400), "duty": "QA_TEST_ Greeter edited", "memberId": 2059, "note": ""})
    rec("DUT-6 edit to a date 400 days back is refused", f"PUT {DU}/{{id}} {{meetingDate: -400 days}}", "400", f"{st} {short(b,140)}", st == 400)
for k in ("duty", "duty_recent", "duty_old", "duty_far"):
    if made.get(k):
        st, b = call("DELETE", f"{DU}/{made[k]}", ca)
        if k == "duty": rec("DUT-7 delete the duty", f"DELETE {DU}/{{id}}", "200 or 204", f"{st} {short(b,60)}", st in (200, 204))
        else: print("delete", k, st)

# ---------- own domain check (DEEP-COM-WDM-04). The checks run before any read or write: equal start and end dates stop a valid
# value at the next rule ("End date must be after start date."), so nothing is saved and no site record changes.
W = "/api/admin/club-websites/99999999"
def dom(v): return call("PUT", W, sa, {"subdomain": "qatestreplay", "clientDomain": v, "themeId": 1, "startDate": "2026-12-11T00:00:00", "endDate": "2026-12-11T00:00:00", "isPurchased": False})
for i, (v, good) in enumerate((("www.rcqatest.org", True), ("https://www.rcqatest.org/", True), ("rc-qa-test.co.in", True), ("not a domain", False), ("localhost", False), ("192.168.1.10", False), ("rcqatest", False), ("rcqatest.123", False), ("javascript:alert(1)", False), ("www.rc_qatest.org", False))):
    st, b = dom(v); msg = (b or {}).get("message", "") if isinstance(b, dict) else str(b)
    passed_rule = "End date must be after start date" in msg
    rec(f"WDM-{i+1} own domain {v!r} " + ("accepted by the domain rule" if good else "refused"), f"PUT {W} {{subdomain, clientDomain:{v!r}, themeId, startDate = endDate}} as Super Admin (stops before any save)",
        "400 from the next rule (dates): the domain passed" if good else "400 naming the domain", f"{st} {msg[:150]}", st == 400 and (passed_rule if good else not passed_rule))
st, b = call("PUT", "/api/admin/club-websites/settings", sa, {"defaultReminderDays": 30, "parentDomain": "not a domain"})
rec("WDM-11 Parent Domain setting with a bad value refused", "PUT /api/admin/club-websites/settings {defaultReminderDays:30, parentDomain:'not a domain'}", "400 naming the Parent Domain, nothing saved", f"{st} {short(b,160)}", st == 400 and "Parent Domain" in str(b))

# ---------- public feeds never send an unsafe link (DEEP-COM-WAD-03, rows saved before the rule): rows planted by SQL
for tb, img in (("club_website_advertisement", "advertisement_image_path"), ("club_website_banner", "banner_image_path")):
    for link, tag in (("javascript:alert(1)", "unsafe"), ("https://www.rotary.org/", "safe"), ("data:text/html,<b>x</b>", "unsafe2")):
        sql(f"insert into {tb} (fk_club_id,fk_year_id,{img},description,sort_order,is_active,created_by,isdeleted,link_url) values ({C},{Y},'QA_TEST_.png','QA_TEST_ {tag}',99,1,1,0,'{link}')")
for name, url in (("advertisements v1", f"/api/public/club/{C}/advertisements"), ("advertisements v2", f"/api/public/club/{C}/v2/advertisements"), ("banners v1", f"/api/public/club/{C}/banners"), ("banners v2", f"/api/public/club/{C}/v2/banners")):
    st, b = call("GET", url + f"?yearId={Y}")
    raw = json.dumps(b)
    items = b if isinstance(b, list) else next((v for v in (b or {}).values() if isinstance(v, list)), []) if isinstance(b, dict) else []
    mine = [x for x in items if isinstance(x, dict) and str(x.get("description", "")).startswith("QA_TEST_")]
    links = {x.get("description"): x.get("linkUrl") for x in mine}
    ok = st == 200 and "javascript:" not in raw.lower() and "data:text" not in raw.lower() and links.get("QA_TEST_ safe") == "https://www.rotary.org/" and len(mine) == 3
    rec(f"WAD-F {name}: public feed sends no unsafe link", f"GET {url}?yearId={Y} (no sign-in) with 3 planted rows: javascript:, data:, https", "200; the two unsafe rows come with linkUrl null, the https one keeps its link", f"{st} planted rows seen {len(mine)}: {links}", ok)
print("planted rows removed:", sql("delete from club_website_advertisement where description like 'QA\\\\_TEST\\\\_ %' and created_by=1 and advertisement_image_path='QA_TEST_.png'; delete from club_website_banner where description like 'QA\\\\_TEST\\\\_ %' and banner_image_path='QA_TEST_.png'") or "ok")

# ---------- Server header (BUG-142)
r = urllib.request.urlopen(lib.B + "/api/health"); hdr = {k.lower(): v for k, v in r.headers.items()}
rec("HDR-1 the API sends no Server: Kestrel header", "GET /api/health, response headers", "no Server header (or not Kestrel), no X-Powered-By", f"server={hdr.get('server')!r} x-powered-by={hdr.get('x-powered-by')!r}", "kestrel" not in str(hdr.get("server", "")).lower() and "x-powered-by" not in hdr)

# ---------- an upload well over 64 KB still works (SEC-S-010: such uploads now go through a temp file)
w = h = 400
rawpx = b"".join(b"\x00" + os.urandom(w * 3) for _ in range(h))
ch = lambda k, dd: struct.pack(">I", len(dd)) + k + dd + struct.pack(">I", zlib.crc32(k + dd) & 0xffffffff)
big = b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(rawpx, 0)) + ch(b"IEND", b"")
body, ct = lib.multipart({}, [("file", "QA_TEST_big.png", "image/png", big)])
st, b = call("POST", f"/api/clubs/{C}/website-media", ca, raw=body, ctype=ct)
mid = b.get("id") if isinstance(b, dict) else None; made["media_big"] = mid; save()
size = 0
if mid:
    try: size = len(urllib.request.urlopen(lib.B + b["url"]).read())
    except Exception as e: size = -1
rec("UPL-9 a 480 KB photo uploads and is served", f"POST /api/clubs/{C}/website-media (multipart file QA_TEST_big.png, {len(big)//1024} KB)", "200, file served", f"{st} {short(b,120)}; served {size} bytes", st == 200 and size > 1000)
if mid: print("delete big media", call("DELETE", f"/api/clubs/{C}/website-media/{mid}", ca)[0])
st, b = call("POST", f"/api/districts/{D}/website-media", da, raw=lib.multipart({}, [("file", "QA_TEST_district.pdf", "application/pdf", b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n")])[0], ctype=None) if False else (0, None)

# ---------- district admin: goal entry, survey draft, payment link
st, f = call("GET", f"/api/goal-setting/districts/3?districtId={D}", da)
if st == 200:
    tgt = next((x for x in f["fields"] if x["fieldRole"] == "Target" and x["dataType"] in ("Currency", "Integer", "Decimal") and x["numericValue"] is None), None)
    print("district goal form:", {k: f[k] for k in ("yearId", "isEditable", "isLocked")}, "free target field:", tgt and (tgt["fieldId"], tgt["dataType"]))
    if tgt and f["isEditable"] and not f["isLocked"]:
        fid, yid = tgt["fieldId"], f["yearId"]
        pre = sql("select coalesce(max(pk_id),0) from goal_entries")
        st, b = call("POST", f"/api/goal-setting/districts/3?districtId={D}", da, {"yearId": yid, "entries": [{"fieldId": fid, "numericValue": 2500.75}]})
        v = sql(f"select NumericValue from goal_entries where fk_district_id={D} and EntityType='District' and fk_year_id={yid} and fk_field_id={fid} and isdeleted=0")
        rec("GOAL-D1 district admin saves a district goal figure", f"POST /api/goal-setting/districts/3?districtId={D} {{yearId, entries:[{{fieldId:{fid}, numericValue:2500.75}}]}}", "200, stored 2500.75", f"{st}; stored {v}", st == 200 and v == "2500.75")
        st, b = call("POST", f"/api/goal-setting/districts/3?districtId={D}", da, {"yearId": yid, "entries": [{"fieldId": fid, "numericValue": -1}]})
        rec("GOAL-D2 district goal -1 refused", "same call, numericValue -1", '400 "A goal figure cannot be negative."', f"{st} {short(b,100)}", st == 400)
        st, b = call("POST", f"/api/goal-setting/districts/3?districtId={D}", da, {"yearId": yid, "entries": [{"fieldId": fid, "numericValue": None}]})
        print("district goal cleared", st, "rows removed:", sql(f"delete from goal_entries where pk_id>{pre} and fk_district_id={D} and fk_field_id={fid}; select row_count()"))
    else:
        rec("GOAL-D1 district admin saves a district goal figure", f"GET /api/goal-setting/districts/3?districtId={D}", "an editable form with a free target field", f"editable={f['isEditable']} locked={f['isLocked']} free field={bool(tgt)}", False, "not run: no free target field or the form is locked")
else:
    rec("GOAL-D1 district admin opens the district goal form", f"GET /api/goal-setting/districts/3?districtId={D}", "200", f"{st} {short(f,160)}", False)
now = datetime.datetime.now(datetime.timezone.utc); iso = lambda x: x.strftime("%Y-%m-%dT%H:%M:%SZ")
sv = {"title": "QA_TEST_ district survey", "description": "", "subGroupId": None, "isAnonymous": True, "showResults": False, "opensAt": iso(now + datetime.timedelta(days=1)), "closesAt": iso(now + datetime.timedelta(days=5)),
      "questions": [{"id": 0, "text": "Rate the district conference", "type": "rating", "required": True, "options": []}]}
st, b = call("POST", f"/api/districts/{D}/surveys", da, sv); sid = b.get("id") if isinstance(b, dict) else None; made["district_survey"] = sid; save()
st2, b2 = call("PUT", f"/api/districts/{D}/surveys/{sid}", da, dict(sv, title="QA_TEST_ district survey edited"))
st3, b3 = call("DELETE", f"/api/districts/{D}/surveys/{sid}", da)
rec("SUR-D1 district admin: survey draft create, edit, delete", f"POST /api/districts/{D}/surveys, PUT .../{{id}}, DELETE .../{{id}}", "200, 200, 204", f"{st} {short(b,60)}; {st2} title={(b2 or {}).get('title') if isinstance(b2, dict) else short(b2,100)!r}; {st3}", st == 200 and st2 == 200 and st3 == 204)
st, b = call("POST", f"/api/districts/{D}/surveys", da, dict(sv, subGroupId=1))
if st == 200 and isinstance(b, dict): made["district_survey_sg"] = b.get("id"); save(); call("DELETE", f"/api/districts/{D}/surveys/{b.get('id')}", da)
rec("SUR-D2 a district survey with a sub group is refused in plain words", f"POST /api/districts/{D}/surveys (subGroupId 1)", "400, plain message", f"{st} {short(b,160)}", st == 400 and "ransaction" not in str(b))
f = {"formType": "1", "amountType": "1", "title": "QA_TEST_ district link", "description": "QA_TEST_", "isForAllDistricts": "false", "districtIdsList": "", "fkDistrictMasterId": str(D), "fkClubId": "", "recipientType": "1", "isHideCharges": "false",
     "emailCc": "", "googleSheetEmail": "", "registrations[0].registrationName": "QA_TEST_ Delegate", "registrations[0].amount": "250.00"}
body, ct = lib.multipart(f, [])
st, b = call("POST", "/api/event-payment-links/create-full", da, raw=body, ctype=ct); lid = b.get("id") if isinstance(b, dict) else None; made["district_link"] = lid; save()
rec("EPL-D1 district admin creates a district payment link with a registration type", "POST /api/event-payment-links/create-full (form, fkDistrictMasterId 1, no club, 1 registration type 250.00)", "200 with id", f"{st} {short(b,140)}", st == 200 and lid)
if lid:
    f["title"] = "QA_TEST_ district link edited"; f["registrations[0].amount"] = "300.00"; body, ct = lib.multipart(f, [])
    st, b = call("PUT", f"/api/event-payment-links/{lid}/update-full", da, raw=body, ctype=ct)
    row = sql(f"select l.Title, (select group_concat(Amount) from event_payment_registrations r where r.fk_payment_link_id=l.pk_id and r.isdeleted=0) from event_payment_links l where l.pk_id={lid}")
    rec("EPL-D2 district admin edits it (title, amount 300.00)", "PUT /api/event-payment-links/{id}/update-full", "200, saved", f"{st} {short(b,80)}; row {row!r}", st == 200 and "edited" in row and "300.00" in row)
    st1, b1 = call("PATCH", f"/api/event-payment-links/{lid}/toggle-active", da); st2, b2 = call("DELETE", f"/api/event-payment-links/{lid}", da)
    rec("EPL-D3 district admin deactivates and deletes it", "PATCH .../toggle-active, DELETE /api/event-payment-links/{id}", "200, 200", f"{st1}; {st2} {short(b2,80)}", st1 == 200 and st2 == 200)
save()
