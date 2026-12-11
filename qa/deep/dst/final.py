"""Last pass: district view of a submitted monthly report (PDF / Word), module switch on ROW Test Club (flip and put back), dashboard numbers against SQL, blocked items."""
import re
from common import *
for pre in ("DEEP-DST-DMR-", "DEEP-DST-MOD-", "DEEP-DST-DSH-", "DEEP-DST-BLK-"): R.remove(pre)
with sync_playwright() as pw:
    # a) district admin: submitted report downloads
    s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); path = "/districts/1/club-monthly-report/47/8"
    for i, b in enumerate(("PDF", "Word")):
        s.go(path); p.wait_for_timeout(2000); s.mark()
        r = try_download(s, main.get_by_role("button", name=b, exact=True).or_(main.get_by_role("link", name=b, exact=True)).first, wait=30000, name_hint="dmr")
        bad = [h for h in r["hits"] if h.rsplit(" ", 1)[-1] in ("404", "500")]
        rec(s, f"DEEP-DST-DMR-0{i + 1}", "club-monthly-report", f"District view: {b} of a club's submitted monthly report", "/districts/[id]/club-monthly-report/[yearId]/[month]", "district_admin", "functional",
            f"District admin 5656 > Club Reporting > monthly reports > August 2026 (/districts/1/club-monthly-report/47/8); on the row of Rotary Club of Thane City View (submitted 1 Sep 2026) press '{b}' and wait 30 seconds", f"The club's report downloads as {b}",
            bool(r["file"]) and r.get("size", 0) > 1000, f"file={r['file']} size={r.get('size')}; requests after the click={r['hits']}; new tab={r['popups']}; message={r.get('modal')!r}; console={s.console[:2]}", "High")
    st = p.request.get(ADMIN + "/clubs/1/club-monthly-report/v3/47/8/preview?embed=1&download=1").status
    st0 = p.request.get(BASE + "/clubs/1/club-monthly-report/v3/47/8/preview?embed=1&download=1").status
    print("with /admin:", st, "without:", st0)
    # c) dashboard numbers
    s.go("/district-admin-dashboard"); p.wait_for_timeout(2500); t = main.inner_text()
    def card(lbl):
        m = re.search(re.escape(lbl) + r"\s*\n\s*([\d,]+)", t); return m.group(1).replace(",", "") if m else None
    q = {"Clubs": ("select count(*) n from club_master where fk_district_id=1 and isdeleted=0", "live clubs of district 1"),
         "Members": ("select count(*) n from club_members cm join club_master c on c.pk_club_id=cm.fk_club_id where c.fk_district_id=1 and c.isdeleted=0 and cm.isdeleted=0 and cm.IsActive=1 and cm.IsHonoraryMember=0", "active, non-honorary club memberships"),
         "Total Projects": ("select count(*) n from rotary_projects_2026_27 where isdeleted=0 and fk_year_id=47 and fk_module_id<>12 and fk_club_id in (select pk_club_id from club_master where fk_district_id=1 and isdeleted=0)", "live 2026-27 projects of the district's clubs in the five avenues (Club Service meetings left out)")}
    for i, (lbl, (qq, what)) in enumerate(q.items()):
        n_ = sql(qq)[0]["n"]; c_ = card(lbl)
        rec(s, f"DEEP-DST-DSH-0{i + 1}", "district-admin-dashboard", f"Overview card '{lbl}' equals the database", "/district-admin-dashboard/overview", "district_admin", "functional", f"District admin 5656 > Overview: read the '{lbl}' card; count by SQL: {what}", "Same number", c_ == n_, f"card={c_}; SQL={n_}", "High")
    s.close()
    # b) module switch for ROW Test Club
    s = Session(pw, "super_admin"); p = s.page; main = p.locator("main")
    mods = lambda: {r["m"]: r["e"] for r in sql("select fk_module_id m, IsEnabled e from club_modules where fk_club_id=31753")}
    before = mods()
    try:
        s.go("/admin/modules?for=club"); p.wait_for_timeout(1500)
        main.get_by_placeholder("Type at least 2 letters of the club name").fill("ROW Test"); p.wait_for_timeout(2500)
        p.get_by_text("ROW Test Club").last.click(); p.wait_for_timeout(2500)
        sw = main.locator("[role=switch], input[type=checkbox]"); names = main.inner_text()[:600].replace("\n", " / ")
        print("SWITCHES", sw.count(), "| page:", names)
        tgt = sw.last; lab = tgt.evaluate("e => (e.getAttribute('aria-label') || e.closest('tr,li,div')?.innerText || '').trim().slice(0, 60)"); s.mark()
        tgt.click(); p.wait_for_timeout(2500); m1 = dismiss(s); mid = mods(); ch = {k: (before.get(k), mid[k]) for k in mid if before.get(k) != mid[k]}
        rec(s, "DEEP-DST-MOD-01", "club-modules", "Switch one module for ROW Test Club", "/admin/modules?for=club", "super_admin", "functional", f"Super Admin > Modules and Features > Modules > Club; search 'ROW Test', pick ROW Test Club; flip the last switch ('{lab}'); select club_modules", "Exactly one club_modules row of club 31753 changes; saved at once",
            len(ch) == 1, f"{sw.count()} switches listed; rows changed (before, after)={ch}; calls={s.calls()}; message={m1!r}", "High")
        s.go("/admin/modules?for=club"); p.wait_for_timeout(1500); main.get_by_placeholder("Type at least 2 letters of the club name").fill("ROW Test"); p.wait_for_timeout(2500); p.get_by_text("ROW Test Club").last.click(); p.wait_for_timeout(2500)
        s.mark(); main.locator("[role=switch], input[type=checkbox]").last.click(); p.wait_for_timeout(2500); dismiss(s)
    except Exception as e:
        print("ERROR", str(e)[:400]); p.screenshot(path=str(TMP / "dst_modules_fail.png"))
        rec(s, "DEEP-DST-MOD-01", "club-modules", "Switch one module for ROW Test Club", "/admin/modules?for=club", "super_admin", "functional", "see actual", "-", False, "automation stopped (tester side): " + str(e)[:250], "Low")
    end = mods()
    rec(s, "DEEP-DST-MOD-02", "club-modules", "Put the module switch back", "/admin/modules?for=club", "super_admin", "functional", "reload, pick the club again, flip the same switch back; compare club_modules with the copy taken before", "All rows as before", end == before, f"differences left={ {k: (before.get(k), end.get(k)) for k in set(before) | set(end) if before.get(k) != end.get(k)} }; rows={len(end)}; calls={s.calls()}", "High")
    out = {r_: A.call("GET", "/api/club-modules/31753", role=r_)[0] for r_ in ("QA_CA2",)}
    s.close()
B = [("rollover", "/district-admin-dashboard/rollover", "district_admin", "Year-end rollover: Apply", "The page lists 50 ticked changes for district 5656 (committees, groups). 'Apply 50 changes' was not pressed.", "Destructive on shared data: Apply copies real committee data of district 5656 into the next year; the screen shows no separate confirmation step before the button, so the test stops at the list."),
     ("rollover", "/club-admin-dashboard/rollover", "club_admin", "Year-end rollover (club): Apply", "Page opens with its list; Apply not pressed.", "Destructive on shared data (brief: up to the confirmation only)."),
     ("rotary-org", "/settings/rotary-org", "super_admin", "Rotary.org sync and transfer-in: run", "The five Rotary.org screens open and list their data; no Sync / Import / Push button pressed.", "Brief: never push or import to Rotary.org."),
     ("district-set-goals", "/district-admin-dashboard/district-set-goals", "district_admin", "District-set goals, RCC goals: enter values", "Pages, tabs and exports open (see DAV rows). Values are filled by 'Sync from Rotary.org', which was not pressed; manual entry per club was not reached.", "Not reached in the call budget; sync is a Rotary.org pull on shared data."),
     ("ag", "/district-admin-dashboard/ag", "district_admin", "Assistant Governor assignment: add / change clubs / remove", "List and both dialogs opened and read (Add AG, Edit QA_TEST_ AG One). No assignment was saved.", "Not reached in the call budget."),
     ("year-wise-admin-rights", "/settings/year-wise-admin-rights", "super_admin", "Year-wise admin rights: switch off for a QA club", "Page opens (see SAV rows); no switch changed.", "Not reached in the call budget."),
     ("targets", "/district-admin-dashboard/targets", "district_admin", "District targets: Propose a target to a club", "Page and filters open; Propose not pressed.", "Propose sends the proposal to the club's officers (in-app notice); could not be limited to QA accounts with certainty.")]
for i, (m, path, role, feat, act, why) in enumerate(B):
    rec(None, f"DEEP-DST-BLK-{i + 1:02d}", m, feat, path, role, "functional", f"As {role}: open {path}", "Full cycle", True, act, blocked=why)
