"""Write stress: python qa/load/write_stress.py <vus> [limit=n]
<vus> users create one record each at the same moment, per place and record type, then every record is deleted through the app's own
delete call and the database is checked for leftovers. Places: Thane City View (as Super Admin), ROW Test Club (its club admin),
district 5656 (District Admin). AG has no create screen of its own: its one write is the AG test account's own language setting."""
import json, subprocess, sys, time, urllib.request, ssl
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
Q = Path(__file__).resolve().parents[1]
vus = sys.argv[1]; opts = dict(a.split("=", 1) for a in sys.argv[2:])
BASE = "https://test.rosteronwheels.com"
tokens = json.loads((Q / "tmp" / "load-tokens.json").read_text())
PLACES = [("clubs/1", "super_admin", "Thane City View as Super Admin"), ("clubs/31753", "club_admin", "ROW Test Club as its club admin"), ("districts/1", "district_admin", "District 5656 as District Admin")]
TABLE = {"announcements": ("announcements", "pk_announcement_id"), "upcoming-events": ("upcoming_events", "pk_upcoming_event_id"), "newsletters": ("newsletters", "pk_newsletter_id")}
ctx = ssl.create_default_context()
def sql(q):
    r = subprocess.run(["bash", "qa/tools/sql.sh", q, "-N"], capture_output=True, text=True, cwd=str(Q.parent))
    return [l.split("\t") for l in r.stdout.splitlines() if l.strip() and not l.startswith(("+", "|"))] or [[c.strip() for c in l.strip("|").split("|")] for l in r.stdout.splitlines() if l.startswith("|")][1:]
def delete(scope, kind, token, i):
    req = urllib.request.Request(f"{BASE}/api/{scope}/{kind}/{i}", method="DELETE", headers={"Authorization": "Bearer " + tokens[token]})
    for _ in range(3):
        try:
            return urllib.request.urlopen(req, timeout=60, context=ctx).status
        except Exception as e:
            err = str(e); time.sleep(2)
    return err
outf = Q / "evidence" / "load" / f"write-{vus}.jsonl"; outf.parent.mkdir(parents=True, exist_ok=True)
jobs = [(s, t, label, k) for s, t, label in PLACES for k in TABLE] + [("me", "ag", "AG test account: own language setting", "language")]
for n, (scope, token, label, kind) in enumerate(jobs):
    if "limit" in opts and n >= int(opts["limit"]):
        break
    stamp = time.strftime("%d%H%M%S")
    r = subprocess.run([r"C:\Program Files\k6\k6.exe", "run", "--quiet", "-e", f"VUS={vus}", "-e", f"SCOPE={scope}", "-e", f"KIND={kind}", "-e", f"TOKEN={token}", "-e", f"STAMP={stamp}", "-e", "TOKENS=../tmp/load-tokens.json",
                        str(Q / "load" / "write.k6.js")], capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=str(Q / "load"))
    line = next((l for l in r.stdout.splitlines() if l.startswith("{")), None)
    res = json.loads(line) if line else {"scope": scope, "kind": kind, "runnerError": (r.stderr or r.stdout)[-300:]}
    res["place"] = label; res["at"] = time.strftime("%H:%M:%S")
    if kind in TABLE:
        tb, pk = TABLE[kind]
        ids = [x[0] for x in sql(f"select {pk} from {tb} where Title like 'QA_TEST_ stress {stamp} %' and isdeleted=0")]
        res["rowsInDatabase"] = len(ids)
        t = time.time()
        with ThreadPoolExecutor(8) as ex:
            st = list(ex.map(lambda i: delete(scope, kind, token, i), ids))
        res["deleted"] = sum(s == 200 for s in st); res["deleteSeconds"] = round(time.time() - t, 1)
        res["leftAfterCleanup"] = int(sql(f"select count(*) from {tb} where Title like 'QA_TEST_ stress %' and isdeleted=0")[0][0])
    with open(outf, "a", encoding="utf-8") as f:
        f.write(json.dumps(res) + "\n")
    print(json.dumps(res)[:420], flush=True)
    time.sleep(10)
print("finished writes", vus, flush=True)
