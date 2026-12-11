"""Build qa/load/modules.json: for every module, the API reads its pages fire (from the browser crawl logs), per login.
usage: python -I qa/tools/build_stress.py"""
import json, re, collections
from pathlib import Path
Q = Path(__file__).resolve().parents[1]
inv = json.loads((Q / "inventory.json").read_text(encoding="utf-8"))
MOD = {p["route"]: p["module"] for p in inv["pages"]}
SKIP = re.compile(r"export|excel|pdf|download|print|NaN|undefined|/api/events/events/manage", re.I)
TOKEN = {"club_tcv": "super_admin"}
per = collections.defaultdict(lambda: collections.defaultdict(list))   # (role, module) -> page -> urls
seen_pages = collections.Counter(); url_pages = collections.defaultdict(set)
logs = {}
for role in ("club_admin", "club_tcv", "district_admin", "super_admin", "ag"):
    f = Q / "evidence" / "network" / f"crawl-{role}.jsonl"
    if not f.exists():
        continue
    logs[role] = [json.loads(l) for l in open(f, encoding="utf-8")]
    for r in logs[role]:
        if r["method"] == "GET" and r["status"] == 200 and "/api/" in r["url"] and not SKIP.search(r["url"]):
            url_pages[(role, r["url"])].add(r["route"])
    for rt in {r["route"] for r in logs[role]}:
        seen_pages[role] += 1
out, shell = [], {}
for role, rows in logs.items():
    # calls fired on more than 40% of a login's pages are the page frame (menu, profile, translations): tested once as "app shell"
    common = {u for (ro, u), ps in url_pages.items() if ro == role and len(ps) > 0.4 * seen_pages[role]}
    shell[role] = sorted(common)
    for r in rows:
        u = r["url"]
        if r["method"] == "GET" and r["status"] == 200 and "/api/" in u and not SKIP.search(u) and u not in common and r["route"] in MOD:
            lst = per[(role, MOD[r["route"]])][r["route"]]
            if u not in lst:
                lst.append(u)
    out.append({"module": "app shell (menu, profile, translations)", "role": role, "token": TOKEN.get(role, role), "pages": 1, "gets": shell[role][:20]})
for (role, mod), pages in sorted(per.items(), key=lambda x: (x[0][1], x[0][0])):
    gets = []
    for urls in pages.values():
        for u in urls:
            if u not in gets:
                gets.append(u)
    out.append({"module": mod, "role": role, "token": TOKEN.get(role, role), "pages": len(pages), "gets": gets[:20], "getsTotal": len(gets)})
# member app: endpoints the member token read with 200 in the access sweep
mem = []
for l in open(Q / "evidence" / "authz" / "sweep-GET.jsonl", encoding="utf-8"):
    r = json.loads(l)
    if r["role"] == "member" and r["status"] == 200 and "/api/mobile/" in r["url"] and not SKIP.search(r["url"]):
        mem.append(r["url"])
groups = collections.defaultdict(list)
for u in mem:
    groups[(u.split("/api/mobile/")[1].split("/")[0].split("?")[0])].append(u)
for g, us in sorted(groups.items()):
    out.append({"module": "app: " + g, "role": "member", "token": "member", "pages": 1, "gets": us[:20], "getsTotal": len(us)})
out = [o for o in out if o["gets"]]
# one set per module: the login whose pages fire the most reads for it (shell and app sets are kept per login)
PREF = ["club_tcv", "district_admin", "super_admin", "club_admin", "ag", "member"]
best = {}
for o in out:
    k = o["module"] if not o["module"].startswith("app") else (o["module"], o["role"])
    if k not in best or (len(o["gets"]), -PREF.index(o["role"])) > (len(best[k]["gets"]), -PREF.index(best[k]["role"])):
        o["alsoSeenAs"] = sorted({x["role"] for x in out if x["module"] == o["module"]})
        best[k] = o
out = list(best.values())
(Q / "load" / "modules.json").write_text(json.dumps(out, indent=0), encoding="utf-8")
mods = {o["module"] for o in out}
allm = {m["name"] for m in inv["modules"]}
print(len(out), "module x login sets;", len(mods), "modules;", sum(len(o["gets"]) for o in out), "calls;", "modules with no API read (static pages):", len(allm - mods))
print(collections.Counter(o["role"] for o in out))
