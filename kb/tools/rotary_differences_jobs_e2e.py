"""Where a club's members differ between ROW and Rotary.org, and the record of background job runs.

    python -I kb/tools/rotary_differences_jobs_e2e.py <api_base> <mysql_port> <database>
JWT secret from ROW_E2E_JWT_SECRET, a club admin from ROW_E2E_ADMIN_ID, a plain member of that club from ROW_E2E_MEMBER_ID.
LOCAL database only: writes an invented Rotary.org list for the club and puts the member it changes back as found.
"""
import base64, hashlib, hmac, json, os, subprocess, sys, time, urllib.error, urllib.request

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SECRET = os.environ['ROW_E2E_JWT_SECRET']
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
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


admin, plain = int(os.environ["ROW_E2E_ADMIN_ID"]), int(os.environ["ROW_E2E_MEMBER_ID"])
sa = int(sql("SELECT fk_member_master_profile_id FROM member_roles WHERE fk_role_id=3 AND IsActive=1 AND isdeleted=0 LIMIT 1"))
club = int(sql(f"SELECT r.fk_club_id FROM member_roles r WHERE r.fk_member_master_profile_id={admin} AND r.fk_role_id=2 AND r.IsActive=1 AND r.isdeleted=0 AND r.fk_club_id>0 ORDER BY 1 LIMIT 1"))
other = int(sql(f"SELECT pk_club_id FROM club_master WHERE isdeleted=0 AND IsActive=1 AND pk_club_id<>{club} AND pk_club_id NOT IN "
                f"(SELECT fk_club_id FROM member_roles WHERE fk_member_master_profile_id={admin} AND fk_club_id>0) ORDER BY 1 LIMIT 1"))
t, t_plain, t_sa = token(admin, "Admin"), token(plain, "Member"), token(sa, "SuperAdmin")
U = f"/api/clubs/{club}/rotary-differences"
RC, RID = 990001, 99000001
COLS = "RotaryId, EmailId, PrimaryMobileNumber, Gender, MemberName, mobile_force_relogin_at"
who = int(sql(f"SELECT m.pk_member_master_profile_id FROM club_members cm JOIN member_master_profile m ON m.pk_member_master_profile_id=cm.fk_member_master_profile_id "
              f"WHERE cm.fk_club_id={club} AND cm.IsActive=1 AND cm.isdeleted=0 AND m.isdeleted=0 AND m.EmailId IS NOT NULL AND m.pk_member_master_profile_id NOT IN ({admin},{plain}) ORDER BY 1 LIMIT 1"))
sql(f"DROP TABLE IF EXISTS e2e_rd_keep; CREATE TABLE e2e_rd_keep AS SELECT pk_member_master_profile_id AS id, {COLS} FROM member_master_profile WHERE pk_member_master_profile_id={who}")
was_club = sql(f"SELECT IFNULL(ClubRotaryId,'NULL') FROM club_master WHERE pk_club_id={club}")
state = lambda: sql(f"SELECT EmailId, PrimaryMobileNumber, IFNULL(Gender,''), MemberName FROM member_master_profile WHERE pk_member_master_profile_id={who}").split("\t")


def mine(tok=None):
    s, b = call("GET", U, tok or t)
    row = next((m for m in b["members"] if m["memberId"] == who), None) if s == 200 else (s, b)
    return {d["field"]: d for d in row["differences"]} if isinstance(row, dict) else row


try:
    sql(f"UPDATE club_master SET ClubRotaryId='{RC}' WHERE pk_club_id={club}; UPDATE member_master_profile SET RotaryId='{RID}', Gender='Male' WHERE pk_member_master_profile_id={who}")
    s, b = call("GET", U, t)
    check("before a first fetch it says so", s == 200 and b["hasRotaryId"] and b["fetchedAt"] is None and b["members"] == [], b)
    email, mobile, _, name = state()
    sql(f"INSERT INTO rotary_org_club_members_cache (fk_rotary_club_id, RotaryMemberId, LocalizedName, Email, Mobile, Gender, AdmissionDate, LastFetchedUtc) VALUES "
        f"({RC}, {RID}, UPPER('{name.replace(chr(39), chr(39) * 2)}'), 'rd-e2e@example.invalid', '9000012345', 'Male', '1999-01-02', UTC_TIMESTAMP()), ({RC}, {RID + 1}, 'E2E Only There', NULL, NULL, NULL, NULL, UTC_TIMESTAMP())")
    got = mine()
    check("the club sees the member's differing fields, and only those", set(got or {}) == {"email", "mobile", "joinedDate"}, got)
    check("each with both values", got and (got["email"]["inRow"], got["email"]["inRotary"]) == (email, "rd-e2e@example.invalid"), got)
    s, b = call("GET", U, t)
    check("people on one side only are named", "E2E Only There" in b["onlyInRotary"] and len(b["onlyInRow"]) > 0 and name not in b["onlyInRow"], b["onlyInRotary"])
    refused = [call("GET", U)[0], call("GET", U, t_plain)[0], call("GET", f"/api/clubs/{other}/rotary-differences", t)[0],
               call("POST", f"/api/clubs/{other}/rotary-differences/accept", t, {"memberId": who, "field": "email"})[0], call("POST", f"/api/clubs/{other}/rotary-differences/refresh", t)[0]]
    check("no sign-in 401; a plain member and another club's admin 403", refused == [401, 403, 403, 403, 403], refused)
    check("a list fetched today is not fetched again (409)", call("POST", U + "/refresh", t)[0] == 409)
    before = state()
    s, b = call("POST", U + "/accept", t, {"memberId": who, "field": "email"})
    check("accepting the email changes the email and nothing else", s == 204 and state() == ["rd-e2e@example.invalid"] + before[1:], (s, b, state()))
    entry = sql(f"SELECT fk_member_master_profile_id, action, details FROM audit_log WHERE entity_type='member' AND entity_id={who} ORDER BY pk_audit_id DESC LIMIT 1").split("\t")
    check("and is in the audit log with who, the field and both values", entry[:2] == [str(admin), "UPDATE"] and all(x in entry[2] for x in ("Rotary.org", "email", "rd-e2e@example.invalid")), entry)
    check("it is no longer a difference, and a second accept is refused (404)", "email" not in mine() and call("POST", U + "/accept", t, {"memberId": who, "field": "email"})[0] == 404)
    check("the joining date is shown but not taken (404)", mine()["joinedDate"]["canAccept"] is False and call("POST", U + "/accept", t, {"memberId": who, "field": "joinedDate"})[0] == 404)
    holder = int(sql(f"SELECT MIN(cm.fk_member_master_profile_id) FROM club_members cm JOIN member_master_profile m ON m.pk_member_master_profile_id=cm.fk_member_master_profile_id WHERE cm.IsActive=1 AND cm.isdeleted=0 AND m.isdeleted=0 AND m.pk_member_master_profile_id<>{who} AND LENGTH(m.PrimaryMobileNumber)=9"))
    taken = sql(f"SELECT PrimaryMobileNumber FROM member_master_profile WHERE pk_member_master_profile_id={holder}")
    sql(f"UPDATE rotary_org_club_members_cache SET Mobile='{taken}' WHERE RotaryMemberId={RID}")
    check("a mobile number another member uses is refused (409)", call("POST", U + "/accept", t, {"memberId": who, "field": "mobile"})[0] == 409 and state()[1] == mobile)

    # ── Background jobs ──
    J = "/api/background-jobs"
    check("the jobs page is for Super Admins (401, 403)", [call("GET", J)[0], call("GET", J, t)[0]] == [401, 403])
    sql("INSERT INTO background_job_runs (job_name, run_day, ok, every_seconds, last_at, last_ms, detail) VALUES ('e2e failed', UTC_DATE(), 0, 60, UTC_TIMESTAMP(), 5, 'e2e reason'), "
        "('e2e stopped', UTC_DATE() - INTERVAL 1 DAY, 1, 60, UTC_TIMESTAMP() - INTERVAL 1 DAY, 5, NULL)")
    s, b = call("GET", J, t_sa)
    jobs = {j["name"]: j for j in b} if s == 200 else {}
    check("a failed job shows as failed with its reason, a stopped one as late", (jobs.get("e2e failed", {}).get("state"), jobs.get("e2e failed", {}).get("lastError"), jobs.get("e2e stopped", {}).get("state")) == ("failed", "e2e reason", "late"), jobs)
    check("and they come first", {j["name"] for j in b if j["state"] != "ok"} == {j["name"] for j in b[:sum(j["state"] != "ok" for j in b)]}, [j["name"] for j in b])
    real = [j for j in b if not j["name"].startswith("e2e")]
    check("the server's own jobs leave their runs here", len(real) >= 3 and all(j["lastAt"] and j["everySeconds"] > 0 for j in real), real)
    print("INFO jobs:", ", ".join(f"{j['name']} {j['state']}" + (f" ({j['lastError'][:80]})" if j["state"] == "failed" else "") for j in real))
finally:
    sql("UPDATE member_master_profile m JOIN e2e_rd_keep k ON k.id=m.pk_member_master_profile_id SET " + ", ".join(f"m.{c}=k.{c}" for c in COLS.split(", ")) + "; DROP TABLE e2e_rd_keep")
    sql(f"UPDATE club_master SET ClubRotaryId={was_club if was_club == 'NULL' else repr(was_club)} WHERE pk_club_id={club}; DELETE FROM rotary_org_club_members_cache WHERE fk_rotary_club_id={RC}")
    sql("DELETE FROM background_job_runs WHERE job_name LIKE 'e2e %'")

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
