"""Super Admin > Menus: the testing switch shows every entry hidden by default, and switching it off brings back the
saved choices exactly. Local copies only.

    python -I kb/tools/menu_testing_e2e.py <api_base> <mysql_port> <database>
Environment: ROW_E2E_JWT_SECRET, ROW_E2E_ADMIN_ID (a club admin).
"""
import base64, hashlib, hmac, json, os, re, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SECRET, ADMIN = os.environ['ROW_E2E_JWT_SECRET'], os.environ['ROW_E2E_ADMIN_ID']
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
APP = Path(__file__).resolve().parents[2] / "row/admin/src/app"
fails = 0


def sql(q):
    return subprocess.run([MYSQL, "--no-defaults", "-uroot", "-h127.0.0.1", f"-P{PORT}", DB, "-N", "-e", q],
                          capture_output=True, text=True, check=True).stdout.strip()


def check(name, ok, detail=""):
    global fails
    fails += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  -> {str(detail)[:260]}"))


def token(member_id, roles):
    b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
    now = int(time.time())
    body = {"memberId": str(member_id), "name": "e2e", "email": "e2e@example.org", "roles": roles,
            "iss": "JwtIssuer", "aud": "JwtAudience", "iat": now, "exp": now + 900}
    signing = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(body).encode())}"
    return f"{signing}.{b64(hmac.new(SECRET.encode(), signing.encode(), hashlib.sha256).digest())}"


def call(method, path, tok, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {tok}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw, status = r.read(), r.status
    except urllib.error.HTTPError as e:
        raw, status = e.read(), e.code
    return status, json.loads(raw) if raw else None


def shown():
    return {(r["menu"], r["path"]): r["visible"] for r in call("GET", "/api/menu-switches", sa)[1]}


sa = token(sql("SELECT fk_member_master_profile_id FROM member_roles WHERE fk_role_id=3 AND IsActive=1 AND isdeleted=0 ORDER BY 1 LIMIT 1"), ["SuperAdmin"])
admin = token(ADMIN, ["Admin"])
entries = [{"menu": m, "path": f"/{m}-admin-dashboard/{p}"} for m in ("club", "district")
           for p in re.findall(r"to: `\$\{B\}/([^`]+)`[^\n]*defaultOff: true", (APP / f"{m}-admin-dashboard/nav.ts").read_text(encoding="utf8"))]
keys = {(e["menu"], e["path"]) for e in entries}
was_on = call("GET", "/api/menu-switches/testing", sa)[1]["on"]
first = entries[0]
kept = sql(f"SELECT visible FROM menu_switches WHERE menu='{first['menu']}' AND path='{first['path']}'")
try:
    call("PUT", "/api/menu-switches/testing", sa, {"on": False})
    call("PUT", "/api/menu-switches", sa, {**first, "visible": False})
    before = shown()
    check("both menu files list hidden entries", {m for m, _ in keys} == {"club", "district"}, len(keys))
    check("a club admin cannot switch testing on", call("PUT", "/api/menu-switches/testing", admin, {"on": True, "entries": entries})[0] == 403 and shown() == before)
    check("an address outside the menus is refused", call("PUT", "/api/menu-switches/testing", sa, {"on": True, "entries": [{"menu": "club", "path": "/settings"}]})[0] == 400 and shown() == before)
    for _ in range(2):
        s = call("PUT", "/api/menu-switches/testing", sa, {"on": True, "entries": entries})[0]
    now = shown()
    check("testing on shows every hidden entry, also one the Super Admin had hidden", s == 204 and all(now.get(k) is True for k in keys), [k for k in keys if not now.get(k)])
    check("entries outside the list keep their setting", {k: v for k, v in now.items() if k not in keys} == {k: v for k, v in before.items() if k not in keys})
    check("the switch reads on", call("GET", "/api/menu-switches/testing", sa)[1]["on"] is True)
    s = call("PUT", "/api/menu-switches/testing", sa, {"on": False})[0]
    check("testing off brings back the saved choices exactly", s == 204 and shown() == before)
finally:
    call("PUT", "/api/menu-switches/testing", sa, {"on": was_on, "entries": entries})
    where = f"WHERE menu='{first['menu']}' AND path='{first['path']}'"
    sql(f"UPDATE menu_switches SET visible={kept} {where}" if kept else f"DELETE FROM menu_switches {where}")

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
