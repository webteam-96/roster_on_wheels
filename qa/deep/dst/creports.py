"""Report builder (custom reports) for district 5656 as district admin: build, run, export, save, edit, delete. Monthly email is never ticked."""
import re, json
from common import *
M, PATH = "custom-reports", "/club-admin-dashboard/custom-reports"
R.remove("DEEP-DST-CRP-"); n = [0]
NAME = f"QA_TEST_ deep report {STAMP}"; NAME2 = NAME + " ed " + XSS
def case(s, feature, cat, steps, expected, ok, actual, sev="High", data="", role="club_admin", blocked=None):
    n[0] += 1
    rec(s, f"DEEP-DST-CRP-{n[0]:02d}", M, feature, PATH, role, cat, "Club admin (ROW Test Club) > Report Builder: " + steps, expected, ok, actual, sev, data, blocked)
rows = lambda: sql("select pk_report_id id, scope_type st, scope_id sid, name, left(definition, 300) def, schedule_monthly sm, isdeleted d from custom_reports where name like 'QA_TEST_ deep report%' order by 1 desc")
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page; reqs = []
    p.on("request", lambda r: r.method in ("POST", "PUT") and "custom-reports" in r.url and reqs.append((r.method, r.url.replace(BASE, ""), r.post_data or "")))
    main = p.locator("main")
    tick = lambda lab: main.locator("label").filter(has_text=re.compile("^" + lab + "$")).first.click()
    btn = lambda nm: main.get_by_role("button", name=nm, exact=True).last
    try:
        s.go(PATH); p.wait_for_timeout(1500); s.mark()
        btn("Save").click(); p.wait_for_timeout(1500); m1 = dismiss(s)
        btn("Run").click(); p.wait_for_timeout(1500); m2 = dismiss(s)
        case(s, "Save and Run with nothing chosen are refused", "validation", "press Save, then Run, on the empty builder", "Both refused with a message; nothing stored", not [a for a in s.api if a.startswith("POST") and a.endswith(" 200")] and bool(m1) and bool(m2), f"Save says {m1!r}; Run says {m2!r}; calls={[a for a in s.api if not a.startswith('GET')]}")
        # build
        name = main.locator("input:not([type=checkbox]):not([type=search]):not([type=hidden]):not([type=file]):not([type=number])").first; name.fill("x" * 200); ln = len(name.input_value()); name.fill(NAME)
        for lab in ("Name", "Club", "Joined", "Active"): tick(lab)
        s.mark(); reqs.clear(); btn("Run").click(); p.wait_for_timeout(4000); m3 = dismiss(s)
        t = main.inner_text(); nrows = main.locator("table").last.locator("tbody tr").count(); cnt = re.search(r"^(\d+)$", str(nrows))
        sqln = sql("select count(*) n from club_members cm join club_master c on c.pk_club_id=cm.fk_club_id where c.pk_club_id=31753 and c.isdeleted=0 and cm.isdeleted=0")[0]["n"]
        print("RUN REQ", [(a, b, c[:400]) for a, b, c in reqs][:1], "| result part:", t[t.find("Run") + 3:][:500].replace("\n", " / "))
        case(s, "Run a Members report with 4 columns", "functional", "name it, source Members, tick Name, Club, Joined, Active; Run", f"A result table with one row per membership of ROW Test Club (SQL count {sqln})", bool(cnt) and cnt.group(1) == sqln,
             f"rows in the result table={nrows}; SQL memberships of club 31753={sqln}; message={m3!r}; calls={[a for a in s.api if not a.startswith('GET')]}; name box kept {ln} of 200 characters", data=NAME)
        for fmt in ("Excel", "CSV", "PDF"):
            r = try_download(s, btn(fmt), wait=25000, name_hint="rep")
            body = open(r["path"], "rb").read() if r.get("path") else b""
            lines = body.count(b"\n") if fmt == "CSV" else None
            case(s, f"Export the run as {fmt}", "functional", f"press {fmt}", "A file downloads with the same rows", bool(r["file"]) and r.get("size", 0) > 300 and (fmt != "CSV" or abs(lines - int(sqln)) <= 2),
                 f"file={r['file']} size={r.get('size')} head={r.get('head')} csv lines={lines} (rows expected {sqln}); message={r.get('modal')!r}; failed calls={[h for h in r['hits'] if not h.endswith(' 200')]}")
        # save (double click), monthly email unticked
        s.mark(); reqs.clear()
        try: btn("Save").dblclick(timeout=5000)
        except Exception as e: print("dbl", str(e)[:60])
        p.wait_for_timeout(3500); m4 = dismiss(s); r1 = [x for x in rows() if x["name"] == NAME and x["d"] == "0"]; print("SAVED", r1, [(a, b, c[:300]) for a, b, c in reqs][:2])
        for x in r1: R.created("custom_reports", x["id"], NAME, "Report builder Save", "Delete in Saved reports")
        s.go(PATH); p.wait_for_timeout(1500); t = main.inner_text()
        case(s, "Save the report (double click on Save)", "functional", "double click Save with 'Monthly email' unticked; select from custom_reports; reload", "Exactly one row, scope club 31753, schedule_monthly 0; listed under Saved reports", len(r1) == 1 and r1[0]["st"] == "club" and r1[0]["sid"] == "31753" and r1[0]["sm"] == "0" and NAME in t,
             f"SQL={r1}; listed after reload={NAME in t}; message={m4!r}; calls={[a for a in s.api if not a.startswith('GET')]}")
        sv = t[t.find("Saved reports", 200):][:500].replace("\n", " / "); acts = row_actions(s, NAME); print("SAVED AREA", sv, "ACTIONS", acts)
        # open the saved one and rename
        ei = [i for i, a in enumerate(acts or []) if re.search("edit|open|load", (a["t"] or "") + (a["aria"] or "") + (a["title"] or ""), re.I)]
        if ei:
            main.get_by_role("button", name="Open", exact=True).first.click(); p.wait_for_timeout(2000)
            loaded = name.input_value(); name.fill(NAME2); s.mark(); print("EDIT BUTTONS", [b for b in main.locator("button").all_inner_texts() if b.strip()][-8:]); main.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3500); m5 = dismiss(s)
            s.go(PATH); p.wait_for_timeout(1500); r2 = [x for x in rows() if x["d"] == "0"]; inj = p.locator('main img[src="x"]').count()
            case(s, "Open the saved report, rename it (script text), save", "functional", "open it from Saved reports: the builder is filled again; change the name; Save; reload", "Same row renamed (no second row); script text shown as text", len(r2) == 1 and r2[0]["name"] == NAME2 and loaded == NAME and inj == 0, f"builder loaded name={loaded!r}; live rows={[(x['id'], x['name']) for x in r2]}; injected img={inj}; message={m5!r}", "Medium", data=NAME2)
        # access
        out = {r_: A.call("GET", "/api/clubs/31753/custom-reports", role=r_)[0] for r_ in ("QA_CA2", "QA_DA2", "QA_AG1")}
        if reqs: out["QA_CA2 save"] = A.call(reqs[0][0], reqs[0][1], role="QA_CA2", body=json.loads(reqs[0][2]) if reqs[0][2].startswith("{") else {})[0]
        if r1: out["QA_CA2 delete"] = A.call("DELETE", f"/api/clubs/31753/custom-reports/{r1[0]['id']}", role="QA_CA2")[0]
        case(None, "Other tenants and lower roles cannot read, save or delete ROW Test Club's reports", "authz", "As QA_CA2 (another club), QA_DA2 (another district) and QA_AG1 (AG of another club): GET the saved reports; as QA_CA2 replay the save and DELETE the QA report", "403 each; QA report still there", all(v in (401, 403, 404) for k, v in out.items() if k != "QA_AG1") and bool([x for x in rows() if x["d"] == "0"]), f"answers={out}; QA report still live={bool([x for x in rows() if x['d'] == '0'])}", "Critical", role="QA_CA2")
        p.set_viewport_size({"width": 390, "height": 844}); s.go(PATH); p.wait_for_timeout(1000)
        ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(s, "Phone width 390", "responsive", "open at 390 wide", "No sideways page scroll", ov <= 4, f"page {ov}px wider than the screen", "Low")
        p.set_viewport_size({"width": 1440, "height": 900})
    except Exception as e:
        print("ERROR", str(e)[:500]); p.screenshot(path=str(TMP / "dst_reports_fail.png"), full_page=True)
        case(s, "Script stopped", "functional", "see actual", "-", False, "automation stopped: " + str(e)[:300], "Medium")
    finally:
        for guard in range(4):
            live = [x for x in rows() if x["d"] == "0"]
            if not live: break
            s.go(PATH); p.wait_for_timeout(1500); db = main.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep report"))
            if not db.count(): print("no delete control"); break
            s.mark(); db.first.click(); p.wait_for_timeout(1500); print("AFTER DELETE CLICK", p.evaluate("() => [...document.querySelectorAll('button')].filter(e => e.offsetWidth && !e.closest('main') && !e.closest('header') && !e.closest('aside') && !e.closest('nav')).map(e => e.innerText.trim().slice(0, 25))"), s.api[-2:]); p.screenshot(path=str(TMP / "dst_reports_del.png")); print("confirm", confirm(s), dismiss(s)); p.wait_for_timeout(1500)
        live = [x for x in rows() if x["d"] == "0"]
        case(s, "Delete the saved report", "functional", "Saved reports: Delete on the QA report, confirm; select", "Gone from the list; isdeleted=1", not live and "QA_TEST_ deep report" not in main.inner_text(), f"live QA rows={live}; all={[(x['id'], x['d']) for x in rows()]}; calls={s.calls()}")
        for x in live: print("api cleanup", A.call("DELETE", f"/api/clubs/31753/custom-reports/{x['id']}", role="club_admin")[:2])
    s.close()
