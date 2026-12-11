"""Shared bits for the COM deep pass: one recorder, read-only SQL, API calls as another login."""
import subprocess, sys, time, re, json
from pathlib import Path
QA = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(QA / "tools"))
from ui import Session, sync_playwright, ADMIN, open_club  # noqa
from qaenv import BASE  # noqa
import results as R  # noqa
import apiclient as A  # noqa
STAMP = time.strftime("%H%M%S")
XSS = "<img src=x onerror=alert(1)>"
PDF = str(QA / "tmp" / "QA_TEST_doc.pdf")


def sql(q):
    return subprocess.run(["bash", str(QA / "tools" / "sql.sh"), q], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout


def rows(q):
    """SELECT -> list of dicts (values as text)."""
    out = [l for l in sql(q).splitlines() if l.startswith("|")]
    if not out:
        return []
    head = [c.strip() for c in out[0].strip("|").split("|")]
    return [dict(zip(head, [c.strip() for c in l.strip("|").split("|")])) for l in out[1:]]


class Rec:
    def __init__(self, group3, module, role, via="", start=0):
        self.g, self.module, self.role, self.via, self.n = group3, module, role, via, start
        if not start:
            R.remove(f"DEEP-COM-{group3}-")

    def add(self, s, feature, category, route, steps, expected, ok, actual, sev="Medium", data="", blocked=None, shot=True):
        self.n += 1
        cid = f"DEEP-COM-{self.g}-{self.n:02d}"
        status = "BLOCKED" if blocked else ("PASS" if ok else "FAIL")
        try:
            sh = s.shot(self.module, cid) if (s and shot) else ""
        except Exception:
            sh = ""
        for _try in range(6):
            try:
                self._add(cid, feature, route, category, steps, data, expected, actual, status, sev, s, sh, blocked); break
            except RuntimeError:
                time.sleep(5)
        return ok

    def _add(self, cid, feature, route, category, steps, data, expected, actual, status, sev, s, sh, blocked):
        R.add(case_id=cid, module=self.module, feature=feature, route=route, role=self.role, category=category, steps=self.via + steps, test_data=data,
              expected=expected, actual=str(actual)[:900], status=status, severity="" if status != "FAIL" else sev,
              api_calls=(s.calls() if s else "") or "no write call", screenshot=sh, notes=blocked or "")


def ok2(a):
    return a.rsplit(" ", 1)[-1].startswith("2")


def writes(s, frag=""):
    return [a for a in s.api if not a.startswith("GET") and frag in a]


def alerts(p):
    return " | ".join(dict.fromkeys((t or "").strip()[:160] for t in p.locator('[role=alert], [role=status], [class*=error], [data-sonner-toast], .text-red-700, .text-destructive').all_inner_texts() if (t or "").strip()))[:400]


def pick(p, label_rx, option):
    """react-aria Select: open the trigger whose accessible name matches, choose the option."""
    p.get_by_role("button", name=re.compile(label_rx)).first.click()
    p.get_by_role("option", name=option, exact=True).click()
    p.wait_for_timeout(500)


def phone(pw, role, path, wait=2500):
    """Open path at 390 wide; returns (overflow px, screenshot-able session)."""
    s = Session(pw, role, mobile=True)
    s.go(path); s.page.wait_for_timeout(wait)
    over = s.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    return s, over


def okbox(p, wait=600):
    """The app's Error / Success box: return its text and press OK."""
    p.wait_for_timeout(wait)
    d = p.locator('[role=dialog], [role=alertdialog]').last
    txt = ""
    b = p.get_by_role("button", name="OK", exact=True)
    if b.count() and b.last.is_visible():
        try:
            txt = " ".join((d.inner_text() if d.count() else p.inner_text("body")[-200:]).split())[:300]
        except Exception:
            pass
        b.last.click(); p.wait_for_timeout(400)
    return txt


_Session = Session


def Session(pw, role, **kw):  # sign-in is limited to 10 a minute per IP and five testers share it: retry
    for i in range(3):
        try:
            return _Session(pw, role, **kw)
        except Exception as ex:
            if i == 2:
                raise
            time.sleep(60)


def drop(prefix, lo=None, hi=None):
    """One locked pass over results.csv (16 MB: never loop R.remove). Drops DEEP-COM-<prefix> rows, optionally only numbers lo..hi."""
    import csv
    def w():
        f = QA / "results.csv"; csv.field_size_limit(10 ** 8)
        def mine(cid):
            if not cid.startswith(f"DEEP-COM-{prefix}-"):
                return False
            n = cid.rsplit("-", 1)[-1]
            return lo is None or (n.isdigit() and lo <= int(n) <= (hi or 999))
        with open(f, encoding="utf-8") as h:
            rws = [r for r in csv.DictReader(h) if not mine(r["case_id"] or "")]
        for _ in range(20):
            try:
                with open(f, "w", newline="", encoding="utf-8") as h:
                    wr = csv.DictWriter(h, fieldnames=R.COLS); wr.writeheader(); wr.writerows(rws)
                return
            except OSError:
                time.sleep(0.5)
        raise RuntimeError("could not rewrite results.csv")
    R._locked(w)


def patch(SET):
    """One locked pass: case id -> {column: new value}. For hand re-check corrections."""
    import csv
    def w():
        f = QA / "results.csv"; csv.field_size_limit(10 ** 8)
        with open(f, encoding="utf-8") as h:
            rws = list(csv.DictReader(h))
        hit = set()
        for r in rws:
            c = r["case_id"] or ""
            if c in SET:
                r.update(SET[c]); hit.add(c)
                if r["status"] != "FAIL": r["severity"] = ""
        for _ in range(20):
            try:
                with open(f, "w", newline="", encoding="utf-8") as h:
                    wr = csv.DictWriter(h, fieldnames=R.COLS); wr.writeheader(); wr.writerows(rws)
                return hit
            except OSError:
                time.sleep(0.5)
        raise RuntimeError("could not rewrite results.csv")
    return R._locked(w)
