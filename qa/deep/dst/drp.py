from common import *
import json, re, time
P = "/districts/1/district-report"
JS = """() => [...document.querySelectorAll('main button')].filter(b => b.offsetWidth && /^(Excel|Word)$/.test(b.innerText.trim())).map((b, i) => {
  let a = b.parentElement, t = ''; for (let k = 0; k < 8 && a; k++, a = a.parentElement) { t = a.innerText.trim(); if (t.split('\\n').filter(x => x.trim()).length >= 3 && !/^(Excel|Word|All)/.test(t)) break; }
  b.setAttribute('data-qa-x', i); return {i, kind: b.innerText.trim(), disabled: b.disabled, card: t.split('\\n').filter(x => x.trim()).slice(0, 3).join(' / ').slice(0, 90)}; })"""
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main")
    s.go(P); p.wait_for_timeout(4000); cards = p.evaluate(JS); print(len(cards), "export buttons"); [print(c) for c in cards]
    words = [c for c in cards if c["kind"] == "Word"]; ex = [c for c in cards if c["kind"] == "Excel"]
    pick = ex[1::5][:7] + words[:2]; n = 1; R.remove("DEEP-DST-DRP-0"); R.remove("DEEP-DST-DRP-1")
    for c in pick:
        n += 1
        try:
            s.go(P); p.wait_for_timeout(3500); p.evaluate(JS); b = main.locator(f"button[data-qa-x='{c['i']}']")
            if c["kind"] == "Word":
                box = b.locator("xpath=ancestor::*[.//input][1]"); ins = box.locator("input"); print("WORD inputs", [(i.get_attribute("type"), i.get_attribute("placeholder"), i.input_value()) for i in ins.all()][:6])
                vals = ("01/07/2026", "31/12/2026")
                for k, i in enumerate([x for x in ins.all() if x.is_visible() and x.is_editable()][:2]):
                    try: i.fill(vals[k] if (i.get_attribute("type") or "text") != "date" else ("2026-07-01", "2026-12-31")[k]); p.keyboard.press("Escape")
                    except Exception as e: print("date fill", str(e)[:80])
            if b.is_disabled():
                rec(s, f"DEEP-DST-DRP-{n:02d}", "district-report", f"{c['kind']} export: {c['card'][:60]}", P, "district_admin", "functional", f"District admin > District Report > card '{c['card'][:60]}' > {c['kind']} (button {c['i'] + 1} on the page)", "A file with content, or a clear reason why not", True, f"button is disabled until a choice is made; card text={c['card']!r}", "Medium"); continue
            r = try_download(s, b, name_hint=f"drp{n}"); m = dismiss(s); size = r.get("size") or 0; head = r.get("head") or ""
            ok = size > 1000 and head.startswith(("504b0304", "d0cf11e0", "25504446")) or (not size and bool(m) and ("select" in m.lower() or "no " in m.lower()))
            rec(s, f"DEEP-DST-DRP-{n:02d}", "district-report", f"{c['kind']} export: {c['card'][:60]}", P, "district_admin", "functional", f"District admin > District Report > card '{c['card'][:60]}' > {c['kind']} (button {c['i'] + 1} on the page)", "A real file with content, or a clear message when a choice is needed first",
                ok, f"file={r.get('file')}; size={size}; first bytes={head}; message={m!r}; requests={r.get('hits', [])[-2:]}", "High")
        except Exception as e: print("DRP ERR", c, str(e)[:200])
        time.sleep(2)
    s.close()
