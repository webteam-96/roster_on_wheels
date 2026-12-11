"""Builds qa/fix/replay.md from results.jsonl (written by the p*.py scripts)."""
import json, lib
rows = [json.loads(l) for l in lib.RESULTS.read_text(encoding="utf-8").splitlines() if l.strip()]
esc = lambda s: str(s).replace("|", "\\|").replace("\n", " ")
fails = [r for r in rows if not r["ok"]]; passes = [r for r in rows if r["ok"]]
def table(rs):
    out = ["| Case | Request | Expected | Actual | Result |", "|---|---|---|---|---|"]
    for r in rs:
        actual = esc(r["actual"]) + (f" Note: {esc(r['note'])}" if r.get("note") else "")
        out.append(f"| {esc(r['case'])} | `{esc(r['request'])}` | {esc(r['expected'])} | {actual} | {'PASS' if r['ok'] else 'FAIL'} |")
    return "\n".join(out)
head = open(lib.HERE / "report_head.md", encoding="utf-8").read().replace("{TOTAL}", str(len(rows))).replace("{PASS}", str(len(passes))).replace("{FAIL}", str(len(fails)))
tail = open(lib.HERE / "report_tail.md", encoding="utf-8").read()
(lib.HERE.parent / "replay.md").write_text(head + "\n## FAIL rows\n\n" + table(fails) + "\n\n## PASS rows\n\n" + table(passes) + "\n\n" + tail, encoding="utf-8")
print(len(rows), "rows;", len(passes), "pass;", len(fails), "fail")
for r in fails: print("FAIL", r["case"])
