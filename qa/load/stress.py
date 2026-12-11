"""Per-module stress run: python qa/load/stress.py <vus> [only=<text>] [limit=n]
For every set in modules.json: <vus> users load that module at the same moment. Results appended to qa/evidence/load/stress-<vus>.jsonl (resumes).
Safety: after each module the API health check must answer within 60 s, else the run waits up to 5 minutes and then stops."""
import json, subprocess, sys, time, urllib.request, ssl
from pathlib import Path
Q = Path(__file__).resolve().parents[1]
vus = sys.argv[1]; opts = dict(a.split("=", 1) for a in sys.argv[2:])
sets = json.loads((Q / "load" / "modules.json").read_text(encoding="utf-8"))
outf = Q / "evidence" / "load" / f"stress-{vus}.jsonl"; outf.parent.mkdir(parents=True, exist_ok=True)
done = {(json.loads(l)["module"], json.loads(l)["role"]) for l in open(outf, encoding="utf-8")} if outf.exists() else set()
ctx = ssl.create_default_context()
def healthy():
    try:
        t = time.time(); urllib.request.urlopen("https://test.rosteronwheels.com/api/health", timeout=60, context=ctx); return time.time() - t
    except Exception:
        return None
n = 0
for i, s in enumerate(sets):
    if (s["module"], s["role"]) in done or ("only" in opts and opts["only"] not in s["module"]):
        continue
    if "limit" in opts and n >= int(opts["limit"]):
        break
    n += 1
    r = subprocess.run([r"C:\Program Files\k6\k6.exe", "run", "--quiet", "-e", f"IDX={i}", "-e", f"VUS={vus}", "-e", "TOKENS=../tmp/load-tokens.json", str(Q / "load" / "module.k6.js")],
                       capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=str(Q / "load"))
    line = next((l for l in r.stdout.splitlines() if l.startswith("{")), None)
    res = json.loads(line) if line else {"module": s["module"], "role": s["role"], "vus": int(vus), "runnerError": (r.stderr or r.stdout)[-300:]}
    h = healthy(); res["healthAfterS"] = round(h, 2) if h else None; res["at"] = time.strftime("%H:%M:%S")
    with open(outf, "a", encoding="utf-8") as f:
        f.write(json.dumps(res) + "\n")
    print(f"{res.get('module','')[:38]:38} {res.get('role',''):14} err {res.get('errorRate')} p95 {res.get('read',{}).get('p95')} ms rps {res.get('rps')} done {res.get('finished')}/{res.get('expected')} health {res['healthAfterS']}", flush=True)
    waited = 0
    while h is None and waited < 300:
        time.sleep(20); waited += 20; h = healthy()
    if h is None:
        print("STOP: site did not answer for 5 minutes after", s["module"], flush=True); sys.exit(2)
    time.sleep(6 if h < 3 else 30)
print("finished", vus, flush=True)
