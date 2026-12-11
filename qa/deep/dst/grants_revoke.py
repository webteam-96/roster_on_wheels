"""Cross-district access: revoke through the screen (grant made by API as Super Admin), then the grantee is shut out again."""
import re, datetime
from common import *
M, PATH = "cross-district-access", "/settings/cross-district-access"
R.remove("DEEP-DST-XDA-10"); R.remove("DEEP-DST-XDA-11")
NOTE = f"QA_TEST_ deep grant {STAMP} revoke"
today = datetime.date.today()
PROBES = ["/api/Districts/483", "/api/districts/483/announcements"]
probe = lambda: {u: A.call("GET", u, role="QA_DA2")[0] for u in PROBES}
grants = lambda: sql("select pk_grant_id id, revoked_at_utc r, revoked_by rb, left(revoke_reason,40) rr from district_access_grants where note = '" + NOTE + "'")
print("create", A.call("POST", "/api/district-access-grants", role="super_admin", body={"memberId": 2215, "districtId": 483, "canWrite": False, "purpose": "RLI", "note": NOTE, "startsAtUtc": f"{today - datetime.timedelta(days=1)}T18:30:00Z", "expiresAtUtc": f"{today + datetime.timedelta(days=2)}T00:00:00Z"})[:2])
R.created("district_access_grants", grants()[0]["id"], NOTE, "API as Super Admin", "revoked in the same script")
mid = probe()
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page
    dlgs = []; p.remove_listener("dialog", p.listeners("dialog")[0]) if False else None
    try:
        s.go(PATH); p.wait_for_timeout(1500); s.mark()
        print("REVOKE ELS", p.evaluate("() => [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /revoke/i.test(e.textContent) && e.offsetWidth).map(e => e.tagName + ':' + e.textContent.trim().slice(0, 30) + ':' + (e.closest('button') ? 'btn' : e.parentElement.tagName))"), "| grants area:", p.locator("main").inner_text().split("Grants")[-1][:400].replace(chr(10), " / "))
        p.get_by_text("Revoke", exact=True).first.click(); p.wait_for_timeout(1500)
        vis = p.evaluate("() => [...document.querySelectorAll('button, textarea, input')].filter(e => e.offsetWidth && !e.closest('main')).map(e => e.tagName + ':' + (e.innerText || e.placeholder || '').trim().slice(0, 30))")
        print("OUTSIDE MAIN", vis[-12:]); print("MAIN TAIL", p.locator("main").inner_text()[-500:].replace("\n", " / "))
        p.screenshot(path=str(TMP / "dst_revoke.png"))
        ta = p.locator("textarea:visible, input[placeholder*=eason i]:visible").last
        if ta.count(): ta.fill("QA_TEST_ deep revoke")
        for nm in ("Revoke access", "Revoke", "Yes", "Confirm", "OK"):
            b = p.get_by_role("button", name=re.compile("^" + nm, re.I)).last
            if b.count() and b.is_visible():
                print("pressing", nm, b.inner_text()); b.click(); break
        p.wait_for_timeout(2500); print("msg", dismiss(s)); s.settle()
        rows = grants(); print(rows, s.calls())
        p.locator("main button").filter(has_text=re.compile("^Revoked")).last.click(); p.wait_for_timeout(900)
        rec(s, "DEEP-DST-XDA-10", M, "Revoke the grant on the screen", PATH, "super_admin", "functional", "Grant made for QA_DA2 on district 5657; press Revoke on its row, give the reason 'QA_TEST_ deep revoke', confirm; select; open the Revoked tab", "revoked_at_utc and revoked_by set, reason stored; row is under Revoked",
            rows[0]["r"] != "NULL" and rows[0]["rb"] == "1" and "QA_TEST_ District Admin Two" in s.text(), f"SQL={rows}; under Revoked tab={'QA_TEST_ District Admin Two' in s.text()}; calls={s.calls()}", "High")
        end = probe()
        rec(None, "DEEP-DST-XDA-11", M, "After the revoke the district is closed again for the grantee", PATH, "QA_DA2", "authz", "As QA_DA2 repeat the GETs on district 5657", "200 while the grant is live, refused at once after the revoke", all(v == 200 for v in mid.values()) and all(v == 403 for v in end.values()), f"while live={mid}; after revoke={end}", "Critical")
    finally:
        for r in grants():
            if r["r"] == "NULL": print("cleanup revoke", A.call("POST", f"/api/district-access-grants/{r['id']}/revoke", role="super_admin", body={"reason": "QA_TEST_ deep cleanup"})[:2])
        s.close()
