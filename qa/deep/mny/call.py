"""Hand re-check tool: one signed-in tab, calls run one after another.
usage: python call.py <role> "<METHOD> <path> [json body]" ...   (prefix the path with RAW: to print the first bytes of a file answer)"""
import sys, json
from common import *

with sync_playwright() as pw:
    s = Session(pw, sys.argv[1]); s.go("/")
    for c in sys.argv[2:]:
        m, path, *body = c.split(" ", 2)
        if path.startswith("RAW:"):
            out = s.page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, new TextDecoder('latin1').decode(b.slice(0, 400))]; }""", path[4:])
        else:
            out = api(s, m, path, json.loads(body[0]) if body else None)
        print(m, path, "->", out[0], str(out[1:])[:700])
    s.close()
