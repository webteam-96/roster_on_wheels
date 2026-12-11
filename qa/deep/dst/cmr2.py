"""CMR re-check by hand: preview Download PDF / Word with a long wait; first-version editor Members Info step."""
import re
from common import *
C = "31753"
R.remove("DEEP-DST-CMR-05"); R.remove("DEEP-DST-CMR-06"); 
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    for cid, b in (("DEEP-DST-CMR-05", "Download PDF"), ("DEEP-DST-CMR-06", "Download Word")):
        s.go(f"/clubs/{C}/club-monthly-report/v3/47/8/preview"); p.wait_for_timeout(4000); s.mark()
        el = p.get_by_text(b, exact=False).first
        print(b, "count", p.get_by_text(b).count(), el.evaluate("e => e.tagName + '|' + e.parentElement.tagName + '|' + (e.closest('a') ? e.closest('a').outerHTML.slice(0, 200) : e.closest('button') ? 'button disabled=' + e.closest('button').disabled : 'none')") if p.get_by_text(b).count() else "absent")
        r = try_download(s, el, wait=45000, name_hint="cmr")
        txt = b""
        if r.get("path"): txt = open(r["path"], "rb").read()
        rec(s, cid, "club-monthly-report", f"Preview: {b}", "/clubs/[id]/club-monthly-report/v3/[yearId]/[month]/preview", "club_admin", "functional", f"August 2026 preview of ROW Test Club; press '{b}' and wait up to 45 seconds", "A PDF / Word file of the report downloads",
            bool(r["file"]) and r.get("size", 0) > 1000, f"file={r['file']} size={r.get('size')} head={r.get('head')}; requests={r['hits'][-3:]}; new tab={r['popups']}; message={r.get('modal')!r}; console errors={s.console[:3]}; err={r.get('error') or r.get('dlerror')}", "High")
    s.close()
