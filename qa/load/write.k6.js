// Write stress: N virtual users each create one record at the same moment. Records are titled "QA_TEST_ stress ...", not yet published
// (publish date 30 days ahead), email off, no reminders, and are deleted straight after by qa/load/write_cleanup.py.
import http from 'k6/http';
import { Trend, Rate, Counter } from 'k6/metrics';
const BASE = __ENV.BASE || 'https://test.rosteronwheels.com';
const token = JSON.parse(open(__ENV.TOKENS))[__ENV.TOKEN];
const VUS = parseInt(__ENV.VUS || '500'), SCOPE = __ENV.SCOPE, KIND = __ENV.KIND, STAMP = __ENV.STAMP;
const writeTime = new Trend('write_ms', true);
const errors = new Rate('errors'), ok = new Counter('created'), s5xx = new Counter('http_5xx'), s4xx = new Counter('http_4xx'), s429 = new Counter('http_429'), s0 = new Counter('no_response');
export const options = { scenarios: { burst: { executor: 'per-vu-iterations', vus: VUS, iterations: 1, maxDuration: '120s', gracefulStop: '5s' } },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'], insecureSkipTLSVerify: true, discardResponseBodies: true };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 19);
export default function () {
  const title = `QA_TEST_ stress ${STAMP} ${__VU}`;
  let url, body;
  if (KIND === 'language') { url = '/api/members/me/language'; body = { language: 'en' }; }
  else if (KIND === 'announcements') { url = `/api/${SCOPE}/announcements`; body = { title, description: 'QA_TEST_ stress record', publishDateTime: day(30), expiryDateTime: day(60), isDisplayOnBanner: false, isSendEmail: false, isRepeatNotification: false }; }
  else if (KIND === 'upcoming-events') { url = `/api/${SCOPE}/upcoming-events`; body = { title, description: 'QA_TEST_ stress record', eventDate: day(40), publishDate: day(30), expiryDate: day(60), isSendEmail: false, isRepeatNotification: false, repeatCount: 0 }; }
  else { url = `/api/${SCOPE}/newsletters`; body = { title, publishDateTime: day(30), expiryDateTime: day(60), attachmentType: 'link', linkUrl: 'https://example.org/QA_TEST_stress', isSendEmail: false }; }
  const r = http.request(KIND === 'language' ? 'PUT' : 'POST', BASE + url, JSON.stringify(body), { headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, timeout: '100s' });
  writeTime.add(r.timings.duration); errors.add(!(r.status >= 200 && r.status < 300));
  if (r.status >= 200 && r.status < 300) ok.add(1); else if (r.status >= 500) s5xx.add(1); else if (r.status === 429) s429.add(1); else if (r.status === 0) s0.add(1); else s4xx.add(1);
}
export function handleSummary(data) {
  const m = data.metrics; const g = (k, f) => (m[k] && m[k].values[f] !== undefined ? Math.round(m[k].values[f] * 100) / 100 : null);
  return { stdout: JSON.stringify({ scope: SCOPE, kind: KIND, login: __ENV.TOKEN, vus: VUS, created: g('created', 'count') || 0, errorRate: g('errors', 'rate'), http5xx: g('http_5xx', 'count') || 0, http4xx: g('http_4xx', 'count') || 0,
    http429: g('http_429', 'count') || 0, noResponse: g('no_response', 'count') || 0, write: { p50: g('write_ms', 'med'), p95: g('write_ms', 'p(95)'), p99: g('write_ms', 'p(99)'), max: g('write_ms', 'max') } }) + '\n' };
}
