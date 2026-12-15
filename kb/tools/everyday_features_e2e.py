"""Everyday features that had no check until 2026-12-15: district committee, sub groups, web links, citation points,
participation points, documents, district dues, search, app versions and maintenance, push logs, platform reports,
printed labels, badges and tents, login activity, club site addresses and the legal pages.

    python -I kb/tools/everyday_features_e2e.py <api_base> <mysql_port> <database>

Started by smoke_all.py, which sets ROW_E2E_JWT_SECRET, ROW_E2E_ADMIN_ID (admin of one club) and ROW_E2E_MEMBER_ID
(plain member of that club). Each feature is created, read back, changed, deleted and refused to people who may not
have it, and the numbers are compared with the database. Local copies only, never production. Rows are named 'e2e-day'
and removed at the end.
"""
import base64, hashlib, hmac, io, json, os, pathlib, subprocess, sys, time, urllib.error, urllib.parse, urllib.request, uuid, zipfile
from datetime import datetime, timedelta

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
assert "production" not in DB, "local copies only"
SECRET = os.environ['ROW_E2E_JWT_SECRET']
ADMIN, MEMBER = int(os.environ['ROW_E2E_ADMIN_ID']), int(os.environ['ROW_E2E_MEMBER_ID'])
WEB = os.environ.get('ROW_E2E_WEB', 'http://127.0.0.1:5180/admin')
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
TAG = "e2e-day"
fails = 0


def sql(q):
    return subprocess.run([MYSQL, "-uroot", "-h127.0.0.1", f"-P{PORT}", DB, "-N", "-e", q], capture_output=True, text=True, encoding="utf8", check=True).stdout.strip()


def one(q):
    return int(sql(q) or 0)


def check(name, ok, detail=""):
    global fails
    fails += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {str(detail)[:260]}"), flush=True)


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def token(member_id, roles):
    body = {"memberId": str(member_id), "name": "e2e", "email": "e2e@example.org", "roles": roles,
            "iss": "JwtIssuer", "aud": "JwtAudience", "exp": int(time.time()) + 1800}
    signing = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(body).encode())}"
    return f"{signing}.{b64(hmac.new(SECRET.encode(), signing.encode(), hashlib.sha256).digest())}"


def call(method, path, tok=None, body=None, form=None, file=None):
    """A JSON body, or a form (with an optional file) as the admin sends it."""
    headers, data = ({"Authorization": f"Bearer {tok}"} if tok else {}), None
    if form is not None or file:
        edge = uuid.uuid4().hex
        parts = [f'--{edge}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in (form or {}).items()]
        if file:
            parts.append(f'--{edge}\r\nContent-Disposition: form-data; name="file"; filename="{file[0]}"\r\n'
                         f'Content-Type: application/octet-stream\r\n\r\n'.encode() + file[1] + b"\r\n")
        data, headers["Content-Type"] = b"".join(parts) + f"--{edge}--\r\n".encode(), f"multipart/form-data; boundary={edge}"
    elif body is not None:
        data, headers["Content-Type"] = json.dumps(body).encode(), "application/json"
    try:
        with urllib.request.urlopen(urllib.request.Request(API + path, data=data, method=method, headers=headers), timeout=120) as r:
            raw, status, kind = r.read(), r.status, r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        raw, status, kind = e.read(), e.code, e.headers.get("Content-Type", "")
    return status, json.loads(raw) if "json" in kind and raw else raw


def rows(r):
    """The list in an answer, whether it is a bare list or a page of items."""
    b = r[1]
    if isinstance(b, dict):
        b = next((v for v in b.values() if isinstance(v, list)), [])
    return b if isinstance(b, list) else []


SA_ID = one("SELECT fk_member_master_profile_id FROM member_roles WHERE fk_role_id=3 AND IsActive=1 AND isdeleted=0 ORDER BY 1 LIMIT 1")
club = one(f"SELECT fk_club_id FROM member_roles WHERE fk_member_master_profile_id={ADMIN} AND fk_role_id=2 AND fk_club_id>0 AND IsActive=1 AND isdeleted=0 LIMIT 1")
district = one(f"SELECT fk_district_id FROM club_master WHERE pk_club_id={club}")
other = one(f"SELECT pk_club_id FROM club_master WHERE isdeleted=0 AND IsActive=1 AND pk_club_id<>{club} AND fk_district_id<>{district} LIMIT 1")
year, label = sql("SELECT pk_year_id, YearLabel FROM rotary_year_master WHERE IsCurrent=1 AND isdeleted=0 LIMIT 1").split("\t")
year = int(year)
sa, admin, member = token(SA_ID, ["SuperAdmin"]), token(ADMIN, ["Admin"]), token(MEMBER, ["Member"])
IN_CLUB = (f"FROM club_members cm JOIN member_master_profile m ON m.pk_member_master_profile_id=cm.fk_member_master_profile_id "
           f"WHERE cm.fk_club_id={club} AND cm.IsActive=1 AND cm.isdeleted=0 AND m.isdeleted=0 AND cm.IsHonoraryMember<>1")
flags = sql("SELECT feature_key FROM platform_features WHERE enabled=0 AND feature_key IN ('sub_groups','participation_points')").split()


def clean():
    sql(f"""UPDATE district_committee_member SET isdeleted=1 WHERE name LIKE '{TAG}%';
        UPDATE district_committee_group SET isdeleted=1 WHERE group_name LIKE '{TAG}%';
        UPDATE district_citation_category SET isdeleted=1 WHERE category_name LIKE '{TAG}%';
        DELETE e FROM district_citation_club_entry e JOIN district_citation_manual_sub_criteria s ON s.pk_id=e.fk_question_id
            AND e.entry_type='manual' WHERE s.sub_criteria_title LIKE '{TAG}%';
        UPDATE district_citation_manual_criteria SET isdeleted=1 WHERE criteria_name LIKE '{TAG}%';
        DELETE FROM participation_point_awards WHERE reason LIKE '{TAG}%';
        UPDATE club_dues_payments p JOIN club_dues d ON d.pk_club_dues_id=p.fk_club_dues_id SET p.isdeleted=1 WHERE d.Purpose LIKE '{TAG}%';""")
    sql(f"UPDATE ocv_documents SET isdeleted=1 WHERE OriginalFileName LIKE '{TAG}%'")
    for i in sql(f"SELECT pk_club_dues_id FROM club_dues WHERE Purpose LIKE '{TAG}%' AND isdeleted=0").split():
        call("DELETE", f"/api/club-dues/{i}", sa)   # frees the one campaign a district may have per year


def district_committee():
    groups, people = f"/api/districts/{district}/committee/groups", f"/api/districts/{district}/committee/members"
    s, b = call("POST", groups, sa, {"yearId": year, "groupName": f"{TAG} Youth team"})
    gid = b.get("id") if s == 200 else 0
    check("district committee: a group is added", s == 200 and gid, (s, b))
    check("the same name again is refused", call("POST", groups, sa, {"yearId": year, "groupName": f"{TAG} Youth team"})[0] == 400)
    s, b = call("PUT", f"{groups}/{gid}", sa, {"yearId": 0, "groupName": f"{TAG} Youth and RYLA"})
    r = call("GET", f"{groups}?yearId={year}", sa)
    check("a rename keeps it in its year", s == 200 and any(g.get("id") == gid and "RYLA" in json.dumps(g) for g in rows(r)), (s, b, r))
    person = {"yearId": year, "isMember": False, "name": f"{TAG} Pat Lee", "email": "pat@example.invalid",
              "districtDesignation": "Trainer", "clubName": "Guest club"}
    s, b = call("POST", people, sa, person)
    pid = b.get("id") if s == 200 else 0
    check("a person is added", s == 200 and pid, (s, b))
    check("the same person twice is refused", call("POST", people, sa, person)[0] == 409)
    s, b = call("PUT", f"{people}/{pid}", sa, {**person, "districtDesignation": "Lead trainer"})
    r = call("GET", f"{people}?yearId={year}", sa)
    check("their post changes and is read back", s == 200 and any("Lead trainer" in json.dumps(p) and TAG in json.dumps(p) for p in rows(r)), (s, b, str(r)[:150]))
    check("a club admin cannot change the district's committee", call("DELETE", f"{people}/{pid}", admin)[0] == 403)
    call("DELETE", f"{people}/{pid}", sa)
    call("DELETE", f"{groups}/{gid}", sa)
    left = rows(call("GET", f"{people}?yearId={year}", sa)) + rows(call("GET", f"{groups}?yearId={year}", sa))
    check("both are gone after delete", TAG not in json.dumps(left), [x for x in left if TAG in json.dumps(x)])


def sub_groups():
    base = f"/api/clubs/{club}/sub-groups"
    s, b = call("POST", base, admin, {"yearId": year, "groupName": f"{TAG} Choir", "memberIds": [MEMBER]})
    check("sub groups: a group with one member is added", s in (200, 201), (s, b))
    mine = next((g for g in rows(call("GET", f"{base}?yearId={year}", admin)) if TAG in json.dumps(g)), {})
    gid = mine.get("id", 0)
    s, b = call("PUT", f"{base}/{gid}", admin, {"yearId": year, "groupName": f"{TAG} Band", "memberIds": [MEMBER, ADMIN]})
    d = json.dumps(call("GET", f"{base}/{gid}", admin)[1])
    check("it is renamed and has two members", s == 200 and "Band" in d and str(ADMIN) in d and str(MEMBER) in d, (s, b, d))
    check("another club's groups are refused", call("GET", f"/api/clubs/{other}/sub-groups?yearId={year}", admin)[0] == 403)
    call("DELETE", f"{base}/{gid}", admin)
    check("it is gone after delete", TAG not in json.dumps(rows(call("GET", f"{base}?yearId={year}", admin))))


def web_links():
    base = f"/api/clubs/{club}/weblinks"
    s, b = call("POST", base, admin, form={"Title": f"{TAG} Club shop", "LinkType": "Link", "LinkUrl": "https://example.org/shop", "SortOrder": 1})
    check("web links: a link is added", s in (200, 201), (s, b))
    wid = next((w["id"] for w in rows(call("GET", base, admin)) if TAG in w.get("title", "")), 0)
    s, b = call("PUT", f"{base}/{wid}", admin, form={"Title": f"{TAG} Club store", "LinkType": "Link", "LinkUrl": "https://example.org/store", "SortOrder": 1, "IsActive": "true"})
    app = call("GET", f"/api/mobile/clubs/{club}/weblinks", member)
    check("members see the changed link in the app", s == 200 and "Club store" in json.dumps(app[1]), str(app)[:250])
    bad = call("POST", base, admin, form={"Title": f"{TAG} bad", "LinkType": "Link", "LinkUrl": "javascript:alert(1)"})
    check("a link that runs code is refused", bad[0] == 400, bad)
    for w in rows(call("GET", base, admin)):
        if TAG in w.get("title", ""):
            call("DELETE", f"{base}/{w['id']}", admin)
    check("it is gone after delete", TAG not in json.dumps(rows(call("GET", base, admin))))


def citation():
    base = f"/api/district-modules/{district}/citation"
    was = sql(f"SELECT is_enabled FROM district_awards_config WHERE fk_district_id={district} AND fk_year_id={year}")
    try:
        call("PUT", f"/api/districts/{district}/awards-config", sa, {"yearId": year, "isEnabled": True})
        s, b = call("POST", f"{base}/categories", sa, {"yearId": year, "categoryName": f"{TAG} Service", "sortOrder": 99})
        cat = b.get("id") if s == 200 else 0
        check("citation: a category is added", s == 200 and cat, (s, b))
        s, b = call("POST", f"{base}/manual-criteria", sa, {"yearId": year, "categoryId": cat, "criteriaName": f"{TAG} Blood drive", "sortOrder": 1,
                    "subCriteria": [{"subCriteriaTitle": f"{TAG} drives held", "answerType": "number", "points": 5, "sortOrder": 1}]})
        crit = b.get("id") if s == 200 else 0
        check("a criterion worth 5 points each is added", s == 200 and crit, (s, b))
        sub = one(f"SELECT pk_id FROM district_citation_manual_sub_criteria WHERE fk_criteria_id={crit} LIMIT 1")
        answer = lambda v, c=club: call("POST", f"/api/clubs/{c}/citation/save-manual", admin, [{"subCriteriaId": sub, "answerValue": v, "pointsEarned": 999}])
        s, b = answer("3")
        stored = sql(f"SELECT ROUND(points_earned) FROM district_citation_club_entry WHERE fk_club_id={club} AND fk_question_id={sub} AND entry_type='manual' AND isdeleted=0")
        check("the club answers 3 and gets 15 points, whatever the browser claims", s == 200 and stored == "15", (s, b, stored))
        r = call("GET", f"/api/clubs/{club}/citation?districtId={district}&yearId={year}", admin)
        check("the club sees the question and its 15 points", r[0] == 200 and r[1]["totalManual"] == 15 and f"{TAG} drives held" in json.dumps(r[1]), json.dumps(r[1])[90:])
        check("a club admin cannot answer for another club", answer("1", other)[0] == 403)
        call("PUT", f"/api/districts/{district}/awards-config", sa, {"yearId": year, "isEnabled": False})
        check("switched off by the Super Admin, clubs can only read", answer("4")[0] == 403)
        check("a criterion clubs have answered cannot be deleted", call("DELETE", f"{base}/manual-criteria/{crit}", sa)[0] == 400)
        sql(f"UPDATE district_citation_club_entry SET isdeleted=1 WHERE fk_question_id={sub} AND entry_type='manual'")
        call("DELETE", f"{base}/manual-criteria/{crit}", sa)
        call("DELETE", f"{base}/categories/{cat}", sa)
        left = json.dumps([call("GET", f"{base}/{x}?yearId={year}", sa)[1] for x in ("categories", "manual-criteria")])
        check("both are gone after delete", TAG not in left, left[max(0, left.find(TAG) - 120):])
    finally:
        sql(f"DELETE FROM district_awards_config WHERE fk_district_id={district} AND fk_year_id={year}" if was == "" else
            f"UPDATE district_awards_config SET is_enabled={was} WHERE fk_district_id={district} AND fk_year_id={year}")


def points():
    base = f"/api/clubs/{club}/participation-points"

    def total():
        board = call("GET", f"{base}?yearId={year}", admin)[1]
        mine = next((m for m in (board.get("members") or []) if m.get("memberId") == MEMBER), {}) if isinstance(board, dict) else {}
        return mine.get("total", mine.get("totalPoints", mine.get("points", 0)))

    before = total()
    s, b = call("POST", f"{base}/awards", admin, {"yearId": year, "memberId": MEMBER, "points": 7, "reason": f"{TAG} helped at the fair"})
    after = total()
    check("participation points: 7 points given add 7 to the board", s == 200 and after - before == 7, (s, b, before, after))
    none = call("POST", f"{base}/awards", admin, {"yearId": year, "memberId": MEMBER, "points": 0, "reason": "x"})[0]
    why = call("POST", f"{base}/awards", admin, {"yearId": year, "memberId": MEMBER, "points": 1, "reason": ""})[0]
    check("0 points and points without a reason are refused", (none, why) == (400, 400), (none, why))
    own, board = call("GET", "/api/mobile/participation-points", member)[0], call("GET", f"{base}?yearId={year}", member)[0]
    check("a member sees their own points in the app, not the admin board", (own, board) == (200, 403), (own, board))
    call("DELETE", f"{base}/awards/{b.get('id', 0)}", admin)
    check("deleting the award takes them back", total() == before, (total(), before))


def documents():
    base = f"/api/clubs/{club}/documents"
    s, up = call("POST", f"{base}/upload", admin, file=("rules.pdf", b"%PDF-1.4\n%%EOF\n"))
    check("documents: a PDF is uploaded", s == 200 and up.get("path"), (s, up))
    check("a program file is refused", call("POST", f"{base}/upload", admin, file=("run.exe", b"MZ"))[0] == 400)
    now = datetime.now()
    doc = {"title": f"{TAG} Club rules", "accessType": "downloadable", "filePath": up.get("path", "") if s == 200 else "", "originalFileName": "rules.pdf",
           "publishDateTime": (now - timedelta(days=1)).isoformat(), "expiryDateTime": (now + timedelta(days=30)).isoformat()}

    def find(q):
        return [d for d in rows(call("GET", f"{base}?search={urllib.parse.quote(q)}&pageSize=50", admin)) if TAG in d.get("title", "")]

    s, b = call("POST", base, admin, doc)
    hit = find(f"{TAG} Club rules")
    check("it is saved and the search finds it", s in (200, 201) and len(hit) == 1, (s, b, hit))
    check("the search does not find it under another word", not find("zzzz-nothing"))
    did = hit[0]["id"] if hit else 0
    s, b = call("PUT", f"{base}/{did}", admin, {**doc, "title": f"{TAG} Club bylaws"})
    check("the new title is shown", s == 200 and len(find(f"{TAG} Club bylaws")) == 1, (s, b))
    s, b = call("PUT", f"{base}/{did}", admin, {**doc, "expiryDateTime": (now - timedelta(days=9)).isoformat()})
    check("an end before the start is refused", s == 400, (s, b))
    check("a plain member cannot delete it", call("DELETE", f"{base}/{did}", member)[0] == 403)
    call("DELETE", f"{base}/{did}", admin)
    check("it is gone after delete", not find(TAG))


def visit_documents():
    """Governor-visit files open only through a signed link, also the ones stored in the old public folder."""
    base = f"/api/clubs/{club}/ocv-gov"
    cat, kind = sql("SELECT fk_category_id, pk_type_id FROM ocv_document_type WHERE isdeleted=0 AND IsActive=1 AND TypeName<>'Others' ORDER BY 2 LIMIT 1").split("\t")
    pdf = b"%PDF-1.4 e2e-day visit file"
    s, b = call("POST", f"{base}/documents", admin, form={"YearId": year, "CategoryId": cat, "TypeId": kind}, file=(f"{TAG} visit plan.pdf", pdf))
    doc = b.get("id", 0) if s == 200 else 0
    check("visit file: the club uploads one", s == 200 and doc, (s, b))
    link = next((d["filePath"] for d in rows(call("GET", f"{base}/documents/{cat}?yearId={year}", admin)) if d["id"] == doc), "")
    check("the list gives a signed link that opens it", link.startswith("/api/private-files?") and call("GET", link)[1] == pdf, link)
    check("a changed link is refused", call("GET", link.replace("&e=", "&e=9"))[0] == 404)
    report = [i for i in rows(call("GET", f"{base}/report?yearId={year}", admin)) if i.get("documentId") == doc]
    check("the visit report gives a signed link too", report and call("GET", report[0]["filePath"])[1] == pdf, report)
    check("Download still works", call("GET", f"{base}/documents/{doc}/download", admin)[1] == pdf)
    old = pathlib.Path(os.environ["ROW_E2E_WWWROOT"], "Documents", "OCV", f"Group{club}")
    old.mkdir(parents=True, exist_ok=True)
    (old / "e2e-day-old.pdf").write_bytes(pdf)
    sql(f"UPDATE ocv_documents SET FilePath='e2e-day-old.pdf' WHERE pk_document_id={doc}")
    raw = [call("GET", f"/Documents{p}/Group{club}/e2e-day-old.pdf")[0] for p in ("/OCV", "//OCV", "/ocv", "/OCV%5C")]
    check("a file in the old public folder no longer opens by its address", raw == [404] * 4, raw)
    link = next((d["filePath"] for d in rows(call("GET", f"{base}/documents/{cat}?yearId={year}", admin)) if d["id"] == doc), "")
    check("but opens through the signed link", call("GET", link)[1] == pdf, link)
    for kind_, part in (("excel", "xl/worksheets/_rels/sheet1.xml.rels"), ("word", "word/_rels/document.xml.rels")):
        s, b = call("GET", f"{base}/report/{kind_}?yearId={year}", admin)
        links = zipfile.ZipFile(io.BytesIO(b)).read(part).decode() if s == 200 else ""
        check(f"the {kind_} report links to the sign-in page, not the file", f"/clubs/{club}/ocv-gov/v2/report?yearId={year}" in links
              and "Documents/OCV" not in links and "private-files" not in links, (s, links[:200]))
    no = [call("GET", f"{base}/documents/{cat}?yearId={year}", token(MEMBER, ["Member"]))[0], call("GET", f"/api/clubs/{other}/ocv-gov/documents/{cat}?yearId={year}", admin)[0],
          call("GET", f"{base}/documents/{cat}?yearId={year}")[0]]
    check("another club's admin and a visitor cannot list them", no[1:] == [403, 401], no)
    gone = call("DELETE", f"{base}/documents/{doc}", admin)[0]
    left = [d["id"] for d in rows(call("GET", f"{base}/documents/{cat}?yearId={year}", admin))]
    check("once deleted it is off the list and cannot be downloaded",
          gone == 200 and doc not in left and call("GET", f"{base}/documents/{doc}/download", admin)[0] == 404, (gone, left))
    (old / "e2e-day-old.pdf").unlink(missing_ok=True)


def district_dues():
    s, b = call("POST", "/api/club-dues", sa, form={"FkDistrictId": district, "RotaryYear": label, "Purpose": f"{TAG} District dues",
                                                     "DefaultPerMemberRate": 10, "RateModel": 0, "AmountType": 0, "ModeOfPayment": 3})
    dues = b.get("id") if s == 200 else 0
    check("district dues: the district bills its clubs 10 a member", s == 200 and dues, (s, b))
    if not dues:
        return
    call("POST", f"/api/club-dues/{dues}/sync", sa)

    def bill():
        return next((c for c in rows(call("GET", f"/api/club-dues/{dues}/clubs", sa)) if club in (c.get("fkClubId"), c.get("clubId"))), {})

    line = bill()
    count = one(f"SELECT COUNT(DISTINCT m.pk_member_master_profile_id) {IN_CLUB}")
    check("the club's bill is its members times 10", line.get("memberCount") == count and line.get("offlineAmount") == count * 10 and line.get("status") == "Unpaid", json.dumps(line)[150:])
    check("a club admin cannot delete the bill", call("DELETE", f"/api/club-dues/{dues}", admin)[0] == 403)
    s, b = call("POST", f"/api/club-dues/officer/{dues}/offline-payment?clubId={club}", admin,
                form={"TransactionType": "2", "TransactionId": f"{TAG}-1", "BankName": "Test bank", "ChequeNumber": "000123"})
    pay = b.get("paymentId") if s == 200 else 0
    check("the club reports an offline payment, waiting for the district", s == 200 and pay, (s, b))
    decide = lambda body: call("POST", f"/api/club-dues/payments/{pay}/approve-reject", sa, body)
    check("a rejection needs a reason", decide({"isApproved": False})[0] == 400)
    s, b = decide({"isApproved": True})
    again = decide({"isApproved": True})
    check("it is approved, and approving twice changes nothing", s == 200 and (again[1] or {}).get("alreadyHandled") is True, (s, b, again))
    check("the club's bill now reads paid", bill().get("status") == "Fully Paid" and bill().get("offlinePaid") == count * 10, json.dumps(bill())[150:])
    check("a campaign with a payment cannot be deleted", call("DELETE", f"/api/club-dues/{dues}", sa)[0] == 409)


def search():
    name = sql(f"SELECT MemberName FROM member_master_profile WHERE pk_member_master_profile_id={MEMBER}")
    cname = sql(f"SELECT ClubName FROM club_master WHERE pk_club_id={club}")
    everything, people = "/api/admin/global-search?q=", "/api/admin/global-member-search?search="
    r = call("GET", everything + urllib.parse.quote(cname), sa)
    check("search: the club is found by its name", r[0] == 200 and cname in json.dumps(r[1], ensure_ascii=False), str(r)[:200])
    r = call("GET", people + urllib.parse.quote(name), sa)
    check("the member is found by name", r[0] == 200 and name in json.dumps(r[1], ensure_ascii=False), str(r)[:200])
    r = call("GET", people + "zzqqxx-nobody", sa)
    check("nobody is found under a made-up name", r[0] == 200 and not rows(r), str(r)[:200])
    check("only a Super Admin can search everyone", call("GET", people + "a", admin)[0] == 403)
    r = call("GET", everything + urllib.parse.quote("' OR 1=1 --"), sa)
    check("quotes in the box are only text", r[0] == 200, r)


def app_admin():
    versions, screens = "/api/admin/mobile-versions", "/api/app/route-maintenance"
    s, b = call("POST", versions, sa, {"version": "99.9.9", "message": f"{TAG} please update", "isForceUpdate": True})
    check("app versions: a new one is added and listed", s == 200 and "99.9.9" in json.dumps(call("GET", versions, sa)[1]), (s, b))
    check("a club admin cannot add one", call("POST", versions, admin, {"version": "1.0.0"})[0] == 403)
    check("the app can ask whether it is too old without signing in", call("GET", "/api/mobile/version-check?currentVersion=1.0.0")[0] == 200)
    call("DELETE", f"{versions}/{b.get('id', 0)}", sa)
    check("it is gone after delete", "99.9.9" not in json.dumps(call("GET", versions, sa)[1]))
    key = f"/{TAG}"
    closed = lambda: key in json.dumps([x for x in rows(call("GET", f"{screens}/all", sa)) if x.get("isUnderMaintenance")])
    s, b = call("PUT", screens, sa, {"routeKey": key, "isUnderMaintenance": True, "message": "Back soon"})
    check("maintenance: a screen is closed", s == 200 and closed(), (s, b))
    check("a club admin cannot close a screen", call("PUT", screens, admin, {"routeKey": key, "isUnderMaintenance": True})[0] == 403)
    call("PUT", screens, sa, {"routeKey": key, "isUnderMaintenance": False})
    check("and opened again", not closed())
    log = [call("GET", "/api/admin/push-logs/recent", t)[0] for t in (sa, admin)]
    check("push log: opens for a Super Admin only", log == [200, 403], log)


def reports():
    base = "/api/admin/reports/"
    names = ["districts-list", "zones", "members-by-role", "districts", "district-governors", "clubs", "club-members", "club-leadership", "club-websites",
             "club-project-count", "district-websites", "rotary-years", "designations", "themes", "module-master", "areas-of-focus", "funding",
             "international-president", "board-of-directors", "club-announcements", "club-upcoming-events", "club-attendance", "club-documents",
             "club-monthly-reports", "rotary-projects", "trf-contributions"]
    bad = [(n, r) for n in names if (r := call("GET", f"{base}{n}?districtId={district}&yearId={year}", sa))[0] != 200]
    check(f"reports: all {len(names)} open", not bad, bad)
    clubs = one(f"SELECT COUNT(*) FROM club_master WHERE fk_district_id={district} AND isdeleted=0")
    r = call("GET", f"{base}clubs?districtId={district}", sa)
    check("the clubs report lists every club of the district", len(rows(r)) == clubs, (len(rows(r)), clubs))
    check("a club admin cannot read them", call("GET", f"{base}clubs", admin)[0] == 403)
    r = call("GET", f"/api/district-performance-report/view?districtId={district}", sa)
    check("the district performance report opens", r[0] == 200, str(r)[:200])
    r = call("GET", f"/api/district-performance-report/excel?districtId={district}", sa)
    check("and downloads as Excel", r[0] == 200 and isinstance(r[1], bytes) and r[1][:2] == b"PK", (r[0], str(r[1])[:80]))


def prints():
    page = lambda kind, tok=admin: call("GET", f"/api/clubs/{club}/members/print?kind={kind}&paper=a4", tok)
    for kind in ("badges", "tents"):
        r = page(kind)
        check(f"printing: {kind} come as a PDF", r[0] == 200 and r[1][:4] == b"%PDF", (r[0], str(r[1])[:120]))
    r = page("labels")
    check("address labels come as a PDF, or a clear message when nobody has an address",
          (r[0] == 200 and r[1][:4] == b"%PDF") or (r[0] == 400 and "address" in json.dumps(r[1])), (r[0], str(r[1])[:120]))
    check("a plain member cannot print them", page("badges", member)[0] == 403)


def logins():
    base = f"/api/clubs/{club}/member-insights/logins"
    r = call("GET", base, admin)
    members = one(f"SELECT COUNT(DISTINCT m.pk_member_master_profile_id) {IN_CLUB}")
    check("login activity lists every active member once (honorary members are left out)", r[0] == 200 and len(rows(r)) == members, (r[0], len(rows(r)), members))
    r = call("GET", base + "/export", admin)
    check("it downloads as CSV", r[0] == 200 and b"," in r[1], str(r)[:100])
    no = [call("GET", base, member)[0], call("GET", f"/api/clubs/{other}/member-insights/logins", admin)[0]]
    check("a plain member and another club's admin are refused", no == [403, 403], no)


def sign_out():
    """One sign-in ends on the server, with its renewed copies; the member's other sign-ins keep working."""
    def tok(sid=None, days=0.02, **more):
        now = int(time.time())
        c = {"memberId": str(MEMBER), "name": "e2e", "email": "e2e@example.org", "roles": "Member", "iss": "JwtIssuer", "aud": "JwtAudience",
             "iat": now - (int((90 - days) * 86400) if more else 0), "exp": now + int(days * 86400), **({"sid": sid} if sid else {}), **more}
        head = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(c).encode())}"
        return f"{head}.{b64(hmac.new(SECRET.encode(), head.encode(), hashlib.sha256).digest())}"

    def renewed(t, path, method="GET", body=None):
        q = urllib.request.Request(API + path, method=method, data=body, headers={"Authorization": f"Bearer {t}", "Content-Type": "application/json"})
        with urllib.request.urlopen(q, timeout=60) as r:
            return r.headers.get("X-Refreshed-Token")

    me = lambda t: call("GET", "/api/auth/my-context", t)[0]
    laptop, desk, old = tok(uuid.uuid4().hex), tok(uuid.uuid4().hex), tok(days=0.03)
    check("sign out: three sign-ins work", [me(laptop), me(desk), me(old)] == [200] * 3)
    check("signing out answers", call("POST", "/api/auth/logout", laptop)[0] == 200 and call("POST", "/api/auth/logout", old)[0] == 200)
    check("a signed-out token is refused, also one from before this change", [me(laptop), me(old)] == [401, 401], (me(laptop), me(old)))
    check("the member's other sign-in still works", me(desk) == 200)
    phone = {"loginType": "mobile", "memberType": "member"}
    app = tok(uuid.uuid4().hex, days=80, **phone)
    newer = renewed(app, "/api/auth/my-context")
    check("the app gets a renewed sign-in with an ordinary answer", newer and me(newer) == 200, newer)
    check("signing out hands out no new sign-in", renewed(newer or app, "/api/mobile/auth/logout", "POST", b'{"imei": null}') is None)
    check("both the old and the renewed copy are refused", newer and [me(app), me(newer)] == [401, 401])


def site_address():
    site, host = sql("SELECT w.fk_club_id, COALESCE(NULLIF(w.ClientDomain,''), w.Subdomain) FROM club_websites w JOIN club_master c ON c.pk_club_id=w.fk_club_id "
                     "AND c.isdeleted=0 AND c.IsActive=1 WHERE w.isdeleted=0 AND IFNULL(w.Subdomain,'')<>'' LIMIT 1").split("\t")
    host = host.replace("https://", "").replace("http://", "").strip("/")
    r = call("GET", f"/api/public/club-website/by-host?host={urllib.parse.quote(host)}")
    check("club site: its own web address opens that club", r[0] == 200 and int(site) in (r[1].get("clubId"), r[1].get("fkClubId")), (host, str(r)[:200]))
    check("an unknown address opens no club", call("GET", "/api/public/club-website/by-host?host=nobody.example.invalid")[0] == 404)


def legal():
    for page, word in {"privacy-policy": "Privacy", "terms-and-conditions": "Terms", "refunds-and-cancellations": "Refund", "cookies": "Cookie",
                       "data-processing-agreement": "Data"}.items():
        try:
            with urllib.request.urlopen(f"{WEB}/{page}", timeout=60) as r:
                status, text = r.status, r.read().decode("utf8", "replace")
        except urllib.error.HTTPError as e:
            status, text = e.code, ""
        check(f"legal page {page} opens without signing in", status == 200 and word in text and "RIZones" not in text, (status, len(text)))


try:
    clean()
    for f in flags:
        sql(f"UPDATE platform_features SET enabled=1 WHERE feature_key='{f}'")
    if flags:
        time.sleep(35)   # the API keeps the switches for 30 seconds
    for part in (district_committee, sub_groups, web_links, citation, points, documents, visit_documents, district_dues, search, app_admin, reports, prints, logins, sign_out, site_address, legal):
        try:
            part()
        except Exception as e:   # one broken feature must not hide the others
            check(f"{part.__name__} ran to the end", False, repr(e))
finally:
    clean()
    for f in flags:
        sql(f"UPDATE platform_features SET enabled=0 WHERE feature_key='{f}'")

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
