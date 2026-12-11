"""Per-module low level design, generated from the code: qa/design/lld-modules.json (read by the /document page).

usage: python -I qa/tools/build_lld.py
For each of the inventory's modules: its pages (file, forms, tables), the API endpoints those pages call (auth, guards, request body),
the controller and service classes behind them (file paths), the database tables those classes read and write (found in their SQL),
the background jobs that touch the same tables, and a sequence diagram. Nothing is hand-written here: if the code changes, re-run.
"""
import json, re
from collections import defaultdict
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
Q = ROOT / "qa"
API = ROOT / "row" / "api"
inv = json.loads((Q / "inventory.json").read_text(encoding="utf-8"))
TABLES = {t["name"] for t in inv["tables"]}
TINFO = {t["name"]: t for t in inv["tables"]}
SRC = {p: p.read_text(encoding="utf-8", errors="replace") for p in API.rglob("*.cs") if "bin" not in p.parts and "obj" not in p.parts}
CLASS_FILE = {}
for p, t in SRC.items():
    for m in re.finditer(r"\b(?:class|interface)\s+(\w+)", t):
        if m.group(1) not in CLASS_FILE or p.name.startswith(m.group(1)):
            CLASS_FILE[m.group(1)] = p
READ = re.compile(r"\b(?:FROM|JOIN)\s+`?([a-z][a-z0-9_]+)`?", re.I)
WRITE = re.compile(r"\b(INSERT\s+(?:IGNORE\s+)?INTO|UPDATE|DELETE\s+FROM|REPLACE\s+INTO)\s+`?([a-z][a-z0-9_]+)`?", re.I)
rel = lambda p: str(p.relative_to(ROOT)).replace("\\", "/")


def tables_of(path):
    t = SRC.get(path, "")
    r = {x for x in READ.findall(t) if x in TABLES}
    w = {x for _, x in WRITE.findall(t) if x in TABLES}
    return r, w


def deps_of(path):
    """Service / repository classes a class file takes in its constructor or fields (one level)."""
    t = SRC.get(path, "")
    out = []
    for name in sorted(set(re.findall(r"\b(I?[A-Z]\w+(?:Service|Repository|Guard|Sender|Provider|Store|Client))\b", t))):
        impl = name[1:] if name.startswith("I") and name[1:] in CLASS_FILE else name
        f = CLASS_FILE.get(impl)
        if f and f != path and "Controllers" not in f.parts:
            out.append((impl, f))
    return out


JOBS = []
for j in inv["jobs"]:
    f = CLASS_FILE.get(j["name"])
    if f:
        r, w = tables_of(f)
        for _, df in deps_of(f):
            r2, w2 = tables_of(df); r |= r2; w |= w2
        JOBS.append((j["name"], rel(f), r | w))

EP = {e["id"]: e for e in inv["endpoints"]}
out = {}
for m in inv["modules"]:
    pages = [p for p in inv["pages"] if p["module"] == m["name"]]
    eps = []
    for p in pages:
        for c in p["apiCalls"]:
            if c["endpoint"] and c["endpoint"] in EP and c["endpoint"] not in eps:
                eps.append(c["endpoint"])
    ctrl_files = sorted({EP[e]["file"] for e in eps})
    classes, reads, writes = [], set(), set()
    for cf in ctrl_files:
        path = ROOT / cf
        r, w = tables_of(path); reads |= r; writes |= w
        classes.append({"kind": "controller", "name": path.stem, "file": cf, "endpointsInModule": sum(EP[e]["file"] == cf for e in eps), "reads": sorted(r), "writes": sorted(w)})
        for name, f in deps_of(path):
            r, w = tables_of(f); reads |= r; writes |= w
            if not any(c["file"] == rel(f) for c in classes):
                classes.append({"kind": "service", "name": name, "file": rel(f), "reads": sorted(r), "writes": sorted(w)})
    tables = [{"name": t, "access": ("read + write" if t in reads and t in writes else "write" if t in writes else "read"), "columns": TINFO[t]["columns"], "indexes": TINFO[t]["indexes"],
               "tenantKeys": TINFO[t]["tenantKeys"], "softDelete": TINFO[t]["softDelete"]} for t in sorted(reads | writes)]
    own = set(writes) - {"club_master", "member_master_profile", "email_log", "audit_log", "club_members", "district_master", "module_master", "board_of_directors", "member_roles", "rotary_year_master"}
    jobs = [{"name": n, "file": f, "sharedTables": sorted(own & ts)[:8]} for n, f, ts in JOBS if own & ts]
    # sequence diagram: admin page -> API (controller) -> service -> MySQL, using the first write endpoint and first read endpoint
    seq = []
    if eps:
        first_r = next((e for e in eps if e.startswith("GET")), None)
        first_w = next((e for e in eps if not e.startswith("GET")), None)
        seq = ["sequenceDiagram", "  actor U as User", '  participant P as "Admin page (Next.js)"', '  participant A as "API controller"', '  participant S as "Service (Dapper)"', '  participant D as "MySQL"']
        for label, e in (("open page", first_r), ("save", first_w)):
            if not e:
                continue
            ep = EP[e]
            safe = re.sub(r'["{}:<>#;]', "", e)[:70]
            seq += [f'  U->>P: "{label}"', f'  P->>A: "{safe}"', f'  A->>A: "check {ep["auth"]}' + (" + " + ", ".join(ep["guards"])[:40] if ep["guards"] else "") + '"',
                    '  A->>S: "' + re.sub(r'["{}:<>#;]', "", ep["action"]) + '"', '  S->>D: "' + ("read" if e.startswith("GET") else "write") + " " + ", ".join((sorted(writes) if not e.startswith("GET") else sorted(reads))[:3]) + '"',
                    '  D-->>S: "rows"', '  S-->>A: "result"', '  A-->>P: "JSON"', '  P-->>U: "screen updates"']
    out[m["name"]] = {
        "pages": [{"route": p["route"], "file": p["file"], "area": p["area"], "forms": p["forms"], "tables": p["tables"], "actions": len(p["actions"]), "fields": len(p["fields"]),
                   "exports": len(p["exports"]), "uploads": p["uploads"], "roleChecks": p["roleChecks"]} for p in pages],
        "endpoints": [{"id": e, "auth": EP[e]["auth"], "guards": EP[e]["guards"], "rateLimit": EP[e]["rateLimit"], "dto": EP[e]["requestDto"], "action": EP[e]["action"],
                       "src": f"{EP[e]['file']}:{EP[e]['line']}", "summary": EP[e]["summary"], "body": [f"{f['name']}: {f['type']}" for f in EP[e].get("requestFields", [])][:40]} for e in eps],
        "classes": classes, "tables": tables, "jobs": jobs, "sequence": "\n".join(seq),
        "notes": ([] if eps else ["This module's pages call no API endpoint found in the code (static or redirect-only pages)."]) +
                 ([f"{sum(1 for e in eps if not EP[e]['guards'] and EP[e]['auth'] != 'anonymous')} of {len(eps)} endpoints have no tenant guard call in the controller action (they rely on a role check or on the service)."] if eps else []),
    }
(Q / "design").mkdir(exist_ok=True)
(Q / "design" / "lld-modules.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
n = len(out)
print(n, "modules;", sum(bool(v["endpoints"]) for v in out.values()), "with endpoints;", sum(bool(v["tables"]) for v in out.values()), "with tables;",
      sum(len(v["classes"]) for v in out.values()), "class links;", round((Q / "design" / "lld-modules.json").stat().st_size / 1024), "KB")
