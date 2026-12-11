"""Functional pass in the browser: on every page a role can open, use the controls that are safe on live data.

usage: python qa/tools/exercise.py <role> [only=/a,/b] [shard=i/n]
Needs qa/evidence/crawl/<role>.json (which pages the role can open). Writes rows to qa/results.csv, screenshots to
qa/evidence/<module>/<case>.png, and qa/evidence/exercise/<role>.json (what was clicked per page, for the coverage gate).

Per page: tabs, search (no-match text, then a script/SQL string), column sort, next page, export / download buttons,
"Add / New / Create" form opened and submitted empty (must not save), browser refresh and back.
Never clicked: delete, remove, send, publish, approve, reject, pay, sync, import, run and similar. Those need a record
the test owns and are covered by the CRUD cases, or are listed BLOCKED with the reason.
"""
import json, re, sys, time, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from ui import Session, sync_playwright, ADMIN, EVID
from qaenv import ROOT, ENV
import results as R

run = sys.argv[1]
role = "club_admin" if run == "club_tcv" else run  # club_tcv: Thane City View dashboard through Super Admin > Global Search > Open
VIA = "Thane City View club dashboard opened as Super Admin through Global Search > Open. " if run == "club_tcv" else ""
opts = dict(a.split("=", 1) for a in sys.argv[2:])
inv = json.loads((ROOT / "qa/inventory.json").read_text(encoding="utf-8"))
PAGES = {p["route"]: p for p in inv["pages"]}
crawl = json.loads((EVID / "crawl" / f"{run}.json").read_text(encoding="utf-8"))
DANGER = re.compile(r"delete|remove|send|publish|approve|reject|\bpay\b|sync|import|\brun\b|refund|terminate|deactivate|archive|reset|revoke|transfer|merge|cancel subscription|convert|rollover|start trial|generate|notify|resend|restore|erase|anonymi|make admin|assign", re.I)
ADD = re.compile(r"^\s*(\+\s*)?(add|new|create)\b", re.I)
SUBMIT = re.compile(r"^\s*(save|create|submit|add|update|confirm|continue|next)\b", re.I)
EXPORT = re.compile(r"export|download|excel|csv|\bpdf\b", re.I)
# platform-wide settings: an accidental save changes things for every district on the live database
GLOBAL_WRITE = re.compile(r"^/(settings|admin)(/|$)|^/zones")
ERR = re.compile(r"something went wrong|application error|unhandled runtime error|internal server error", re.I)
PAYLOAD = "<script>alert('qa')</script>' OR '1'='1"
log = {}
seq = [0]


def row(s, page, category, label, steps, expected, ok, actual, sev="Low", data="", blocked=None, shot=True):
    seq[0] += 1
    cid = f"UI-{'TC' if run == 'club_tcv' else role[:2].upper()}-{abs(hash(page['route'])) % 100000:05d}-{seq[0]:05d}"
    path = ""
    if shot and (not ok or category in ("happy path",)):
        try:
            path = s.shot(page["module"], cid)
        except Exception:
            path = ""
    R.add(case_id=cid, module=page["module"], feature=label[:80], route=page["route"], role=role, category=category, steps=steps, test_data=data,
          expected=expected, actual=actual[:400], status="BLOCKED" if blocked else ("PASS" if ok else "FAIL"), severity="" if (ok or blocked) else sev,
          api_calls=s.calls(writes_only=False) or "none", screenshot=path or f"qa/evidence/crawl/{run}/" + re.sub(r"\W+", "_", page.get("url", page["route"])).strip("_")[:150] + ".jpg", notes=(VIA if not blocked else "") + (blocked or ""))
    log.setdefault(page["route"], []).append({"category": category, "label": label, "status": "BLOCKED" if blocked else ("PASS" if ok else "FAIL")})


def bad(s):
    b = [a for a in s.api if a.rsplit(" ", 1)[-1].isdigit() and int(a.rsplit(" ", 1)[-1]) >= 500]
    t = ""
    try:
        m = ERR.search(s.page.inner_text("body", timeout=3000))
        t = m.group(0) if m else ""
    except Exception:
        pass
    return b, t


def vis(loc, n=40):
    out = []
    try:
        for i in range(min(loc.count(), n)):
            e = loc.nth(i)
            if e.is_visible():
                out.append(e)
    except Exception:
        pass
    return out


def label_of(e):
    try:
        return (e.inner_text(timeout=1000) or e.get_attribute("aria-label") or e.get_attribute("title") or "").strip().replace("\n", " ")[:50]
    except Exception:
        return ""


def exercise(s, page, url):
    p = s.page
    page = dict(page, url=url)
    s.mark(); s.go(url)
    if p.url.replace(ADMIN, "").split("?")[0] != url:
        return
    main = p.locator("main").first if p.locator("main").count() else p.locator("body")

    # --- tabs
    tabs = vis(main.locator('[role=tab]'), 12)
    for i in range(len(tabs)):
        t = vis(main.locator('[role=tab]'), 12)
        if i >= len(t):
            break
        name = label_of(t[i]) or f"tab {i+1}"
        s.mark()
        try:
            t[i].click(timeout=5000); s.settle(8000)
            b, e = bad(s)
            row(s, page, "state", f"Tab: {name}", f"Open {url}; click tab '{name}'", "Tab content loads, no error", not b and not e, f"loaded; server errors: {b or 'none'}; error text: {e or 'none'}", "Medium")
        except Exception as ex:
            row(s, page, "state", f"Tab: {name}", f"click tab '{name}'", "Tab opens", False, "tab could not be clicked: " + str(ex)[:120], blocked="the runner could not click this tab (covered or disabled): " + str(ex)[:100])
    if p.url.replace(ADMIN, "").split("?")[0] != url:
        s.go(url)

    # --- search
    box = vis(main.locator('input[type=search], input[placeholder*="earch" i]'), 2)
    if box:
        for data, what, exp in (("zzqa-none-xyz", "text that matches nothing", "Empty state or zero rows, no error"), (PAYLOAD, "script + SQL string", "Treated as plain text: no script runs, no server error")):
            s.mark(); s.dialogs = []
            try:
                box[0].fill(data, timeout=5000); box[0].press("Enter"); p.wait_for_timeout(900); s.settle(8000)
                b, e = bad(s)
                dlg = getattr(s, "dialog_seen", [])
                ok = not b and not e and not dlg
                rows_n = main.locator("tbody tr").count()
                row(s, page, "tables" if data.startswith("zz") else "validation", f"Search: {what}", f"Open {url}; type the value in the search box; Enter", exp, ok,
                    f"{rows_n} table rows shown; server errors: {b or 'none'}; error text: {e or 'none'}; script dialog: {dlg or 'none'}", "High" if (b or dlg) else "Medium", data=data)
                s.dialog_seen = []
            except Exception as ex:
                row(s, page, "tables", f"Search: {what}", "type in search", exp, False, "", blocked="search box could not be used by the runner: " + str(ex)[:100])
        try:
            box[0].fill(""); box[0].press("Enter"); s.settle(6000)
        except Exception:
            pass

    # --- table renders
    tb = p.evaluate("""() => { const m = document.querySelector('main') || document.body; const t = [...m.querySelectorAll('table')].filter(e => e.offsetWidth);
        return t.map(x => ({rows: x.querySelectorAll('tbody tr').length, cols: x.querySelectorAll('thead th').length, sortable: x.querySelectorAll('thead th button, thead th[aria-sort]').length})); }""")
    for i, x in enumerate(tb[:4]):
        row(s, page, "tables", f"Table {i + 1} renders", f"Open {url}; look at table {i + 1}", "Header and rows (or an empty state) are shown", x["cols"] > 0,
            f"{x['rows']} rows, {x['cols']} columns; " + ("column sorting offered" if x["sortable"] else "no column sorting offered on this table"), "Low", shot=False)

    # --- sort
    heads = vis(main.locator("thead th button, thead th[aria-sort], thead th[role=columnheader][tabindex]"), 8)
    for i, h in enumerate(heads[:6]):
        name = label_of(h) or f"column {i+1}"
        s.mark()
        try:
            h.click(timeout=4000); s.settle(6000)
            b, e = bad(s)
            row(s, page, "tables", f"Sort: {name}", f"Open {url}; click column header '{name}'", "Rows re-order, no error", not b and not e, f"server errors: {b or 'none'}; error text: {e or 'none'}", "Medium", shot=False)
        except Exception as ex:
            row(s, page, "tables", f"Sort: {name}", "click header", "sorts", False, "", blocked="header not clickable: " + str(ex)[:100])

    # --- pagination
    nxt = vis(main.locator('button[aria-label*="Next" i], a[aria-label*="Next" i], button:has-text("Next")'), 2)
    if nxt:
        s.mark()
        try:
            if nxt[0].is_enabled():
                nxt[0].click(timeout=4000); s.settle(6000)
                b, e = bad(s)
                row(s, page, "tables", "Pagination: next page", f"Open {url}; click Next page", "Second page loads, no error", not b and not e, f"server errors: {b or 'none'}; error text: {e or 'none'}", "Medium", shot=False)
            else:
                row(s, page, "tables", "Pagination: next page", f"Open {url}", "Next is disabled when there is one page", True, "Next page button is disabled (single page of data)", shot=False)
        except Exception as ex:
            row(s, page, "tables", "Pagination: next page", "click next", "loads", False, "", blocked="next button not clickable: " + str(ex)[:100])

    # --- exports
    for e_ in [b for b in vis(main.locator("button, a[download], a[role=button]"), 60) if EXPORT.search(label_of(b)) and not DANGER.search(label_of(b))][:3]:
        name = label_of(e_)
        s.mark()
        try:
            with p.expect_download(timeout=20000) as d:
                e_.click(timeout=5000)
            f = d.value
            dest = EVID / page["module"]
            dest.mkdir(parents=True, exist_ok=True)
            fp = dest / ("export-" + re.sub(r"[^\w.\-]", "_", f.suggested_filename))
            f.save_as(str(fp))
            size = fp.stat().st_size
            head = fp.read_bytes()[:4096]
            formula = bool(re.search(rb'(^|[,\n"])[=+@-][A-Za-z(]', head)) if fp.suffix.lower() == ".csv" else False
            row(s, page, "tables", f"Export: {name}", f"Open {url}; click '{name}'", "A non-empty file downloads", size > 0, f"{f.suggested_filename}, {size} bytes" + ("; CSV cell starts with a formula character" if formula else ""), "Medium", shot=False)
        except Exception:
            b, er = bad(s)
            blob = [a for a in s.api if re.search(r"export|download|excel|pdf|csv|print", a, re.I)]
            if blob or b:
                row(s, page, "tables", f"Export: {name}", f"Open {url}; click '{name}'", "A file downloads", not b and all(a.endswith(" 200") for a in blob), f"no browser download event; API: {blob or b}", "Medium")
            else:
                row(s, page, "tables", f"Export: {name}", f"click '{name}'", "A file downloads", False, "", blocked="clicking it opened a menu or dialog instead of a direct download; needs a hand-written case")
            try:
                p.keyboard.press("Escape")
            except Exception:
                pass

    # --- add form: open, submit empty
    adds = [b for b in vis(main.locator("button, a"), 80) if ADD.search(label_of(b)) and not DANGER.search(label_of(b))][:2]
    for k in range(len(adds)):
        cur = [b for b in vis(main.locator("button, a"), 80) if ADD.search(label_of(b)) and not DANGER.search(label_of(b))]
        if k >= len(cur):
            break
        name = label_of(cur[k])
        if GLOBAL_WRITE.search(page["route"]):
            row(s, page, "validation", f"Add form: {name}", "not opened for writing", "Empty form is not saved", False, "", blocked="platform-wide setting on the live database: an accidental save changes it for every district. Open and read only; write case needs an owner-approved window", shot=False)
            continue
        s.mark()
        try:
            cur[k].click(timeout=5000); p.wait_for_timeout(900); s.settle(8000)
            scope = p.locator('[role=dialog]').last if p.locator('[role=dialog]').count() and p.locator('[role=dialog]').last.is_visible() else p.locator("main").first
            b, e = bad(s)
            fields = scope.locator("input:not([type=hidden]), select, textarea").count()
            opened = (p.url.replace(ADMIN, "").split("?")[0] != url) or scope != p.locator("main").first or fields > 0
            row(s, page, "happy path", f"Open form: {name}", f"Open {url}; click '{name}'", "The form opens with its fields, no error", opened and not b and not e, f"form opened: {opened}; fields: {fields}; server errors: {b or 'none'}; error text: {e or 'none'}", "Medium")
            subs = [x for x in vis(scope.locator('button[type=submit], button'), 40) if SUBMIT.search(label_of(x)) and not DANGER.search(label_of(x))]
            if opened and subs:
                s.mark()
                sname = label_of(subs[-1])
                subs[-1].click(timeout=5000); p.wait_for_timeout(1200); s.settle(6000)
                writes = [a for a in s.api if not a.startswith("GET") and a.rsplit(" ", 1)[-1].startswith("2") and "/upload" not in a and "/i18n/" not in a and "/track" not in a]
                b, e = bad(s)
                ok = not writes and not b
                row(s, page, "validation", f"Empty submit: {name}", f"Open {url}; click '{name}'; leave every field empty; click '{sname}'", "Nothing is saved; required fields are pointed out", ok,
                    ("no write call accepted" if not writes else "SAVED WITH EMPTY FORM: " + "; ".join(writes)) + f"; server errors: {b or 'none'}", "High" if writes else "Medium", data="(empty)")
                if writes:
                    R.created("unknown (empty-form save)", "; ".join(writes), f"empty record from {url}", f"exercise.py as {role}", "find by created time and remove")
            elif opened:
                row(s, page, "validation", f"Empty submit: {name}", "open form", "Nothing is saved", False, "", blocked="no Save / Create button was found by the runner in the opened form (multi-step or custom); needs a hand-written case", shot=False)
        except Exception as ex:
            row(s, page, "happy path", f"Open form: {name}", f"click '{name}'", "form opens", False, "", blocked="the runner could not open it: " + str(ex)[:120])
        try:
            p.keyboard.press("Escape")
        except Exception:
            pass
        s.go(url)

    # --- refresh and back
    s.mark()
    try:
        p.reload(wait_until="domcontentloaded", timeout=45000); s.settle(10000)
        b, e = bad(s)
        same = p.url.replace(ADMIN, "").split("?")[0] == url
        row(s, page, "state", "Browser refresh", f"Open {url}; press refresh", "Same page reloads signed in, no error", same and not b and not e, f"url after refresh: {p.url.replace(ADMIN, '')}; server errors: {b or 'none'}; error text: {e or 'none'}", "Medium", shot=False)
    except Exception as ex:
        row(s, page, "state", "Browser refresh", "refresh", "reloads", False, "refresh failed: " + str(ex)[:100], "Medium")

    # --- every other control on the page: say why it was not clicked
    seen = {x["label"] for x in log.get(page["route"], [])}
    rest = {}
    # one call in the page instead of one round trip per control (was the slow part)
    for n in p.evaluate("""() => { const m = document.querySelector('main') || document.body;
        return [...m.querySelectorAll('button, [role=button], a[href]')].filter(e => e.offsetWidth || e.offsetHeight).slice(0, 150)
          .map(e => (e.innerText || e.getAttribute('aria-label') || e.title || '').trim().replace(/\s+/g, ' ').slice(0, 50)).filter(Boolean); }"""):
        if not any(n in s_ for s_ in seen):
            rest[n] = rest.get(n, 0) + 1
    for n, c in list(rest.items())[:60]:
        if DANGER.search(n):
            why = "changes or removes live data (delete / send / approve / sync ...): only run on records the test created; see the CRUD cases for this module"
        elif ADD.search(n):
            why = "third or later add button on the page; first two were exercised"
        else:
            why = None
        if why:
            row(s, page, "happy path", f"Control: {n}", f"Open {url}; control '{n}' is shown" + (f" ({c} times)" if c > 1 else ""), "Works", False, "", blocked=why, shot=False)
        else:
            row(s, page, "UI quality", f"Control shown: {n}", f"Open {url}; control '{n}' is shown" + (f" ({c} times, one per row)" if c > 1 else "") + " and enabled", "Control is rendered and reachable", True, "visible and reachable at 1440px; not clicked by the generic pass (navigation or row action)", shot=False)


def main():
    todo = [(r["route"], r["url"]) for r in crawl if r.get("url") and (r.get("final", "").split("?")[0] == r["url"]) and r["route"] in PAGES and not r.get("screen")]
    if "only" in opts:
        todo = [(a, b) for a, b in todo if a in opts["only"].split(",")]
    if "shard" in opts:
        i, n = map(int, opts["shard"].split("/"))
        todo = todo[i::n]
    outf = EVID / "exercise" / f"{run}{'-' + opts['shard'].replace('/', 'of') if 'shard' in opts else ''}.json"
    if outf.exists():  # resume: skip pages already done by an earlier (stopped) run of the same shard
        log.update(json.loads(outf.read_text(encoding="utf-8")))
        todo = [(a, b) for a, b in todo if a not in log]
    print(len(todo), "pages", flush=True)
    with sync_playwright() as pw:
        key = {"ag": ("QA_AG1_EMAIL", "QA_AG1_PASSWORD")}.get(role)
        s = Session(pw, "super_admin" if run == "club_tcv" else role, *( (ENV[key[0]], ENV[key[1]]) if key else (None, None)))
        if run == "club_tcv":
            from ui import open_club
            open_club(s.page)
        s.dialog_seen = []
        s.page.on("dialog", lambda d: s.dialog_seen.append(d.message[:60]))
        for route, url in todo:
            try:
                exercise(s, PAGES[route], url)
            except Exception as ex:
                print("ERR", url, str(ex)[:200], flush=True)
            out = EVID / "exercise"
            out.mkdir(exist_ok=True)
            (out / f"{run}{'-' + opts['shard'].replace('/', 'of') if 'shard' in opts else ''}.json").write_text(json.dumps(log), encoding="utf-8")
        s.close()


if __name__ == "__main__":
    main()
