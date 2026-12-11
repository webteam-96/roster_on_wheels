from common import *
import json, re
import apiclient as A
P = "/district-admin-dashboard/district-committee"; NAME = f"QA_TEST_ deep group {STAMP}"
grp = lambda: sql("select * from district_committee_group where " + GC + " like 'QA_TEST_ deep group%' order by 1 desc")
cols = list(sql("select * from district_committee_group limit 1")[0]); GC = next(c for c in cols if "name" in c.lower()); PK = cols[0]; DEL = next((c for c in cols if "delet" in c.lower()), None)
print("COLS", cols)
live = lambda: [r for r in grp() if not DEL or r[DEL] == "0"]
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); dlg = p.locator("[role=dialog]").last; bodies = []
    p.on("request", lambda r: bodies.append((r.method, r.url.split("/api/")[-1], (r.post_data or "")[:500])) if r.method != "GET" and "/api/" in r.url else None)
    case = lambda n, f, cat, st, ex, ok, act, sev="High", role="district_admin", shot=False: rec(s, f"DEEP-DST-DCG-{n:02d}", "district-committee", f, P, role, cat, "District admin > District Committee > groups: " + st, ex, ok, act, sev, shot=shot)
    def dump(tag): print(tag, "DLG", dlg.inner_text()[:500].replace("\n", " / ") if p.locator("[role=dialog]").count() else None, "| CTRL", p.evaluate("() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] button, [role=dialog] select, [role=dialog] textarea')].filter(e=>e.offsetWidth).map(e => e.tagName+':'+(e.type||'')+':'+(e.placeholder||e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,30))"))
    def add(name, dbl=False, member=True):
        s.go(P); p.wait_for_timeout(2500); main.get_by_role("button", name="Add Group").click(); p.wait_for_timeout(2500)
        if name is not None: main.get_by_placeholder("For example District Training Team").fill(name)
        if member:
            main.get_by_role("button", name="Add member").click(); p.wait_for_timeout(1500)
            box = dlg if p.locator("[role=dialog]").count() else main
            if not add.dumped: dump("MEMBER"); print("MEMBER MAIN", main.inner_text()[-500:].replace("\n", " / ")); add.dumped = True
            dlg.get_by_placeholder("Full name").fill("QA_TEST_ deep nonmember " + STAMP); dlg.get_by_placeholder("For example Chair").fill("QA_TEST_ Chair")
            dlg.locator("button").filter(has_text=re.compile("^Add$")).last.click(); p.wait_for_timeout(1500)
        b = main.get_by_role("button", name="Save group"); s.mark(); bodies.clear()
        if b.is_disabled(): return "Save group disabled; " + main.inner_text()[main.inner_text().find("Required"):][:60], []
        (b.dblclick if dbl else b.click)(timeout=6000); p.wait_for_timeout(3500); m2 = dismiss(s); return m2, [a for a in s.api if not a.startswith("GET")]
    add.dumped = False
    try:
        m, c = add(None, member=False); case(1, "Add Group with no name and no member is refused", "validation", "Add Group, leave name and members empty", "Not saved", not live(), f"result={m!r}; calls={c}", "Medium")
        m, c = add("QA_TEST_ deep group long " + "x" * 300); lr = [r for r in live() if "long" in r[GC]]
        case(2, "A 324 character group name is refused or cut", "validation", "type a 324 character name and save", "Refused with a message or cut to the limit, no server error", not any(x.endswith(" 500") for x in c), f"result={m[:120]!r}; calls={c}; stored length={[len(r[GC]) for r in lr]}", "Medium")
        m, c = add(NAME, dbl=True); mine = [r for r in live() if r[GC] == NAME]; body = bodies[-1] if bodies else None; print("ADD", c, m, mine, body)
        for r in live(): R.created("district_committee_group", r[PK], r[GC][:40], "UI add", "delete on the same screen")
        s.go(P); p.wait_for_timeout(2500)
        case(3, "Add a group (double click save)", "functional", f"Add Group '{NAME}', double click save; select district_committee_group", "Exactly one row, listed under groups", len(mine) == 1 and NAME in main.inner_text(), f"calls={c}; message={m!r}; rows={len(mine)}; listed={NAME in main.inner_text()}", shot=True)
        m, c = add(NAME); n2 = len([r for r in live() if r[GC] == NAME]); case(4, "The same group name twice", "validation", "add the same name again", "Refused, or clearly allowed; never a server error", n2 == 1, f"result={m[:100]!r}; calls={c}; live rows with this name={n2}", "Low")
        m, c = add("QA_TEST_ deep group " + XSS); s.go(P); p.wait_for_timeout(2500); inj = p.locator("img[src='x']").count()
        case(5, "Script text in a group name", "validation", "add a group named with " + XSS, "Shown as text, nothing runs", inj == 0, f"calls={c}; injected elements={inj}; shown as text={'onerror' in main.inner_text()}")
        if body and body[2]:
            r = {role: A.call(body[0], "/api/" + body[1], role=role, body=json.loads(body[2]))[0] for role in ("QA_DA2", "club_admin")}
            case(6, "Other district admin and club admin cannot add a group to district 5656", "authorization", f"QA_DA2 and club admin send {body[0]} /api/{body[1]}", "403 for both", all(v in (401, 403, 404) for v in r.values()), f"statuses={r}", role="QA_DA2")
        # search + open
        gs = main.get_by_placeholder("Search by group name"); gs.fill(NAME[-12:]); p.wait_for_timeout(600); sb = main.get_by_role("button", name="Search").last; sb.click(); p.wait_for_timeout(2000); t = main.inner_text()
        case(7, "Search groups by name", "functional", f"type '{NAME[-12:]}' in 'Search by group name', Search", "Only the matching group is listed", NAME in t and "Testing Team" not in t[t.find("Add Group"):], f"my group listed={NAME in t}; other group 'Testing Team' still listed={'Testing Team' in t[t.find('Add Group'):]}", "Medium")
        s.go(P); p.wait_for_timeout(2500); s.mark(); main.get_by_role("button", name="Open " + NAME).first.click(); p.wait_for_timeout(3500); f = s.form_dump()
        print("OPEN url", p.url.split("/admin")[-1], "|", main.inner_text()[:800].replace("\n", " / ")); print("OPEN BTN", f["buttons"][:30], "INPUTS", [(i["type"], i["ph"] or i["label"]) for i in f["inputs"]][:12]); dump("OPEN"); print("OPEN API", [a for a in s.api if "/api/" in a and "dashboard" not in a][-6:])
        gurl = p.url.split("/admin", 1)[-1]
        case(8, "Open a group", "functional", "press Open on the QA group", "Group page opens with its members and sub-groups, no error", NAME in s.text() and "Page Not Found" not in s.text(), f"url={gurl}; text={main.inner_text()[:200]!r}", shot=True)
        # sub group / member add on the opened page
        for nm in ("Add Sub Group", "Add Sub-Group", "Add Subgroup", "Add Member", "Add Members"):
            b = main.get_by_role("button", name=re.compile("^" + nm, re.I))
            if b.count():
                b.first.click(); p.wait_for_timeout(1500); dump("SUB " + nm)
                i = dlg.locator("input:not([type=hidden]):not([type=checkbox]):not([type=number])")
                if "sub" in nm.lower() and i.count():
                    i.first.fill(f"QA_TEST_ deep subgroup {STAMP}"); s.mark(); dlg.locator("button").filter(has_text=re.compile("^(Add|Save|Create)")).last.dblclick(); p.wait_for_timeout(3000); m = dismiss(s)
                    sg = sql("select * from district_committee_sub_group order by 1 desc limit 2"); mine_sg = [r for r in sg if any(str(v).startswith("QA_TEST_ deep subgroup") for v in r.values())]
                    case(9, "Add a sub-group inside the group (double click save)", "functional", f"{nm}, name it, double click save; select district_committee_sub_group", "Exactly one sub-group row, shown on the group page", len(mine_sg) == 1 and "QA_TEST_ deep subgroup" in main.inner_text(), f"calls={[a for a in s.api if not a.startswith('GET')]}; message={m!r}; rows={len(mine_sg)}; shown={'QA_TEST_ deep subgroup' in main.inner_text()}")
                    print("SUBGROUP PAGE BTN", s.form_dump()["buttons"][:30])
                else: p.keyboard.press("Escape")
        p.set_viewport_size({"width": 390, "height": 844}); s.go(P); p.wait_for_timeout(2500); over = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(10, "District Committee at phone width 390", "responsive", "open at 390 wide", "No sideways scroll of the page", over <= 4, f"page wider than screen by {over}px", "Low"); p.set_viewport_size({"width": 1440, "height": 900})
    except Exception as e: print("GRP ERR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_grp_err.png"))
    # delete every QA group of mine
    try:
        for r in live():
            s.go(P); p.wait_for_timeout(2500); b = main.locator("button[aria-label^='Delete QA_TEST_ deep group'], button").filter(has_text=re.compile("^$")).first
            b = main.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep group")).first
            if not b.count(): break
            s.mark(); b.click(); p.wait_for_timeout(1500); cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Delete|Remove|Yes|Confirm|OK)", re.I)); cb.count() and cb.last.click(); p.wait_for_timeout(2500); print("DEL", [a for a in s.api if not a.startswith("GET")], dismiss(s))
    except Exception as e: print("GRP DEL ERR", str(e)[:300])
    s.go(P); p.wait_for_timeout(2500); lv = live(); sgl = sql("select * from district_committee_sub_group order by 1 desc limit 2")
    case(11, "Delete the QA groups", "functional", "press Delete on each QA_TEST_ group and confirm; select district_committee_group", "No live QA group; gone from the list; other groups untouched", not lv and "QA_TEST_ deep group" not in main.inner_text() and "Testing Team" in main.inner_text(), f"live QA groups={[(r[PK], r[GC][:30]) for r in lv]}; still listed={'QA_TEST_ deep group' in main.inner_text()}; latest sub-group rows={str(sgl)[:260]}")
    s.close()
