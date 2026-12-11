"""qa/load-test-results.md from the stress evidence files (reads + writes, per level)."""
import json, os, glob
E = 'qa/evidence/load/'
out = ['# Load test results', '', 'Target: https://test.rosteronwheels.com (test site, production database). Tool: k6. Each "set" is one module as one login: N users each load that module\'s read calls once, all at the same moment. Tokens are shared across the simulated users. After every set the health address was polled; the site answered after every set.', '']
for f in sorted(glob.glob(E + 'stress-*.jsonl')):
    n = f.split('stress-')[1].split('.')[0]
    rs = [json.loads(l) for l in open(f, encoding='utf-8') if '"read"' in l]
    if not rs: continue
    t = lambda k: sum(r[k] for r in rs)
    p95 = lambda r: r['read']['p95'] or 0
    out += [f'## Reads at {n} users', '',
            f'- Sets run: {len(rs)}. Requests: {t("requests"):,}.',
            f'- Server refusals (503 from the web server queue): {t("http5xx"):,}. Rate limited (429): {t("http429"):,}. No answer: {t("noResponse"):,}.',
            f'- Clean sets (under 1% errors, p95 under 5 s): {sum(r["errorRate"] < 0.01 and p95(r) < 5000 for r in rs)}.',
            f'- Sets over 5% errors: {sum(r["errorRate"] > 0.05 for r in rs)}. Sets with p95 over 10 s: {sum(p95(r) > 10000 for r in rs)}. Sets that did not finish all users: {sum(r["finished"] < r["expected"] for r in rs)}.',
            f'- Site down after a set: {sum(r["healthAfterS"] is None for r in rs)}.', '',
            '| Module | Login | Calls per user | Errors | 503 | 429 | p95 ms | Users finished |', '|---|---|---|---|---|---|---|---|']
    for r in sorted(rs, key=lambda r: (-r['errorRate'], -p95(r))):
        out.append(f'| {r["module"]} | {r["role"]} | {r["calls"]} | {r["errorRate"]:.0%} | {r["http5xx"]} | {r["http429"]} | {p95(r):.0f} | {r["finished"]}/{r["expected"]} |')
    out.append('')
for f in sorted(glob.glob(E + 'write-*.jsonl')):
    n = f.split('write-')[1].split('.')[0]
    rs = [json.loads(l) for l in open(f, encoding='utf-8') if l.strip()]
    out += [f'## Writes at {n} users', '', 'Each user creates one QA_TEST_ record at the same moment; every record is then deleted and the database checked.', '',
            '| Place | Record | Created | 503 | p50 ms | p95 ms | Left after cleanup |', '|---|---|---|---|---|---|---|']
    for r in rs:
        out.append(f'| {r["place"]} | {r["kind"]} | {r["created"]}/{r["vus"]} | {r["http5xx"]} | {r["write"]["p50"]:.0f} | {r["write"]["p95"]:.0f} | {r.get("leftAfterCleanup", "n/a")} |')
    out.append('')
out += ['## What the errors are', '',
        'Replayed one failing set (community service, 500 users) with failure logging on 10 Dec, 20:45. Every failure was `503 Service Unavailable` with `Server: Microsoft-HTTPAPI/2.0`. That answer comes from the Windows HTTP layer in front of IIS, not from the ROW API: the application pool\'s request queue was full, so new requests were turned away before the API saw them. The API did not crash: the health address answered after every set.',
        '', 'Why the queue fills: the API answers these calls in 2 to 20 seconds under this load, so requests pile up faster than they leave. The slow part is still to be measured on the server (database connection pool, slow queries, thread pool).',
        '', '429 answers are the existing rate limits doing their job (all simulated users share one login and one address).', '']
open('qa/load-test-results.md', 'w', encoding='utf-8').write('\n'.join(out))
print('written', len(out), 'lines')
