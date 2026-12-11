"""usage: python explore.py <role> <out-name> <path> [path...]  -> qa/tmp/dst_<out>.json : text, forms, api calls per page (learning pass, no writes)"""
import sys, json
from common import *
role, out, paths = sys.argv[1], sys.argv[2], sys.argv[3:]
res = {}
with sync_playwright() as pw:
    if role in ENV.get("x", "") or role.startswith("QA_"):
        s = Session(pw, role, ENV[role + "_EMAIL"], ENV[role + "_PASSWORD"])
    else:
        s = Session(pw, role)
    for p in paths:
        s.mark()
        try:
            click = None
            if "::" in p: p0, click = p.split("::")
            else: p0 = p
            s.go(p0); s.page.wait_for_timeout(1500)
            dlg = None
            if click:
                s.page.get_by_role("button", name=click).first.click(); s.page.wait_for_timeout(1500)
                dlg = s.page.evaluate("""() => { const d=document.querySelector('[role=dialog]')||document.querySelector('main'); return {text:d.innerText.slice(0,1500), inputs:[...d.querySelectorAll('input:not([type=hidden]),select,textarea,[role=combobox],button')].map(e=>({tag:e.tagName.toLowerCase(),type:e.type,ph:e.placeholder,aria:e.getAttribute('aria-label'),t:(e.innerText||'').trim().slice(0,30),req:e.required,max:e.maxLength>0?e.maxLength:undefined, lab:(e.closest('div')?.querySelector('label')?.innerText||'').slice(0,30)}))} }""")
            links = s.page.evaluate("() => [...document.querySelectorAll('main a[href]')].map(a => a.getAttribute('href')).filter(h => h && !h.startsWith('#')).slice(0,60)")
            res[p] = {"url": s.page.url.replace(ADMIN, ""), "text": s.text()[:2500], "form": s.form_dump(), "api": sorted(set(s.api)), "console": s.console[:5], "links": links, "dlg": dlg}
        except Exception as e:
            res[p] = {"error": str(e)[:300]}
    s.close()
(TMP / f"dst_{out}.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
for p, r in res.items():
    print("=====", p, "->", r.get("url"), r.get("error", ""))
    if "text" in r:
        print("TEXT:", " / ".join(t.strip() for t in r["text"].splitlines() if t.strip())[:1100])
        print("INPUTS:", json.dumps(r["form"]["inputs"])[:900])
        print("BUTTONS:", r["form"]["buttons"][:45])
        print("API:", [a for a in r["api"] if not a.endswith(" 200")][:12], "n200=", len([a for a in r["api"] if a.endswith(" 200")]))
        print("LINKS:", r["links"][:25])
        if r.get("dlg"): print("DIALOG:", r["dlg"]["text"].replace(chr(10)," / ")[:700]); print("DLG-INPUTS:", json.dumps(r["dlg"]["inputs"])[:1800])
