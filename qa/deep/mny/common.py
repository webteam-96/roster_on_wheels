"""Shared bits for the MNY (money) deep pass."""
import json, re, subprocess, sys, time
from pathlib import Path
ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "qa" / "tools"))
from ui import Session, sync_playwright, ADMIN, open_club  # noqa
from qaenv import BASE  # noqa
import results as R  # noqa
STAMP = time.strftime("%H%M%S")
XSS = "<img src=x onerror=alert(1)>"
CLUB, DIST = 31753, 1


def sql(q):
    return subprocess.run(["bash", str(ROOT / "qa/tools/sql.sh"), q], capture_output=True, text=True, encoding="utf-8").stdout.strip()


def api(s, method, path, body=None, form=None):
    """Call the API with the signed-in tab's own session (same as the page would). Returns (status, json-or-text)."""
    return tuple(s.page.evaluate("""async ([m, p, b, f]) => {
        const h = {}; const tok = localStorage.getItem('auth_token');
        if (tok) h['Authorization'] = 'Bearer ' + tok;
        let body;
        if (f) { body = new FormData(); for (const [k, v] of Object.entries(f)) body.append(k, v); }
        else if (b !== null) { h['Content-Type'] = 'application/json'; body = JSON.stringify(b); }
        const r = await fetch(p, { method: m, headers: h, body, credentials: 'include' });
        const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch (e) {}
        return [r.status, j]; }""", [method, path, body, form]))


class Rec:
    """Numbered R.add wrapper for one module."""
    def __init__(self, s, group3, module, role, start=0):
        self.s, self.g, self.module, self.role, self.n = s, group3, module, role, start
        self.tally = {"PASS": 0, "FAIL": 0, "BLOCKED": 0}

    def add(self, feature, category, route, steps, expected, ok, actual, sev="Medium", data="", notes="", shot=True, s=None):
        self.n += 1
        s = s or self.s
        cid = f"DEEP-MNY-{self.g}-{self.n:02d}"
        status = ok if ok in ("BLOCKED",) else ("PASS" if ok else "FAIL")
        self.tally[status] += 1
        img = ""
        if shot:
            try: img = s.shot(self.module, cid)
            except Exception: pass
        R.add(case_id=cid, module=self.module, feature=feature, route=route, role=self.role, category=category, steps=steps, test_data=data,
              expected=expected, actual=str(actual)[:900], status=status, severity="" if status != "FAIL" else sev,
              api_calls=s.calls() or "no write call", screenshot=img, notes=notes or ("" if status != "BLOCKED" else "blocked"))
        return cid


def remove_ids(ids):
    """Drop several case ids in one locked rewrite (retries when another reader holds the file on Windows)."""
    ids = set(ids)
    import csv
    def w():
        f = R.Q / "results.csv"
        csv.field_size_limit(10 ** 8)
        with open(f, encoding="utf-8", newline="") as h:
            rows = [x for x in csv.DictReader(h) if (x["case_id"] or "") not in ids]
        for i in range(40):
            try:
                with open(f, "w", newline="", encoding="utf-8") as h:
                    wr = csv.DictWriter(h, fieldnames=R.COLS); wr.writeheader(); wr.writerows(rows)
                return
            except OSError:
                time.sleep(0.5)
        raise RuntimeError("could not rewrite results.csv")
    R._locked(w)
