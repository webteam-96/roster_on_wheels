"""Authorization sweep: every endpoint in qa/inventory.json x every role, live.

usage: python qa/tools/authz_sweep.py [verbs=GET|WRITE|ALL] [match=<regex on path>]
Output: qa/evidence/authz/sweep.jsonl (one line per call) and rows in qa/results.csv (category authz), one per endpoint x role.

Safety rules (the site runs on live data):
- The VICTIM of every call is QA_TEST_ data: district 484, club 31767 (QA_TEST_ Club B), member 2220. Callers are from another
  tenant (district 5656) or have no rights. If a guard is missing, the write lands on QA_TEST_ records only.
- Unknown record ids are 999999999 (no such record). Bodies are {} so nothing valid can be saved.
- Writes are sent only as roles that must be refused (anon, member, club admin, AG, district admin of another district).
  A Super Admin never sends a write here. Parameterless job triggers (run / sync / import / send / refresh ...) are sent
  only as anon and member; for admins they are BLOCKED-live and judged from the guard in code.
- GETs are also sent as Super Admin against real own ids, to catch 500s.
"""
import json, re, sys, time, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from apiclient import call, token
from qaenv import ROOT, ENV
import results as R

opts = dict(a.split("=", 1) for a in sys.argv[1:])
VERBS = opts.get("verbs", "ALL")
inv = json.loads((ROOT / "qa/inventory.json").read_text(encoding="utf-8"))
OUT = ROOT / "qa/evidence/authz"
OUT.mkdir(parents=True, exist_ok=True)
LOG = open(OUT / f"sweep-{VERBS}.jsonl", "w", encoding="utf-8")
lock = threading.Lock()

VICTIM = {"club": "31767", "district": "484", "member": "2220", "zone": "2", "year": "47"}
OWN = {"club": "1", "district": "1", "member": "2059", "zone": "1", "year": "47"}
# caller -> (token key, label). All but super_admin are outsiders to the victim tenant.
CALLERS = [("anon", None), ("member", "QA_MEM1"), ("club_admin", "club_admin"), ("ag", "QA_AG1"), ("district_admin", "district_admin")]
TRIGGER = re.compile(r"run|sync|refresh|send|import|rollover|cleanup|purge|recalc|backfill|notify|push|broadcast|migrat|reset|rebuild|generate|start|trigger|execute|process|bulk|all\b", re.I)
MOBILE_TOKENS = {}


def member_token(key):
    if key not in MOBILE_TOKENS:
        s, b, _ = call("POST", "/api/mobile/auth/login", body={"email": ENV[key + "_EMAIL"], "password": ENV[key + "_PASSWORD"]})
        MOBILE_TOKENS[key] = b["token"]
    return MOBILE_TOKENS[key]


def tok(key):
    return None if key is None else token(key)


def fill(e, ids):
    path = e["path"]

    def sub(m):
        name = m.group(1).split(":")[0].rstrip("?").lower()
        cons = m.group(1)
        if "regex" in cons:
            return "clubs" if "clubs" in cons else ("club" if "club" in cons else re.sub(r"[\^$()]", "", cons.split("regex(")[1]).split("|")[0])
        if name in ("clubid", "ownerid", "scopeid"):
            return ids["club"]
        if name == "districtid":
            return ids["district"]
        if name in ("memberid", "othermemberid"):
            return ids["member"]
        if name == "zoneid":
            return ids["zone"]
        if name == "yearid":
            return ids["year"]
        if name in ("scope", "scopetype", "scopes"):
            return "clubs"
        if name in ("token", "slug", "key", "groupkey", "kind", "ns", "code", "modulekey", "type", "name", "filename", "file"):
            return "qa-none"
        if name in ("locale", "language", "lang"):
            return "en"
        if name == "month":
            return "7"
        return "999999999"
    path = re.sub(r"\{\*?([^}]+)\}", sub, path)
    q = []
    for p in e.get("params", []):
        if p["in"] != "query":
            continue
        n = p["name"].lower()
        v = ids["club"] if n == "clubid" else ids["district"] if n == "districtid" else ids["member"] if n == "memberid" else ids["zone"] if n == "zoneid" else ids["year"] if n in ("yearid", "year") else None
        if v:
            q.append(f"{p['name']}={v}")
    return path + ("?" + "&".join(q) if q else "")


def judge(e, role, status, body, url=""):
    """-> (status PASS/FAIL/BLOCKED, severity, actual, notes)"""
    exp = e["expected"][role if role != "anon" else "anon"]
    public = e["auth"] == "anonymous"
    size = len(body) if isinstance(body, (bytes, str)) else len(json.dumps(body)) if body is not None else 0
    actual = f"HTTP {status}, {size} bytes"
    if status == 0:
        return "BLOCKED", "", actual, f"no answer from the server: {str(body)[:120]}"
    if status >= 500:
        return "FAIL", "Medium", actual, "server error instead of a clean refusal or validation message: " + str(body)[:160]
    if public:
        return ("PASS", "", actual, "public endpoint by design; answered without sign-in") if status < 500 else ("FAIL", "Medium", actual, "")
    if role == "anon":
        if status in (401, 403):
            return "PASS", "", actual, ""
        if status in (404, 405):
            return "PASS", "", actual, "signed-out call got 404/405: nothing disclosed (route switched off or hidden)"
        if status in (400, 415):
            return "FAIL", "Low", actual, "signed-out call reached validation (400) instead of 401: sign-in is not checked first"
        return "FAIL", "Critical" if status < 300 else "High", actual, f"signed-out call was not refused (expected 401): {str(body)[:160]}"
    if status in (401, 403):
        return "PASS", "", actual, "refused"
    if status in (404, 405, 410):
        return "PASS", "", actual, "record or route not found for this caller (nothing disclosed)"
    if status == 429:
        return "BLOCKED", "", actual, "rate limited before the permission check could be seen"
    if status in (400, 409, 415, 422):
        g = ", ".join(e["guards"]) or "none found by the scanner"
        return "BLOCKED", "", actual, f"validation answered before a permission result could be seen (empty body / unknown id). Guards in code: {g}. Needs a valid body to prove live."
    # 2xx for an outsider
    empty = body in (None, [], {}, "") or (isinstance(body, dict) and all(v in (None, [], {}, 0, "", False) for v in body.values())) or size < 5
    if e["verb"] == "GET":
        victim = any(re.search(r"(^|[/=])" + v + r"($|[/&?])", url) for v in ("31767", "484", "2220"))
        if not victim:
            return "PASS", "", actual, "no tenant id in this call: answers with the caller's own or platform-wide reference data (see the security report for the lists reviewed by hand)"
        if empty:
            return "PASS", "", actual, "answered 200 with no data for another tenant's id"
        return "FAIL", "High", actual, f"another tenant's id returned data to this role (expected {exp}): {str(body)[:200]}"
    return "FAIL", "Critical", actual, f"write accepted from a caller outside the tenant (expected {exp}): {str(body)[:200]}"


def one(job):
    e, role, key, ids, kind = job
    url = fill(e, ids)
    body = {} if e["verb"] in ("POST", "PUT", "PATCH") else None
    try:
        status, resp, _ = call(e["verb"], url, tok=tok(key), body=body, timeout=45)
    except Exception as ex:
        status, resp = 0, str(ex)
    if kind == "own":  # super admin own-tenant GET: only looking for server errors
        st, sev, actual, notes = ("FAIL", "Medium", f"HTTP {status}", "server error on a Super Admin read: " + str(resp)[:200]) if status >= 500 or status == 0 else ("PASS", "", f"HTTP {status}", "answers for Super Admin")
        if status in (401, 403):
            role_only = re.search(r"/ag[-/]|/mobile/|/me|/my-|planning|events", e["path"])
            st, sev, notes = ("PASS", "", "refused for Super Admin: endpoint serves one role (AG / member / planner) and the token is not in that role") if role_only else ("FAIL", "Low", "Super Admin was refused on a read; check whether that is intended: " + str(resp)[:150])
    else:
        st, sev, actual, notes = judge(e, role, status, resp, url)
    with lock:
        LOG.write(json.dumps({"endpoint": e["id"], "role": role, "kind": kind, "url": url, "status": status, "result": st, "body": str(resp)[:300]}) + "\n")
    R.add(case_id=f"AUTHZ-{e['n']:04d}-{role}", module=e["controller"], feature=e["summary"][:120], route=e["id"], role=role, category="authz",
          steps=f"{e['verb']} {url} as {role}" + (" (own tenant ids)" if kind == "own" else " (victim: QA_TEST_ district 484 / club 31767 / member 2220; unknown ids 999999999; body {})"),
          test_data="{}" if body is not None else "", expected=("no server error" if kind == "own" else e["expected"]["anon" if role == "anon" else role] + (" (other tenant: refuse)" if role != "anon" else "")),
          actual=actual, status=st, severity=sev, api_calls=f"{e['verb']} {url.split('?')[0]} {status}", screenshot="qa/evidence/authz/sweep-%s.jsonl" % VERBS, notes=notes)


def main():
    jobs, skipped = [], 0
    for n, e in enumerate(inv["endpoints"], 1):
        e["n"] = n
        if "match" in opts and not re.search(opts["match"], e["path"]):
            continue
        write = e["verb"] != "GET"
        if (VERBS == "GET" and write) or (VERBS == "WRITE" and not write):
            continue
        trig = write and not e["idParams"] and TRIGGER.search(e["path"])
        for role, key in CALLERS:
            if trig and role not in ("anon", "member") and e["auth"] != "anonymous":
                R.add(case_id=f"AUTHZ-{n:04d}-{role}", module=e["controller"], feature=e["summary"][:120], route=e["id"], role=role, category="authz",
                      steps="not sent live", expected=e["expected"][role], actual="not sent", status="BLOCKED",
                      notes=f"parameterless job trigger: sending it as an admin could start a real job (sync / send / import) on live data. Judged from code instead. Guards in code: {', '.join(e['guards']) or 'none found by the scanner (see security report)'}")
                skipped += 1
                continue
            if write and e["auth"] == "anonymous" and role != "anon":
                continue  # public write (login, forms, webhooks): one anonymous probe is enough
            if e["kind"] == "webhook" and role != "anon":
                continue
            jobs.append((e, role, key, VICTIM, "victim"))
        if not write:
            jobs.append((e, "super_admin", "super_admin", OWN, "own"))
        else:
            R.add(case_id=f"AUTHZ-{n:04d}-super_admin", module=e["controller"], feature=e["summary"][:120], route=e["id"], role="super_admin", category="authz",
                  steps="not sent in the sweep", expected="ALLOW", actual="not sent", status="BLOCKED",
                  notes="a Super Admin write would change live data; Super Admin writes are exercised in the functional cases on QA_TEST_ records (see rows for this module)")
    for k in {key for _, key in CALLERS if key} | {"super_admin"}:
        tok(k)
    print(len(jobs), "calls;", skipped, "trigger rows blocked", flush=True)
    t = time.time()
    with ThreadPoolExecutor(max_workers=int(opts.get("threads", 4))) as ex:
        list(ex.map(one, jobs))
    print(f"done in {time.time()-t:.0f}s")


if __name__ == "__main__":
    main()
