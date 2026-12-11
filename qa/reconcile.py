"""Coverage gate. Exits non-zero while anything in the inventory has no test row, or a row is incomplete.

usage: python -I qa/reconcile.py [--list N]     (prints N missing items per category, default 15)
Writes qa/reconcile.json (read by the /document page).

A row counts for an item whatever its status (PASS / FAIL / BLOCKED): the gate checks that nothing was silently
skipped. How much was really exercised vs BLOCKED is printed next to each category, so BLOCKED cannot hide.
"""
import csv, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
Q = Path(__file__).resolve().parent
csv.field_size_limit(10 ** 8)
inv = json.loads((Q / "inventory.json").read_text(encoding="utf-8"))
COLS = ["case_id", "module", "feature", "route", "role", "category", "steps", "test_data", "expected", "actual", "status", "severity", "api_calls", "screenshot", "notes"]
ROLES = ["anon", "member", "club_admin", "ag", "district_admin", "super_admin"]
WEB_ROLES = ["anon", "club_admin", "ag", "district_admin", "super_admin"]  # members cannot sign in to the web admin (401, case AUTH-MEMBER-WEB)
N = int(sys.argv[sys.argv.index("--list") + 1]) if "--list" in sys.argv else 15

raw = list(csv.DictReader(open(Q / "results.csv", encoding="utf-8")))
rows = [r for r in raw if r.get("status") in ("PASS", "FAIL", "BLOCKED") and r.get("role") in ROLES]
malformed = len(raw) - len(rows)
by_route = defaultdict(list)
for r in rows:
    by_route[r["route"]].append(r)
norm = lambda s: re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()
report, failed = [], False


def cat(name, items, has, describe=str):
    """items: list of keys; has(key) -> list of covering rows."""
    global failed
    missing, st = [], Counter()
    for k in items:
        cov = has(k)
        if not cov:
            missing.append(describe(k))
        else:
            # best status wins for the 'really exercised' count: PASS/FAIL = exercised, BLOCKED = not
            st["exercised" if any(c["status"] in ("PASS", "FAIL") for c in cov) else "blocked"] += 1
    report.append({"category": name, "inventory": len(items), "tested": len(items) - len(missing), "exercised": st["exercised"], "blocked": st["blocked"], "missing": len(missing), "missingList": missing[:200]})
    print(f"{name:44} inventory {len(items):6}  tested {len(items) - len(missing):6}  (exercised {st['exercised']:6}, blocked {st['blocked']:6})  missing {len(missing):6}")
    for m in missing[:N]:
        print("      missing:", m)
    failed |= bool(missing)


# 1. routes x web roles
route_role = {(r["route"], r["role"]): r for r in rows if r["case_id"].startswith("CRAWL-") and r["case_id"].endswith("-A")}
cat("routes x roles (open by URL)", [(p["route"], ro) for p in inv["pages"] for ro in WEB_ROLES], lambda k: [route_role[k]] if k in route_role else [], lambda k: f"{k[0]} as {k[1]}")

# 2. side menu items per role
def nav_cov(k):
    role, to = k
    role = {"club_admin": "club_admin", "district_admin": "district_admin", "ag": "ag", "super_admin": "super_admin"}[role]
    return [r for r in by_route.get(to, []) if r["role"] == role]
cat("side menu items", [(role, i["to"]) for role, items in inv["nav"].items() for i in items], nav_cov, lambda k: f"{k[1]} ({k[0]})")

# 3. actions (buttons, links, tabs, toggles, menu items) and 4. form fields
feat_by_route = {rt: [(norm(r["feature"]), r) for r in rs if not r["case_id"].startswith("CRAWL-")] for rt, rs in by_route.items()}
def action_cov(k):
    route, label = k
    n = norm(label)
    return [r for f, r in feat_by_route.get(route, []) if n and (n in f)]
acts = sorted({(p["route"], a["label"]) for p in inv["pages"] for a in p["actions"]})
cat("actions (buttons, links, tabs, toggles)", acts, action_cov, lambda k: f"{k[0]} :: {k[1]}")
flds = sorted({(p["route"], f["name"]) for p in inv["pages"] for f in p["fields"]})
cat("form fields", flds, lambda k: [r for f, r in feat_by_route.get(k[0], []) if norm("field " + k[1]) in f], lambda k: f"{k[0]} :: {k[1]}")
cat("forms (pages with a form)", [p["route"] for p in inv["pages"] if p["forms"]], lambda k: [r for r in by_route.get(k, []) if r["category"] in ("validation", "happy path", "CRUD")])
cat("tables (pages with a table)", [p["route"] for p in inv["pages"] if p["tables"]], lambda k: [r for r in by_route.get(k, []) if r["category"] == "tables"])

# 5. endpoints x every role (authorization)
authz = defaultdict(dict)
for r in rows:
    if r["category"] in ("authz", "security"):
        authz[r["route"]][r["role"]] = r
cat("API endpoints x roles (authorization)", [(e["id"], ro) for e in inv["endpoints"] for ro in ROLES], lambda k: [authz[k[0]][k[1]]] if k[1] in authz.get(k[0], {}) else [], lambda k: f"{k[0]} as {k[1]}")
cat("API endpoints (any test)", [e["id"] for e in inv["endpoints"]], lambda k: by_route.get(k, []))

# 6. jobs and webhooks
cat("background jobs and workers", [j["name"] for j in inv["jobs"]], lambda k: by_route.get("job:" + k, []))
cat("webhooks", inv["webhooks"], lambda k: [r for r in by_route.get(k, []) if r["category"] in ("security", "payments", "authz")])

# 7. feature catalog
catalog = json.loads((Q / "feature-catalog.json").read_text(encoding="utf-8")) if (Q / "feature-catalog.json").exists() else {"features": []}
fmod = {m: f for f in catalog["features"] for m in f.get("modules", [])}
need = ("whatItDoes", "benefit", "origin", "originEvidence")
cat("feature catalog (module -> entry with all fields)", [m["name"] for m in inv["modules"]], lambda k: [{"status": "PASS"}] if k in fmod and all(fmod[k].get(x) for x in need) else [])
flows = json.loads((Q / "flows/index.json").read_text(encoding="utf-8")).get("modules", {}) if (Q / "flows/index.json").exists() else {}
cat("flow documentation (module -> flow)", [m["name"] for m in inv["modules"]], lambda k: [{"status": "PASS"}] if k in flows else [])
cat("API reference (endpoint -> description)", [e["id"] for e in inv["endpoints"]], lambda k: [{"status": "PASS"}] if next((e for e in inv["endpoints"] if e["id"] == k), {}).get("summarySource") in ("doc comment", "read from the code") else [])

# 8. row quality
bad_fail = [r["case_id"] for r in rows if r["status"] == "FAIL" and not (r["severity"] in ("Critical", "High", "Medium", "Low") and r["steps"].strip() and (r["screenshot"].strip() or r["api_calls"].strip()))]
bad_block = [r["case_id"] for r in rows if r["status"] == "BLOCKED" and not r["notes"].strip()]
no_evid = [r["case_id"] for r in rows if r["status"] == "PASS" and not (r["screenshot"].strip() or r["api_calls"].strip())]
dup = [c for c, n in Counter(r["case_id"] for r in rows).items() if n > 1]
for name, lst in (("FAIL rows without severity + steps + evidence", bad_fail), ("BLOCKED rows without a reason", bad_block), ("PASS rows without any evidence", no_evid), ("duplicate case ids", dup)):
    print(f"{name:44} {len(lst):6}", lst[:5] if lst else "")
    failed |= bool(lst)
print(f"{'malformed rows in results.csv':44} {malformed:6}")
failed |= bool(malformed)

tot = Counter(r["status"] for r in rows)
print(f"\nTOTAL rows {len(rows)}: PASS {tot['PASS']}  FAIL {tot['FAIL']}  BLOCKED {tot['BLOCKED']}")
print("GATE:", "FAILED (items above are missing)" if failed else "PASSED (nothing missing)")
(Q / "reconcile.json").write_text(json.dumps({"ok": not failed, "categories": [{k: v for k, v in c.items()} for c in report], "totals": dict(tot),
                                              "quality": {"failWithoutEvidence": len(bad_fail), "blockedWithoutReason": len(bad_block), "passWithoutEvidence": len(no_evid), "duplicateIds": len(dup), "malformed": malformed}}, indent=1), encoding="utf-8")
sys.exit(1 if failed else 0)
