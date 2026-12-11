"""Super Admin master data CRUD in dialogs: Area of Focus and Module Categories. Add / validate / edit / search / export / access / delete a QA_TEST_ row."""
import re, json
from common import *
CFG = {
 "aof": dict(module="area-of-focus", path="/settings/area-of-focus", add="Add Area of Focus", ok="^Add$", table="area_of_focus_master", col="name", pk="pk_area_of_focus_id", export="Export CSV", order=False),
 "cit": dict(module="citation", path="/districts/1/citation/v2", add="Add category", ok="^(Add|Create|Save)", table="district_citation_category", col="category_name", pk="pk_id", export=None, order=True, role="district_admin", authz=("club_admin", "QA_DA2", "QA_AG1")),
 "cat": dict(module="module-categories", path="/admin/module-categories", add="Add Category", ok="^Create$", table="module_categories", col="CategoryName", pk="pk_category_id", export=None, order=True),
}
which = sys.argv[1:] or list(CFG)
with sync_playwright() as pw:
    for key in which:
        c = CFG[key]; M = c["module"]; T = key.upper(); ROLE = c.get("role", "super_admin")
        s = Session(pw, ROLE); p = s.page
        reqs = []
        p.on("request", lambda r: r.method in ("POST", "PUT", "DELETE", "PATCH") and "/api/" in r.url and reqs.append((r.method, r.url.replace(BASE, ""), r.post_data)))
        R.remove(f"DEEP-DST-{T}-"); n = [0]
        NAME = f"QA_TEST_ deep {key} {STAMP}"; NAME2 = NAME + " ed " + XSS
        def case(feature, cat, steps, expected, ok, actual, sev="High", data="", role=None, blocked=None, ss=s):
            role = role or ROLE
            n[0] += 1
            rec(ss, f"DEEP-DST-{T}-{n[0]:02d}", M, feature, c["path"], role, cat, ROLE + " > " + c["path"] + ": " + steps, expected, ok, actual, sev, data, blocked)
        rows = lambda like="QA_TEST_ deep": sql(f"select * from {c['table']} where {c['col']} like '{like}%' order by 1 desc")
        dlg = p.locator("[role=dialog]").last
        def open_add():
            s.go(c["path"]); p.wait_for_timeout(1200); p.get_by_role("button", name=c["add"]).first.click()
            try: dlg.locator("input:not([type=number]):not([type=hidden]):not([type=checkbox])").first.wait_for(timeout=10000)
            except Exception:
                print("NO DIALOG INPUT; dialogs:", p.locator("[role=dialog]").count(), p.locator("[role=dialog]").all_inner_texts()[:3], "| body:", s.text()[:300].replace(chr(10), " / ")); p.screenshot(path=str(TMP / "dst_master_fail.png")); raise
        try:
            # empty
            open_add(); s.mark(); okb = dlg.locator("button").filter(has_text=re.compile(c["ok"])).last
            if not okb.is_disabled(): okb.click(); p.wait_for_timeout(1500)
            w = [a for a in s.api if not a.startswith("GET")]
            case("Empty name is refused", "validation", f"'{c['add']}', press {c['ok']} with nothing typed", "Not saved; Name marked required", not [a for a in w if a.endswith(" 200") or a.endswith(" 201")] and dlg.is_visible(), f"save button disabled={okb.is_disabled()}; dialog still open={dlg.is_visible()}; calls={w}; msg={dlg.inner_text()[:160]!r}")
            # too long
            long = "QA_TEST_ deep long " + "x" * 300
            open_add(); dlg.locator("input:not([type=number]):not([type=hidden]):not([type=checkbox])").first.fill(long); typed = dlg.locator("input:not([type=number]):not([type=hidden]):not([type=checkbox])").first.input_value(); s.mark()
            dlg.locator("button").filter(has_text=re.compile(c["ok"])).last.click(); p.wait_for_timeout(2500)
            w = [a for a in s.api if not a.startswith("GET")]; lr = rows("QA_TEST_ deep long")
            case("A 319 character name is refused or cut to the limit", "validation", "type a 319 character name and save", "Refused with a message, or cut to the column limit without a server error", not any(a.endswith(" 500") for a in w),
                 f"input accepted {len(typed)} chars; calls={w}; stored length={[len(r[c['col']]) for r in lr]}; msg={dlg.inner_text()[:120]!r}" if dlg.is_visible() else f"input accepted {len(typed)} chars; calls={w}; stored length={[len(r[c['col']]) for r in lr]}", "Medium", data="319 chars")
            # valid + double click
            open_add(); dlg.locator("input:not([type=number]):not([type=hidden]):not([type=checkbox])").first.fill(NAME)
            if c["order"]: dlg.locator("input[type=number]").fill("97")
            s.mark(); reqs.clear()
            try: dlg.locator("button").filter(has_text=re.compile(c["ok"])).last.dblclick(timeout=5000)
            except Exception as e: print("dbl", str(e)[:80])
            p.wait_for_timeout(3000); s.settle()
            r = [x for x in rows(NAME) if x[c["col"]] == NAME]; createreq = [q for q in reqs if q[0] == "POST"][:1]
            print("CREATE REQ", createreq, "ROWS", r)
            for x in r: R.created(c["table"], x[c["pk"]], NAME, "UI add", "delete on the same screen")
            case("Add with valid data (double click on the save button)", "functional", f"add '{NAME}'" + (" with sort order 97" if c["order"] else "") + ", double click save; select from " + c["table"], "Exactly one row, active, shown in the list",
                 len(r) == 1 and NAME.upper() in s.text().upper(), f"rows in SQL={len(r)}; in list={NAME.upper() in s.text().upper()}; calls={[a for a in s.api if not a.startswith('GET')]}; row={str(r[:1])[:260]}", data=NAME)
            # negative / huge sort order
            if c["order"]:
                res = {}
                for v in ("-5", "99999999999"):
                    open_add(); dlg.locator("input:not([type=number]):not([type=hidden]):not([type=checkbox])").first.fill(f"QA_TEST_ deep cat ord{v[:3]} {STAMP}"); dlg.locator("input[type=number]").fill(v); s.mark()
                    dlg.locator("button").filter(has_text=re.compile(c["ok"])).last.click(); p.wait_for_timeout(2500)
                    res[v] = [a for a in s.api if not a.startswith("GET")]
                rr = rows("QA_TEST_ deep cat ord")
                case("Sort order: negative and 11-digit values", "validation", "add categories with sort order -5 and 99999999999", "Refused with a message (or clamped); never a server error",
                     not any(a.endswith(" 500") for v in res.values() for a in v) and not [x for x in rr if int((x.get("SortOrder") or x.get("sort_order"))) < 0], f"calls={res}; stored={[(x[c['col']], (x.get("SortOrder") or x.get("sort_order"))) for x in rr]}", "Medium", data="-5 ; 99999999999")
            # duplicate name
            open_add(); dlg.locator("input:not([type=number]):not([type=hidden]):not([type=checkbox])").first.fill(NAME); s.mark()
            dlg.locator("button").filter(has_text=re.compile(c["ok"])).last.click(); p.wait_for_timeout(2500)
            r2 = [x for x in rows(NAME) if x[c["col"]] == NAME and x["isdeleted"] == "0"]
            case("The same name a second time", "validation", f"add '{NAME}' again", "Refused as a duplicate", len(r2) == 1, f"live rows with this name now={len(r2)}; calls={[a for a in s.api if not a.startswith('GET')]}; msg={(dlg.inner_text()[:140] if dlg.is_visible() else 'dialog closed')!r}", "Medium")
            # edit (with script text)
            s.go(c["path"]); p.get_by_role("button", name=re.compile("^Edit " + re.escape(NAME[:30]), re.I)).first.click(); dlg.wait_for(timeout=10000)
            print("EDIT DLG", dlg.inner_text()[:200].replace("\n", " / "), dlg.locator("input,select,button").count())
            dlg.locator("input:not([type=number]):not([type=hidden]):not([type=checkbox])").first.fill(NAME2)
            if c["order"] and dlg.locator("input[type=number]").count(): dlg.locator("input[type=number]").fill("98")
            s.mark(); dlg.get_by_role("button", name=re.compile("^(Save|Update)", re.I)).first.click(); p.wait_for_timeout(3000); s.settle()
            s.go(c["path"]); p.wait_for_timeout(800)
            r = rows(NAME); injected = p.locator('main img[src="x"]').count()
            okv = len([x for x in r if x[c["col"]] == NAME2]) == 1 and injected == 0 and "onerror" in s.text().lower() and (not c["order"] or (r[0].get("SortOrder") or r[0].get("sort_order")) == "98")
            case("Edit: change the name (with script text)" + (" and sort order" if c["order"] else ""), "functional", f"Edit, name -> '{NAME2}'" + (", sort order 98" if c["order"] else "") + ", save; reload; select", "Saved as typed; the script text shows as plain text",
                 okv, f"SQL name={[x[c['col']] for x in r if x['isdeleted']=='0'][:2]} order={[(x.get("SortOrder") or x.get("sort_order")) for x in r][:1]}; shown as text={'onerror' in s.text().lower()}; injected <img> elements={injected}", data=NAME2)
            # search
            sb = p.locator("main input[type=search]").first; sb.fill("QA_TEST_ deep " + key); p.wait_for_timeout(1200)
            cnt = p.get_by_role("button", name=re.compile("^Edit ")).count(); t = s.text()
            sb.fill("zzzzqqq"); p.wait_for_timeout(1000); cnt0 = p.get_by_role("button", name=re.compile("^Edit ")).count()
            case("Search box filters the list", "functional", "search 'QA_TEST_ deep " + key + "', then 'zzzzqqq'", "Only matching rows; none for nonsense", cnt >= 1 and NAME.upper() in t.upper() and cnt0 == 0, f"rows for QA search={cnt}; rows for nonsense={cnt0}", "Medium")
            # export
            if c["export"]:
                s.go(c["path"]); r_ = try_download(s, p.get_by_role("button", name=c["export"]).first, name_hint=key)
                body = open(r_["path"], encoding="utf-8", errors="replace").read() if r_.get("path") else ""
                case(f"{c['export']}", "functional", f"press {c['export']}", "A CSV downloads and has the QA row; a name that starts with = + - @ is not left as a formula", bool(r_["file"]) and NAME in body, f"file={r_['file']} size={r_.get('size')} lines={body.count(chr(10))} has QA row={NAME in body}; first line={body[:80]!r}")
            # access: district admin replays the create call
            if createreq:
                m_, u_, b_ = createreq[0]; body = json.loads(b_) if b_ else {}
                for k in body:
                    if body[k] == NAME: body[k] = f"QA_TEST_ deep {key} authz {STAMP}"
                out = {}
                for role in c.get("authz", ("district_admin", "club_admin")):
                    out[role] = A.call(m_, u_, role=role, body=body)[0]
                az = rows(f"QA_TEST_ deep {key} authz")
                case("Other logins cannot add rows here", "authz", f"replay {m_} {u_} as {list(out)}", "403 for each; nothing stored", all(v in (401, 403) for v in out.values()) and not az, f"answers={out}; rows stored={len(az)}", "Critical", role=list(out)[0])
            # phone
            p.set_viewport_size({"width": 390, "height": 844}); s.go(c["path"]); p.wait_for_timeout(800)
            ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth"); vis = p.get_by_role("button", name=c["add"]).first.is_visible()
            case("Phone width 390", "responsive", "open at 390 wide", "No sideways page scroll; Add button reachable", ov <= 4 and vis, f"page {ov}px wider than screen; Add visible={vis}", "Low")
            p.set_viewport_size({"width": 1440, "height": 900})
        except Exception as e:
            print("ERROR in", key, str(e)[:400])
            case("Script stopped", "functional", "see actual", "-", False, "automation stopped: " + str(e)[:300], "Medium")
        finally:
            # delete every QA row of mine through the screen
            for guard in range(8):
                s.go(c["path"]); p.wait_for_timeout(800)
                b = p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep", re.I))
                if not b.count(): break
                s.mark(); b.first.click(); p.wait_for_timeout(1000)
                cf = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|Remove)", re.I))
                if cf.count(): cf.last.click()
                else: confirm(s)
                p.wait_for_timeout(2000); dismiss(s)
            left = [x for x in rows() if x["isdeleted"] == "0"]; print("confirm/dismiss", dismiss(s))
            case("Delete the QA rows", "functional", "press Delete on each QA_TEST_ deep row and confirm; select", "Gone from the list; isdeleted=1 in SQL", not left and "QA_TEST_ DEEP" not in s.text().upper(), f"live QA rows left in SQL={[(x[c['pk']], x[c['col']][:40]) for x in left]}; all QA rows={[(x[c['pk']], x['isdeleted']) for x in rows()]}; last calls={s.calls()}")
            s.close()
