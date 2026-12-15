"""One email balance for every kind of email (owner, 2026-12-15): this month's allowance first, then bought credits,
on save and on send, and emails that fail are given back (row/api/Services/EmailMeter.cs).

    python -I kb/tools/email_balance_e2e.py <api_base> <mysql_port> <database>
JWT secret from ROW_E2E_JWT_SECRET. The API runs with its background jobs on and Brevo__ApiUrl=http://127.0.0.1:<port>/v3/smtp/email,
Brevo__ApiKey=<anything>: this script is the fake email server. Local copies only, never production: it changes one
club's usage and credits and puts them back.
"""
import base64, datetime, hashlib, hmac, json, os, subprocess, sys, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SECRET = os.environ['ROW_E2E_JWT_SECRET']
BREVO_PORT = int(os.environ.get('ROW_E2E_FAKE_BREVO_PORT', '5198'))
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
fails, sent, refuse = 0, [], set()


class FakeBrevo(BaseHTTPRequestHandler):
    def do_POST(self):
        m = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))))
        bad = m["to"][0]["email"].lower() in refuse
        if not bad:
            sent.append(m)
        out = b'{"messageId":"<e2e@example.invalid>"}' if not bad else b'{"code":"invalid_parameter"}'
        self.send_response(400 if bad else 201)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *a):
        pass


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


def call(method, path, body=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Authorization": f"Bearer {SA}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw or b"{}")
        except ValueError:
            return e.code, raw


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {str(detail)[:300]}"))


def wait(cond, seconds=30):
    end = time.time() + seconds
    while time.time() < end:
        if cond():
            return True
        time.sleep(0.5)
    return False


ThreadingHTTPServer.request_queue_size = 128   # a whole club is sent to at once
server = ThreadingHTTPServer(("127.0.0.1", BREVO_PORT), FakeBrevo)
threading.Thread(target=server.serve_forever, daemon=True).start()

SA = token(sql("SELECT mr.fk_member_master_profile_id FROM member_roles mr JOIN roles r ON r.pk_role_id = mr.fk_role_id "
               "WHERE r.RoleName = 'SuperAdmin' AND mr.IsActive = 1 AND mr.isdeleted = 0 LIMIT 1"), "SuperAdmin")
REACH = ("FROM club_members cm JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id "
         "WHERE cm.IsActive = 1 AND cm.isdeleted = 0 AND m.isdeleted = 0 AND IFNULL(m.EmailId, '') LIKE '%@%' "
         "AND m.pk_member_master_profile_id NOT IN (SELECT fk_member_id FROM member_channel_consents WHERE channel = 'email' AND consented = 0) "
         "AND m.EmailId NOT IN (SELECT email FROM comm_suppressions)")
CLUB, DISTRICT = sql(f"SELECT c.pk_club_id, c.fk_district_id FROM club_master c WHERE c.isdeleted = 0 AND c.IsActive = 1 AND c.fk_district_id > 0 "
                     f"AND (SELECT COUNT(DISTINCT m.EmailId) {REACH} AND cm.fk_club_id = c.pk_club_id) BETWEEN 16 AND 40 LIMIT 1").split()
people = [r.split("\t") for r in sql(f"SELECT MIN(m.pk_member_master_profile_id), LOWER(m.EmailId) {REACH} AND cm.fk_club_id = {CLUB} GROUP BY LOWER(m.EmailId)").splitlines()]
MONTH = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m")
KEY = f"fk_club_id = {CLUB} AND fk_district_id = 0 AND usage_month = '{MONTH}'"
members = int(sql(f"SELECT COUNT(DISTINCT fk_member_master_profile_id) FROM club_members WHERE fk_club_id = {CLUB} AND IsActive = 1 AND isdeleted = 0"))
edition = sql(f"SELECT edition_code FROM tenant_subscriptions WHERE fk_club_id = {CLUB} LIMIT 1") or "club"
old_per = sql(f"SELECT IFNULL(email_allowance_per_member, 'NULL') FROM edition_catalogue WHERE code = '{edition}'")
old_used = sql(f"SELECT emails_used FROM comm_usage WHERE {KEY}")
old_on = sql("SELECT enabled FROM platform_features WHERE feature_key = 'communication'")
old_credits = sql(f"SELECT pk_credit_id FROM club_credits WHERE fk_club_id = {CLUB} AND IsActive = 1").split()
made, notices, pack = [], [], None


def setup(allowance, credits):
    sql(f"INSERT INTO comm_usage (fk_club_id, fk_district_id, usage_month, emails_used) VALUES ({CLUB}, 0, '{MONTH}', {members * 25 - allowance}) "
        f"ON DUPLICATE KEY UPDATE emails_used = VALUES(emails_used); UPDATE club_credits SET CreditCount = {credits}, UsedCount = 0 WHERE pk_credit_id = {pack}")


def balance():
    used = int(sql(f"SELECT emails_used FROM comm_usage WHERE {KEY}"))
    return members * 25 - used, int(sql(f"SELECT CreditCount - UsedCount FROM club_credits WHERE pk_credit_id = {pack}"))


def mail(count, offset=0):
    """Compose and send one mass email to count chosen members; (status, answer, email id)."""
    s, b = call("POST", f"/api/clubs/{CLUB}/mass-emails", {"fromName": "e2e", "subject": "e2e balance", "emailBody": "<p>e2e</p>", "recipientType": 3,
                                                           "memberIds": [int(p[0]) for p in people[offset:offset + count]]})
    i = b.get("id") if isinstance(b, dict) else None
    if not i:
        return s, b, None
    made.append(i)
    s, b = call("POST", f"/api/clubs/{CLUB}/mass-emails/{i}/send")
    if s == 200:
        wait(lambda: sql(f"SELECT Status FROM club_mass_emails WHERE pk_mass_email_id = {i}") in ("Sent", "Failed"))
    return s, b, i


def notice(title):
    now = datetime.datetime.now(datetime.timezone.utc)
    s, b = call("POST", f"/api/clubs/{CLUB}/announcements", {"title": title, "description": "e2e", "publishDateTime": (now + datetime.timedelta(seconds=5)).isoformat(),
                                                             "expiryDateTime": (now + datetime.timedelta(days=1)).isoformat(), "isSendEmail": True})
    if s == 200 and isinstance(b, dict) and b.get("id"):
        notices.append(b["id"])
    return s, b


try:
    sql(f"UPDATE platform_features SET enabled = 1 WHERE feature_key = 'communication'; UPDATE edition_catalogue SET email_allowance_per_member = 25 WHERE code = '{edition}'; "
        f"UPDATE club_credits SET IsActive = 0 WHERE fk_club_id = {CLUB}")
    pack = sql(f"INSERT INTO club_credits (fk_district_id, fk_club_id, CreditType, CreditCount, FromDate, ToDate, TransactionId) "
               f"VALUES ({DISTRICT}, {CLUB}, 'Email', 5, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 1 YEAR), 'e2e-balance'); SELECT LAST_INSERT_ID()")
    time.sleep(31)  # the API caches the module switches for 30 seconds

    setup(10, 5)
    s, b = call("GET", f"/api/credit-management/club/{CLUB}/balance")
    check("the balance screens get allowance plus credits", s == 200 and b.get("emailAvailable") == 15 and b.get("emailRemaining") == 5, b)
    s, b, i = mail(12)
    check("allowance 10 and credits 5: 12 emails leave 0 and 3", s == 200 and balance() == (0, 3), (s, b, balance()))
    setup(10, 5)
    n = len(sent)
    s, b, i = mail(16)
    check("16 emails are refused with the numbers, nothing taken, nothing sent", s == 400 and "16" in str(b) and "15" in str(b) and balance() == (10, 5) and len(sent) == n, (s, b, balance()))

    setup(2, 5)
    refuse.update(p[1] for p in people[:4])
    s, b, i = mail(6)
    check("6 sent, 4 fail: the 4 credits come back first", s == 200 and balance() == (0, 5), (s, b, balance()))
    setup(3, 5)
    s, b, i = mail(4)
    check("all 4 fail: 1 credit and 3 allowance come back", s == 200 and balance() == (3, 5), (s, b, balance()))
    refuse.clear()

    setup(len(people) + 20, 0)
    n = len(sent)
    s, b = notice("e2e balance ok")
    check("an announcement by email saves with allowance and no credits", s == 200, (s, b))
    got = wait(lambda: len(sent) - n >= len(people), 150)
    check("and is sent and paid from the allowance", got and wait(lambda: balance() == (20, 0), 10), (len(sent) - n, len(people), balance()))
    setup(len(people) + 20, 0)
    refuse.update(p[1] for p in people[:3])
    s, b = notice("e2e balance part failed")
    check("an announcement with 3 failed emails pays only for the delivered ones", s == 200 and wait(lambda: balance() == (23, 0), 150), (s, b, balance()))
    refuse.clear()
    gone = people[0]
    before = call("GET", f"/api/recipient-info/club/{CLUB}")[1].get("emailRecipientCount")
    sql(f"INSERT INTO member_channel_consents (fk_member_id, channel, consented, changed_at_utc, source) VALUES ({gone[0]}, 'email', 0, UTC_TIMESTAMP(), 'e2e')")
    after = call("GET", f"/api/recipient-info/club/{CLUB}")[1].get("emailRecipientCount")
    check("a member who unsubscribed leaves the recipient count", before == len(people) and after == len(people) - 1, (before, after, len(people)))
    setup(len(people) + 20, 0)
    n = len(sent)
    s, b = notice("e2e balance unsubscribed")
    check("and gets no announcement, and is not paid for", s == 200 and wait(lambda: balance() == (21, 0), 150) and wait(lambda: len(sent) - n == len(people) - 1, 20)
          and gone[1] not in [m["to"][0]["email"].lower() for m in sent[n:]], (s, balance(), len(sent) - n))
    sql(f"DELETE FROM member_channel_consents WHERE fk_member_id = {gone[0]} AND channel = 'email' AND source = 'e2e'")
    setup(1, 1)
    s, b = notice("e2e balance short")
    check("an announcement is refused on save when both are short", s == 400 and "2 are left" in str(b), (s, b))

    sql("UPDATE platform_features SET enabled = 0 WHERE feature_key = 'communication'")
    time.sleep(31)
    setup(10, 5)
    s, b, i = mail(6)
    check("module off: no allowance, credits only", s == 400 and balance() == (10, 5), (s, b, balance()))
    s, b, i = mail(5)
    check("module off: 5 credits pay for 5", s == 200 and balance() == (10, 0), (s, b, balance()))
finally:
    sql("DELETE FROM member_channel_consents WHERE source = 'e2e'")
    for i in made:
        sql(f"DELETE FROM club_mass_email_recipients WHERE fk_mass_email_id = {i}; DELETE FROM club_mass_emails WHERE pk_mass_email_id = {i}; "
            f"DELETE FROM club_credit_usage_history WHERE fk_club_id = {CLUB} AND Source = 'MassEmail' AND SourceId = {i}")
    for i in notices:
        sql(f"UPDATE announcements SET isdeleted = 1 WHERE pk_announcement_id = {i}; DELETE FROM club_credit_usage_history WHERE fk_club_id = {CLUB} AND Source = 'Announcement' AND SourceId = {i}")
    if pack:
        sql(f"DELETE FROM club_credits WHERE pk_credit_id = {pack}")
    if old_credits:
        sql(f"UPDATE club_credits SET IsActive = 1 WHERE pk_credit_id IN ({','.join(old_credits)})")
    sql((f"UPDATE comm_usage SET emails_used = {old_used} WHERE {KEY}; " if old_used else f"DELETE FROM comm_usage WHERE {KEY}; ")
        + f"UPDATE edition_catalogue SET email_allowance_per_member = {old_per} WHERE code = '{edition}'; "
        + f"UPDATE platform_features SET enabled = {old_on or 0} WHERE feature_key = 'communication'")
print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
