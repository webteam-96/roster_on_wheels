"""Member import from a file (Super Admin, 2026-12-15).

    python -I kb/tools/member_import_e2e.py <api_base> <mysql_port> <database>
JWT secret from ROW_E2E_JWT_SECRET. LOCAL database only: adds 45 invented members to one club and removes them again.
Proves the plan's line: 50 rows with 3 bad and 2 duplicates add 45, name the 5, and a second run adds nobody.
"""
import base64, hashlib, hmac, json, os, subprocess, sys, time, urllib.error, urllib.request

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SECRET = os.environ['ROW_E2E_JWT_SECRET']
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
MAIL = "import-e2e-%d@example.invalid"
fails = 0


def sql(q):
    return subprocess.run([MYSQL, "-uroot", "-h127.0.0.1", f"-P{PORT}", DB, "-N", "-e", q],
                          capture_output=True, text=True, check=True).stdout.strip()


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def token(member_id, roles):
    body = {"memberId": str(member_id), "name": "e2e", "email": "e2e@example.org", "roles": roles,
            "iss": "JwtIssuer", "aud": "JwtAudience", "iat": int(time.time()), "exp": int(time.time()) + 1200}
    signing = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(body).encode())}"
    return f"{signing}.{b64(hmac.new(SECRET.encode(), signing.encode(), hashlib.sha256).digest())}"


def call(method, path, tok=None, body=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode())
    req.add_header("Content-Type", "application/json")
    if tok:
        req.add_header("Authorization", f"Bearer {tok}")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"null")
        except ValueError:
            return e.code, None


def check(name, ok, detail=""):
    global fails
    fails += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {str(detail)[:400]}"))


club, admin = [int(x) for x in sql(
    "SELECT r.fk_club_id, r.fk_member_master_profile_id FROM member_roles r JOIN club_master c ON c.pk_club_id=r.fk_club_id AND c.isdeleted=0 AND c.IsActive=1 "
    "WHERE r.fk_role_id=2 AND r.IsActive=1 AND r.isdeleted=0 AND r.fk_club_id>0 AND r.fk_member_master_profile_id NOT IN "
    "(SELECT fk_member_master_profile_id FROM member_roles WHERE fk_role_id=3 AND isdeleted=0) ORDER BY 1 LIMIT 1").split()]
sa = int(sql("SELECT fk_member_master_profile_id FROM member_roles WHERE fk_role_id=3 AND IsActive=1 AND isdeleted=0 LIMIT 1"))
held = sql(f"SELECT EmailId FROM member_master_profile WHERE isdeleted=0 AND EmailId LIKE '%@%.%' AND EmailId NOT LIKE '% %' LIMIT 1")
t_sa, t_admin = token(sa, "SuperAdmin"), token(admin, "Admin")
U = f"/api/clubs/{club}/members/import"
# A trigger refuses hard deletes of members, so they stay as removed rows under an address the next run does not use.
IDS = "SELECT pk_member_master_profile_id FROM member_master_profile WHERE EmailId LIKE 'import-e2e-%@example.invalid'"


def cleanup():
    sql(f"CREATE TEMPORARY TABLE gone AS {IDS}; "
        + "".join(f"UPDATE {t} SET isdeleted=1 WHERE fk_member_master_profile_id IN (SELECT * FROM gone); "
                  for t in ("club_members", "member_roles", "member_credentials"))
        + "UPDATE member_master_profile SET isdeleted=1, EmailId=CONCAT('gone-', pk_member_master_profile_id, '-', EmailId) "
          "WHERE pk_member_master_profile_id IN (SELECT * FROM gone)")


rows = [{"row": i + 2, "name": f"Import Test {i}", "email": MAIL % i, "joinedDate": "2025-07-01", "classification": "Law"} for i in range(50)]
rows[5]["name"] = ""                                   # not valid: no name
rows[6]["email"] = "not an email"                      # not valid
rows[7]["joinedDate"] = "31/12/2025"                   # not valid: a date that would have to be guessed
rows[8]["email"] = MAIL % 1                            # duplicate of an earlier row
rows[9]["email"] = held                                # duplicate of someone already in ROW
rows[10]["honorary"] = "Yes"
cleanup()
try:
    before = int(sql(f"SELECT COUNT(*) FROM club_members WHERE fk_club_id={club} AND isdeleted=0"))
    mails = int(sql("SELECT IFNULL(MAX(pk_id),0) FROM email_log"))
    for who, tok, want in (("nobody", None, 401), ("a club admin", t_admin, 403)):
        check(f"{who} cannot preview or import ({want})", [call("POST", U + p, tok, {"rows": rows})[0] for p in ("/preview", "")] == [want, want])
    s, b = call("POST", U + "/preview", t_sa, {"rows": rows})
    states = [r["status"] for r in b] if s == 200 else []
    check("the preview shows 45 new, 2 duplicates, 3 not valid", [states.count(x) for x in ("new", "duplicate", "invalid")] == [45, 2, 3], (s, b))
    check("every row not added says why", s == 200 and all(r["reason"] for r in b if r["status"] != "new"), b)
    check("the preview adds nobody", sql(f"SELECT COUNT(*) FROM ({IDS}) x") == "0")
    s, b = call("POST", U, t_sa, {"rows": rows})
    check("the import adds 45", s == 200 and b["created"] == 45, (s, b))
    check("and names the other 5 by their line in the file", s == 200 and [r["row"] for r in b["notAdded"]] == [7, 8, 9, 10, 11], b)
    check("the club has 45 members more", int(sql(f"SELECT COUNT(*) FROM club_members WHERE fk_club_id={club} AND isdeleted=0")) == before + 45)
    got = sql("SELECT m.MemberName, DATE(cm.JoinedDate), cm.IsHonoraryMember, (SELECT COUNT(*) FROM member_roles r WHERE r.fk_member_master_profile_id=m.pk_member_master_profile_id AND r.fk_role_id=1 AND r.isdeleted=0) "
              f"FROM member_master_profile m JOIN club_members cm ON cm.fk_member_master_profile_id=m.pk_member_master_profile_id WHERE m.EmailId='{MAIL % 10}'")
    check("name, joining date, honorary and the member role are stored", got.split("\t") == ["Import Test 10", "2025-07-01", "1", "1"], got)
    s, b = call("POST", U, t_sa, {"rows": rows})
    check("a second run adds nobody", s == 200 and b["created"] == 0 and len(b["notAdded"]) == 50, (s, b))
    time.sleep(2)
    check("no welcome email unless asked for", sql(f"SELECT COUNT(*) FROM email_log WHERE pk_id>{mails} AND recipient_email LIKE 'import-e2e-%'") == "0")
    check("an empty file is refused (400)", call("POST", U, t_sa, {"rows": []})[0] == 400)
    check("more than 500 rows are refused (400)", call("POST", U + "/preview", t_sa, {"rows": rows * 11})[0] == 400)
    check("an unknown club answers 404", call("POST", "/api/clubs/999999999/members/import/preview", t_sa, {"rows": rows})[0] == 404)
finally:
    cleanup()
    check("test members removed", sql(f"SELECT COUNT(*) FROM ({IDS}) x") == "0")

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
