"""qa/results.csv (live security rows) + qa/security-static.md -> qa/security-report.md.   usage: python -I qa/tools/build_security.py"""
import csv, collections
from pathlib import Path
Q = Path(__file__).resolve().parents[1]
csv.field_size_limit(10 ** 8)
PRE = ("SEC-", "AUTHZ-", "API-SELF", "SA-")
rows = [r for r in csv.DictReader(open(Q / "results.csv", encoding="utf-8")) if r["case_id"].startswith(PRE)]
SEV = ["Critical", "High", "Medium", "Low"]
fails = sorted([r for r in rows if r["status"] == "FAIL"], key=lambda r: (SEV.index(r["severity"]), r["case_id"]))
c = collections.Counter(r["status"] for r in rows)
cell = lambda s: (s or "").replace("|", "/").replace("\n", " ")[:300]
out = ["# ROW security report", "", "Two parts: what was proven against the running test site (live), then the code review (static). Fixing order is in docs/plans/2026-12-10-qa-audit-and-fixes.md.", "",
       "## Live testing summary", "", f"{len(rows)} security checks run on https://test.rosteronwheels.com: {c['PASS']} passed, {c['FAIL']} failed, {c['BLOCKED']} blocked.", "",
       "| Severity | Failed checks |", "|---|---|"] + [f"| {s} | {sum(r['severity'] == s for r in fails)} |" for s in SEV] + ["",
       "## Live findings", "", "| Case | Severity | What | Where | Role | Actual | Fix direction |", "|---|---|---|---|---|---|---|"]
out += [f"| {r['case_id']} | {r['severity']} | {cell(r['feature'])} | `{cell(r['route'])}` | {r['role']} | {cell(r['actual'])} | {cell(r['notes'])} |" for r in fails]
out += ["", "## Live checks that passed", "", "| Area | Checks passed |", "|---|---|"]
grp = collections.Counter(("-".join(r["case_id"].split("-")[:2]) if r["case_id"].startswith("SEC-") else r["case_id"].split("-")[0] + " " + r["category"]) for r in rows if r["status"] == "PASS")
out += [f"| {k} | {v} |" for k, v in sorted(grp.items())]
blocked = [r for r in rows if r["status"] == "BLOCKED"]
out += ["", "## Blocked", "", f"{len(blocked)} checks could not be run. Reasons:", ""] + [f"- {v} x {k}" for k, v in collections.Counter(cell(r["actual"])[:140] for r in blocked).most_common(15)]
out += ["", "---", "", "# Static code review", ""] + (Q / "security-static.md").read_text(encoding="utf-8").splitlines()[1:]
(Q / "security-report.md").write_text("\n".join(out), encoding="utf-8")
print(len(rows), "checks;", len(fails), "live findings;", len(out), "lines")
