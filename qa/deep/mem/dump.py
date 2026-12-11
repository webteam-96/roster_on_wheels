"""Recon: python dump.py <role|club_tcv> <path> [path...]  -> form fields, buttons, and first text of each page."""
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
from common import session, sync_playwright, open_club
role = sys.argv[1]
with sync_playwright() as pw:
    s = session(pw, "super_admin" if role == "club_tcv" else role)
    if role == "club_tcv":
        open_club(s.page)
    for path in ["/" + a.lstrip("/") for a in sys.argv[2:]]:
        s.mark(); s.go(path); s.page.wait_for_timeout(1500)
        print("=====", path, "->", s.page.url)
        print("API:", "; ".join(sorted(set(s.api)))[:1500])
        d = s.form_dump()
        for i in d["inputs"]:
            print("  IN", json.dumps({k: v for k, v in i.items() if v not in (None, "", False)}, ensure_ascii=False))
        print("  BTN", d["buttons"][:70])
        print("  TXT", " | ".join(l.strip() for l in s.text().splitlines() if l.strip())[:int(1200)])
    s.close()
