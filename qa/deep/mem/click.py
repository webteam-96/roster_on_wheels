"""Recon: python click.py <role|club_tcv> <path> [button text ...]  -> after the page and after each click, compact dump of the open dialog (or main)."""
import sys, json, re
from common import session, sync_playwright, open_club
JS = """() => { const vis = e => !!(e.offsetWidth || e.offsetHeight);
 const dl = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter(vis).pop(); const root = dl || document.querySelector('main') || document.body;
 const lab = e => ((e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest('label') || e.closest('div')?.querySelector('label') || {}).innerText || e.getAttribute('aria-label') || '';
 return { where: dl ? 'DIALOG: ' + dl.innerText.slice(0, 500).split(String.fromCharCode(10)).join(' | ') : 'MAIN',
  inputs: [...root.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).map(e => `${e.tagName.toLowerCase()}:${e.type}|${lab(e).trim().slice(0,30).split(String.fromCharCode(10)).join(' ')}|ph=${e.placeholder||''}|max=${e.maxLength>0?e.maxLength:''}|req=${e.required}` + (e.tagName==='SELECT' ? '|opts=' + [...e.options].slice(0,8).map(o=>o.text).join(',') : '')),
  buttons: [...root.querySelectorAll('button,a[href],[role=tab],[role=menuitem]')].filter(vis).map(e => (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0,30)).filter(Boolean) }; }"""
role = sys.argv[1]
with sync_playwright() as pw:
    s = session(pw, "super_admin" if role == "club_tcv" else role); p = s.page
    if role == "club_tcv":
        open_club(p)
    s.go("/" + sys.argv[2].lstrip("/")); p.wait_for_timeout(2000)
    for b in [None] + sys.argv[3:]:
        if b:
            if b.startswith("GO:"):
                s.go("/" + b[3:].lstrip("/")); p.wait_for_timeout(2000); d = p.evaluate(JS); print("=== at", b, "|", p.url[-70:], "|", p.locator("main").inner_text()[:int(700)].replace(chr(10), " | "))
                for i in d["inputs"][:45]:
                    print("   ", i)
                print("    BTN", d["buttons"][:50]); continue
            if b == "ESC":
                p.keyboard.press("Escape"); p.wait_for_timeout(500); continue
            s.mark()
            try:
                p.locator(f'button:has-text("{b}"), [role=tab]:has-text("{b}"), a:has-text("{b}"), [role=menuitem]:has-text("{b}"), button[aria-label*="{b}"]').locator("visible=true").first.click(timeout=8000)
            except Exception as e:
                print("!! cannot click", b, str(e)[:100]); continue
            p.wait_for_timeout(1800)
        d = p.evaluate(JS)
        print("=== after", b or "load", "|", s.calls(False)[-300:] if b else "", "|", d["where"][:600])
        for i in d["inputs"][:40]:
            print("   ", i)
        print("    BTN", d["buttons"][:60])
    s.close()
