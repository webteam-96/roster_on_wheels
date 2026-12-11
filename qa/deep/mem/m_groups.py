"""Sub-groups and web links (club level).  usage: python m_groups.py club_admin <QA member id> | club_tcv 0"""
import sys, re, traceback
from common import *

run, MID = sys.argv[1], int(sys.argv[2])
CLUB = 1 if run == "club_tcv" else 31753
T = "T" if run == "club_tcv" else ""
ROLE = "super_admin" if run == "club_tcv" else "club_admin"
VIA = ("Thane City View opened as Super Admin through Global Search > Open. " if run == "club_tcv" else "Signed in as the ROW Test Club admin. ") + "Page opened by address (no menu item). "
SG, WL = f"QA_TEST_ deep subgroup {STAMP}", f"QA_TEST_ deep weblink {STAMP}"
MNAME = sql(f"select MemberName n from member_master_profile where pk_member_master_profile_id={MID}")[0]["n"] if MID else ""
recs = {"SUB": Rec("SUB", "sub-groups", ROLE, VIA), "WEB": Rec("WEB", "weblinks", ROLE, VIA)}


def dlg(p):
    return p.locator('[role=dialog], [role=alertdialog]').locator("visible=true").last


def msg_close(p):
    d = p.locator('[role=dialog], [role=alertdialog]').locator("visible=true")
    if d.count():
        t = d.last.inner_text().replace(chr(10), " | ")
        ok = d.last.get_by_role("button", name=re.compile("^(OK|Ok)$"))
        if ok.count() and len(t) < 300:
            ok.last.click(); p.wait_for_timeout(600); return t
    return ""


def errs(p):
    return [x.strip() for x in p.locator("[role=dialog] [class*=rose], [role=dialog] [class*=error], [role=dialog] [class*=destructive], [role=dialog] [role=alert]").all_inner_texts() if x.strip()][:4]


def case(fn):
    try:
        fn()
    except Exception as e:
        print("CASE ERROR", fn.__name__, str(e)[:500]); traceback.print_exc(limit=1)
        try:
            print("  DLG", dlg(s.page).inner_text()[:700].replace(chr(10), " | ") if dlg(s.page).count() else "-")
            print("  BTN", [b for b in (dlg(s.page) if dlg(s.page).count() else s.page.locator("main")).locator("button").all_inner_texts() if b.strip()][:25])
        except Exception:
            pass
        for _ in range(3):
            msg_close(s.page); s.page.keyboard.press("Escape")


def save_btn(p):
    return dlg(p).get_by_role("button", name=re.compile("^(Save|Create|Add|Update)")).last


with sync_playwright() as pw:
    s = session(pw, ROLE); p = s.page
    if run == "club_tcv":
        open_club(p)
    ONLY = sys.argv[3] if len(sys.argv) > 3 else ""
    for g in recs:
        if not ONLY or ONLY == g:
            R.remove(f"DEEP-MEM-{g}{T}-")
    SP, WP = f"/clubs/{CLUB}/sub-groups", f"/clubs/{CLUB}/weblinks"
    QS = lambda w: sql(f"select pk_sub_group_id id, GroupName n, fk_year_id y, isdeleted d from sub_groups where fk_club_id={CLUB} and {w}")
    QW = lambda w: sql(f"select pk_weblink_id id, Title t, left(Writeup,60) w, LinkType lt, LinkUrl u, ButtonText b, SortOrder so, IsActive a, fk_parent_id par, isdeleted d from weblinks where fk_club_id={CLUB} and {w}")

    def subgroups():
        add = lambda *a, **k: recs["SUB"].add(s, *a, tag=T, route=k.pop("route", SP), **k)
        s.go(SP); p.wait_for_timeout(2500)
        p.get_by_role("button", name="Add Sub Group").click(); p.wait_for_timeout(900)
        print("  SUB DLG", dlg(p).inner_text()[:500].replace(chr(10), " | ")); print("  SUB BTN", [b for b in dlg(p).locator("button").all_inner_texts() if b.strip()][:20])
        s.mark(); dis = save_btn(p).is_disabled()
        if not dis:
            save_btn(p).click(); p.wait_for_timeout(1500)
        m0 = msg_close(p); e0 = errs(p); w0 = writes(s)
        p.fill("#groupName", "G" * 400); ln = len(p.input_value("#groupName"))
        add("Sub-group: empty name refused, length limit", "validation", "Add Sub Group; save with no name; type 400 characters", "Not saved; the name has a length limit", not w0 and ln <= 200, f"save disabled when empty {dis}; messages {e0} {m0!r}; writes {w0 or 'none'}; name kept {ln} chars", "Medium")
        p.fill("#groupName", SG + " " + XSS)
        picked = []
        if MID:
            p.wait_for_timeout(2500)
            print("  SUB MEMBERS", [c.get_attribute("aria-label") for c in dlg(p).get_by_role("checkbox").all()][:20], "|", dlg(p).inner_text()[-400:].replace(chr(10), " | "))
            for nm_ in ("QA_TEST_ Member One", MNAME):
                c = dlg(p).get_by_role("checkbox", name=f"Select {nm_}", exact=True)
                if c.count():
                    c.first.evaluate("e => e.click()"); picked.append(nm_); p.wait_for_timeout(300)
            mv = dlg(p).get_by_role("button", name=re.compile("Add Selected|Add selected|Move|>>|→"))
            if mv.count():
                mv.first.click(); p.wait_for_timeout(500)
        s.mark(); save_btn(p).dblclick(); p.wait_for_timeout(3500); m = msg_close(p)
        rows = QS(f"GroupName like '{SG}%'")
        for r_ in rows:
            R.created("sub_groups", r_["id"], SG, "m_groups.py", "Sub Groups > Delete")
        mem = sql(f"select fk_member_master_profile_id m from sub_group_members where fk_sub_group_id={rows[0]['id']} and isdeleted=0") if rows else []
        s.go(SP); p.wait_for_timeout(2500); main = p.locator("main").inner_text()
        ok = len(rows) == 1 and SG in main and "<img" in main and (not MID or sorted(x["m"] for x in mem) == sorted(["2219", str(MID)]))
        add("Sub-group: create" + (" with two QA members" if MID else " (no members: this club's members are real people)") + ", double click on save", "functional", f"Add Sub Group: name with script text; " + (f"tick {picked}; " if MID else "") + "double-click save", "One group saved; listed with the script text as plain text" + ("; exactly the two QA members in it" if MID else ""),
            ok, f"posts {writes(s, ok_only=False)}; {m!r}; db {rows}; members {mem}; listed {SG in main}; script as text {'<img' in main}", "High", SG)
        if not rows:
            return
        gid = rows[0]["id"]; row = p.locator("main tbody tr", has_text=SG).first
        row.get_by_role("button", name="View Members").click(); p.wait_for_timeout(2000); vm = (dlg(p).inner_text() if dlg(p).count() else p.locator("main").inner_text())[:400].replace(chr(10), " | ")
        okv = (not MID) or ("QA_TEST_ Member One" in vm and MNAME in vm)
        p.keyboard.press("Escape"); s.go(SP); p.wait_for_timeout(2500)
        sb = p.get_by_placeholder("Search by group name..."); sb.fill(SG[-12:]); p.wait_for_timeout(1500); f1 = p.locator("main tbody tr").count(); sb.fill("zz-none-zz"); p.wait_for_timeout(1500); e_ = "No results found" in p.locator("main").inner_text(); sb.fill(""); p.wait_for_timeout(800)
        add("Sub-group: View Members and search", "functional", "View Members on the QA group; search by name; search with no match", "Members shown; search narrows to the group; no match gives the empty message", okv and f1 == 1 and e_, f"view members: {vm[:260]}; search rows {f1}; empty message {e_}", "Medium")
        p.locator("main tbody tr", has_text=SG).first.get_by_role("button", name="Edit").click(); p.wait_for_timeout(1500)
        back = p.input_value("#groupName"); p.fill("#groupName", SG + " ed")
        if MID:
            rm = dlg(p).get_by_role("button", name="Remove member")
            if rm.count():
                rm.first.click(); p.wait_for_timeout(400)
        s.mark(); save_btn(p).click(); p.wait_for_timeout(3500); m = msg_close(p)
        r2 = QS(f"pk_sub_group_id={gid}"); mem2 = sql(f"select fk_member_master_profile_id m from sub_group_members where fk_sub_group_id={gid} and isdeleted=0")
        add("Sub-group: edit name" + (" and take one member out" if MID else ""), "functional", "Edit: the saved name is shown; rename" + ("; remove the first selected member" if MID else "") + "; save", "New name saved" + ("; one member left" if MID else ""),
            r2[0]["n"] == SG + " ed" and XSS in back and (not MID or len(mem2) == 1), f"form showed {back[:70]!r}; calls {writes(s, ok_only=False)}; {m!r}; db {r2}; members now {mem2}", "High")
        o = session(pw, "QA_CA2"); o.mark(); o.go(SP); o.page.wait_for_timeout(3000); see = SG in o.text(); calls = [a for a in o.api if f"/{CLUB}/" in a or "sub-group" in a.lower()][:5]
        d1 = api(o, "DELETE", f"/api/sub-groups/{gid}"); d2 = api(o, "DELETE", f"/api/clubs/{CLUB}/sub-groups/{gid}"); still = QS(f"pk_sub_group_id={gid}")[0]["d"]
        recs["SUB"].add(o, "Another club's admin cannot see or delete the sub-group", "authz", f"As QA_TEST_ Club Admin Two: open {SP}; send delete calls for the group", "Refused; the group is still there", not see and still == "0" and not any(c.rsplit(' ', 1)[-1].startswith('2') and f'/{CLUB}/' in c for c in calls), f"sees the group {see}; page calls {calls}; delete answers {d1[0]} / {d2[0]}; isdeleted {still}", "Critical", route=SP, tag=T)
        o.close()
        m_ = session(pw, ROLE, mobile=True)
        if run == "club_tcv":
            open_club(m_.page)
        ov = {}
        for path in (SP, WP):
            m_.go(path); m_.page.wait_for_timeout(2500); ov[path[-10:]] = m_.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        recs["SUB"].add(m_, "Phone width (390): sub-groups and web links", "responsive", "Both lists at 390 px", "No sideways scroll of the page", all(v <= 4 for v in ov.values()), f"sideways overflow px {ov}", "Low", route=SP, tag=T)
        m_.close()
        s.go(SP); p.wait_for_timeout(2500); s.mark(); p.locator("main tbody tr", has_text=SG).first.get_by_role("button", name="Delete").click(); p.wait_for_timeout(900)
        t = dlg(p).inner_text().replace(chr(10), " | ") if dlg(p).count() else ""
        if dlg(p).count():
            dlg(p).get_by_role("button", name=re.compile("Delete|Yes|Confirm")).last.click()
        p.wait_for_timeout(3000); msg_close(p)
        r3 = QS(f"pk_sub_group_id={gid}")
        add("Sub-group: delete", "functional", "Delete on the QA group; confirm", "Gone from the list; soft-deleted in the database", r3[0]["d"] == "1" and SG not in p.locator("main").inner_text(), f"confirm {t[:140]!r}; calls {writes(s, ok_only=False)}; db {r3}", "High")
    if ONLY in ('', 'SUB'):
        case(subgroups)

    def weblinks():
        add = lambda *a, **k: recs["WEB"].add(s, *a, tag=T, route=k.pop("route", WP), **k)
        def ltype():
            if not p.locator("#wl-url").count():
                p.locator("#wl-link-type").click(); p.wait_for_timeout(500); p.get_by_role("option", name="URL", exact=True).click(); p.wait_for_timeout(600)
        s.go(WP); p.wait_for_timeout(2500)
        p.get_by_role("button", name="Add Weblink").click(); p.wait_for_timeout(900)
        print("  WEB DLG", dlg(p).inner_text()[:500].replace(chr(10), " | ")); print("  WEB BTN", [b for b in dlg(p).locator("button").all_inner_texts() if b.strip()][:20])
        s.mark(); save_btn(p).click(); p.wait_for_timeout(1500); m0 = msg_close(p); e0 = errs(p); w0 = writes(s)
        p.fill("#wl-title", "W" * 400); ln = len(p.input_value("#wl-title")); p.fill("#wl-title", WL + " bad")
        ltype(); p.fill("#wl-url", "javascript:alert(1)")
        s.mark(); save_btn(p).click(); p.wait_for_timeout(2500); m1 = msg_close(p); e1 = errs(p)
        bad = QW(f"Title='{WL} bad'")
        add("Web link: empty refused, title limit, script address refused", "validation", "Add Weblink; save empty; 400-character title; then URL 'javascript:alert(1)'", "Empty refused (title and URL required); title has a limit; a javascript: address is not saved",
            not w0 and ln <= 255 and not bad, f"empty: {e0} {m0!r}; title kept {ln} chars; javascript: URL -> {e1} {m1!r} calls {writes(s, ok_only=False)}; saved {bad or 'none'}", "High")
        if bad:
            R.created("weblinks", bad[0]["id"], WL + " bad", "m_groups.py validation", "deleted at the end")
        if not dlg(p).count():
            p.get_by_role("button", name="Add Weblink").click(); p.wait_for_timeout(900)
        p.fill("#wl-title", WL)
        ed = dlg(p).locator('[contenteditable=true], textarea[placeholder="Enter content..."]').first
        if ed.count():
            ed.click(); p.keyboard.type("QA_TEST_ writeup " + XSS)
        ltype(); p.fill("#wl-url", "https://example.org/QA_TEST_deep")
        if p.locator("#wl-button-text").count():
            p.fill("#wl-button-text", "QA_TEST_ Read")
        p.fill("#wl-sort", "97")
        s.mark(); save_btn(p).dblclick(); p.wait_for_timeout(4000); m = msg_close(p)
        rows = QW(f"Title='{WL}'")
        for r_ in rows:
            R.created("weblinks", r_["id"], WL, "m_groups.py", "Weblinks > Delete")
        s.go(WP); p.wait_for_timeout(2500); main = p.locator("main").inner_text()
        add("Web link: create (double click on save)", "functional", "Add Weblink: title, write-up with script text, type URL, address, button text, sort order 97; double-click save", "One row saved with the typed values; listed",
            len(rows) == 1 and rows[0]["u"] == "https://example.org/QA_TEST_deep" and rows[0]["so"] == "97" and WL in main, f"posts {writes(s, ok_only=False)}; {m!r}; db {rows}; listed {WL in main}", "High", WL)
        if not rows:
            return
        wid = rows[0]["id"]
        q = p.get_by_placeholder("Quick filter by title, type..."); q.fill(WL[-10:]); p.wait_for_timeout(1200); f1 = p.locator("main tbody tr").count(); q.fill("zz-none-zz"); p.wait_for_timeout(1200); e_ = "No results found" in p.locator("main").inner_text(); q.fill(""); p.wait_for_timeout(600)
        tg = p.get_by_label(f"Active: {WL}", exact=True); print("  WEB ROW", [(b.get_attribute("aria-label"), b.get_attribute("title"), b.inner_text()[:20]) for b in p.locator("main tbody tr", has_text=WL).first.locator("button, a, [role=switch]").all()]); s.mark(); tg.evaluate("e => e.click()"); p.wait_for_timeout(2500); msg_close(p); a1 = QW(f"pk_weblink_id={wid}")[0]["a"]; cw = writes(s, ok_only=False)
        p.get_by_label(f"Active: {WL}", exact=True).evaluate("e => e.click()"); p.wait_for_timeout(2500); msg_close(p); a2 = QW(f"pk_weblink_id={wid}")[0]["a"]
        add("Web link: quick filter and Active switch", "functional", "Quick filter by title; filter with no match; switch Active off, then on", "Filter narrows; empty message; Active saved off then on", f1 == 1 and e_ and a1 == "0" and a2 == "1", f"filter rows {f1}; empty message {e_}; active after off {a1} ({cw}); after on {a2}", "Medium")
        row = p.locator("main tbody tr", has_text=WL).first; row.get_by_role("button", name="Edit").click(); p.wait_for_timeout(1500)
        back = {"title": p.input_value("#wl-title"), "url": p.input_value("#wl-url"), "sort": p.input_value("#wl-sort")}
        p.fill("#wl-title", WL + " ed"); p.fill("#wl-url", "https://example.org/QA_TEST_deep_edited"); p.fill("#wl-sort", "98")
        s.mark(); save_btn(p).click(); p.wait_for_timeout(3500); m = msg_close(p); r2 = QW(f"pk_weblink_id={wid}")
        add("Web link: edit", "functional", "Edit: saved values shown; change title, address, sort order; save", "New values saved", back["title"] == WL and r2[0]["t"] == WL + " ed" and r2[0]["u"].endswith("_edited") and r2[0]["so"] == "98", f"form showed {back}; calls {writes(s, ok_only=False)}; {m!r}; db {r2}", "High")
        s.go(WP); p.wait_for_timeout(2500); p.locator("main tbody tr", has_text=WL).first.get_by_role("button", name="View Children").click(); p.wait_for_timeout(2500)
        url = p.url.replace(ADMIN, ""); ctxt = p.locator("main").inner_text()[:250].replace(chr(10), " | ")
        ab = p.get_by_role("button", name=re.compile("Add (Child )?Weblink|Add Child"))
        child = []
        if ab.count():
            ab.first.click(); p.wait_for_timeout(900); p.fill("#wl-title", WL + " child"); ltype(); p.fill("#wl-url", "https://example.org/QA_TEST_child"); s.mark(); save_btn(p).click(); p.wait_for_timeout(3500); msg_close(p)
            child = QW(f"Title='{WL} child'")
            for r_ in child:
                R.created("weblinks", r_["id"], WL + " child", "m_groups.py", "deleted with / before the parent")
        add("Web link: children (second level)", "functional", "View Children on the QA link; add a child link", "The child is saved under the parent", len(child) == 1 and child[0]["par"] == str(wid), f"children view {url}: {ctxt[:160]}; add button {ab.count()}; db {child}", "Medium")
        o = session(pw, "QA_CA2"); o.mark(); o.go(WP); o.page.wait_for_timeout(3000); see = WL in o.text(); calls = [a for a in o.api if "weblink" in a.lower()][:5]
        d1 = api(o, "DELETE", f"/api/weblinks/{wid}"); d2 = api(o, "DELETE", f"/api/clubs/{CLUB}/weblinks/{wid}"); still = QW(f"pk_weblink_id={wid}")[0]["d"]
        recs["WEB"].add(o, "Another club's admin cannot see or delete the web link", "authz", f"As QA_TEST_ Club Admin Two: open {WP}; send delete calls for the link", "Refused; the link is still there", not see and still == "0", f"sees the link {see}; page calls {calls}; delete answers {d1[0]} / {d2[0]}; isdeleted {still}", "Critical", route=WP, tag=T)
        o.close()
        done = []
        for nm_ in [WL + " child"] + [x["t"] for x in QW("Title like 'QA_TEST_ deep weblink%' and isdeleted=0 and Title not like '% child'")]:
            for r_ in QW(f"Title='{nm_}' and isdeleted=0"):
                if r_["par"] not in ("NULL", "0", ""):
                    s.go(WP); p.wait_for_timeout(2000); p.locator("main tbody tr", has_text=WL + " ed").first.get_by_role("button", name="View Children").click(); p.wait_for_timeout(2500)
                else:
                    s.go(WP); p.wait_for_timeout(2500)
                rw = p.locator("main tbody tr", has_text=nm_).first
                if not rw.count():
                    done.append(nm_ + ": row not found"); continue
                s.mark(); rw.get_by_role("button", name="Delete").click(); p.wait_for_timeout(900)
                if dlg(p).count():
                    dlg(p).get_by_role("button", name=re.compile("Delete|Yes|Confirm")).last.click()
                p.wait_for_timeout(3000); msg_close(p); done.append(nm_ + ": " + str(writes(s, ok_only=False)))
        left = QW("Title like 'QA_TEST_ deep weblink%' and isdeleted=0"); s.go(WP); p.wait_for_timeout(2000)
        add("Web link: delete child and parent", "functional", "Delete the child, then the parent; confirm each", "Both gone from the list; soft-deleted in the database", not left and WL not in p.locator("main").inner_text(), f"{done}; rows left {left or 'none'}", "High")
    if ONLY in ('', 'WEB'):
        case(weblinks)
    print("TALLY", {k: v.tally for k, v in recs.items()})
    s.close()
