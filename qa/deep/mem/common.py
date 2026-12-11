"""Shared bits for the MEM deep pass: retrying sign-in, result rows, read-only SQL, API calls as the signed-in user."""
import json, subprocess, sys, time, re
from pathlib import Path
ROOTQ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOTQ / "tools"))
from ui import Session, sync_playwright, ADMIN, open_club  # noqa
from qaenv import BASE
import results as R  # noqa
XSS = "<img src=x onerror=alert(1)>"
STAMP = time.strftime("%H%M%S")
DL = ROOTQ / "tmp" / "mem"; DL.mkdir(parents=True, exist_ok=True)


def session(pw, role, tries=4, **kw):
    for i in range(tries):
        try:
            return Session(pw, role, **kw)
        except Exception as e:  # slow site / 503 while the load test finishes
            print("sign-in retry", role, str(e)[:80], flush=True); time.sleep(20)
    raise RuntimeError("cannot sign in as " + role)


def sql(q):
    out = subprocess.run(["bash", str(ROOTQ / "tools" / "sql.sh"), q], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
    rows = [[c.strip() for c in l.strip().strip("|").split("|")] for l in out.splitlines() if l.startswith("|")]
    return [dict(zip(rows[0], r)) for r in rows[1:]] if rows else []


def api(s, method, path, body=None):
    """fetch as the signed-in user (same bearer token the app uses). Returns (status, text[:600])."""
    return tuple(s.page.evaluate("""async ([m, u, b]) => { const r = await fetch(u, {method: m, headers: {'Authorization': 'Bearer ' + localStorage.getItem('auth_token'), 'Content-Type': 'application/json'}, body: b ? JSON.stringify(b) : undefined}); return [r.status, (await r.text()).slice(0, 600)]; }""", [method, BASE + path, body]))


class Rec:
    def __init__(self, group3, module, role, via=""):
        self.g, self.module, self.role, self.via, self.n = group3, module, role, via, 0
        self.tally = {"PASS": 0, "FAIL": 0, "BLOCKED": 0}

    def add(self, s, feature, category, steps, expected, ok, actual, sev="Medium", data="", route="", blocked="", n=None, tag=""):
        self.n = n or self.n + 1
        cid = f"DEEP-MEM-{self.g}{tag}-{self.n:02d}"
        status = "BLOCKED" if blocked else ("PASS" if ok else "FAIL")
        self.tally[status] += 1
        shot = ""
        try:
            shot = s.shot(self.module, cid) if s else ""
        except Exception:
            pass
        R.add(case_id=cid, module=self.module, feature=feature, route=route, role=self.role, category=category, steps=self.via + steps, test_data=data,
              expected=expected, actual=str(actual)[:900], status=status, severity="" if status != "FAIL" else sev,
              api_calls=(s.calls() if s else "") or "no write call", screenshot=shot, notes=blocked)


def writes(s, frag="/api/", ok_only=True):
    return [a for a in s.api if not a.startswith("GET") and frag in a and (not ok_only or a.rsplit(" ", 1)[-1].startswith("2"))]


def field(p, label, nth=0):
    """input/select/textarea that sits under a label with this text (the forms have no ids)."""
    return p.locator(f'xpath=//label[starts-with(normalize-space(.), "{label}")]/following::*[self::input or self::select or self::textarea][1]').nth(nth)


# The shared results lock can stay busy for more than its 30 s when five testers write at once: retry instead of dying mid-run.
_orig_locked = R._locked


def _patient_locked(fn):
    for i in range(8):
        try:
            return _orig_locked(fn)
        except RuntimeError:
            print("results lock busy, retry", i + 1, flush=True); time.sleep(5)
    return _orig_locked(fn)


R._locked = _patient_locked
