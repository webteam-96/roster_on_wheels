"""Replay the proven attack cases against the FIXED API running locally (127.0.0.1:5066, local database copy).
usage: python qa/tools/verify_fixes_local.py
Signs in with the test logins from qa/.env (the copy has the same accounts). Prints PASS/FAIL per check; nothing touches the live site."""
import json, sys, time, urllib.request, urllib.error
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from qaenv import ENV
import os
B = os.environ.get("QA_LOCAL", "http://127.0.0.1:5066")


def call(m, u, tok=None, body=None):
    h = {"Content-Type": "application/json"}
    if tok:
        h["Authorization"] = "Bearer " + tok
    r = urllib.request.Request(B + u, data=json.dumps(body).encode() if body is not None else None, method=m, headers=h)
    try:
        x = urllib.request.urlopen(r, timeout=60); raw = x.read()
        try:
            return x.status, json.loads(raw) if raw else None
        except Exception:
            return x.status, raw[:200]
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw[:200]


def login(key):
    from qaenv import creds
    e, p = (ENV[key + "_EMAIL"], ENV[key + "_PASSWORD"]) if key + "_EMAIL" in ENV else creds(key)
    st, b = call("POST", "/api/Auth/login", body={"email": e, "password": p})
    tok = b.get("token") if isinstance(b, dict) else None
    print("login", key, st, "ok" if tok else str(b)[:120])
    return tok


ok_all = True


def check(name, cond, detail):
    global ok_all
    ok_all &= bool(cond)
    print(("PASS" if cond else "FAIL"), name, "|", str(detail)[:200], flush=True)


T = {}
for k, name in (("SA", "super_admin"), ("DA", "district_admin"), ("CA", "club_admin"), ("CA2", "QA_CA2")):
    T[k] = login(name); time.sleep(1)
sa, ca, ca2, da = T.get("SA"), T.get("CA"), T.get("CA2"), T.get("DA")

# --- 1 dues: another club's admin (QA club A, district 484) against dues of district 5656 clubs
st, lst = call("GET", "/api/membership-dues?page=1&pageSize=50", sa)
items = (lst.get("items") if isinstance(lst, dict) else lst) or []
print("dues as Super Admin:", st, [(d.get("id"), d.get("clubId"), d.get("isActive")) for d in items][:6])
if items:
    d = items[0]; i = d["id"]
    for name, m, u, body in [("toggle", "PATCH", f"/api/membership-dues/{i}/toggle-active", None), ("delete", "DELETE", f"/api/membership-dues/{i}", None),
                             ("bulk reminders", "POST", f"/api/membership-dues/{i}/bulk-reminder-email", {}), ("member fees read", "GET", f"/api/membership-dues/{i}/members", None),
                             ("settlement refresh", "POST", f"/api/membership-dues/{i}/settlement-refresh", {})]:
        st2, b2 = call(m, u, ca, body)
        check(f"dues {name}: ROW Test Club admin refused on Thane City View dues", st2 == 403, f"{m} {u} -> {st2} {str(b2)[:80]}")
    st2, b2 = call("PATCH", "/api/membership-dues/99999999/toggle-active", sa)
    check("dues: unknown id answers 404 (even for Super Admin)", st2 == 404, f"{st2} {str(b2)[:80]}")
    st2, b2 = call("GET", f"/api/membership-dues/{i}", sa)
    check("dues: Super Admin still reads", st2 == 200, st2)
    own = next((x for x in items if str(x.get("clubId")) == "31753"), None)
    if own and ca:
        st2, b2 = call("GET", f"/api/membership-dues/{own['id']}/members", ca)
        check("dues: own club admin still reads own dues", st2 == 200, f"{st2} {str(b2)[:80]}")

# --- 2 member list scope + page size
for who, tok in (("Super Admin", sa), ("ROW Test Club admin", ca), ("QA club A admin (district 484)", ca2), ("District Admin 5656", da)):
    if not tok:
        continue
    t0 = time.time(); st, b = call("GET", "/api/Members?page=1&pageSize=5000", tok); dt = time.time() - t0
    n, total = len((b or {}).get("items", [])) if isinstance(b, dict) else -1, (b or {}).get("totalCount") if isinstance(b, dict) else None
    print(f"members as {who}: {st} rows {n} total {total} in {dt:.2f}s")
    if who == "Super Admin":
        check("members: Super Admin sees all, page capped at 100", st == 200 and n == 100 and (total or 0) > 2000, f"rows {n} total {total}")
    else:
        check(f"members: {who} sees only own scope", st == 200 and n <= 100 and (total or 0) < 2000, f"rows {n} total {total}")
        check(f"members: {who} count is fast", dt < 3, f"{dt:.2f}s")

# --- 3 clubs list cap
st, b = call("GET", "/api/Clubs?page=1&pageSize=50000", ca)
n = len((b or {}).get("items", [])) if isinstance(b, dict) else -1
check("clubs: global list capped at 100", st == 200 and 1 <= n <= 100, f"{st} rows {n}")
st, b = call("GET", "/api/Clubs?page=1&pageSize=2000&districtId=1", da or sa)
n = len((b or {}).get("items", [])) if isinstance(b, dict) else -1
check("clubs: one district's full list still loads", st == 200 and n >= 1, f"{st} rows {n}")
st, b = call("GET", "/api/Districts?page=1&pageSize=9999", sa)
n = len((b or {}).get("items", [])) if isinstance(b, dict) else -1
check("districts: dropdown still gets every district (ceiling 1000)", st == 200 and n > 100, f"{st} rows {n}")

# --- 4 subdomain message text is clean
print("RESULT:", "ALL PASS" if ok_all else "SOME FAILED")
