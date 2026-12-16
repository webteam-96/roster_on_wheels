"""Events and QR has one switch (owner 16 Dec 2026): on in Settings > Features means on for every district and club,
with nothing to start per district or club. Also: opening the Super Admin list starts nothing, each admin reaches
only their own, a plan can still leave a club out, and the app shows Events to members.

    python -I kb/tools/events_everywhere_e2e.py <api_base> <mysql_port> <database>
JWT secret from ROW_E2E_JWT_SECRET. Needs the stack started with ROW_VERIFY_EVENTS=1. Local copies only.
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
            "iss": "JwtIssuer", "aud": "JwtAudience", "iat": int(time.time()), "exp": int(time.time()) + 1800}
    signing = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(body).encode())}"
    return f"{signing}.{b64(hmac.new(SECRET.encode(), signing.encode(), hashlib.sha256).digest())}"


def send(method, path, who, body=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {who}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw or b"{}")
        except ValueError:
            return e.code, {}


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {str(detail)[:400]}"))


LIVE = "m.isdeleted=0 AND mr.IsActive=1 AND mr.isdeleted=0"
SUPERS = "(SELECT fk_member_master_profile_id FROM member_roles WHERE fk_role_id=1 AND isdeleted=0)"
sa_id = sql(f"SELECT mr.fk_member_master_profile_id FROM member_roles mr JOIN member_master_profile m ON m.pk_member_master_profile_id=mr.fk_member_master_profile_id WHERE {LIVE} AND mr.fk_role_id=1 ORDER BY 1 LIMIT 1")
ca_id, club, club_district = os.environ["ROW_E2E_ADMIN_ID"], *sql(
    f"SELECT r.fk_club_id, c.fk_district_id FROM member_roles r JOIN club_master c ON c.pk_club_id=r.fk_club_id WHERE r.fk_role_id=2 AND r.fk_club_id>0 AND r.IsActive=1 AND r.isdeleted=0 AND r.fk_member_master_profile_id={os.environ['ROW_E2E_ADMIN_ID']} LIMIT 1").split()
da_id, district = sql(f"SELECT mr.fk_member_master_profile_id, mr.fk_district_id FROM member_roles mr JOIN member_master_profile m ON m.pk_member_master_profile_id=mr.fk_member_master_profile_id "
                      f"JOIN district_master d ON d.pk_district_id=mr.fk_district_id AND d.isdeleted=0 WHERE {LIVE} AND mr.fk_role_id=2 AND IFNULL(mr.fk_club_id,0)=0 AND mr.fk_district_id>0 AND mr.fk_member_master_profile_id NOT IN {SUPERS} ORDER BY 2, 1 LIMIT 1").split()
member = os.environ["ROW_E2E_MEMBER_ID"]
other = sql(f"SELECT pk_club_id FROM club_master WHERE isdeleted=0 AND IsActive=1 AND pk_club_id<>{club} ORDER BY 1 LIMIT 1")
SA, CA, DA, MEMBER = token(sa_id, "SuperAdmin"), token(ca_id, "Admin"), token(da_id, "Admin"), token(member, "Member")
mod = sql("SELECT pk_module_id FROM module_master WHERE ModuleKey='events_qr' AND isdeleted=0")
was = sql("SELECT enabled FROM platform_features WHERE feature_key='events_qr'") or "0"
saved = sql(f"SELECT IsEnabled FROM club_modules WHERE fk_club_id={club} AND fk_module_id={mod}")
links = lambda: sql("SELECT COUNT(*) FROM events_org_links")


def in_app():
    s, b = send("GET", "/api/auth/my-context", MEMBER)
    groups = (b.get("memberMobileDashboard") or {}).get("clubs") or []
    return s, [m["moduleKey"] for g in groups if g["clubId"] == int(club) for m in g["modules"]].count("events_qr")


try:
    sql(f"DELETE FROM club_modules WHERE fk_club_id={club} AND fk_module_id={mod}")
    send("PUT", "/api/features/events_qr", SA, {"enabled": True})

    before = links()
    s, rows = send("GET", "/api/events-links", SA)
    have = {(r["scopeType"], str(r["scopeId"])) for r in rows} if isinstance(rows, list) else set()
    check("the super admin's list has the club that nobody started Events for", s == 200 and ("club", club) in have, (s, len(have)))
    check("opening the list starts Events nowhere", links() == before, (before, links()))

    s, link = send("GET", f"/api/events-links/club/{club}", CA)
    check("the club admin opens Events with nothing to start first", s == 200 and bool(link.get("eventsOrgId")) and link.get("enabled") is True, (s, link))
    s, rows = send("GET", "/api/events-links", CA)
    check("the club admin's list holds the own club only", s == 200 and [(r["scopeType"], str(r["scopeId"])) for r in rows] == [("club", club)], (s, str(rows)[:300]))
    check("the club admin cannot open another club's events", send("GET", f"/api/events-links/club/{other}", CA)[0] == 403)
    s, rows = send("GET", "/api/events-links", DA)
    check("the district admin's list holds no other district", s == 200 and ("district", district) in {(r["scopeType"], str(r["scopeId"])) for r in rows}
          and all(r["scopeType"] != "district" or str(r["scopeId"]) in sql(f"SELECT DISTINCT fk_district_id FROM member_roles WHERE fk_member_master_profile_id={da_id} AND fk_role_id=2 AND IsActive=1 AND isdeleted=0").split() for r in rows), (s, str(rows)[:300]))
    s, _ = send("GET", f"/api/events-links/district/{district}", MEMBER)
    check("a plain member manages nothing", s == 403, s)
    s, count = in_app()
    check("the app shows Events to the club's members, once", s == 200 and count == 1, (s, count))

    for path in (f"clubs/{club}/modules", f"clubs/{club}/modules/available", f"districts/{district}/modules", f"districts/{district}/modules/available"):
        s, rows = send("GET", "/api/" + path, SA)
        check(f"no separate Events switch on {path.split('/', 2)[0]} {path.split('/', 2)[2]}", s == 200 and all(m["moduleKey"] != "events_qr" for m in rows), s)

    sql(f"INSERT INTO club_modules (fk_club_id, fk_module_id, IsEnabled, AssignedBy) VALUES ({club}, {mod}, 0, {sa_id})")
    s, b = send("GET", f"/api/events-links/club/{club}", CA)
    check("a plan without Events leaves the club out", s == 403 and b.get("code") == "EVENTS_MODULE_OFF" and in_app()[1] == 0, (s, b))
    sql(f"DELETE FROM club_modules WHERE fk_club_id={club} AND fk_module_id={mod}")

    send("PUT", "/api/features/events_qr", SA, {"enabled": False})
    check("switched off in Features, it is off for everyone", send("GET", "/api/events-links", CA)[0] == 404 and in_app()[1] == 0, in_app())
finally:
    sql(f"DELETE FROM club_modules WHERE fk_club_id={club} AND fk_module_id={mod}")
    if saved:
        sql(f"INSERT INTO club_modules (fk_club_id, fk_module_id, IsEnabled, AssignedBy) VALUES ({club}, {mod}, {saved}, {sa_id})")
    send("PUT", "/api/features/events_qr", SA, {"enabled": was == "1"})

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
