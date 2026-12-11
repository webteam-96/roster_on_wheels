"""qa/origin-status.md: every catalog feature by origin, with a completeness verdict from the test results."""
import json, csv, collections
d = json.load(open('qa/feature-catalog.json', encoding='utf-8'))
F = d['features'] if isinstance(d.get('features'), list) else next(v for v in d.values() if isinstance(v, list))
rows = collections.defaultdict(list)
for r in csv.DictReader(open('qa/results.csv', encoding='utf-8')): rows[r['module']].append(r)
SEV = ['Critical', 'High', 'Medium']
def verdict(f):
    rs = [r for m in f['modules'] for r in rows.get(m, [])]
    c = collections.Counter(r['status'] for r in rs)
    bad = collections.Counter(r['severity'] for r in rs if r['status'] == 'FAIL' and r['severity'] in SEV)
    if f['status'].startswith('removed'): v = 'Removed'
    elif not rs or c['PASS'] == 0: v = 'Not verified'
    elif bad['Critical'] or bad['High']: v = 'Built, serious bug open'
    elif bad['Medium']: v = 'Built, medium bugs open'
    else: v = 'Complete'
    if f['status'].startswith('hidden') and v != 'Not verified': v += ' (switched off in menu)'
    return v, c, bad
GROUPS = [('From RIZones', 'From RIZones'), ('ROW-native', 'New for ROW (from the ROW documents, no competitor match confirmed)'), ('Matches ClubRunner', 'New for ROW, matches ClubRunner'), ('Matches DACdb', 'New for ROW, matches DACdb'), ('Matches both', 'New for ROW, matches both ClubRunner and DACdb')]
out = ['# Features by origin and completeness', '', 'Source: qa/feature-catalog.json (74 features covering the 211 modules) joined to qa/results.csv. "Complete" = tested, passes, no Critical, High or Medium failure open. Low items (cosmetic, phone width) do not count against it. Competitor matches come from their public pages only.', '']
summ = []
for key, title in GROUPS:
    fs = [f for f in F if f['origin'] == key]
    vs = [(f, *verdict(f)) for f in fs]
    cnt = collections.Counter(v.split(' (')[0] for _, v, _, _ in vs)
    off = sum('(switched off' in v for _, v, _, _ in vs)
    summ.append((title, len(fs), cnt, off))
    out += [f'## {title}: {len(fs)}', '', '| Feature | Modules | Verdict | Tests pass / fail / blocked | Open Crit / High / Med |', '|---|---|---|---|---|']
    for f, v, c, bad in sorted(vs, key=lambda x: x[1]):
        out.append(f'| {f["name"]} | {", ".join(f["modules"][:6])}{" ..." if len(f["modules"]) > 6 else ""} | {v} | {c["PASS"]} / {c["FAIL"]} / {c["BLOCKED"]} | {bad["Critical"]} / {bad["High"]} / {bad["Medium"]} |')
    out.append('')
g = d.get('gaps')
if isinstance(g, list):
    out += [f'## Not in ROW: competitors have it ({len(g)})', '']
    for x in g: out.append(f'- {x["feature"]} ({", ".join(x["whoHasIt"])}, priority {x["priority"]})')
open('qa/origin-status.md', 'w', encoding='utf-8').write('\n'.join(out))
for t, n, cnt, off in summ: print(n, t, dict(cnt), 'off:', off)
print(type(g), (g[0] if isinstance(g, list) else g))
