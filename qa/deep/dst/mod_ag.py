from common import *
import sys, json, re
what = sys.argv[1:] or ["mod", "ag"]
def mods(): return {r["fk_module_id"]: r["IsEnabled"] for r in sql("select fk_module_id, IsEnabled from club_modules where fk_club_id=31753")}
with sync_playwright() as pw:
    if "mod" in what:
        ca = Session(pw, "club_admin"); cp = ca.page
        def club_side():
            ca.go("/club-admin-dashboard"); cp.wait_for_timeout(2500)
            links = cp.evaluate("() => [...document.querySelectorAll('a')].filter(a => /goal setting/i.test(a.innerText)).map(a => a.getAttribute('href'))")
            return links
        before_links = club_side(); print("BEFORE links", before_links)
        href = (before_links or ["/admin/club-admin-dashboard/goal-setting"])[0].replace("/admin", "", 1)
        ca.mark(); ca.go(href); cp.wait_for_timeout(2500); api_on = [a for a in ca.api if "/api/" in a and "goal" in a.lower()]; txt_on = ca.text()[:200]
        s = Session(pw, "super_admin"); p = s.page; main = p.locator("main")
        def open_mod():
            s.go("/admin/modules?for=club"); p.wait_for_timeout(1500)
            main.get_by_placeholder("Type at least 2 letters of the club name").fill("ROW Test"); p.wait_for_timeout(2500)
            p.get_by_text("ROW Test Club").last.click(); p.wait_for_timeout(2500)
        b = mods(); open_mod(); s.mark()
        lab = main.locator('label:has(input[aria-label^="Goal Setting for"])'); print("aria before", lab.locator("input").get_attribute("aria-label"))
        lab.click(); p.wait_for_timeout(2500); dismiss(s)
        # a Save button may be needed
        sv = main.get_by_role("button", name=re.compile("^Save"))
        if sv.count() and sv.first.is_enabled(): sv.first.click(); p.wait_for_timeout(2500); dismiss(s)
        calls = [a for a in s.api if not a.startswith("GET")]; a1 = mods(); diff = {k: (b.get(k), a1.get(k)) for k in set(b) | set(a1) if b.get(k) != a1.get(k)}
        print("OFF calls", calls, "diff", diff)
        rec(s, "DEEP-DST-MOD-01", "modules", "Per-club module switch: switch Goal Setting off for ROW Test Club", "/admin/modules?for=club", "super_admin", "functional",
            "Super Admin > Modules > for a club > ROW Test Club > press the Goal Setting switch; select club_modules for club 31753", "One module row goes off in SQL, nothing else changes", len(diff) == 1 and list(diff.values())[0][1] in ("0", None),
            f"calls={calls}; changed rows (module id: before, after)={diff}", "High", shot=True)
        after_links = club_side(); ca.mark(); ca.go(href); cp.wait_for_timeout(3000); api_off = [a for a in ca.api if "/api/" in a and "goal" in a.lower()]; txt_off = ca.text()[:300].replace("\n", " / ")
        print("AFTER links", after_links, "api_on", api_on, "api_off", api_off, "| page", txt_off, "| url", cp.url)
        rec(ca, "DEEP-DST-MOD-03", "modules", "Club menu and page follow the switch", href, "club_admin", "functional",
            "as club admin of ROW Test Club: open the dashboard menu and the Goal Setting page by address, before and after the switch", "Menu entry gone and the page or its API refuses while the module is off",
            bool(before_links) and not after_links and (any(a.endswith(" 403") or a.endswith(" 404") for a in api_off) or "not found" in txt_off.lower() or "not available" in txt_off.lower() or "switched off" in txt_off.lower()),
            f"menu links before={before_links}; after={after_links}; API while on={api_on}; API while off={api_off}; page while off={txt_off[:160]!r}; url={cp.url.split('/admin')[-1]}", "High", shot=True)
        open_mod(); s.mark(); lab = main.locator('label:has(input[aria-label^="Goal Setting for"])'); print("aria off", lab.locator("input").get_attribute("aria-label"))
        if "off" in (lab.locator("input").get_attribute("aria-label") or ""): lab.click(); p.wait_for_timeout(2500); dismiss(s)
        if sv.count() and sv.first.is_enabled(): sv.first.click(); p.wait_for_timeout(2500); dismiss(s)
        a2 = mods(); back_links = club_side()
        rec(s, "DEEP-DST-MOD-04", "modules", "Switch Goal Setting back on (restore)", "/admin/modules?for=club", "super_admin", "functional", "press the switch again; select club_modules; club admin menu", "Same module rows as before the test; menu entry back",
            a2 == b and bool(back_links), f"calls={[a for a in s.api if not a.startswith('GET')]}; rows equal to start={a2 == b}; on count={sum(1 for v in a2.values() if v == '1')}; menu links={back_links}", "High")
        s.close(); ca.close()
    if "ag" in what:
        s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); dlg = p.locator("[role=dialog]").last
        ag = lambda: sql("select id, fk_member_id, fk_club_id, isdeleted, is_active from district_ag where fk_district_id=1 and fk_year_id=47 order by id")
        start = ag(); print("START", start)
        def dump(tag):
            print(tag, "DLG", dlg.inner_text()[:500].replace("\n", " / ") if dlg.count() else None)
            print(tag, "CTRL", p.evaluate("() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] button, [role=option], [role=listbox] *')].filter(e=>e.offsetWidth).slice(0,40).map(e => e.tagName+':'+(e.type||'')+':'+(e.getAttribute('role')||'')+':'+(e.placeholder||e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,40))"))
        try:
            s.go("/district-admin-dashboard/ag"); p.wait_for_timeout(2000); main.get_by_role("button", name="Add AG").click(); p.wait_for_timeout(1500); dump("OPEN")
            addb = dlg.locator("button").filter(has_text=re.compile("^Add$"))
            rec(s, "DEEP-DST-AGA-01", "ag", "Add AG with nothing chosen is refused", "/district-admin-dashboard/ag", "district_admin", "validation", "District admin > Assistant Governors > Add AG > leave member and clubs empty", "Cannot be saved; member and clubs marked required",
                addb.is_disabled(), f"Add button disabled={addb.is_disabled()}; message={dlg.inner_text()[-60:]!r}", "Medium")
            inp = dlg.get_by_placeholder("Search by name, mobile, email...")
            inp.fill("<img src=x onerror=alert(1)>"); p.wait_for_timeout(2500); inj = p.locator("img[src='x']").count(); t1 = dlg.inner_text()[-200:].replace(chr(10), " / ")
            inp.fill("QA_TEST_ Member"); p.wait_for_timeout(3000); dump("MEMBER")
            p.get_by_text(re.compile("QA_TEST_ Member One")).last.click(); p.wait_for_timeout(1500); dump("PICKED")
            rec(s, "DEEP-DST-AGA-02", "ag", "Member search in the Add AG dialog", "/district-admin-dashboard/ag", "district_admin", "validation", "type script text, then 'QA_TEST_ Member' in Search Member", "Script text is treated as text with no result; the QA member is found", inj == 0 and "QA_TEST_ Member One" in dlg.inner_text() + s.text(),
                f"injected elements={inj}; after script text: {t1!r}", "Medium")
            ci = dlg.locator("input:not([type=hidden]):not([type=checkbox])").last; ci.click(); ci.fill("QA_TEST_ Club C"); p.wait_for_timeout(2000); dump("CLUB")
            p.get_by_text("QA_TEST_ Club C").last.click(); p.wait_for_timeout(1000); dump("CLUBPICKED")
            s.mark(); addb.dblclick(timeout=6000); p.wait_for_timeout(3500); dismiss(s)
            now = ag(); mine = [r for r in now if r not in start]; print("ADDED", mine, [a for a in s.api if not a.startswith("GET")])
        except Exception as e:
            print("AG ERR", str(e)[:300]); dump("ERR"); p.screenshot(path=str(TMP / "dst_ag_err.png"))
        print("END", ag() == start)
        s.close()
