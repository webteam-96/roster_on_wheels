"""Shared bits for the MTG deep pass (meetings, attendance, committees, surveys, projects...)."""
import json, re, subprocess, sys, time
from pathlib import Path
T = Path(__file__).resolve().parents[2] / "tools"
sys.path.insert(0, str(T))
from ui import Session, sync_playwright, ADMIN, open_club
import results as R
import apiclient as A

STAMP = time.strftime("%H%M%S")
XSS = "<img src=x onerror=alert(1)>"
LONG = "L" * 320


def sql(q):
    """read-only select; returns the mysql table text"""
    return subprocess.run(["bash", str(T / "sql.sh"), q], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout.strip()


def sqlrows(q):
    out = sql(q)
    rows = [l for l in out.splitlines() if l.startswith("|")]
    if len(rows) < 2:
        return []
    split = lambda l: [c.strip() for c in l.strip("|").split("|")]
    head = split(rows[0])
    return [dict(zip(head, split(l))) for l in rows[1:]]


class Rec:
    """R.add wrapper: numbering per module code."""
    def __init__(self, code, module, role="club_admin", via=""):
        self.code, self.module, self.role, self.via, self.n = code, module, role, via, 0
        for i in range(20):   # another tester may hold results.csv open for a moment (Windows refuses the rewrite)
            try:
                R.remove(f"DEEP-MTG-{code}-"); break
            except OSError:
                time.sleep(1.5)

    def add(self, s, feature, category, steps, expected, ok, actual, sev="Medium", data="", route="", blocked=None, shot=True, role=None):
        self.n += 1
        cid = f"DEEP-MTG-{self.code}-{self.n:02d}"
        status = "BLOCKED" if blocked else ("PASS" if ok else "FAIL")
        sc = ""
        if s is not None and shot:
            try:
                sc = s.shot(self.module, cid)
            except Exception:
                pass
        for attempt in range(4):   # the shared results file can stay locked for a while when another tester rewrites it
            try:
                self._add(cid, feature, route, role, category, steps, data, expected, actual, status, sev, s, sc, blocked); break
            except RuntimeError:
                time.sleep(5)
        return ok

    def _add(self, cid, feature, route, role, category, steps, data, expected, actual, status, sev, s, sc, blocked):
        R.add(case_id=cid, module=self.module, feature=feature, route=route, role=role or self.role, category=category, steps=self.via + steps, test_data=data,
              expected=expected, actual=str(actual)[:700], status=status, severity="" if status != "FAIL" else sev,
              api_calls=(s.calls() if s is not None else "") or "", screenshot=sc, notes=blocked or "")


def api(method, path, role, body=None):
    s, b, _ = A.call(method, path, role=role, body=body)
    return s, b


def refused(rec, feature, method, path, body, roles, route=""):
    """the same write call as logins that must not have it"""
    for r in roles:
        s, b = api(method, path, r, body)
        rec.add(None, f"{feature}: refused for {r}", "authz", f"{method} {path} with the token of {r}", "401/403/404, nothing written", s in (401, 403, 404),
                f"HTTP {s} {str(b)[:160]}", "Critical", json.dumps(body)[:200] if body else "", route=route, role=r)


def wsucc(s, frag="", method=None):
    return [a for a in s.api if not a.startswith("GET") and frag in a and a.rsplit(" ", 1)[-1].startswith("2") and (not method or a.startswith(method))]


STATE = Path(__file__).resolve().parents[2] / "tmp"


class S(Session):
    """Session that signs in once per role and reuses the saved browser state (sign-in is limited to 10 a minute per IP and five testers share it)."""
    def __init__(self, pw, role, mobile=False):
        self.role = role
        st = STATE / f"mtg-state-{role}.json"
        self.browser = pw.chromium.launch()
        vp = {"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}
        self.api, self.console, self.dialogs = [], [], []
        for attempt in range(6):
            self.ctx = self.browser.new_context(viewport=vp, storage_state=str(st) if st.exists() else None, accept_downloads=True)
            self.page = self.ctx.new_page()
            self.page.on("response", self._resp)
            self.page.on("console", lambda m: m.type == "error" and self.console.append(m.text[:200]))
            self.page.on("dialog", lambda d: (self.dialogs.append(d.message), d.accept()))
            if st.exists():
                self.page.goto(ADMIN + "/settings/profile", wait_until="domcontentloaded", timeout=120000)
                self.page.wait_for_timeout(2500)
                if "/login" not in self.page.url:
                    break
                st.unlink(); self.ctx.close(); continue
            from qaenv import creds
            e, p = creds(role)
            self.page.goto(ADMIN + "/login", wait_until="networkidle", timeout=120000)
            self.page.fill('input[type="email"]', e); self.page.fill('input[type="password"]', p)
            self.page.click('button[type="submit"]')
            try:
                self.page.wait_for_url(lambda u: "/login" not in u, timeout=30000)
                self.settle(); self.ctx.storage_state(path=str(st)); break
            except Exception:
                self.ctx.close(); time.sleep(25)
        else:
            raise RuntimeError("sign-in failed for " + role)

    def mobile(self, on=True):
        self.page.set_viewport_size({"width": 390, "height": 844} if on else {"width": 1440, "height": 900})

    def overflow(self):
        """px the page is wider than the 390 screen (0 = nothing cut off)"""
        return self.page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")


def hook_bodies(s):
    """keep the JSON body of each write call so the same call can be replayed as another login"""
    s.bodies = {}
    def on(r):
        if r.method != "GET" and "/api/" in r.url:
            try:
                s.bodies[r.method + " " + r.url.split("/api/", 1)[1].split("?")[0]] = r.post_data_json
            except Exception:
                pass
    s.page.on("request", on)


def confirm(p):
    """click the confirm button of an in-page confirm dialog if one is open (native confirms are auto-accepted)"""
    p.wait_for_timeout(500)
    d = p.locator("[role=alertdialog], [role=dialog]").last
    if d.count():
        b = d.get_by_role("button", name=re.compile(r"^(Delete|Confirm|Yes|Remove|OK|Close meeting|Reopen|Continue)", re.I))
        if b.count():
            b.first.click()
    p.wait_for_timeout(1200)


def download(s, click):
    """returns (filename, text) of the file a click downloads, or (None, reason)"""
    try:
        with s.page.expect_download(timeout=20000) as d:
            click()
        f = d.value
        raw = open(f.path(), "rb").read()
        return f.suggested_filename, raw.decode("utf-8", "replace")
    except Exception as e:
        return None, str(e)[:120]


def tryit(rec, s, feature, fn, route=""):
    """run one block; a script error is recorded, not swallowed"""
    try:
        fn()
    except Exception as e:
        rec.add(s, feature + " (script could not drive the screen)", "functional", "see script", "screen can be driven", False, "ERROR " + str(e)[:400].replace("\n", " "), "Medium", route=route)


def dlgok(p):
    """text of an open message dialog; presses its OK so the page can be used again"""
    p.wait_for_timeout(400)
    d = p.locator("[role=alertdialog], [role=dialog]").filter(has=p.get_by_role("button", name="OK", exact=True))
    if not d.count():
        return ""
    t = " ".join(d.last.inner_text().split())
    d.last.get_by_role("button", name="OK", exact=True).click(); p.wait_for_timeout(300)
    return t


def tabc(p, name):
    """click a tab (role=tab) or, where the screen uses plain buttons, the button of that exact name"""
    t = p.get_by_role("tab", name=name, exact=True)
    (t if t.count() else p.get_by_role("button", name=name, exact=True)).first.click()
    p.wait_for_timeout(900)


def utc(local_str, fmt="%Y-%m-%d %H:%M"):
    """the UTC text of a local 'YYYY-MM-DD HH:MM' (the database stores UTC)"""
    return time.strftime(fmt, time.gmtime(time.mktime(time.strptime(local_str, "%Y-%m-%d %H:%M"))))
