// Stress one module: N virtual users load the same module's API reads at the same moment, ITER times each.
// run by qa/load/stress.py. Reads only: writes by hundreds of users would fill the live database with junk.
import http from 'k6/http';
import { Trend, Rate, Counter } from 'k6/metrics';
const BASE = __ENV.BASE || 'https://test.rosteronwheels.com';
const set = JSON.parse(open('./modules.json'))[parseInt(__ENV.IDX)];
const token = JSON.parse(open(__ENV.TOKENS))[set.token];
const VUS = parseInt(__ENV.VUS || '500');
const readTime = new Trend('read_ms', true), pageTime = new Trend('page_ms', true);
const errors = new Rate('errors'), s5xx = new Counter('http_5xx'), s429 = new Counter('http_429'), s0 = new Counter('no_response'), s4xx = new Counter('http_4xx');
export const options = {
  scenarios: { burst: { executor: 'per-vu-iterations', vus: VUS, iterations: parseInt(__ENV.ITER || '1'), maxDuration: __ENV.MAXDUR || '75s', gracefulStop: '5s' } },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'], insecureSkipTLSVerify: true, discardResponseBodies: true,
};
export default function () {
  const h = { headers: { Authorization: 'Bearer ' + token }, timeout: '60s' };
  const t = Date.now();
  for (let i = 0; i < set.gets.length; i += 6) {
    for (const r of http.batch(set.gets.slice(i, i + 6).map((u) => ['GET', BASE + u, null, h]))) {
      errors.add(r.status === 0 || r.status >= 500 || r.status === 429); readTime.add(r.timings.duration);
      if (r.status >= 500) s5xx.add(1); else if (r.status === 429) s429.add(1); else if (r.status === 0) s0.add(1); else if (r.status >= 400) s4xx.add(1);
    }
  }
  pageTime.add(Date.now() - t);
}
export function handleSummary(data) {
  const m = data.metrics; const g = (k, f) => (m[k] && m[k].values[f] !== undefined ? Math.round(m[k].values[f] * 100) / 100 : null);
  const out = { module: set.module, role: set.role, calls: set.gets.length, vus: VUS, requests: g('http_reqs', 'count'), rps: g('http_reqs', 'rate'), errorRate: g('errors', 'rate'),
    http5xx: g('http_5xx', 'count') || 0, http429: g('http_429', 'count') || 0, http4xx: g('http_4xx', 'count') || 0, noResponse: g('no_response', 'count') || 0,
    finished: g('iterations', 'count') || 0, expected: VUS * parseInt(__ENV.ITER || '1'),
    read: { p50: g('read_ms', 'med'), p95: g('read_ms', 'p(95)'), p99: g('read_ms', 'p(99)'), max: g('read_ms', 'max') }, page: { p50: g('page_ms', 'med'), p95: g('page_ms', 'p(95)'), max: g('page_ms', 'max') } };
  return { stdout: JSON.stringify(out) + '\n' };
}
