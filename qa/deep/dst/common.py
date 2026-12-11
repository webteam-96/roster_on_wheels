"""DST group shared bits: path setup, sql helper, result writer."""
import json, subprocess, sys, time
from pathlib import Path
Q = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Q / "tools"))
from ui import Session, sync_playwright, ADMIN, open_club  # noqa
from qaenv import BASE, ENV  # noqa
import results as R  # noqa
import apiclient as A  # noqa
STAMP = time.strftime("%H%M%S")
XSS = "<img src=x onerror=alert(1)>"
TMP = Q / "tmp"


def sql(q):
    """read-only select through qa/tools/sql.sh; returns list of dict rows"""
    for _ in range(3):
        out = subprocess.run(["bash", str(Q / "tools" / "sql.sh"), q], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
        if "ERROR" not in out: break
        print("SQL ERROR, retry:", out.strip()[:200]); time.sleep(3)
    lines = [l for l in out.splitlines() if l.startswith("|")]
    if not lines:
        return [] if "ERROR" not in out else [{"error": out.strip()[:300]}]
    rows = [[c.strip() for c in l.strip("|").split("|")] for l in lines]
    return [dict(zip(rows[0], r)) for r in rows[1:]]


def rec(s, cid, module, feature, route, role, category, steps, expected, ok, actual, sev="Medium", data="", blocked=None, shot=True):
    st = "BLOCKED" if blocked else ("PASS" if ok else "FAIL")
    for _try in range(4):
        try:
            return _add(s, cid, module, feature, route, role, category, steps, data, expected, actual, st, sev, blocked, shot)
        except RuntimeError as e:
            print("results lock busy, retry", e); time.sleep(5)


def _add(s, cid, module, feature, route, role, category, steps, data, expected, actual, st, sev, blocked, shot):
    R.add(case_id=cid, module=module, feature=feature, route=route, role=role, category=category, steps=steps, test_data=data, expected=expected,
          actual=str(actual)[:600], status=st, severity="" if st != "FAIL" else sev, api_calls=(s.calls() if s else "") or "no write call",
          screenshot=(s.shot(module, cid) if s and shot else ""), notes=blocked or "")


def try_download(s, locator, wait=12000, name_hint="dl"):
    """Click and report what happened: a real download (saved, size, head bytes), a popup, or just the HTTP answers."""
    hits, pages, dls = [], [], []
    h = lambda r: hits.append(f"{r.request.method} {r.url.replace(BASE, '')[:150]} {r.status}")
    ond = lambda d: dls.append(d)
    onp = lambda p: (pages.append(p), p.on("download", ond))
    s.ctx.on("response", h); s.ctx.on("page", onp); s.page.on("download", ond)
    out = {"file": None}
    try:
        locator.click(timeout=8000)
        t = 0
        while t < wait and not dls:
            s.page.wait_for_timeout(400); t += 400
        if dls:
            d = dls[0]; dest = TMP / "dst_dl"; dest.mkdir(exist_ok=True)
            f = dest / (name_hint + "_" + d.suggested_filename[-60:])
            try:
                d.save_as(str(f)); b = f.read_bytes()
                out.update(file=d.suggested_filename, size=len(b), head=b[:8].hex(), path=str(f), dlurl=d.url.replace(BASE, "")[:150])
            except Exception as e:
                out.update(file=None, dlerror=(d.failure() or str(e))[:150], dlurl=d.url.replace(BASE, "")[:150])
    except Exception as e:
        out["error"] = str(e)[:150]
    finally:
        s.ctx.remove_listener("response", h); s.ctx.remove_listener("page", onp); s.page.remove_listener("download", ond)
    out["modal"] = dismiss(s)
    out["hits"] = [x for x in hits if "/_next/" not in x and ".js" not in x][-5:]
    out["popups"] = []
    for p in pages:
        try:
            out["popups"].append(p.url.replace(BASE, "")[:150] + " :: " + p.inner_text("body")[:80].replace("\n", " "))
            p.close()
        except Exception:
            pass
    return out


ROW_JS = """(name) => { document.querySelectorAll('[data-qa-row]').forEach(e => e.removeAttribute('data-qa-row'));
  let els=[...document.querySelectorAll('main *')].filter(e=>e.children.length===0 && e.textContent.includes(name)); if(!els.length) return null;
  let e=els[0]; while(e && !e.querySelector('button,a[href]')) e=e.parentElement; if(!e) return null; e.setAttribute('data-qa-row','1');
  return [...e.querySelectorAll('button,a[href]')].map(b=>({t:(b.innerText||'').trim().slice(0,30), aria:b.getAttribute('aria-label'), title:b.title, href:b.getAttribute('href'), target:b.target})) }"""


def row_actions(s, name):
    """Buttons/links of the row that shows `name`; afterwards reachable as [data-qa-row] button, [data-qa-row] a[href]"""
    return s.page.evaluate(ROW_JS, name)


def dismiss(s):
    """Close the app's message box (OK button) if one is open; returns its text."""
    try:
        ok = s.page.get_by_role("button", name="OK", exact=True)
        if ok.count() and ok.first.is_visible():
            txt = ok.first.locator("xpath=ancestor::div[2]").inner_text()[:160].replace(chr(10), " ")
            ok.first.click(); s.page.wait_for_timeout(400)
            return txt
    except Exception:
        pass
    return ""


def confirm(s):
    """Press the confirming button of an open confirm box (not inside <main>)."""
    import re as _re
    for nm in ("Yes", "Delete", "Remove", "Confirm", "OK"):
        b = s.page.get_by_role("button", name=_re.compile("^" + nm, _re.I)).last
        try:
            if b.count() and b.is_visible() and not b.evaluate("e => !!e.closest('main') && !e.closest('[role=dialog],[role=alertdialog]')"):
                t = b.inner_text(); b.click(); s.page.wait_for_timeout(1500); return t
        except Exception:
            pass
    return ""
