"""usage: python dlg.py <role> <path> <button text> [nth]   Opens a page, clicks a button, prints the dialog / page that opens (no save)."""
import sys, json
from common import *

DUMP = """() => { const vis = e => !!(e.offsetWidth || e.offsetHeight);
  const root = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter(vis).pop() || document.querySelector('main') || document.body;
  const lab = e => { const id = e.id && document.querySelector(`label[for="${e.id}"]`); const w = e.closest('label'); const prev = e.closest('div')?.querySelector('label'); return ((id||w||prev)?.innerText || '').trim().slice(0,40); };
  return { where: root.getAttribute('role') || root.tagName, text: root.innerText.replace(/\\n+/g, ' | ').slice(0, 1800),
    inputs: [...root.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(e => vis(e) || e.type === 'file').map(e => ({tag: e.tagName.toLowerCase(), type: e.type, name: e.name, ph: e.placeholder, label: lab(e), val: (e.value || '').slice(0, 30), min: e.min, max: e.max, maxlen: e.maxLength > 0 ? e.maxLength : undefined, opts: e.tagName==='SELECT' ? [...e.options].slice(0,8).map(o=>o.text) : undefined})),
    buttons: [...root.querySelectorAll('button, a[href]')].filter(vis).map(e => (e.innerText||e.getAttribute('aria-label')||e.title||'').trim().slice(0,40)).filter(Boolean) }; }"""

if __name__ == "__main__":
    with sync_playwright() as pw:
        s = Session(pw, sys.argv[1]); p = s.page
        s.go(sys.argv[2]); p.wait_for_timeout(2500)
        for btn in sys.argv[3:]:
            name, _, nth = btn.partition("#")
            s.mark()
            loc = p.get_by_role("button", name=name).or_(p.get_by_role("link", name=name)).or_(p.get_by_role("tab", name=name)).or_(p.get_by_text(name, exact=True))
            loc.nth(int(nth or 0)).click(); p.wait_for_timeout(2500)
            d = p.evaluate(DUMP)
            print("===== after click", btn, "->", p.url.replace(ADMIN, ""), "| calls:", "; ".join(sorted(set(s.api)))[:700])
            print("WHERE:", d["where"], "TEXT:", d["text"])
            print("INPUTS:", json.dumps([{k: v for k, v in i.items() if v} for i in d["inputs"]])[:2200])
            print("BUTTONS:", d["buttons"][:80])
        s.close()
