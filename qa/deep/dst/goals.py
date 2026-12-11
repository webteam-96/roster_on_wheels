"""District goal setting (district 5656, year 47) as district admin: change one target, verify, validate, put the original back. Sync from Rotary.org never pressed."""
import re, json
from common import *
M, PATH = "goal-setting", "/district-admin-dashboard/goal-setting"
R.remove("DEEP-DST-GOL-"); n = [0]
def case(s, feature, cat, steps, expected, ok, actual, sev="High", data="", role="district_admin", blocked=None):
    n[0] += 1
    rec(s, f"DEEP-DST-GOL-{n[0]:02d}", M, feature, PATH, role, cat, "District admin 5656 > Goals & Awards > District Goal Setting: " + steps, expected, ok, actual, sev, data, blocked)
snap = lambda: {r["pk_id"]: (r["f"], r["nv"], r["tv"]) for r in sql("select pk_id, fk_field_id f, NumericValue nv, left(ifnull(TextValue,''),30) tv from goal_entries where fk_district_id=1 and EntityType='District' and fk_year_id=47 and isdeleted=0")}
locks = sql("select * from goal_locks where fk_district_id=1 and fk_year_id=47 and fk_club_id is null"); print("LOCKS", locks)
before = snap(); print("BEFORE rows", len(before))
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; reqs = []
    p.on("request", lambda r: r.method in ("POST", "PUT") and "goal" in r.url and reqs.append((r.method, r.url.replace(BASE, ""), r.post_data or "")))
    main = p.locator("main"); tgt = lambda: main.locator("input[type=text]:not([disabled]):not([readonly])")
    vals = lambda: main.locator("input").evaluate_all("els => els.map(e => e.value + (e.disabled || e.readOnly ? ' (locked)' : ''))")
    save = lambda: main.get_by_role("button", name="Save goals").first
    try:
        s.go(PATH); p.wait_for_timeout(2500); v0 = vals(); print("INPUTS", v0, "editable", tgt().count())
        tabs = {"Membership": (main.locator("input, textarea").count(), len(main.inner_text()))}
        for tb in ("Youth Service", "Foundation", "Public Image", "Messages"):
          try:
            main.locator("button, a, [role=tab]").filter(has_text=re.compile("^\\s*" + tb + "\\s*$")).first.click(timeout=8000); p.wait_for_timeout(1500); tabs[tb] = (main.locator("input, textarea").count(), len(main.inner_text()))
          except Exception as ex: tabs[tb] = (0, 0); print("TAB", tb, str(ex)[:300])
        bad = [k for k, v in tabs.items() if v[1] < 200]
        case(s, "Every tab opens (Membership, Youth Service, Foundation, Public Image, Messages)", "functional", "press each tab", "Each shows its goals / fields", not bad, f"(inputs, characters) per tab={tabs}")
        s.go(PATH); p.wait_for_timeout(2500)
        e = tgt().first; orig = e.input_value(); new = str(int(float(orig or 0)) + 1)
        res = {}
        for v in ("-5", "abc", "99999999999999"):
            e.fill(v); typed = e.input_value(); s.mark(); save().click(); p.wait_for_timeout(2500); res[v] = (typed, [a for a in s.api if not a.startswith("GET")], dismiss(s))
        mid = snap(); changed = {k: (before.get(k), mid[k]) for k in mid if before.get(k) != mid[k]}
        badv = [c for c in changed.values() if c[1][1] not in ("NULL",) and (float(c[1][1]) < 0 or float(c[1][1]) > 10 ** 9)]
        case(s, "First editable target: negative, letters, 14 digits", "validation", f"type -5, abc, 99999999999999 in the first editable target (was {orig}) and press Save goals each time", "Refused or not accepted by the box; nothing negative or absurd stored; no server error", not badv and not any(a.endswith(" 500") for v in res.values() for a in v[1]),
             f"(typed value kept by the box, calls, message) per try={res}; rows changed in goal_entries={changed}", "Medium", data="-5 / abc / 99999999999999")
        s.go(PATH); p.wait_for_timeout(2500); e = tgt().first; e.fill(new); s.mark(); reqs.clear()
        try: save().dblclick(timeout=5000)
        except Exception as ex: print("dbl", str(ex)[:60])
        p.wait_for_timeout(3500); msg = dismiss(s); after = snap(); changed = {k: (before.get(k), after[k]) for k in after if before.get(k) != after[k]}
        s.go(PATH); p.wait_for_timeout(2500); shown = tgt().first.input_value(); print("SAVE REQ", [(a, b, c[:500]) for a, b, c in reqs][:2])
        case(s, "Change one target and save (double click)", "functional", f"first editable target {orig} -> {new}; double click Save goals; select goal_entries; reload", "Only that value changes in goal_entries; the page shows it after reload", shown == new and any(str(c[1][1]).split(".")[0] == new for c in changed.values()),
             f"shown after reload={shown}; goal_entries rows changed (before, after)={changed}; message={msg!r}; calls={[a for a in s.api if not a.startswith('GET')]}", data=f"{orig} -> {new}")
        if reqs:
            body = json.loads(reqs[-1][2]) if reqs[-1][2].startswith(("{", "[")) else {}
            out = {r_: A.call(reqs[-1][0], reqs[-1][1], role=r_, body=body)[0] for r_ in ("QA_DA2", "club_admin", "QA_AG1")}
            case(None, "Another district's admin, a club admin and an AG cannot save district 5656 goals", "authz", f"replay {reqs[-1][0]} {reqs[-1][1]} as QA_DA2, club admin, QA_AG1", "403 each; values unchanged", all(v in (401, 403) for v in out.values()) and snap() == after, f"answers={out}; goal_entries unchanged={snap() == after}", "Critical", role="QA_DA2")
        p.set_viewport_size({"width": 390, "height": 844}); s.go(PATH); p.wait_for_timeout(1500)
        ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(s, "Phone width 390", "responsive", "open at 390 wide", "No sideways page scroll; Save goals reachable", ov <= 4, f"page {ov}px wider than the screen", "Low")
        p.set_viewport_size({"width": 1440, "height": 900})
    except Exception as ex:
        print("ERROR", str(ex)[:500]); p.screenshot(path=str(TMP / "dst_goals_fail.png"), full_page=True)
        case(s, "Script stopped", "functional", "see actual", "-", False, "automation stopped: " + str(ex)[:300], "Medium")
    finally:
        try:
            s.go(PATH); p.wait_for_timeout(2500); cur = vals()
            ins = main.locator("input")
            for i, v in enumerate(v0):
                if i < len(cur) and cur[i] != v and "(locked)" not in v: ins.nth(i).fill(v)
            save().click(); p.wait_for_timeout(3500); print("restore msg", dismiss(s))
            s.go(PATH); p.wait_for_timeout(2500); cur = vals()
        except Exception as ex: print("restore err", str(ex)[:200]); cur = None
        end = snap(); diff = {k: (before.get(k), end.get(k)) for k in set(before) | set(end) if before.get(k) != end.get(k)}
        numdiff = {k: v for k, v in diff.items() if not (v[0] and v[1] and float(v[0][1] if v[0][1] != "NULL" else 0) == float(v[1][1] if v[1][1] != "NULL" else 0))}
        case(s, "Put the original values back", "functional", "type the first values again, Save goals; compare the page and goal_entries with the copy taken before the test", "Every field and every goal_entries value as before", cur == v0 and not numdiff, f"page fields equal={cur == v0} (before={v0[:12]}, now={(cur or [])[:12]}); goal_entries differences left={numdiff}; rows before={len(before)}, now={len(end)}")
    s.close()
