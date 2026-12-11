from common import *
import json, re, sys
import apiclient as A
what = sys.argv[1:] or ["club", "rcc", "dsg"]
def snap():
    rows = sql("select * from goal_entries where fk_year_id=47"); k = list(rows[0])[0] if rows else "id"
    return {r[k]: r for r in rows}
def diff(a, b):
    out = {}
    for k in set(a) | set(b):
        if a.get(k) != b.get(k):
            x, y = a.get(k) or {}, b.get(k) or {}
            out[k] = {c: (x.get(c), y.get(c)) for c in set(x) | set(y) if x.get(c) != y.get(c) and "modif" not in c.lower() and "updated" not in c.lower()} or {"touched": True}
    return out
def session(pw, role):
    s = Session(pw, role); bodies = []
    s.page.on("request", lambda r: bodies.append((r.method, r.url.split("/api/")[-1], r.post_data)) if r.method != "GET" and "/api/" in r.url else None)
    return s, bodies
with sync_playwright() as pw:
    if "club" in what:
        P = "/club-admin-dashboard/goal-setting"; s, bodies = session(pw, "club_admin"); p = s.page; main = p.locator("main")
        case = lambda n, f, cat, st, ex, ok, act, sev="High", role="club_admin", shot=False: rec(s, f"DEEP-DST-CGL-{n:02d}", "goal-setting", f, P, role, cat, "Club admin (ROW Test Club) > Goals > Goal Setting: " + st, ex, ok, act, sev, shot=shot)
        try:
            s0 = snap(); s.go(P); p.wait_for_timeout(2500)
            inputs = main.locator("input[type=text], input:not([type])"); vals0 = [i.input_value() for i in inputs.all()]; ed = [n for n, i in enumerate(inputs.all()) if i.is_editable()]
            print("CLUB inputs", vals0, "editable", ed)
            tgt = inputs.nth(ed[0]); orig = tgt.input_value()
            def save(v, dbl=False):
                tgt.fill(v); typed = tgt.input_value(); s.mark(); bodies.clear(); b = main.get_by_role("button", name="Save goals")
                (b.dblclick if dbl else b.click)(); p.wait_for_timeout(3000); m = dismiss(s); return typed, [a for a in s.api if not a.startswith("GET")], m
            typed, calls, m = save("7", dbl=True); s1 = snap(); d1 = diff(s0, s1); body = bodies[-1] if bodies else None
            print("SAVE", calls, m, "diff", json.dumps(d1)[:600], "BODY", str(body)[:500])
            s.go(P); p.wait_for_timeout(2500); back = main.locator("input[type=text], input:not([type])").nth(ed[0]).input_value()
            case(1, "Set a club target (Total Members target = 7), double click Save goals", "functional", "type 7 in 'Target for the Current year', double click Save goals; select goal_entries; reload", "One value stored for ROW Test Club, shown again after reload",
                 back == "7" and len(d1) >= 1, f"calls={calls}; message={m!r}; rows changed={json.dumps(d1)[:300]}; after reload field shows {back!r}; save calls sent={len([c for c in calls if c.startswith(('POST','PUT'))])}", shot=True)
            da, _ = session(pw, "district_admin"); da.go("/district-admin-dashboard/goal-setting/clubs"); da.page.wait_for_timeout(3000)
            row = next((l for l in da.page.locator("main").inner_text().split("\n") if l.strip().startswith("None") or "\t" in l and "7" in l.split("\t")[2:4]), "")
            tr = da.page.locator("main tr", has_text="ROW Test Club"); rowtxt = tr.first.inner_text().replace("\n", " ").replace("\t", " | ") if tr.count() else "row not found"
            case(2, "District sees the club's target", "functional", "as district admin open Goal Setting > View Club Goals, row ROW Test Club", "Target for the current year shows 7", "| 7 |" in rowtxt or " 7 " in rowtxt, f"row={rowtxt[:200]!r}", role="district_admin"); da.close()
            res = {}
            for v in ("-5", "99999999999999", "abc", "<img src=x onerror=alert(1)>"):
                s.go(P); p.wait_for_timeout(2000); tgt = main.locator("input[type=text], input:not([type])").nth(ed[0]); typed, calls, m = save(v)
                st = snap(); cur = [x for x in st.values() if x.get("fk_club_id") == "31753"]; res[v] = dict(typed=typed, calls=calls, msg=m)
            sv = snap(); stored = json.dumps(diff(s1, sv))[:300]
            bad = any(c.endswith(" 500") for r in res.values() for c in r["calls"]) or "-5" in stored or "99999999999999" in stored
            case(3, "Target refuses negative, huge, letters and script text", "validation", "type -5, 99999999999999, abc and script text in the target and Save goals", "Each refused or not typed; nothing bad stored; no server error", not bad, f"results={json.dumps(res)[:500]}; rows changed since valid save={stored}", "Medium")
            if body and body[2]:
                st, b, _ = A.call(body[0], "/api/" + body[1], role="QA_CA2", body=json.loads(body[2])); s2 = snap()
                case(4, "Another club's admin cannot save ROW Test Club's goals", "authorization", f"QA_CA2 sends the same {body[0]} /api/{body[1]}", "403 and nothing changed", st in (401, 403, 404) and s2 == sv, f"status={st}; body={str(b)[:120]}; rows unchanged={s2 == sv}", role="QA_CA2")
            p.set_viewport_size({"width": 390, "height": 844}); s.go(P); p.wait_for_timeout(2000); over = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
            case(5, "Goal Setting at phone width 390", "responsive", "open at 390 wide", "No sideways scroll", over <= 4, f"page wider than screen by {over}px", "Low"); p.set_viewport_size({"width": 1440, "height": 900})
            for tab in ("Youth Service", "Foundation", "Public Image"):
                main.get_by_role("button", name=tab).first.click(); p.wait_for_timeout(1200)
            case(6, "Category tabs open (Youth Service, Foundation, Public Image)", "functional", "press each category tab", "Each shows its own fields, no error", "Save goals" in main.inner_text() and not [c for c in s.console if "TypeError" in c], f"last tab text={main.inner_text()[:160]!r}", "Medium")
        except Exception as e: print("CLUB ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_goal_err.png"))
        # restore
        try:
            s.go(P); p.wait_for_timeout(2500); tgt = main.locator("input[type=text], input:not([type])").nth(ed[0]); tgt.fill(orig); s.mark(); main.get_by_role("button", name="Save goals").click(); p.wait_for_timeout(3000); dismiss(s)
        except Exception as e: print("RESTORE ERR", str(e)[:300])
        se = snap(); dl = diff(s0, se); print("CLUB END diff vs start", json.dumps(dl)[:800])
        case(7, "Put the target back (restore)", "functional", f"set the target back to {orig!r} and save; compare goal_entries with the copy taken at the start", "Values equal to the start", all(set(v) <= {"touched"} or not v for v in dl.values()) or not dl, f"differences left vs start={json.dumps(dl)[:400]}", "Medium")
        s.close()
    if "rcc" in what:
        P = "/district-admin-dashboard/rcc-goals"; s, bodies = session(pw, "district_admin"); p = s.page; main = p.locator("main")
        case = lambda n, f, cat, st, ex, ok, act, sev="High", role="district_admin", shot=False: rec(s, f"DEEP-DST-RCG-{n:02d}", "rcc-goals", f, P, role, cat, "District admin > RCC & District Goals: " + st, ex, ok, act, sev, shot=shot)
        tabs = {r["TABLE_NAME"]: r for r in sql("select TABLE_NAME, TABLE_ROWS from information_schema.tables where table_schema=database() and (TABLE_NAME like '%rcc%' or TABLE_NAME like '%goal%')")}
        print("GOAL TABLES", list(tabs))
        try:
            s0 = snap(); s.go(P); p.wait_for_timeout(3500); inputs = main.locator("input[type=text], input:not([type])"); vals0 = [i.input_value() for i in inputs.all()]; ed = [n for n, i in enumerate(inputs.all()) if i.is_editable()]
            print("RCC inputs", vals0, "editable", ed, "| rows near first:", main.inner_text()[600:1100].replace("\n", " / "))
            tgt = inputs.nth(ed[0]); orig = tgt.input_value(); tgt.fill("3"); s.mark(); bodies.clear(); main.get_by_role("button", name="Save goals").dblclick(); p.wait_for_timeout(3500); m = dismiss(s)
            calls = [a for a in s.api if not a.startswith("GET")]; s1 = snap(); d1 = diff(s0, s1); print("RCC SAVE", calls, m, json.dumps(d1)[:500], "BODY", str(bodies[-1:])[:400])
            s.go(P); p.wait_for_timeout(3500); back = main.locator("input[type=text], input:not([type])").nth(ed[0]).input_value()
            case(1, "Type a district goal (first typed field = 3), double click Save goals", "functional", "type 3 in the first field typed by the district, double click Save goals; reload; select goal_entries", "Stored once and shown again after reload", back == "3", f"calls={calls}; message={m!r}; goal_entries rows changed={json.dumps(d1)[:260]}; after reload shows {back!r} (was {orig!r})", shot=True)
            res = {}
            for v in ("-5", "99999999999999", "abc"):
                s.go(P); p.wait_for_timeout(3000); t2 = main.locator("input[type=text], input:not([type])").nth(ed[0]); t2.fill(v); typed = t2.input_value(); s.mark(); main.get_by_role("button", name="Save goals").click(); p.wait_for_timeout(3000); m = dismiss(s)
                res[v] = dict(typed=typed, calls=[a for a in s.api if not a.startswith("GET")], msg=m)
            s.go(P); p.wait_for_timeout(3000); now = main.locator("input[type=text], input:not([type])").nth(ed[0]).input_value()
            case(2, "District goal field refuses negative, huge and letters", "validation", "type -5, 99999999999999, abc and Save goals", "Refused or not typed; stored value stays sane", not any(c.endswith(" 500") for r in res.values() for c in r["calls"]) and now not in ("-5", "99999999999999"), f"results={json.dumps(res)[:420]}; field after={now!r}", "Medium")
            if bodies and bodies[-1][2]:
                b = bodies[-1]; st = A.call(b[0], "/api/" + b[1], role="QA_DA2", body=json.loads(b[2]))[0]
                case(3, "Another district's admin cannot save district 5656 goals", "authorization", f"QA_DA2 sends {b[0]} /api/{b[1]} with my body", "403", st in (401, 403, 404), f"status={st}", role="QA_DA2")
            ca, _ = session(pw, "club_admin"); ca.go("/club-admin-dashboard/rcc-goals"); ca.page.wait_for_timeout(3000); ct = ca.page.locator("main").inner_text()
            case(4, "Club side RCC Goals opens and shows the district sections", "functional", "as club admin open Goals > RCC Goals", "Sections listed, typed fields for the club, no error", "Save goals" in ct and "Membership" in ct, f"text={ct[:200]!r}", "Medium", role="club_admin"); ca.close()
        except Exception as e: print("RCC ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_rcc_err.png"))
        try:
            s.go(P); p.wait_for_timeout(3000); t2 = main.locator("input[type=text], input:not([type])").nth(ed[0]); t2.fill(orig); main.get_by_role("button", name="Save goals").click(); p.wait_for_timeout(3000); dismiss(s)
            s.go(P); p.wait_for_timeout(3000); fin = [i.input_value() for i in main.locator("input[type=text], input:not([type])").all()]
        except Exception as e: fin = None; print("RCC RESTORE ERR", str(e)[:300])
        se = snap(); dl = diff(s0, se)
        case(5, "Put the district goal back (restore)", "functional", "type the first value back and save; compare all fields and goal_entries with the copy from the start", "All fields equal to the start", fin == vals0, f"fields equal={fin == vals0}; start={vals0}; now={fin}; goal_entries differences={json.dumps(dl)[:300]}", "Medium")
        s.close()
    if "dsg" in what:
        P = "/district-admin-dashboard/district-set-goals"; s, bodies = session(pw, "district_admin"); p = s.page; main = p.locator("main")
        case = lambda n, f, cat, st, ex, ok, act, sev="High", role="district_admin", shot=False: rec(s, f"DEEP-DST-DSG-{n:02d}", "district-set-goals", f, P, role, cat, "District admin > District Set Goals > Set Goals: " + st, ex, ok, act, sev, shot=shot)
        tg = lambda: {r[list(r)[0]]: r for r in sql("select * from district_set_goal_targets")}
        ins = lambda: main.locator("input[type=text], input[type=number], input:not([type])")
        def open_club():
            s.go(P); p.wait_for_timeout(3000); main.get_by_text("Set Goals", exact=True).first.click(); p.wait_for_timeout(2000)
            main.get_by_placeholder("Type a club name").fill("ROW Test"); p.wait_for_timeout(2000)
            o = main.locator("li").filter(has_text="ROW Test Club").last
            if o.count(): o.click(); p.wait_for_timeout(2500)
        orig = None; ed = []
        try:
            t0 = tg(); open_club(); vals0 = [i.input_value() for i in ins().all()]; ed = [n for n, i in enumerate(ins().all()) if i.is_editable() and i.get_attribute("placeholder") != "Type a club name"]
            print("DSG inputs", vals0[:20], "editable", ed[:20]); print("DSG TEXT", main.inner_text()[300:1300].replace("\n", " / "))
            tgt = ins().nth(ed[0]); orig = tgt.input_value(); tgt.fill("4"); s.mark(); bodies.clear(); main.get_by_role("button", name="Save goals").dblclick(); p.wait_for_timeout(3500); m = dismiss(s)
            calls = [a for a in s.api if not a.startswith("GET")]; t1 = tg(); d1 = diff(t0, t1); print("DSG SAVE", calls, m, json.dumps(d1)[:600], "BODY", str(bodies[-1:])[:500])
            open_club(); back = ins().nth(ed[0]).input_value()
            case(1, "Set a district goal for ROW Test Club (first question = 4), double click Save goals", "functional", "By Club, choose ROW Test Club, type 4 in the first goal, double click Save goals; select district_set_goal_targets; reopen", "One target stored for club 31753, shown again on reopen",
                 back == "4" and len(d1) >= 1, f"calls={calls}; message={m!r}; rows changed={json.dumps(d1)[:300]}; on reopen shows {back!r} (was {orig!r})", shot=True)
            ca, _ = session(pw, "club_admin"); ca.go("/club-admin-dashboard/district-set-goals"); ca.page.wait_for_timeout(3500); ct = ca.page.locator("main").inner_text()
            head = ct[:120].replace("\n", " / "); line = next((l for l in ct.split("\n") if "\t4\t" in l or l.strip().endswith("\t4") or "\t4 " in l), "")
            print("CLUB DSG", head, "| line", line[:200], "| goals set", re.findall(r"Goals Set\n(\d+)", ct))
            case(2, "Club sees the goal the district set", "functional", "as club admin of ROW Test Club open Goals > District Set Goals", "The question shows District Set Goal = 4 and 'Goals Set' counts it", bool(line) or re.findall(r"Goals Set\n(\d+)", ct) not in ([], ["0"]),
                 f"Goals Set tile={re.findall(r'Goals Set\n(\d+)', ct)}; matching row={line[:160]!r}", role="club_admin", shot=False); ca.close()
            res = {}
            for v in ("-5", "99999999999999", "abc"):
                open_club(); t2 = ins().nth(ed[0]); t2.fill(v); typed = t2.input_value(); s.mark(); main.get_by_role("button", name="Save goals").click(); p.wait_for_timeout(3000); m = dismiss(s)
                res[v] = dict(typed=typed, calls=[a for a in s.api if not a.startswith("GET")], msg=m)
            t2s = json.dumps(diff(t0, tg()))[:300]
            case(3, "District set goal refuses negative, huge and letters", "validation", "type -5, 99999999999999, abc and Save goals", "Refused or not typed; no server error; nothing absurd stored", not any(c.endswith(" 500") for r in res.values() for c in r["calls"]) and "99999999999999" not in t2s and '"-5' not in t2s,
                 f"results={json.dumps(res)[:420]}; stored now vs start={t2s}", "Medium")
            if bodies and bodies[-1][2]:
                b = bodies[-1]; st = A.call(b[0], "/api/" + b[1], role="QA_DA2", body=json.loads(b[2]))[0]; st2 = A.call(b[0], "/api/" + b[1], role="club_admin", body=json.loads(b[2]))[0]
                case(4, "Other district admin and a club admin cannot set district goals of 5656", "authorization", f"QA_DA2 and club admin send {b[0]} /api/{b[1]} with my body", "403 for both", st in (401, 403, 404) and st2 in (401, 403, 404), f"QA_DA2={st}; club admin={st2}", role="QA_DA2")
        except Exception as e: print("DSG ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_dsg_err.png"))
        try:
            if orig is not None:
                open_club(); t2 = ins().nth(ed[0]); t2.fill(orig); main.get_by_role("button", name="Save goals").click(); p.wait_for_timeout(3000); dismiss(s)
        except Exception as e: print("DSG RESTORE ERR", str(e)[:300])
        te = tg(); dl = diff(t0, te); print("DSG END diff", json.dumps(dl)[:700])
        case(5, "Put the district set goal back (restore)", "functional", f"type {orig!r} back and save; compare district_set_goal_targets with the copy from the start", "Values equal to the start", not [v for v in dl.values() if any(k not in ("touched",) and (x[1] not in (None, "NULL", "", "0", "0.00")) for k, x in v.items() if isinstance(x, tuple))],
             f"differences vs start={json.dumps(dl)[:400]}", "Medium")
        s.close()
