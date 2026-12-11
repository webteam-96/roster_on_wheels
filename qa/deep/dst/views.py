"""View-and-export pass, one page after another (no parallel calls): page loads with data, no failed API call, each export button gives a file, phone width.
usage: python views.py <set>"""
import re, json
from common import *
SETS = {
 "ag": ("QA_AG1", "AGV", [("ag-dashboard", "/ag-dashboard"), ("clubs", "/ag-dashboard/clubs"), ("clubs", "/ag-dashboard/clubs/31768"), ("targets", "/ag-dashboard/targets"), ("egovernance", "/ag-dashboard/egovernance"), ("ag-reports", "/ag-reports")]),
 "da": ("district_admin", "DAV", [("district-admin-dashboard", "/district-admin-dashboard"), ("egovernance", "/district-admin-dashboard/egovernance"), ("club-monthly-report", "/districts/1/club-monthly-report"), ("club-monthly-report", "/districts/1/club-monthly-report/47/8"), ("egovernance", "/districts/1/egovernance/v2/31753"),
        ("district-report", "/districts/1/district-report"), ("rotary-network", "/district-admin-dashboard/rotary-network"), ("ag", "/district-admin-dashboard/ag"), ("clubs", "/district-admin-dashboard/clubs"), ("clubs", "/district-admin-dashboard/clubs/31753"),
        ("goal-setting", "/district-admin-dashboard/goal-setting"), ("goal-setting", "/district-admin-dashboard/goal-setting/clubs"), ("goal-setting-rotary", "/district-admin-dashboard/goal-setting-rotary"), ("district-set-goals", "/district-admin-dashboard/district-set-goals"), ("rcc", "/district-admin-dashboard/rcc"), ("rcc", "/district-admin-dashboard/rcc/clubs"), ("rcc-goals", "/district-admin-dashboard/rcc-goals"),
        ("citation", "/districts/1/citation/v2"), ("targets", "/district-admin-dashboard/targets"), ("custom-reports", "/district-admin-dashboard/custom-reports"), ("rollover", "/district-admin-dashboard/rollover"), ("privacy", "/district-admin-dashboard/privacy"), ("goal-overviews", "/goal-overviews")]),
 "sa": ("super_admin", "SAV", [("district-governor", "/settings/district-governor"), ("district-governors", "/district-governors"), ("district-performance-report", "/settings/district-performance-report"), ("clubs", "/clubs"), ("districts", "/districts"), ("zones", "/admin"), ("modules", "/admin/modules"), ("module-master", "/settings/module-master"),
        ("menus", "/settings/menus"), ("features", "/settings/features"), ("tenants", "/settings/tenants"), ("editions", "/settings/editions"), ("currency", "/settings/currency"), ("app-maintenance", "/settings/app-maintenance"), ("mobile-version", "/settings/mobile-version"), ("push-logs", "/settings/push-logs"),
        ("audit-log", "/settings/audit-log"), ("login-logs", "/admin/login-logs"), ("global-search", "/settings/global-search"), ("global-member-search", "/settings/global-member-search"), ("planning", "/planning"), ("booth-signups", "/settings/booth-signups"), ("rotary-org", "/settings/rotary-org"), ("rotary-org", "/settings/rotary-org/clubs"),
        ("rotary-org", "/settings/rotary-org/members"), ("rotary-org", "/settings/rotary-org/duplicates"), ("rotary-org", "/settings/rotary-org/member-match"), ("ri-codes", "/settings/ri-codes"), ("goal-imports", "/settings/goal-imports"), ("regional-leaders", "/regional-leaders"), ("year-wise-admin-rights", "/settings/year-wise-admin-rights")]),
 "ca": ("club_admin", "CAV", [("ri-data", "/club-admin-dashboard/ri-data"), ("rotary-network", "/clubs/31753/rotary-network"), ("goal-setting", "/club-admin-dashboard/goal-setting"), ("district-set-goals", "/club-admin-dashboard/district-set-goals"), ("rcc", "/club-admin-dashboard/rcc"), ("rcc-goals", "/club-admin-dashboard/rcc-goals"),
        ("citation", "/clubs/31753/citation/v2"), ("targets", "/club-admin-dashboard/targets"), ("custom-reports", "/club-admin-dashboard/custom-reports"), ("rollover", "/club-admin-dashboard/rollover"), ("privacy", "/club-admin-dashboard/privacy")]),
}
key = sys.argv[1]; role, T, pages = SETS[key]
R.remove(f"DEEP-DST-{T}-"); n = [0]; dump = {}
EXP = re.compile(r"export|download|csv|excel|pdf|print", re.I); NEVER = re.compile(r"sync|import|push|send|rollover|run|transfer|start|delete|remove|template", re.I)
with sync_playwright() as pw:
    s = Session(pw, role, ENV[role + "_EMAIL"], ENV[role + "_PASSWORD"]) if role.startswith("QA_") else Session(pw, role)
    p = s.page; stop = 0
    for module, path in pages:
        s.mark(); n[0] += 1; cid = f"DEEP-DST-{T}-{n[0]:02d}"
        try:
            s.go(path); p.wait_for_timeout(2000)
            body = p.locator("main").inner_text() if p.locator("main").count() else s.text()
            bad = sorted(set(a for a in s.api if a.rsplit(" ", 1)[-1] not in ("200", "204", "304")))
            if any(a.endswith(" 429") or a.endswith(" 503") for a in bad):
                stop += 1; print("429/503 seen, waiting 60s", bad); p.wait_for_timeout(60000)
                if stop >= 3: print("STOP: three 429/503 in a row"); break
            else: stop = 0
            f = s.form_dump(); landed = p.url.replace(ADMIN, "").split("?")[0]
            err = re.search(r"something went wrong|application error|could not be found|access denied|not authori[sz]ed|failed to load|error loading", body, re.I)
            ok = not err and len(body.strip()) > 80 and not [a for a in bad if a.endswith(" 500") or a.endswith(" 404")] and landed.rstrip("/").endswith(path.split("?")[0].rstrip("/")[-12:])
            dump[path] = {"landed": landed, "text": body[:3000], "buttons": f["buttons"], "inputs": f["inputs"][:25], "bad": bad, "api": sorted(set(s.api))}
            rec(s, cid, module, "Page opens with its data", path, role, "functional", f"As {role}: open {path} (by address)", "The page shows its content; no failed API call", ok,
                f"landed on {landed}; {len(body)} characters; failed calls={bad[:5]}; error text={err.group(0) if err else None}; console errors={s.console[:2]}; starts: {body[:160].replace(chr(10), ' / ')}", "High")
            exps = [b for b in dict.fromkeys(f["buttons"]) if EXP.search(b) and not NEVER.search(b)][:3]
            for b in exps:
                n[0] += 1; s.mark()
                r = try_download(s, p.locator("main button, main a").filter(has_text=b.split(chr(10))[0]).first, wait=20000, name_hint=T)
                rows_ = None
                if r.get("path"):
                    raw = open(r["path"], "rb").read()
                    if raw[:2] == b"PK":
                        import zipfile
                        try:
                            z = zipfile.ZipFile(r["path"]); sh = [x for x in z.namelist() if "sheet1" in x]; rows_ = z.read(sh[0]).count(b"<row") if sh else None
                        except Exception: pass
                    elif raw[:4] != b"%PDF": rows_ = raw.count(b"\n")
                okd = (bool(r["file"]) and r.get("size", 0) > 100) or bool(r["popups"]) or "No data" in r.get("modal", "") or "nothing to" in r.get("modal", "").lower()
                rec(s, f"DEEP-DST-{T}-{n[0]:02d}", module, f"'{b[:30]}' gives a file", path, role, "functional", f"As {role}: on {path} press '{b[:30]}'", "A file with the rows on screen downloads (or a clear 'no data' message)", okd,
                    f"file={r['file']} size={r.get('size')} rows={rows_}; message={r.get('modal')!r}; new tab={r['popups']}; failed calls={[h for h in r['hits'] if not h.endswith(' 200')]}; err={(r.get('error') or r.get('dlerror') or '')[:80]}", "High")
                if p.url.replace(ADMIN, "").split("?")[0] != landed: s.go(path); p.wait_for_timeout(1200)
            p.set_viewport_size({"width": 390, "height": 844}); p.wait_for_timeout(700)
            ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth"); n[0] += 1
            rec(s, f"DEEP-DST-{T}-{n[0]:02d}", module, "Phone width 390", path, role, "responsive", f"As {role}: {path} at 390 wide", "No sideways page scroll", ov <= 4, f"page is {ov}px wider than the screen", "Low")
            p.set_viewport_size({"width": 1440, "height": 900})
        except Exception as e:
            rec(s, cid + "x", module, "Page pass stopped", path, role, "functional", f"open {path}", "-", False, "automation stopped (tester side, re-check by hand): " + str(e)[:250], "Low")
    s.close()
(TMP / f"dst_views_{key}.json").write_text(json.dumps(dump, indent=1), encoding="utf-8")
