"""usage: python show.py <case prefix> [FAIL]  : print result rows"""
import csv, sys
csv.field_size_limit(10**8)
for r in csv.DictReader(open(__file__ + "/../../../results.csv", encoding="utf-8")):
    if r["case_id"].startswith(sys.argv[1]) and (len(sys.argv) < 3 or r["status"] == sys.argv[2]):
        print(r["status"], r["case_id"], "|", r["feature"], "|", r["actual"][:int(sys.argv[3]) if len(sys.argv) > 3 else 600], "|", r["api_calls"][:200], "\n")
