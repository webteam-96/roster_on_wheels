// One 500-user burst of one module's GETs, logging the status and body of failures (diagnosis only).
import http from 'k6/http';
import { Counter } from 'k6/metrics';
const urls = JSON.parse(__ENV.URLS), tok = __ENV.TOKEN, seen = {};
const codes = new Counter('codes');
export const options = { scenarios: { b: { executor: 'per-vu-iterations', vus: 500, iterations: 1, maxDuration: '120s' } }, insecureSkipTLSVerify: false };
export default function () {
  const rs = http.batch(urls.map((u) => ['GET', 'https://test.rosteronwheels.com' + u, null, { headers: { Authorization: 'Bearer ' + tok }, timeout: '60s', tags: { name: u.split('?')[0] } }]));
  for (const r of rs) {
    codes.add(1, { code: String(r.status), path: r.request.url.split('?')[0].slice(-50) });
    if (r.status !== 200) { const k = r.status + '|' + String(r.body).slice(0, 60); if (!seen[k]) { seen[k] = 1; console.log(`FAIL ${r.status} server=${r.headers['Server']} poweredBy=${r.headers['X-Powered-By']} ${r.request.url.slice(34, 110)} :: ${String(r.body).replace(/\s+/g, ' ').slice(0, 260)} err=${r.error}`); } }
  }
}
