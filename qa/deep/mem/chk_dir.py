import json, base64
from common import *
from qaenv import creds
with sync_playwright() as pw:
    s = session(pw, "QA_AG1"); p = s.page; em, pwd = creds("QA_MEM1")
    tok = p.evaluate("""async ([u, e, w]) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: e, emailId: e, password: w})}); const j = await r.json().catch(() => ({})); return j.token || j.accessToken || (j.data || {}).token || ''; }""", [BASE + "/api/mobile/auth/login", em, pwd])
    def claims(t):
        if not t: return "no token"
        c = json.loads(base64.urlsafe_b64decode(t.split(".")[1] + "==")); return {k: c[k] for k in c if k in ("sub", "nameid", "roles", "memberId", "role") or k.endswith("nameidentifier")}
    print("member token claims", claims(tok)); print("AG token claims", claims(p.evaluate("localStorage.getItem('auth_token')")))
    f = lambda path, t: tuple(p.evaluate("""async ([u, t]) => { const r = await fetch(u, {headers: {'Authorization': 'Bearer ' + t}}); const x = await r.text(); return [r.status, x.length, (x.match(/@/g) || []).length, x.slice(0, 260)]; }""", [BASE + path, t]))
    for path in ("/api/clubs/1/members?page=1&pageSize=5", "/api/clubs/31764/members?page=1&pageSize=5"):
        print("MEMBER", path, f(path, tok))
    s.close()
