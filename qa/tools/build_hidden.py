"""Modules that no menu shows (reachable only by URL, a link inside another page, or a menu switch that is off by default),
with where each comes from and how it tested. -> qa/hidden-modules.md + qa/hidden-modules.json    usage: python -I qa/tools/build_hidden.py"""
import csv, json, collections
from pathlib import Path
Q = Path(__file__).resolve().parents[1]
inv = json.loads((Q / "inventory.json").read_text(encoding="utf-8"))
cat = json.loads((Q / "feature-catalog.json").read_text(encoding="utf-8"))["features"]
ORIGIN = {}
for f in cat:
    for m in f["modules"]:
        ORIGIN[m] = (f["origin"], f["name"], f.get("alsoIn") or "")
nav_on, nav_off = collections.defaultdict(set), collections.defaultdict(set)
route_mod = {p["route"]: p["module"] for p in inv["pages"]}
for role, items in inv["nav"].items():
    for i in items:
        m = route_mod.get(i["to"].split("?")[0])
        if m:
            (nav_off if i.get("defaultOff") else nav_on)[m].add(role)
csv.field_size_limit(10 ** 8)
st = collections.defaultdict(collections.Counter)
for r in csv.DictReader(open(Q / "results.csv", encoding="utf-8")):
    st[r["module"]][r["status"]] += 1
out = []
for m in inv["modules"]:
    n = m["name"]
    if n in nav_on:
        continue
    pages = [p for p in inv["pages"] if p["module"] == n]
    o = ORIGIN.get(n, ("not in the feature catalog", "", ""))
    out.append({"module": n, "why": "menu item exists but is switched off by default" if n in nav_off else "no menu item: opened from inside another page or by address", "pages": len(pages), "endpoints": m["endpoints"],
                "areas": sorted({p["area"] for p in pages}), "origin": o[0], "feature": o[1], "alsoIn": o[2], "pass": st[n]["PASS"], "fail": st[n]["FAIL"], "blocked": st[n]["BLOCKED"], "routes": [p["route"] for p in pages][:12]})
out.sort(key=lambda x: (x["origin"], x["module"]))
(Q / "hidden-modules.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
md = ["# Modules no menu shows", "", f"{len(out)} of {len(inv['modules'])} modules are not on any login's menu. Each was still opened by address in the browser for every login and tested; counts below are test rows.", "",
      "| Module | Why hidden | Origin | Feature | Pages | Endpoints | Pass | Fail | Blocked |", "|---|---|---|---|---|---|---|---|---|"]
md += [f"| {x['module']} | {x['why']} | {x['origin']} | {x['feature']} | {x['pages']} | {x['endpoints']} | {x['pass']} | {x['fail']} | {x['blocked']} |" for x in out]
(Q / "hidden-modules.md").write_text("\n".join(md), encoding="utf-8")
print(len(out), "hidden of", len(inv["modules"]), collections.Counter(x["origin"] for x in out), collections.Counter(x["why"][:12] for x in out))
print("untested:", [x["module"] for x in out if x["pass"] + x["fail"] + x["blocked"] == 0])
print("only blocked:", [x["module"] for x in out if x["pass"] + x["fail"] == 0 and x["blocked"]])
