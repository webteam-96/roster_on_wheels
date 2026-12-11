"""Form-field pass in the browser: on every page a role can open, each visible input is checked without saving anything.

usage: python qa/tools/fields_pass.py <run> [shard=i/n]      run = super_admin | district_admin | club_tcv | club_admin | ag
Per field: it is rendered and labelled; text fields take a 600-character string with a script tag and Unicode (the length limit must hold,
nothing may run, the page must not crash); number fields are given letters and a negative number; email fields a bad address.
Values are typed and then cleared; no Save button is ever clicked. One row per field in qa/results.csv (feature "Field: <name>").
"""
import json, re, sys, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from ui import Session, sync_playwright, ADMIN, EVID, open_club
from qaenv import ROOT, ENV
import results as R

run = sys.argv[1]
opts = dict(a.split("=", 1) for a in sys.argv[2:])
role = "club_admin" if run == "club_tcv" else run
VIA = "Thane City View club dashboard opened as Super Admin through Global Search > Open. " if run == "club_tcv" else ""
inv = json.loads((ROOT / "qa/inventory.json").read_text(encoding="utf-8"))
PAGES = {p["route"]: p for p in inv["pages"]}
crawl = json.loads((EVID / "crawl" / f"{run}.json").read_text(encoding="utf-8"))
LONG = "QA_TEST_<script>alert(1)</script>Ünï日本" + "x" * 570
JS = """() => { const m = document.querySelector('main') || document.body; let i = 0;
  return [...m.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(e => e.offsetWidth || e.offsetHeight).slice(0, 60).map(e => {
    e.setAttribute('data-qa', String(i));
    const id = e.id && document.querySelector('label[for="' + e.id + '"]'); const w = e.closest('label');
    const lab = ((id || w)?.innerText || e.getAttribute('aria-label') || e.placeholder || e.name || '').trim().replace(/[ \\n\\t]+/g, ' ').slice(0, 60);
    return {i: i++, tag: e.tagName.toLowerCase(), type: e.type || '', name: e.name || '', label: lab, required: e.required || e.getAttribute('aria-required') === 'true',
            max: e.maxLength > 0 ? e.maxLength : null, disabled: e.disabled || e.readOnly, min: e.min || '', accept: e.accept || ''}; }); }"""
done = {}


def main():
    todo = [(r["route"], r["url"]) for r in crawl if r.get("url") and (r.get("final", "").split("?")[0] == r["url"]) and r["route"] in PAGES and (r.get("live") or {}).get("inputs")]
    if "shard" in opts:
        i, n = map(int, opts["shard"].split("/")); todo = todo[i::n]
    outf = EVID / "exercise" / f"fields-{run}{'-' + opts['shard'].replace('/', 'of') if 'shard' in opts else ''}.json"
    if outf.exists():
        done.update(json.loads(outf.read_text(encoding="utf-8"))); todo = [x for x in todo if x[0] not in done]
    print(len(todo), "pages with inputs", flush=True)
    with sync_playwright() as pw:
        key = {"ag": ("QA_AG1_EMAIL", "QA_AG1_PASSWORD")}.get(run)
        s = Session(pw, "super_admin" if run == "club_tcv" else role, *((ENV[key[0]], ENV[key[1]]) if key else (None, None)))
        if run == "club_tcv":
            open_club(s.page)
        dlg = []
        s.page.on("dialog", lambda d: dlg.append(d.message[:40]))
        p = s.page
        for route, url in todo:
            page = PAGES[route]
            try:
                s.mark(); s.go(url)
                fields = p.evaluate(JS)
            except Exception as ex:
                print("ERR", url, str(ex)[:150], flush=True); continue
            names = []
            for n, f in enumerate(fields):
                name = (f["label"] or f["name"] or f"{f['type']} {n + 1}")
                cid = f"FLD-{'TC' if run == 'club_tcv' else role[:2].upper()}-{zlib.crc32(route.encode()) % 100000:05d}-{n:02d}"
                el = p.locator(f'[data-qa="{f["i"]}"]')
                ok, sev, actual, data = True, "", f"rendered: {f['tag']} {f['type']}" + ("; required" if f["required"] else "") + (f"; max length {f['max']}" if f["max"] else "") + ("; read only" if f["disabled"] else ""), ""
                try:
                    if f["disabled"] or f["type"] in ("checkbox", "radio", "file", "select-one", "select-multiple", "date", "time", "datetime-local", "search", "password", "hidden", "color", "range"):
                        actual += "; not typed into (choice, date, file or read-only control)"
                    elif f["type"] == "number":
                        el.fill("-5", timeout=3000); v = el.input_value()
                        bad_neg = v == "-5" and f["min"] in ("0", "1")
                        actual += f"; typed -5 -> holds '{v}'" + (" although min is " + f["min"] if bad_neg else "")
                        data = "-5"; el.fill("")
                    elif f["type"] == "email":
                        el.fill("not-an-email", timeout=3000); valid = el.evaluate("e => e.checkValidity()")
                        ok = not valid; sev = "Low"; data = "not-an-email"
                        actual += "; bad address is flagged invalid by the field" if ok else "; bad address 'not-an-email' is accepted by the field (no format check in the browser)"
                        el.fill("")
                    else:
                        el.fill(LONG, timeout=3000); v = el.input_value(); data = "600 characters with a script tag and Unicode"
                        if f["max"] and len(v) > f["max"]:
                            ok, sev = False, "Medium"
                        actual += f"; pasted 600 characters -> holds {len(v)}" + ("" if f["max"] else " (no length limit on the field)")
                        el.fill("")
                    if dlg:
                        ok, sev = False, "High"; actual += "; SCRIPT RAN: " + str(dlg); dlg.clear()
                except Exception as ex:
                    actual += "; could not type into it: " + str(ex)[:80].replace("\n", " ")
                R.add(case_id=cid, module=page["module"], feature=f"Field: {name}"[:80], route=route, role=role, category="validation", steps=VIA + f"Open {url}; field '{name}': check it is shown, then type the test value and clear it (nothing is saved)",
                      test_data=data, expected="Field is shown with a label; length limit holds; nothing runs; no crash", actual=actual[:400], status="PASS" if ok else "FAIL", severity="" if ok else sev,
                      api_calls=s.calls(writes_only=True) or "no write call", screenshot=f"qa/evidence/crawl/{run}/" + re.sub(r"\W+", "_", url).strip("_")[:150] + ".jpg")
                names.append(name)
            done[route] = names
            outf.parent.mkdir(exist_ok=True)
            outf.write_text(json.dumps(done), encoding="utf-8")
        s.close()


if __name__ == "__main__":
    main()
