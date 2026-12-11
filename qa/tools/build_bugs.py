"""qa/results.csv -> qa/bugs.md + qa/bugs.json: one entry per distinct bug (many rows can show the same bug).

usage: python -I qa/tools/build_bugs.py
Hand-written cases (SEC-, CRUD-, SA-, API-, OBS-, UI-COPY-) are one bug each, except the same case run on two clubs.
Machine rows (CRAWL-, UI-, AUTHZ-) are grouped by what failed: the failing API path, the overflow, the error text.
"""
import csv, json, re
from collections import defaultdict
from pathlib import Path
Q = Path(__file__).resolve().parents[1]
csv.field_size_limit(10 ** 8)
rows = [r for r in csv.DictReader(open(Q / "results.csv", encoding="utf-8")) if r["status"] == "FAIL"]
SEV = ["Critical", "High", "Medium", "Low"]


def key(r):
    c, a = r["case_id"], r["actual"]
    if c.startswith("CRUD-"):
        return "CRUD-" + c.split("-", 2)[2], None            # same case on ROW Test Club and Thane City View
    if c.startswith("AUTHZ-"):
        base = "/".join(re.sub(r"^[A-Z]+ ", "", r["route"]).split("/")[:5 if "/mobile/" in r["route"] else 3])
        return "AUTHZ " + base, f"{base}: {'another tenant can use it' if r['severity'] in ('Critical', 'High') else 'access rule gap'}"
    if c.startswith(("CRAWL-", "UI-")) and not c.startswith("UI-COPY"):
        if r["category"] == "responsive":
            return "RESP " + r["route"], "Page is wider than a 390px phone screen"
        if r["category"] == "performance":
            return "PERF " + r["route"], "Page takes more than 8 s to load"
        m = re.search(r"(/api/[^\s,;]+) (\d{3})", a)
        if m:
            path = re.sub(r"/\d+", "/{id}", m.group(1))
            return f"API {path} {m.group(2)}", f"{path} answers {m.group(2)} when the page loads"
        if "SAVED WITH EMPTY FORM" in a:
            return "EMPTY " + r["route"] + r["feature"], "Empty form is saved"
        m = re.search(r"console errors: (.{0,80})", a)
        if m:
            return "CONSOLE " + re.sub(r"\d+", "N", m.group(1))[:60], "Console error: " + m.group(1)[:80]
        return r["category"] + " " + r["route"] + " " + re.sub(r"\d+", "N", a)[:50], None
    return c, None


groups = defaultdict(list)
titles = {}
for r in rows:
    k, t = key(r)
    groups[k].append(r)
    if t:
        titles[k] = t
bugs = []
for k, rs in groups.items():
    rs.sort(key=lambda r: SEV.index(r["severity"]))
    r = rs[0]
    bugs.append({"severity": r["severity"], "title": titles.get(k) or r["feature"], "module": r["module"], "category": r["category"], "route": r["route"], "roles": sorted({x["role"] for x in rs}),
                 "steps": r["steps"], "test_data": r["test_data"], "expected": r["expected"], "actual": r["actual"], "api_calls": r["api_calls"], "evidence": r["screenshot"], "notes": r["notes"],
                 "cases": [x["case_id"] for x in rs][:40], "caseCount": len(rs), "pages": sorted({x["route"] for x in rs})[:25], "pageCount": len({x["route"] for x in rs})})
bugs.sort(key=lambda b: (SEV.index(b["severity"]), -b["caseCount"], b["module"]))
for i, b in enumerate(bugs, 1):
    b["id"] = f"BUG-{i:03d}"
# qa/fix/status.json (python -I qa/fix/build_status.py) is keyed by these ids: rebuild it whenever results.csv changes the bug list
STATUS = json.loads((Q / "fix" / "status.json").read_text(encoding="utf-8")) if (Q / "fix" / "status.json").exists() else {}
STATES = ["fixed", "not a bug", "owner decision", "server or data", "not fixed"]
for b in bugs:
    st = STATUS.get(b["id"], {})
    b["fixState"], b["fixNote"] = st.get("state", ""), st.get("note", "")
(Q / "bugs.json").write_text(json.dumps(bugs, indent=1), encoding="utf-8")
out = ["# ROW bug list", "", f"{len(bugs)} distinct bugs from {len(rows)} failed test rows. Sorted Critical to Low. Evidence paths are relative to the repo root.", "",
       "| Severity | Bugs |", "|---|---|"] + [f"| {s} | {sum(b['severity'] == s for b in bugs)} |" for s in SEV] + [""] + \
      (["State after the fixes of 11 Dec 2026. The fixes are in the working copy on the development PC: not committed, not on the test site.", "",
        "| State | Critical | High | Medium | Low | Total |", "|---|---|---|---|---|---|"] +
       [f"| {t} | " + " | ".join(str(sum(b["fixState"] == t and b["severity"] == s for b in bugs)) for s in SEV) + f" | {sum(b['fixState'] == t for b in bugs)} |" for t in STATES] + [""] if STATUS else [])
for s in SEV:
    out += [f"## {s}", ""]
    for b in [b for b in bugs if b["severity"] == s]:
        out += [f"### {b['id']} {b['title']}", "", f"- **Where:** {b['module']} · `{b['route']}`" + (f" and {b['pageCount'] - 1} more pages" if b["pageCount"] > 1 else ""),
                f"- **Roles:** {', '.join(b['roles'])} · **Kind:** {b['category']} · **Failed cases:** {b['caseCount']} ({', '.join(b['cases'][:4])}{' ...' if b['caseCount'] > 4 else ''})",
                f"- **Steps:** {b['steps']}"] + ([f"- **Test data:** `{b['test_data']}`"] if b["test_data"] else []) + \
               [f"- **Expected:** {b['expected']}", f"- **Actual:** {b['actual']}"] + ([f"- **API:** {b['api_calls']}"] if b["api_calls"] else []) + \
               ([f"- **State:** {b['fixState']}. {b['fixNote']}"] if b["fixState"] else []) + [f"- **Evidence:** `{b['evidence']}`"] + ([f"- **Notes / fix direction:** {b['notes']}"] if b["notes"] else []) + [""]
(Q / "bugs.md").write_text("\n".join(out), encoding="utf-8")
print(len(rows), "FAIL rows ->", len(bugs), "bugs:", {s: sum(b["severity"] == s for b in bugs) for s in SEV})
