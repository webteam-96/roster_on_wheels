"""Priority 2b: one normal create + edit + delete per module, as club admin of ROW Test Club (31753) and district admin of 5656 (district id 1),
plus the not-replayed rule beside each (duplicate committee, duplicate director, unsafe advert link, survey sub group). Local API only."""
import lib, json, zlib, struct, datetime
from lib import call, rec, sql, short
t = lib.tokens(); ca, da = t["CA"], t["DA"]
C, D, Y = 31753, 1, 47
made = {}
def save(): json.dump(made, open(lib.HERE / "made_p2b.json", "w"))
def png(w=64, h=64):
    raw = b"".join(b"\x00" + bytes([200, 120, 40]) * w for _ in range(h))
    ch = lambda k, d: struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b"")
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"

# ---------- committee (club sub group)
st, mem = call("GET", f"/api/clubs/{C}/sub-groups/club-members", ca)
st, board = call("GET", f"/api/clubs/{C}/board-of-directors?yearId={Y}", ca)
onboard = {x.get("memberId") for x in board}
free = [m["memberId"] for m in mem if m["memberId"] not in onboard and m["memberId"] not in (2059, 2212)]
print("members", len(mem), "not on the board:", free[:5])
m1 = free[0]
R = f"POST /api/clubs/{C}/sub-groups"
st, b = call("POST", f"/api/clubs/{C}/sub-groups", ca, {"yearId": Y, "groupName": "QA_TEST_ Committee", "memberIds": [m1]})
sg = b.get("id") if isinstance(b, dict) else None; made["sub_group"] = sg; save()
rec("COM-1 create a committee (club sub group) with one member", R + " {yearId:47, groupName:'QA_TEST_ Committee', memberIds:[1 member]}", "200 with id", f"{st} {short(b,120)}", st in (200, 201) and sg)
st, b = call("POST", f"/api/clubs/{C}/sub-groups", ca, {"yearId": Y, "groupName": "QA_TEST_ Committee", "memberIds": []})
if st in (200, 201) and isinstance(b, dict): made["sub_group_dup"] = b.get("id"); save()
rec("COM-2 same committee name and year twice (DEEP-MTG-COM-04)", R + " same name again", "400", f"{st} {short(b,160)}", st == 400)
st, b = call("PUT", f"/api/clubs/{C}/sub-groups/{sg}", ca, {"yearId": Y, "groupName": "QA_TEST_ Committee edited", "memberIds": [m1] + free[1:2]})
st2, d = call("GET", f"/api/clubs/{C}/sub-groups/{sg}", ca)
rec("COM-3 edit the committee (rename, add a member)", f"PUT /api/clubs/{C}/sub-groups/{{id}} {{groupName:'QA_TEST_ Committee edited', memberIds:[2 members]}}", "200, name and 2 members saved",
    f"{st} {short(b,80)}; read back name={(d or {}).get('groupName')!r} members={len((d or {}).get('members') or [])}", st == 200 and (d or {}).get("groupName") == "QA_TEST_ Committee edited" and len((d or {}).get("members") or []) == len([m1] + free[1:2]))

# ---------- survey draft with that sub group
now = datetime.datetime.now(datetime.timezone.utc)
iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")
sv = {"title": "QA_TEST_ survey", "description": "QA_TEST_ replay", "subGroupId": sg, "isAnonymous": False, "showResults": True,
      "opensAt": iso(now + datetime.timedelta(days=1)), "closesAt": iso(now + datetime.timedelta(days=3)),
      "questions": [{"id": 0, "text": "Which day suits you?", "type": "single", "required": True, "options": ["Saturday", "Sunday"]}, {"id": 0, "text": "Anything else?", "type": "text", "required": False, "options": []}]}
st, b = call("POST", f"/api/clubs/{C}/surveys", ca, sv)
sid = b.get("id") if isinstance(b, dict) else None; made["survey"] = sid; save()
rec("SUR-1 create a survey draft limited to a sub group (DEEP-MTG-SUR-06)", f"POST /api/clubs/{C}/surveys {{title, subGroupId: the QA_TEST_ committee, opensAt tomorrow, closesAt +3 days, 2 questions}}", "200 with the draft", f"{st} {short(b,200)}", st in (200, 201) and sid)
sv2 = dict(sv, title="QA_TEST_ survey edited"); sv2["questions"] = sv["questions"] + [{"id": 0, "text": "Rate the last meeting", "type": "rating", "required": False, "options": []}]
st, b = call("PUT", f"/api/clubs/{C}/surveys/{sid}", ca, sv2)
rec("SUR-2 edit the draft, sub group kept (DEEP-MTG-SUR-07)", f"PUT /api/clubs/{C}/surveys/{{id}} (title changed, third question added, same subGroupId)", "200, title and 3 questions saved",
    f"{st} title={(b or {}).get('title')!r} questions={len((b or {}).get('questions') or [])} subGroupId={(b or {}).get('subGroupId')}" if isinstance(b, dict) else f"{st} {short(b)}",
    st == 200 and isinstance(b, dict) and b.get("title") == "QA_TEST_ survey edited" and len(b.get("questions") or []) == 3)
st, b = call("PUT", f"/api/clubs/{C}/surveys/{sid}", ca, dict(sv2, subGroupId=99999999))
rec("SUR-3 a sub group of another club is refused in plain words", f"PUT /api/clubs/{C}/surveys/{{id}} (subGroupId 99999999)", '400 "That sub group is not one of this club\'s."', f"{st} {short(b)}", st == 400 and "sub group" in str(b) and "ransaction" not in str(b))
st, b = call("POST", f"/api/clubs/{C}/surveys/{sid}/publish", ca)
nq = sql(f"select count(*) from survey_notifications where fk_survey_id={sid}")
rec("SUR-4 publish the draft (in-app notices only, shown from tomorrow; no email)", f"POST /api/clubs/{C}/surveys/{{id}}/publish", "200, status published", f"{st} status={(b or {}).get('status') if isinstance(b, dict) else short(b)}; queued in-app notices {nq}", st == 200 and isinstance(b, dict) and b.get("status") == "published")
st, b = call("POST", f"/api/clubs/{C}/surveys/{sid}/close", ca)
rec("SUR-5 close the survey", f"POST /api/clubs/{C}/surveys/{{id}}/close", "200", f"{st} status={(b or {}).get('status') if isinstance(b, dict) else short(b)}", st == 200)
st, b = call("DELETE", f"/api/clubs/{C}/surveys/{sid}", ca)
left = sql(f"select (select count(*) from surveys where pk_survey_id={sid}) + (select count(*) from survey_notifications where fk_survey_id={sid})")
rec("SUR-6 delete the survey", f"DELETE /api/clubs/{C}/surveys/{{id}}", "204, survey and notices gone", f"{st}; rows left {left}", st == 204 and left == "0")
st, b = call("DELETE", f"/api/clubs/{C}/sub-groups/{sg}", ca)
rec("COM-4 delete the committee", f"DELETE /api/clubs/{C}/sub-groups/{{id}}", "200", f"{st} {short(b,80)}", st in (200, 204))

# ---------- district committee group (district admin 5656)
G = f"/api/districts/{D}/committee/groups"
st, b = call("POST", G, da, {"yearId": Y, "groupName": "QA_TEST_ District Committee"})
gid = b.get("id") if isinstance(b, dict) else None; made["district_group"] = gid; save()
rec("DCG-1 district admin creates a committee group", f"POST {G} {{yearId:47, groupName:'QA_TEST_ District Committee'}}", "200 with id", f"{st} {short(b,100)}", st == 200 and gid)
st, b = call("POST", G, da, {"yearId": Y, "groupName": "QA_TEST_ District Committee"})
if st == 200 and isinstance(b, dict): made["district_group_dup"] = b.get("id"); save()
rec("DCG-2 same group name twice (DEEP-DST-DCG-04)", f"POST {G} same name again", "400", f"{st} {short(b,140)}", st == 400)
st, b = call("PUT", f"{G}/{gid}", da, {"groupName": "QA_TEST_ District Committee renamed"})
nm = sql(f"select group_name,fk_year_id from district_committee_group where id={gid}")
rec("DCG-3 inline rename without a year (DEEP-DST-DCG-16)", f"PUT {G}/{{id}} {{groupName:'QA_TEST_ District Committee renamed'}}", "200, renamed, year kept", f"{st} {short(b,80)}; row {nm!r}", st == 200 and "renamed" in nm and nm.endswith("47"))
st, b = call("PUT", f"{G}/{gid}", ca, {"groupName": "QA_TEST_ by club admin"})
rec("DCG-4 club admin cannot rename a district group", f"PUT {G}/{{id}} as club admin", "403", f"{st} {short(b,80)}", st == 403)
st, b = call("DELETE", f"{G}/{gid}", da)
rec("DCG-5 district admin deletes the group", f"DELETE {G}/{{id}}", "200", f"{st} {short(b,80)}", st == 200)

# ---------- board director
BD = f"/api/clubs/{C}/board-of-directors"
st, b = call("POST", BD, ca, {"memberId": None, "nonMemberName": "QA_TEST_ Director", "nonMemberMobile": "+1 202 555 0143", "nonMemberEmail": "qa_test@example.com", "designationId": 7, "customDesignation": None, "yearId": Y})
bid = b.get("id") if isinstance(b, dict) else None; made["director"] = bid; save()
rec("BOD-1 add a board director (non-member, Sergeant at Arms)", f"POST {BD} {{nonMemberName:'QA_TEST_ Director', nonMemberMobile, nonMemberEmail, designationId:7, yearId:47}}", "200 with id", f"{st} {short(b,160)}", st == 200 and bid)
st, b = call("PUT", f"{BD}/{bid}", ca, {"memberId": None, "nonMemberName": "QA_TEST_ Director edited", "nonMemberMobile": "+1 202 555 0143", "nonMemberEmail": "qa_test@example.com", "designationId": 8, "customDesignation": None, "yearId": Y})
st2, d = call("GET", f"{BD}/{bid}", ca)
rec("BOD-2 edit the director (name, office to Club Trainer)", f"PUT {BD}/{{id}} (name changed, designationId 8)", "200, saved", f"{st} {short(b,100)}; read back {(d or {}).get('nonMemberName')!r} / {(d or {}).get('designationName')!r}", st == 200 and (d or {}).get("nonMemberName") == "QA_TEST_ Director edited" and (d or {}).get("designationId") == 8)
st, b = call("DELETE", f"{BD}/{bid}", ca)
rec("BOD-3 delete the director", f"DELETE {BD}/{{id}}", "200", f"{st} {short(b,80)}", st in (200, 204))
body = {"memberId": m1, "designationId": 7, "customDesignation": None, "yearId": Y}
st, b = call("POST", BD, ca, body)
b1 = b.get("id") if isinstance(b, dict) else None; made["director_member"] = b1; save()
st2, b2 = call("POST", BD, ca, body)
if st2 == 200 and isinstance(b2, dict): made["director_member_dup"] = b2.get("id"); save()
rec("BOD-4 same member, office and year twice (DEEP-MEM-BOD-04)", f"POST {BD} {{memberId, designationId:7, yearId:47}} sent twice", "first 200, second 400", f"first {st} {short(b,60)}; second {st2} {short(b2,160)}", st == 200 and st2 == 400)
for k in ("director_member", "director_member_dup"):
    if made.get(k): print("delete", k, call("DELETE", f"{BD}/{made[k]}", ca)[0])

# ---------- uploads through the upload filter (website media library: photo + PDF) and advertisement image
WM = f"/api/clubs/{C}/website-media"
def up(url, tok, name, ct, data, extra=None):
    body, c = lib.multipart(extra or {}, [("file", name, ct, data)])
    return call("POST", url, tok, raw=body, ctype=c)
st, b = up(WM, ca, "QA_TEST_photo.png", "image/png", png())
mid = b.get("id") if isinstance(b, dict) else None; made["media_photo"] = mid; made["media_photo_url"] = (b or {}).get("url") if isinstance(b, dict) else None; save()
rec("UPL-1 upload a photo (PNG) to the website media library", f"POST {WM} (multipart file QA_TEST_photo.png, a real 64x64 PNG)", "200 with id and url", f"{st} {short(b,200)}", st == 200 and mid)
if mid:
    st2, raw = call("GET", made["media_photo_url"], None)
    rec("UPL-2 the uploaded photo is served", "GET " + str(made["media_photo_url"]), "200", f"{st2}", st2 == 200)
st, b = up(WM, ca, "QA_TEST_doc.pdf", "application/pdf", PDF)
pid = b.get("id") if isinstance(b, dict) else None; made["media_pdf"] = pid; save()
rec("UPL-3 upload a PDF to the website media library", f"POST {WM} (multipart file QA_TEST_doc.pdf, a real PDF)", "200 with id and url", f"{st} {short(b,200)}", st == 200 and pid)
st, b = up(WM, ca, "QA_TEST_fake.png", "image/png", PDF)
if st == 200 and isinstance(b, dict): made["media_fake"] = b.get("id"); save()
rec("UPL-4 a PDF renamed .png is refused", f"POST {WM} (file QA_TEST_fake.png holding PDF bytes)", "400 content does not match its type", f"{st} {short(b)}", st == 400)
st, b = up(WM, ca, "QA_TEST_page.html", "text/html", b"<html><script>alert(1)</script></html>")
if st == 200 and isinstance(b, dict): made["media_html"] = b.get("id"); save()
rec("UPL-5 an .html file is refused", f"POST {WM} (file QA_TEST_page.html)", "400", f"{st} {short(b)}", st == 400)
st, b = up(f"/api/clubs/{C}/website-data/advertisements/upload-image", ca, "QA_TEST_ad.png", "image/png", png(120, 60))
adimg = b.get("path") if isinstance(b, dict) else None; made["ad_image"] = adimg; save()
rec("UPL-6 upload an advertisement picture", f"POST /api/clubs/{C}/website-data/advertisements/upload-image (multipart file QA_TEST_ad.png)", "200 with path", f"{st} {short(b,160)}", st == 200 and adimg)
st, b = up(f"/api/clubs/{C}/website-data/advertisements/upload-document", ca, "QA_TEST_ad.pdf", "application/pdf", PDF)
addoc = b.get("path") if isinstance(b, dict) else None; made["ad_doc"] = addoc; save()
rec("UPL-7 upload an advertisement document (PDF)", f"POST /api/clubs/{C}/website-data/advertisements/upload-document (multipart file QA_TEST_ad.pdf)", "200 with path", f"{st} {short(b,160)}", st == 200 and addoc)

# ---------- advertisement (club admin), normal https link
AD = f"/api/clubs/{C}/website-data/advertisements"
ad = {"yearId": Y, "advertisementImagePath": adimg or "QA_TEST_ad.png", "documentPath": None, "linkUrl": "https://www.rotary.org/en/about-rotary", "description": "QA_TEST_ advertisement", "sortOrder": 0, "isActive": True}
st, b = call("POST", AD, ca, ad)
aid = b.get("id") if isinstance(b, dict) else None; made["advert"] = aid; save()
rec("WAD-1 create an advertisement with a normal https link", f"POST {AD} {{yearId:47, advertisementImagePath, linkUrl:'https://www.rotary.org/en/about-rotary', description, isActive:true}}", "200 with id", f"{st} {short(b,160)}", st == 200 and aid)
upd = {k: v for k, v in ad.items() if k != "yearId"}
st, b = call("PUT", f"{AD}/{aid}", ca, dict(upd, description="QA_TEST_ advertisement edited", linkUrl="https://example.org/offer?id=7&ref=row"))
st2, d = call("GET", f"{AD}/{aid}", ca)
rec("WAD-2 edit it (description, link with a query string)", f"PUT {AD}/{{id}} (description changed, linkUrl 'https://example.org/offer?id=7&ref=row')", "200, saved", f"{st} {short(b,80)}; read back {(d or {}).get('description')!r} {(d or {}).get('linkUrl')!r}", st == 200 and (d or {}).get("linkUrl") == "https://example.org/offer?id=7&ref=row")
st, b = call("PUT", f"{AD}/{aid}", ca, dict(upd, isActive=False))
st2, d = call("GET", f"{AD}/{aid}", ca)
rec("WAD-3 deactivate keeps the link", f"PUT {AD}/{{id}} (isActive false, same link)", "200, link still there", f"{st}; read back isActive={(d or {}).get('isActive')} linkUrl={(d or {}).get('linkUrl')!r}", st == 200 and (d or {}).get("linkUrl") == ad["linkUrl"])
for i, bad in enumerate(("javascript:alert(1)", "data:text/html,<script>alert(1)</script>", " JaVaScRiPt:alert(1)")):
    st, b = call("POST", AD, ca, dict(ad, linkUrl=bad, description="QA_TEST_ bad link"))
    if st == 200 and isinstance(b, dict): made[f"advert_bad{i}"] = b.get("id"); save()
    rec(f"WAD-4.{i+1} unsafe advert link refused on create (DEEP-COM-WAD-03)", f"POST {AD} (linkUrl {bad!r})", "400", f"{st} {short(b,200)}", st == 400)
st, b = call("PUT", f"{AD}/{aid}", ca, dict(upd, linkUrl="javascript:alert(1)"))
st2, d = call("GET", f"{AD}/{aid}", ca)
rec("WAD-5 unsafe advert link refused on edit", f"PUT {AD}/{{id}} (linkUrl 'javascript:alert(1)')", "400, stored link unchanged", f"{st} {short(b,160)}; stored {(d or {}).get('linkUrl')!r}", st == 400 and "javascript" not in str((d or {}).get("linkUrl")))
for i, good in enumerate(("http://example.org/plain", "www.example.org/no-scheme", "")):
    st, b = call("PUT", f"{AD}/{aid}", ca, dict(upd, linkUrl=good))
    print(f"   note: advert link {good!r} -> {st} {short(b,120)}")
    made.setdefault("notes", []).append(f"advert link {good!r} -> {st} {short(b,120)}")
st, b = call("DELETE", f"{AD}/{aid}", ca)
rec("WAD-6 delete the advertisement", f"DELETE {AD}/{{id}}", "200", f"{st} {short(b,80)}", st == 200)
# district advertisement (district admin)
DA_AD = f"/api/districts/{D}/website-data/advertisements"
st, b = call("POST", DA_AD, da, {"yearId": Y, "advertisementImagePath": adimg or "QA_TEST_ad.png", "documentPath": None, "linkUrl": "https://www.rotary.org/", "description": "QA_TEST_ district advertisement", "sortOrder": 0, "isActive": True})
daid = b.get("id") if isinstance(b, dict) else None; made["district_advert"] = daid; save()
rec("WAD-7 district admin creates an advertisement with an https link", f"POST {DA_AD} (linkUrl 'https://www.rotary.org/')", "200 with id", f"{st} {short(b,120)}", st == 200 and daid)
st, b = call("PUT", f"{DA_AD}/{daid}", da, {"yearId": Y, "advertisementImagePath": adimg or "QA_TEST_ad.png", "documentPath": None, "linkUrl": "https://www.rotary.org/en", "description": "QA_TEST_ district advertisement edited", "sortOrder": 0, "isActive": True})
rec("WAD-8 district admin edits it", f"PUT {DA_AD}/{{id}}", "200", f"{st} {short(b,100)}; row {sql(f'select description,link_url from club_website_advertisement where pk_advertisement_id={daid}') if daid else ''!r}", st == 200)
st, b = call("POST", DA_AD, da, {"yearId": Y, "advertisementImagePath": "QA_TEST_ad.png", "linkUrl": "javascript:alert(1)", "description": "QA_TEST_ bad", "sortOrder": 0, "isActive": True})
if st == 200 and isinstance(b, dict): made["district_advert_bad"] = b.get("id"); save()
rec("WAD-9 district advert with a javascript: link refused", f"POST {DA_AD} (linkUrl 'javascript:alert(1)')", "400", f"{st} {short(b,160)}", st == 400)
st, b = call("DELETE", f"{DA_AD}/{daid}", da)
rec("WAD-10 district admin deletes it", f"DELETE {DA_AD}/{{id}}", "200", f"{st} {short(b,80)}", st == 200)

# ---------- website page (club admin, then district admin)
for who, tok, scope, oid, pub in (("club admin", ca, "clubs", C, "club"), ("district admin", da, "districts", D, "district")):
    WP = f"/api/{scope}/{oid}/website-pages"; tag = "WPG-C" if scope == "clubs" else "WPG-D"
    page = {"slug": "qa-test-replay", "title": "QA_TEST_ page", "membersOnly": False, "sections": [{"id": "s1", "type": "richtext", "title": "Welcome", "html": "<p>QA_TEST_ <strong>hello</strong></p>"}]}
    st, b = call("POST", WP, tok, page)
    wid = b.get("id") if isinstance(b, dict) else None; made[f"page_{scope}"] = wid; save()
    rec(f"{tag}1 {who} creates a website page", f"POST {WP} {{slug:'qa-test-replay', title:'QA_TEST_ page', sections:[richtext]}}", "200 with id", f"{st} {short(b,120)}", st == 200 and wid)
    if scope == "clubs" and mid:
        page["sections"].append({"id": "s2", "type": "image", "url": made["media_photo_url"], "caption": "QA_TEST_ picture", "linkUrl": "https://www.rotary.org/"})
    st, b = call("PUT", f"{WP}/{wid}", tok, dict(page, title="QA_TEST_ page edited"))
    st2, d = call("GET", f"{WP}/{wid}", tok)
    rec(f"{tag}2 {who} edits the draft" + (" (adds the uploaded picture)" if scope == "clubs" else ""), f"PUT {WP}/{{id}} (title changed" + (", image section added)" if scope == "clubs" else ")"), "200, saved",
        f"{st} {short(b,60)}; read back title={(d or {}).get('title')!r} sections={len((d or {}).get('sections') or [])}", st == 200 and (d or {}).get("title") == "QA_TEST_ page edited" and len((d or {}).get("sections") or []) == len(page["sections"]))
    st, b = call("POST", f"{WP}/{wid}/publish", tok)
    st2, p = call("GET", f"/api/public/website-pages/{pub}/{oid}/qa-test-replay")
    rec(f"{tag}3 {who} publishes; the public address shows it", f"POST {WP}/{{id}}/publish, then GET /api/public/website-pages/{pub}/{oid}/qa-test-replay (no sign-in)", "200, 200 with the title", f"{st} {short(b,50)}; public {st2} {short(p,140)}", st == 200 and st2 == 200 and "QA_TEST_ page edited" in str(p))
    if scope == "clubs" and mid:
        st, b = call("DELETE", f"{WM}/{mid}", ca)
        rec("IMG-1 library file used on a published page cannot be deleted silently (DEEP-COM-IMG-04)", f"DELETE {WM}/{{id}} while the published page shows it", "409 naming the page", f"{st} {short(b,200)}", st == 409)
    st, b = call("POST", f"{WP}/{wid}/unpublish", tok)
    st2, p = call("GET", f"/api/public/website-pages/{pub}/{oid}/qa-test-replay")
    rec(f"{tag}4 {who} takes it off the website", f"POST {WP}/{{id}}/unpublish, then the public GET", "200, then 404", f"{st} {short(b,60)}; public {st2}", st == 200 and st2 == 404)
    st, b = call("DELETE", f"{WP}/{wid}", tok)
    rec(f"{tag}5 {who} deletes the page", f"DELETE {WP}/{{id}}", "200", f"{st} {short(b,60)}", st == 200)
for k, lab in (("media_photo", "photo"), ("media_pdf", "PDF")):
    if made.get(k):
        st, b = call("DELETE", f"{WM}/{made[k]}", ca)
        rec(f"UPL-8 delete the uploaded {lab} from the library", f"DELETE {WM}/{{id}}", "200", f"{st} {short(b,80)}", st == 200)
save()
