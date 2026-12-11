// k6 load test: real page journeys per role (the API calls each admin page fired in the crawl, qa/load/journeys.json).
// run: k6 run -e STAGE=50 -e HOLD=60s -e TOKENS=<file> qa/load/journeys.k6.js  (see qa/load/run.sh)
// Sign-in is NOT repeated per virtual user: the API allows 10 sign-ins a minute per IP, so every VU from this one PC
// would be refused. Tokens are made once (qa/tools/load_tokens.py) and shared. That limit is itself a finding.
// Stops by itself when errors pass 10% or p95 passes 15 s for a sustained window (abortOnFail), per the owner's OK to go to 500-1000.
import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';
import { SharedArray } from 'k6/data';

const BASE = __ENV.BASE || 'https://test.rosteronwheels.com';
const journeys = JSON.parse(open('./journeys.json'));
const tokens = JSON.parse(open(__ENV.TOKENS));
const VUS = parseInt(__ENV.STAGE || '10');
const HOLD = __ENV.HOLD || '60s';
const pageTime = new Trend('page_ms', true);
const readTime = new Trend('read_ms', true);
const writeTime = new Trend('write_ms', true);
const errors = new Rate('errors');
const s5xx = new Counter('http_5xx');
const s429 = new Counter('http_429');
const s0 = new Counter('no_response');

export const options = {
  scenarios: { ramp: { executor: 'ramping-vus', startVUs: 0, stages: [{ duration: '30s', target: VUS }, { duration: HOLD, target: VUS }, { duration: '10s', target: 0 }], gracefulRampDown: '20s' } },
  thresholds: {
    errors: [{ threshold: 'rate<0.10', abortOnFail: true, delayAbortEval: '45s' }],
    read_ms: [{ threshold: 'p(95)<15000', abortOnFail: true, delayAbortEval: '45s' }],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  insecureSkipTLSVerify: true, discardResponseBodies: true,
};
// role mix of a real day (members most, then club admins); ROLE=<role> puts every virtual user on one login type
const MIX = [['member', 0.45], ['club_admin', 0.35], ['district_admin', 0.1], ['ag', 0.07], ['super_admin', 0.03]];
function pickRole() { if (__ENV.ROLE) return __ENV.ROLE; let r = Math.random(); for (const [k, w] of MIX) { if ((r -= w) <= 0 && journeys[k] && journeys[k].length) return k; } return 'club_admin'; }
function note(res) {
  const bad = res.status === 0 || res.status >= 500 || res.status === 429;
  errors.add(bad);
  if (res.status >= 500) s5xx.add(1); if (res.status === 429) s429.add(1); if (res.status === 0) s0.add(1);
}
export default function () {
  const role = pickRole();
  const h = { headers: { Authorization: 'Bearer ' + tokens[role] }, timeout: '60s' };
  const pages = journeys[role];
  const page = pages[Math.floor(Math.random() * pages.length)];
  group(role + ' ' + page.page, () => {
    const t = Date.now();
    // a browser sends about 6 at a time per host
    for (let i = 0; i < page.gets.length; i += 6) {
      const res = http.batch(page.gets.slice(i, i + 6).map((u) => ['GET', BASE + u, null, h]));
      for (const r of res) { note(r); readTime.add(r.timings.duration); check(r, { 'read 200': (x) => x.status === 200 }); }
    }
    pageTime.add(Date.now() - t);
  });
  if ((role === 'member' || role === 'ag') && Math.random() < 0.1) { // one small write in ten page views, only on the test's own QA_TEST_ accounts: their language setting
    const w = http.put(BASE + '/api/members/me/language', JSON.stringify({ language: 'en' }), { headers: { Authorization: 'Bearer ' + tokens[role], 'Content-Type': 'application/json' }, timeout: '60s' });
    note(w); writeTime.add(w.timings.duration);
  }
  sleep(3 + Math.random() * 4); // think time between page views
}
export function handleSummary(data) {
  const m = data.metrics; const g = (k, f) => (m[k] && m[k].values[f] !== undefined ? Math.round(m[k].values[f] * 100) / 100 : null);
  const out = { role: __ENV.ROLE || 'mixed', vus: VUS, hold: HOLD, requests: g('http_reqs', 'count'), rps: g('http_reqs', 'rate'), errorRate: g('errors', 'rate'), http5xx: g('http_5xx', 'count') || 0, http429: g('http_429', 'count') || 0, noResponse: g('no_response', 'count') || 0,
    read: { p50: g('read_ms', 'med'), p95: g('read_ms', 'p(95)'), p99: g('read_ms', 'p(99)'), max: g('read_ms', 'max') }, write: { p50: g('write_ms', 'med'), p95: g('write_ms', 'p(95)'), p99: g('write_ms', 'p(99)') },
    page: { p50: g('page_ms', 'med'), p95: g('page_ms', 'p(95)'), p99: g('page_ms', 'p(99)') }, iterations: g('iterations', 'count') };
  return { [__ENV.OUT || 'summary.json']: JSON.stringify(out, null, 1), stdout: JSON.stringify(out) + '\n' };
}
