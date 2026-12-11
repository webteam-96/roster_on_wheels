"""Print rows of given tables from the pre-QA backup dump, for given member ids (to restore values a test changed).
usage: python -I qa/tools/backup_rows.py <table>:<keycol>[:col,col] ... -- <id> <id> ...
"""
import gzip, re, sys
from pathlib import Path
DUMP = sorted((Path(__file__).resolve().parents[2] / "_local" / "backups").glob("row_production-pre-qa-*.sql.gz"))[0]
BS = chr(92)
args = sys.argv[1:]
ids = set(args[args.index("--") + 1:])
want = {}
for a in args[:args.index("--")]:
    p = a.split(":")
    want[p[0]] = (p[1], p[2].split(",") if len(p) > 2 else None)


def tuples(s):
    i, n = 0, len(s)
    while i < n:
        if s[i] != "(":
            i += 1
            continue
        i += 1
        row, val, q = [], "", False
        while True:
            c = s[i]
            if q:
                if c == BS:
                    val += s[i + 1]; i += 2
                elif c == "'":
                    if s[i + 1:i + 2] == "'":
                        val += "'"; i += 2
                    else:
                        q = False; i += 1
                else:
                    val += c; i += 1
            elif c == "'":
                q = True; i += 1
            elif c == ",":
                row.append(val); val = ""; i += 1
            elif c == ")":
                row.append(val); i += 1
                break
            else:
                val += c; i += 1
        yield row


cols, cur = {}, None
with gzip.open(DUMP, "rt", encoding="utf-8", errors="replace") as f:
    for line in f:
        m = re.match(r"CREATE TABLE `(\w+)`", line)
        if m:
            cur = m.group(1) if m.group(1) in want else None
            if cur:
                cols[cur] = []
            continue
        if cur and line.startswith("  `"):
            cols[cur].append(line.split("`")[1]); continue
        if cur and line.startswith(")"):
            cur = None; continue
        m = re.match(r"INSERT INTO `(\w+)` VALUES ", line)
        if m and m.group(1) in want:
            t = m.group(1); key, show = want[t]
            k = cols[t].index(key)
            for r in tuples(line[m.end():]):
                if r[k] in ids:
                    d = dict(zip(cols[t], r))
                    print(t, {c: d[c][:120] for c in (show or cols[t])})
for t in want:
    if t not in cols:
        print(t, "not in the backup (table did not exist or is empty)")
