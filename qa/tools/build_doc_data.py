"""Bundle everything under qa/ into the JSON files the /document page reads.

usage: python -I qa/tools/build_doc_data.py
Output: row/api/App_Data/qa-docs/*.json (+ evidence/ with the screenshots of FAIL rows only).
The API serves these to Super Admins only (QaDocsController). They are NOT put in the admin bundle: anything under
row/admin/src is shipped to every browser, and this data includes the security report.
"""
import csv, json, re, shutil, time
from collections import Counter, defaultdict
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
Q = ROOT / "qa"
OUT = ROOT / "row" / "api" / "App_Data" / "qa-docs"
OUT.mkdir(parents=True, exist_ok=True)
csv.field_size_limit(10 ** 8)


def read(p, default=None):
    p = Q / p
    if not p.exists():
        return default
    return json.loads(p.read_text(encoding="utf-8")) if p.suffix == ".json" else p.read_text(encoding="utf-8")


def write(name, data):
    (OUT / name).write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"{name:28} {(OUT / name).stat().st_size / 1024:8.0f} KB")


inv = read("inventory.json")
rows = list(csv.DictReader(open(Q / "results.csv", encoding="utf-8"))) if (Q / "results.csv").exists() else []
catalog = read("feature-catalog.json", {"features": [], "gaps": [], "differentiators": []})
flows_index = read("flows/index.json", {})
SEV = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3, "": 4}

# ---- per-module test status (joined to the catalog by module key) --------------------------------
by_mod = defaultdict(Counter)
page_mod = {p["route"]: p["module"] for p in inv["pages"]}
ctrl_mod = {}
for p in inv["pages"]:
    for c in p["apiCalls"]:
        if c["endpoint"]:
            ctrl_mod.setdefault(c["endpoint"], p["module"])
for r in rows:
    m = page_mod.get(r["route"]) or ctrl_mod.get(r["route"]) or r["module"]
    r["_mod"] = m
    by_mod[m][r["status"]] += 1

# ---- overview -------------------------------------------------------------------------------------
write("overview.json", {
    "generatedAt": time.strftime("%Y-%m-%d %H:%M"), "target": "https://test.rosteronwheels.com", "counts": inv["counts"],
    "roles": ["Super Admin", "District Admin", "AG (Assistant Governor)", "Club Admin", "Member", "Anonymous"],
    "hierarchy": ["Zone", "District", "AG group", "Club", "Member"],
    "stack": {"Admin": "Next.js 16 + React 19 + TypeScript + Tailwind", "API": "ASP.NET Core (.NET) + Dapper + MySQL", "Workers": ".NET worker programs", "App": "Flutter",
              "Public sites": "Club and district websites (React)", "Email": "Brevo", "Push": "Firebase", "Payments": "Stripe Checkout + Connect"},
    "accounts": read("accounts.md", ""), "systemFlow": read("flows/system-flow.md", ""),
    "totals": dict(Counter(r["status"] for r in rows)), "bySeverity": dict(Counter(r["severity"] for r in rows if r["status"] == "FAIL")),
})

# ---- modules & features --------------------------------------------------------------------------
feat_of = {m: f["id"] for f in catalog["features"] for m in f["modules"]}
mods = []
for m in inv["modules"]:
    pages = [p for p in inv["pages"] if p["module"] == m["name"]]
    mods.append({**m, "feature": feat_of.get(m["name"]), "flow": flows_index.get("modules", {}).get(m["name"]), "tests": dict(by_mod.get(m["name"], {})),
                 "pages": [{"route": p["route"], "area": p["area"], "file": p["file"], "forms": p["forms"], "tables": p["tables"], "exports": p["exports"], "uploads": p["uploads"],
                            "actions": [{"k": a["kind"], "l": a["label"]} for a in p["actions"]],
                            "fields": [{"n": f["name"], "t": f["type"], "r": f["required"], "max": f["maxLength"], "accept": f["accept"]} for f in p["fields"]],
                            "api": [{"v": c["verb"], "p": c["path"], "e": c["endpoint"]} for c in p["apiCalls"]]} for p in pages]})
write("modules.json", {"modules": mods, "nav": inv["nav"], "jobs": inv["jobs"], "webhooks": inv["webhooks"], "tables": inv["tables"], "configFlags": inv["configFlags"]})

# ---- API reference + permission matrix ------------------------------------------------------------
actual = defaultdict(dict)
for r in rows:
    if r["category"] == "authz":
        actual[r["route"]][r["role"]] = {"s": r["status"], "a": r["actual"], "n": r["notes"][:160]}
write("api.json", {"endpoints": [{"id": e["id"], "c": e["controller"], "s": e["summary"], "auth": e["auth"], "g": e["guards"], "rl": e["rateLimit"], "kind": e["kind"],
                                  "src": f"{e['file'].split('/')[-1]}:{e['line']}", "params": [f"{p['name']} ({p['in']}, {p['type']})" for p in e.get("params", [])],
                                  "body": [f"{f['name']}: {f['type']}" + (f" [{'; '.join(f['rules'])}]" if f["rules"] else "") for f in e.get("requestFields", [])],
                                  "admin": e["calledByAdmin"]} for e in inv["endpoints"]]})
write("matrix.json", {"roles": ["anon", "member", "club_admin", "ag", "district_admin", "super_admin"],
                      "rows": [{"id": e["id"], "c": e["controller"], "exp": {k: e["expected"][k] for k in ("anon", "member", "club_admin", "ag", "district_admin", "super_admin")},
                                "basis": e["expected"]["basis"][:140], "act": actual.get(e["id"], {}),
                                "mismatch": any(v["s"] == "FAIL" for v in actual.get(e["id"], {}).values())} for e in inv["endpoints"]]})

# ---- flows + catalog ------------------------------------------------------------------------------
write("flows.json", {"index": flows_index, "files": {f.name: f.read_text(encoding="utf-8") for f in sorted((Q / "flows").glob("*.md"))}})
for f in catalog["features"]:
    c = Counter()
    for m in f["modules"]:
        c.update(by_mod.get(m, {}))
    f["tests"] = dict(c)
write("competitor.json", read("competitor-features.json", {"features": []}))
catalog["hidden"] = read("hidden-modules.md", "")
write("catalog.json", catalog)

# ---- results (one file per role) + bugs -----------------------------------------------------------
keep = ["case_id", "module", "feature", "route", "role", "category", "status", "severity", "screenshot"]
roles = sorted({r["role"] for r in rows})
for role in roles:
    out = []
    for r in rows:
        if r["role"] != role:
            continue
        d = {k: r[k] for k in keep}
        if r["status"] == "PASS":
            d["actual"] = r["actual"][:120]
        else:
            d.update({k: r[k] for k in ("steps", "test_data", "expected", "actual", "api_calls", "notes")})
        out.append(d)
    write(f"results-{role}.json", out)
summary = {"roles": roles, "total": len(rows), "byStatus": dict(Counter(r["status"] for r in rows)),
           "byRole": {ro: dict(Counter(r["status"] for r in rows if r["role"] == ro)) for ro in roles},
           "byCategory": {c: dict(Counter(r["status"] for r in rows if r["category"] == c)) for c in sorted({r["category"] for r in rows})},
           "byModule": {m: dict(c) for m, c in sorted(by_mod.items())}}
write("results-summary.json", summary)
fails = sorted([r for r in rows if r["status"] == "FAIL"], key=lambda r: (SEV.get(r["severity"], 4), r["module"], r["case_id"]))
write("bugs.json", {"bugs": [{k: r[k] for k in ("case_id", "module", "feature", "route", "role", "category", "severity", "steps", "test_data", "expected", "actual", "api_calls", "screenshot", "notes")} for r in fails],
                    "blocked": [{k: r[k] for k in ("case_id", "module", "feature", "route", "role", "category", "notes")} for r in rows if r["status"] == "BLOCKED"][:5000],
                    "markdown": read("bugs.md", "")})
ev = OUT / "evidence"
if ev.exists():
    shutil.rmtree(ev)
n = 0
for r in fails:
    s = ROOT / r["screenshot"]
    if r["screenshot"] and s.is_file() and s.suffix.lower() in (".png", ".jpg", ".json") and s.stat().st_size < 3_000_000:
        d = ev / Path(r["screenshot"]).relative_to("qa/evidence")
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(s, d)
        n += 1
print("evidence files copied for FAIL rows:", n)

# ---- security, scale, coverage --------------------------------------------------------------------
write("security.json", {"report": read("security-report.md", ""), "static": read("security-static.md", ""), "findings": (read("security-static.json", {}) or {}).get("findings", [])})
write("scaling.json", {"plan": read("scaling-plan.md", ""), "load": read("load-test-results.md", ""), "review": read("scale-review.md", ""), "steps": read("load-test-results.json", [])})
write("design.json", {"hld": read("design/hld.md", ""), "lldCommon": read("design/lld-common.md", ""), "index": read("design/index.json", {})})
write("lld.json", read("design/lld-modules.json", {}))
write("bugs-grouped.json", read("bugs.json", []))
write("coverage.json", read("reconcile.json", {"categories": [], "ok": False, "note": "reconcile has not run yet"}))
