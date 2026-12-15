"""Monthly report: add a recorded meeting with one click. Public payment pages: is the club collecting online?

    python -I kb/tools/report_meetings_offline_pay_e2e.py <api_base> <mysql_port> <database>
JWT secret from ROW_E2E_JWT_SECRET, a club admin from ROW_E2E_ADMIN_ID. LOCAL database only. Its meetings, report entry,
campaigns and the switches it flips are put back at the end.
"""
import base64, hashlib, hmac, json, os, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SECRET = os.environ['ROW_E2E_JWT_SECRET']
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
TAG = "e2e-report-pay"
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


admin = int(os.environ["ROW_E2E_ADMIN_ID"])
club, district = [int(x) for x in sql(f"""SELECT c.pk_club_id, c.fk_district_id FROM member_roles r JOIN club_master c ON c.pk_club_id=r.fk_club_id
    WHERE r.fk_member_master_profile_id={admin} AND r.fk_role_id=2 AND r.IsActive=1 AND r.isdeleted=0 AND c.isdeleted=0 ORDER BY 1 LIMIT 1""").split()]
other = int(sql(f"SELECT pk_club_id FROM club_master WHERE isdeleted=0 AND IsActive=1 AND pk_club_id<>{club} AND pk_club_id NOT IN "
                f"(SELECT fk_club_id FROM member_roles WHERE fk_member_master_profile_id={admin} AND fk_club_id>0) ORDER BY 1 LIMIT 1"))
# Last month; its year is the Rotary year that holds it.
day = sql("SELECT DATE_FORMAT(UTC_DATE() - INTERVAL 1 MONTH, '%Y-%m-10')")
month = int(day[5:7])
year, label = sql(f"SELECT pk_year_id, YearLabel FROM rotary_year_master WHERE isdeleted=0 AND '{day}' BETWEEN StartDate AND EndDate LIMIT 1").split()
projects = "rotary_projects_" + label.replace("-", "_")
people = sql(f"SELECT DISTINCT fk_member_master_profile_id FROM club_members WHERE fk_club_id={club} AND IsActive=1 AND isdeleted=0 "
             "AND COALESCE(IsHonoraryMember,0)=0 ORDER BY 1").split()
t = token(admin, "Admin")
R = f"/api/clubs/{club}/monthly-reports"
U = f"{R}/recorded-meetings/{year}/{month}"
LONG = f"{TAG} weekly meeting with a visiting speaker on clean water"


def meeting(title, when, present):
    i = int(sql(f"INSERT INTO club_attendance (fk_club_id, fk_year_id, EventName, EventDateTime, created_by) VALUES ({club}, {year}, '{title}', '{when}', {admin}); SELECT LAST_INSERT_ID()"))
    for m in present:
        sql(f"INSERT INTO club_attendance_members (fk_attendance_id, fk_member_id) VALUES ({i}, {m})")
    return i


def offered():
    s, b = call("GET", U, t)
    return {r["attendanceId"]: r for r in b if r["title"].startswith(TAG)} if s == 200 else (s, b)


def entries():
    return [m for m in call("GET", f"{R}/meetings/{year}/{month}", t)[1] if m["title"].startswith(TAG)]


# The admin's monthly report of that month, put back as found.
report = sql(f"SELECT pk_report_id, IsUploadedToDistrict FROM club_monthly_reports WHERE fk_club_id={club} AND fk_year_id={year} AND ReportMonth={month} AND isdeleted=0 LIMIT 1").split()
switches = sql(f"SELECT owner_type, owner_id, collect_online FROM payment_collection_settings WHERE (owner_type='club' AND owner_id={club}) OR (owner_type='district' AND owner_id={district})")
made = []
try:
    if report:
        sql(f"UPDATE club_monthly_reports SET IsUploadedToDistrict=0 WHERE pk_report_id={report[0]}")
    m1 = meeting(LONG, f"{day} 12:00:00", people[:3])
    m2 = meeting(f"{TAG} nobody came", f"{day} 13:00:00", [])
    m3 = meeting(f"{TAG} board", f"{day} 14:00:00", people[:1])
    made = [m1, m2, m3]
    got = offered()
    check("recorded meetings with attendance are offered, one without is not", isinstance(got, dict) and set(got) == {m1, m3}, got)
    row = got[m1]
    want = min(100, round(300 / len(people), 2))
    check("with the date, attendance and share of the club", (row["date"], row["attendance"], float(row["attendancePercentage"])) == (day, 3, want), (row, want))
    check("a visitor (401) and another club's admin (403) cannot see or add",
          [call("GET", U)[0], call("POST", f"{U}/{m1}")[0], call("GET", U.replace(f"/{club}/", f"/{other}/"), t)[0], call("POST", f"{U.replace(f'/{club}/', f'/{other}/')}/{m1}", t)[0]] == [401, 401, 403, 403])
    check("nothing was added without a click", entries() == [])
    with ThreadPoolExecutor(2) as pool:                     # a double click
        full = list(pool.map(lambda _: call("POST", f"{U}/{m1}", t), range(2)))
    replies = sorted(x[0] for x in full)
    now = entries()
    check("a double click adds exactly one", replies == [200, 404] and len(now) == 1, (full, now))
    check("with its attendance", now and (now[0]["attendance"], float(now[0]["attendancePercentage"]), now[0]["projectDate"][:10]) == (3, want, day), now)
    check("and a title that fits the entry form", now and len(now[0]["title"]) <= 50 and LONG.startswith(now[0]["title"]), now)
    check("the meeting is not offered again", set(offered()) == {m3}, offered())
    check("a meeting already in the report is refused (404)", call("POST", f"{U}/{m1}", t)[0] == 404)
    s, _ = call("DELETE", f"/api/clubs/{club}/projects/{year}/{now[0]['projectId']}", t)
    check("removing the entry offers the meeting again", s in (200, 204) and set(offered()) == {m1, m3}, (s, offered()))
    if not report:
        sql(f"INSERT INTO club_monthly_reports (fk_club_id, fk_year_id, ReportMonth, IsUploadedToDistrict) VALUES ({club},{year},{month},1)")
    sql(f"UPDATE club_monthly_reports SET IsUploadedToDistrict=1 WHERE fk_club_id={club} AND fk_year_id={year} AND ReportMonth={month} AND isdeleted=0")
    s, b = call("POST", f"{U}/{m3}", t)
    check("a submitted report takes no more meetings (409) and offers none", s == 409 and offered() == {} and entries() == [], (s, b, offered()))

    # ── Public payment pages: the Online / Offline switch of the club or district being paid ──
    camp = {}
    for kind, owner in (("club", club), ("district", district), ("instance", 0)):
        camp[kind] = int(sql(f"INSERT INTO donation_campaigns (scope_type, scope_id, title, currency, created_by) VALUES ('{kind}', {owner}, '{TAG}', 'USD', {admin}); SELECT LAST_INSERT_ID()"))
    links = {"club": int(sql(f"INSERT INTO event_payment_links (fk_club_id, fk_district_master_id, Title) VALUES ({club}, {district}, '{TAG}'); SELECT LAST_INSERT_ID()"))}

    def online(kind, i):
        s, b = call("GET", f"/api/public/collects-online/{kind}/{i}")
        return (b["online"], bool(b["message"])) if s == 200 else s

    def switch(kind, owner, on):
        sql(f"INSERT INTO payment_collection_settings (owner_type, owner_id, collect_online, modified_by, modified_date) VALUES ('{kind}',{owner},{on},{admin},UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE collect_online={on}")

    pages = lambda: [online("donation", camp["club"]), online("event_link", links["club"]), online("donation", camp["district"]), online("donation", camp["instance"])]
    ON, OFF = (True, False), (False, True)
    switch("club", club, 1), switch("district", district, 1)
    check("both online: every page may take a payment", pages() == [ON] * 4, pages())
    switch("club", club, 0)
    check("club offline: the club's pages say so, the district's do not", pages() == [OFF, OFF, ON, ON], pages())
    switch("club", club, 1), switch("district", district, 0)
    check("district offline: its clubs' pages say so too, ROW's own does not", pages() == [OFF, OFF, OFF, ON], pages())
    check("the dues pages follow the same switch", [
        online("membership_dues", sql(f"SELECT IFNULL(MIN(pk_membership_dues_id),0) FROM membership_dues WHERE fk_club_id={club}")) in (OFF, ON),
        online("club_dues", sql(f"SELECT IFNULL(MIN(pk_club_dues_id),0) FROM club_dues WHERE fk_district_id={district}")) in (OFF, ON)] == [True, True])
    check("an unknown kind of page answers 404", online("wallet", 1) == 404)
finally:
    ids = ",".join(map(str, made)) or "0"
    sql(f"DELETE FROM club_attendance_members WHERE fk_attendance_id IN ({ids}); DELETE FROM club_attendance WHERE pk_attendance_id IN ({ids}); "
        f"DELETE FROM `{projects}` WHERE title LIKE '{TAG}%'; DELETE FROM donation_campaigns WHERE title='{TAG}'; DELETE FROM event_payment_links WHERE Title='{TAG}'; "
        f"DELETE FROM payment_collection_settings WHERE (owner_type='club' AND owner_id={club}) OR (owner_type='district' AND owner_id={district})")
    for line in switches.splitlines():
        kind, owner, on = line.split()
        sql(f"INSERT INTO payment_collection_settings (owner_type, owner_id, collect_online, modified_by, modified_date) VALUES ('{kind}',{owner},{on},{admin},UTC_TIMESTAMP())")
    if report:
        sql(f"UPDATE club_monthly_reports SET IsUploadedToDistrict={report[1]} WHERE pk_report_id={report[0]}")
    else:
        sql(f"DELETE FROM club_monthly_reports WHERE fk_club_id={club} AND fk_year_id={year} AND ReportMonth={month}")

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
