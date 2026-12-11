from common import *
import json, re
import apiclient as A
P = "/district-admin-dashboard/district-committee"; NAME = f"QA_TEST_ deep group {STAMP}"
G = lambda: sql("select id, group_name, isdeleted, fk_parent_group_id from district_committee_group where group_name like 'QA_TEST_ deep group%' and isdeleted=0 order by 1 desc")
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); dlg = p.locator("[role=dialog]").last; bodies = []
    p.on("request", lambda r: bodies.append((r.method, r.url.split("/api/")[-1], (r.post_data or "")[:400])) if r.method != "GET" and "/api/" in r.url else None)
    case = lambda n, f, cat, st, ex, ok, act, sev="High", role="district_admin", shot=False: rec(s, f"DEEP-DST-DCG-{n:02d}", "district-committee", f, P + "/groups/[id]", role, cat, "District admin > District Committee > open QA group: " + st, ex, ok, act, sev, shot=shot)
    nong = lambda: [a for a in s.api if not a.startswith("GET")]
    def dump(tag):
        print(tag, "URL", p.url.split("/admin")[-1], "| DLG", dlg.inner_text()[:400].replace("\n", " / ") if p.locator("[role=dialog]").count() and dlg.is_visible() else None)
        print(tag, "CTRL", p.evaluate("() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] button, [role=dialog] select, [role=dialog] textarea')].filter(e=>e.offsetWidth).map(e => e.tagName+':'+(e.type||'')+':'+(e.placeholder||e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,30))"))
    def add_member(nm):
        main.get_by_role("button", name="Add member").click(); p.wait_for_timeout(1500); dlg.get_by_placeholder("Full name").fill(nm); dlg.get_by_placeholder("For example Chair").fill("QA_TEST_ Chair")
        s.mark(); dlg.locator("button").filter(has_text=re.compile("^Add$")).last.click(); p.wait_for_timeout(2500); return dismiss(s)
    gid = None
    try:
        s.go(P); p.wait_for_timeout(2500); main.get_by_role("button", name="Add Group").click(); p.wait_for_timeout(2500); main.get_by_placeholder("For example District Training Team").fill(NAME)
        add_member("QA_TEST_ deep nonmember A " + STAMP); main.get_by_role("button", name="Save group").click(); p.wait_for_timeout(3500); dismiss(s)
        gid = [g for g in G() if g["group_name"] == NAME][0]["id"]; R.created("district_committee_group", gid, NAME, "UI add", "delete on the same screen"); GP = f"{P}/groups/{gid}"
        mem = lambda: sql(f"select * from district_committee_member where fk_group_id={gid}") if MC else []
        mc = list(sql("select * from district_committee_member limit 1")[0]); MC = "fk_group_id" in mc; print("MEMBER COLS", mc)
        if not MC:
            gm = sql("select TABLE_NAME from information_schema.columns where table_schema=database() and COLUMN_NAME='fk_group_id'"); print("TABLES WITH fk_group_id", gm)
        # second member on the group page
        s.go(GP); p.wait_for_timeout(3000); m = add_member("QA_TEST_ deep nonmember B " + STAMP); t = main.inner_text()
        case(12, "Add a second member (non-member) on the group page", "functional", "Add member, name + designation, Add", "Listed in the group's members", "nonmember B" in t, f"calls={nong()}; message={m!r}; listed={'nonmember B' in t}")
        # empty member
        main.get_by_role("button", name="Add member").click(); p.wait_for_timeout(1500); ab = dlg.locator("button").filter(has_text=re.compile("^Add$")).last; dis = ab.is_disabled(); s.mark()
        if not dis: ab.click(); p.wait_for_timeout(1500)
        case(13, "Add member with no name is refused", "validation", "Add member, press Add with nothing typed", "Not added; Name required", dis or not [a for a in nong() if a.endswith(" 200")], f"Add disabled={dis}; calls={nong()}; dialog={dlg.inner_text()[-80:]!r}", "Medium"); p.keyboard.press("Escape"); p.wait_for_timeout(500)
        # edit member
        s.go(GP); p.wait_for_timeout(3000); main.get_by_role("button", name=re.compile("^Edit QA_TEST_ deep nonmember B")).first.click(); p.wait_for_timeout(1500); dump("EDIT MEMBER")
        dlg.get_by_placeholder("For example Chair").fill("QA_TEST_ Secretary " + XSS); dlg.get_by_placeholder("Mobile number").fill("abc123"); mob = dlg.get_by_placeholder("Mobile number").input_value()
        s.mark(); dlg.locator("button").filter(has_text=re.compile("^(Update|Save)")).last.click(); p.wait_for_timeout(3000); m = dismiss(s); s.go(GP); p.wait_for_timeout(3000); t = main.inner_text(); inj = p.locator("img[src='x']").count()
        case(14, "Edit a group member (designation with script text, mobile with letters)", "functional", "Edit member B: designation = 'QA_TEST_ Secretary' + script text, mobile 'abc123', save; reopen the group", "Designation saved and shown as text; letters in the mobile refused or not typed", "QA_TEST_ Secretary" in t and inj == 0 and "abc123" not in t,
             f"calls={nong()}; message={m!r}; mobile field held {mob!r}; designation shown={'QA_TEST_ Secretary' in t}; 'abc123' shown in list={'abc123' in t}; injected elements={inj}", "Medium")
        # remove member B
        main.get_by_role("button", name=re.compile("^Remove QA_TEST_ deep nonmember B")).first.click(); p.wait_for_timeout(1500); s.mark(); cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Delete|Remove|Yes|Confirm|OK)", re.I)); cb.count() and cb.last.click(); p.wait_for_timeout(3000); m = dismiss(s); t = main.inner_text()
        case(15, "Remove a group member", "functional", "Remove member B and confirm", "Member B gone, member A stays", "nonmember B" not in t and "nonmember A" in t, f"calls={nong()}; message={m!r}; B listed={'nonmember B' in t}; A listed={'nonmember A' in t}")
        # rename
        s.go(GP); p.wait_for_timeout(3000); main.get_by_role("button", name="Rename group").click(); p.wait_for_timeout(1500); dump("RENAME")
        box = dlg if p.locator("[role=dialog]").count() and dlg.is_visible() else main; i = box.locator("input[type=text], input:not([type])").first; i.fill(""); sv = box.locator("button").filter(has_text=re.compile("^(Save|Rename|Update)")).last; dis = sv.is_disabled(); s.mark()
        if not dis: sv.click(); p.wait_for_timeout(1500); dismiss(s)
        e_calls = nong(); NEW = NAME + " renamed"
        if not (p.locator("[role=dialog]").count() and dlg.is_visible()) and not box.locator("input[type=text], input:not([type])").count(): main.get_by_role("button", name="Rename group").click(); p.wait_for_timeout(1500)
        i = box.locator("input[type=text], input:not([type])").first; i.fill(NEW); s.mark(); box.locator("button").filter(has_text=re.compile("^(Save|Rename|Update)")).last.click(); p.wait_for_timeout(3000); m = dismiss(s); g = [x for x in G() if x["id"] == gid]
        case(16, "Rename the group (empty name refused, then a new name)", "functional", "Rename group: clear the name and save; then type a new name and save; select district_committee_group", "Empty refused; new name stored and shown", bool(g) and g[0]["group_name"] == NEW and not [a for a in e_calls if a.endswith(" 200")],
             f"empty: save disabled={dis}, calls={e_calls}; rename calls={nong()}; message={m!r}; stored name={g[0]['group_name'] if g else None!r}")
        # document
        s.go(GP); p.wait_for_timeout(3000); pdf = TMP / "QA_TEST_deep_group.pdf"; pdf.write_bytes(b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n")
        s.mark(); ub = main.get_by_role("button", name="Upload"); m0 = "Upload disabled" if ub.is_disabled() else (ub.click(), p.wait_for_timeout(1500), dismiss(s))[2]; c0 = nong()
        main.locator("input:not([type=search]):not([type=file]):not([type=hidden])").last.fill("QA_TEST_ deep doc " + STAMP); main.locator("input[type=file]").last.set_input_files(str(pdf)); s.mark(); bodies.clear(); main.get_by_role("button", name="Upload").dblclick(); p.wait_for_timeout(4000); m = dismiss(s); t = main.inner_text(); c1 = nong()
        i0 = t.find("Documents"); print("DOCS", t[i0:i0 + 400].replace("\n", " / "), c1, "| BTN", [b.get_attribute("aria-label") or b.inner_text()[:25] for b in main.locator("button, a").all() if b.is_visible()][-10:])
        ndoc = t[i0:].count("QA_TEST_ deep doc")
        case(17, "Upload a group document (empty refused, then a PDF, double click Upload)", "functional", "press Upload with nothing; then Title + PDF, double click Upload", "Empty refused; exactly one document listed", ndoc == 1 and not [a for a in c0 if a.endswith(" 200")], f"empty: calls={c0}, message={m0!r}; upload calls={c1}; message={m!r}; documents listed with my title={ndoc}", shot=True)
        lk = main.locator("a, button").filter(has_text=re.compile("QA_TEST_ deep doc|Download|View", re.I)); 
        if lk.count():
            r = try_download(s, lk.first, name_hint="grpdoc"); print("DOC DL", {k: r.get(k) for k in ("file", "size", "head", "hits")})
            case(18, "Open / download the group document", "functional", "press the document", "The PDF comes back", (r.get("size") or 0) > 100 or any(h.endswith(" 200") and ("document" in h.lower() or ".pdf" in h.lower()) for h in r.get("hits", [])), f"file={r.get('file')}; size={r.get('size')}; requests={r.get('hits', [])[-3:]}", "Medium")
        r = {role: A.call("GET", f"/api/districts/1/committee/groups/{gid}/members", role=role)[0] for role in ("QA_DA2", "club_admin", "QA_AG1")}
        case(19, "Other tenants cannot read the group's members", "authorization", f"QA_DA2, club admin and AG call GET /api/districts/1/committee/groups/{gid}/members", "403 for the other district; own-district roles as designed", r["QA_DA2"] in (401, 403, 404), f"statuses={r}", role="QA_DA2")
        s.go(GP); p.wait_for_timeout(3000); db = main.locator("button").filter(has_text=re.compile("^(Delete|Remove)$")); dbl = main.locator("button[aria-label*='document' i], button[aria-label^='Delete QA_TEST_ deep doc'], button[aria-label^='Remove QA_TEST_ deep doc']")
        tgt = dbl.last if dbl.count() else db.last
        if tgt.count():
            s.mark(); tgt.click(); p.wait_for_timeout(1500); cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Delete|Remove|Yes|Confirm|OK)", re.I)); cb.count() and cb.last.click(); p.wait_for_timeout(3000); dismiss(s); t = main.inner_text()
            case(20, "Delete the group document", "functional", "press Delete on the document and confirm", "Document gone from the list", "QA_TEST_ deep doc" not in t, f"calls={nong()}; still listed={'QA_TEST_ deep doc' in t}")
        # sub-group
        s.go(GP); p.wait_for_timeout(3000); s.mark(); main.get_by_role("button", name="Add sub-group").click(); p.wait_for_timeout(2500); dump("SUBGROUP"); f = s.form_dump()
        print("SUB PAGE", main.inner_text()[:500].replace("\n", " / "), "| INPUTS", [(i["type"], i["ph"] or i["label"]) for i in f["inputs"]][:8], "| BTN", f["buttons"][:20])
        box = dlg if p.locator("[role=dialog]").count() and dlg.is_visible() else main
        i = box.locator("input[type=text]:visible, input:not([type]):visible").first; i.fill(f"QA_TEST_ deep subgroup {STAMP}")
        if main.get_by_role("button", name="Add member").count() and "sub" in p.url: add_member("QA_TEST_ deep nonmember S " + STAMP)
        print("SUB BEFORE SAVE", main.inner_text()[-300:].replace(chr(10), " / ")); sv = main.get_by_role("button", name="Save sub group"); s.mark(); bodies.clear(); sv.dblclick(timeout=6000); p.wait_for_timeout(3500); m = dismiss(s)
        sg = sql(f"select * from district_committee_sub_group where fk_group_id={gid}"); ch = [x for x in sql(f"select id, group_name from district_committee_group where fk_parent_group_id={gid} and isdeleted=0")]
        s.go(GP); p.wait_for_timeout(3000); t = main.inner_text(); print("SUB SAVE", nong(), m, sg, ch, bodies[-2:])
        case(21, "Add a sub-group inside the group (double click save)", "functional", "Add sub-group, name it, double click save; select district_committee_sub_group / child groups; reopen the group", "Exactly one sub-group, shown on the group page", (len(sg) + len(ch)) == 1 and "QA_TEST_ deep subgroup" in t, f"calls={nong()}; message={m!r}; sub_group rows={len(sg)}; child group rows={len(ch)}; shown on the group page={'QA_TEST_ deep subgroup' in t}", shot=True)
    except Exception as e: print("GRP2 ERR", str(e)[:500]); p.screenshot(path=str(TMP / "dst_grp2_err.png")); dump("ERR")
    try:
        for _ in range(3):
            s.go(P); p.wait_for_timeout(2500); b = main.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep group")).first
            if not b.count(): break
            s.mark(); b.click(); p.wait_for_timeout(1500); cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Delete|Remove|Yes|Confirm|OK)", re.I)); cb.count() and cb.last.click(); p.wait_for_timeout(2500); print("DEL", nong(), dismiss(s))
    except Exception as e: print("DEL ERR", str(e)[:300])
    left = G(); sgl = sql(f"select * from district_committee_sub_group where fk_group_id={gid}") if gid else []
    case(22, "Delete the QA group (with its sub-group and members)", "functional", "Delete the group on the list and confirm; select district_committee_group and sub_group", "No live QA group; its sub-group no longer live", not left, f"live QA groups={left}; sub-group rows of the group={str(sgl)[:300]}")
    s.close()
