"""usage: python show.py <case prefix> [all]  -> prints non-PASS rows (or all) of results.csv"""
import csv, sys
from pathlib import Path
csv.field_size_limit(10 ** 8)
pre, al = sys.argv[1], len(sys.argv) > 2
for r in csv.DictReader(open(Path(__file__).resolve().parents[2] / "results.csv", encoding="utf-8")):
    if r["case_id"].startswith(pre) and (al or r["status"] != "PASS"):
        print(r["case_id"], r["status"], r["severity"], r["route"], "|", r["feature"], "|", r["actual"][:int(sys.argv[3]) if len(sys.argv) > 3 else 420]); print()
