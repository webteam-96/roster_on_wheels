"""Look at screens before scripting them: python explore.py <role> <path> [<path> ...]  (prefix a path with m: for 390 width is not supported; use role 'club_tcv' for Thane City View)."""
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
from common import Session, sync_playwright, ADMIN, open_club
role = sys.argv[1]
with sync_playwright() as pw:
    s = Session(pw, "super_admin" if role == "club_tcv" else role)
    if role == "club_tcv":
        open_club(s.page)
    for path in sys.argv[2:]:
        s.mark()
        try:
            s.go(path); s.page.wait_for_timeout(1500)
        except Exception as ex:
            print("ERR", path, str(ex)[:150]); continue
        print("=====", path, "->", s.page.url.replace(ADMIN, ""))
        print("API:", "; ".join(sorted(set(s.api)))[:1200])
        try:
            print("TEXT:", " / ".join(l.strip() for l in s.page.inner_text("main").splitlines() if l.strip())[:1500])
        except Exception:
            print("TEXT(body):", s.text()[:800])
        d = s.form_dump()
        print("INPUTS:", json.dumps(d["inputs"], ensure_ascii=False)[:1800])
        print("BUTTONS:", " | ".join(dict.fromkeys(d["buttons"]))[:1200])
        if s.console: print("CONSOLE:", s.console[:4])
    s.close()
