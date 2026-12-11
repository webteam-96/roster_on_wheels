"""python show.py <case prefix> [chars]  -> my result rows."""
import csv, sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
csv.field_size_limit(10**8)
n = int(sys.argv[2]) if len(sys.argv) > 2 else 700
for r in csv.DictReader(open(__file__ + "/../../../results.csv", encoding="utf-8")):
    if r["case_id"].startswith(sys.argv[1]):
        print(r["status"], r["case_id"], r["feature"][:60], "::", r["actual"][:n]); print()
