"""District 5656 website manager, round 3: social link (add / validate / edit / delete), theme (switch and back), site languages (add French and remove). The district's own links, banners, about and contact details are only read, never changed."""
import re, json
from common import *
D = 1; B = "/district-admin-dashboard/my-district-website"; via = "Signed in as the district 5656 admin. "
r = Rec("DSL", "district-website", "district_admin", via); drop("DWS", 1, 2)
q = f"select pk_club_website_social_link_id id, platform, link_url u, is_active a from club_website_social_link where fk_district_id={D} and (fk_club_id is null or fk_club_id=0) and isdeleted=0"
TQ = f"select theme_key k from district_websites where fk_district_id={D} and isdeleted=0"


def btns(p, sel="main button, [role=dialog] button, [role=menu] [role=menuitem]"): return [(b.get_attribute("aria-label") or b.inner_text() or "").strip()[:28] for b in p.locator(sel).all()]


def confirm(p):
    p.wait_for_timeout(700); b = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|Remove|OK)", re.I))
    if b.count(): b.last.click()
    p.wait_for_timeout(2500); return okbox(p)


with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page
    # ---- social link
    try:
        L = B + "/social-media-links"; d0 = rows(q); print("D SOCIAL before", len(d0), flush=True)
        s.go(L); p.wait_for_timeout(3000); p.get_by_role("button", name="Add link").click(); p.wait_for_timeout(1500); print("D ADD LINK", p.url.split("/admin")[-1][:70], json.dumps(s.form_dump()["inputs"])[:500], btns(p)[-8:], flush=True)
        scope = p.locator("[role=dialog]").last if p.locator("[role=dialog]").count() else p.locator("main")
        sv = scope.get_by_role("button", name=re.compile("^(Save|Add|Create)")).last; s.mark(); st = "button disabled" if sv.is_disabled() else (sv.click() or "clicked"); p.wait_for_timeout(1500); msg = okbox(p) or alerts(p)[:160]
        r.add(s, "District social link: empty form refused", "validation", L, "Social media links > Add link; save with nothing chosen", "Not saved", rows(q) == d0, f"save: {st}; message: {msg}; writes: {writes(s) or 'none'}", "High")
        trig = scope.locator("button").filter(has_text=re.compile("platform|Select", re.I)).first; trig.focus(); p.keyboard.press("Enter"); p.wait_for_timeout(600)
        if not p.get_by_role("option").count(): trig.click(); p.wait_for_timeout(600)
        p.get_by_role("option", name="Pinterest", exact=True).click(); p.wait_for_timeout(400)
        u = scope.locator('input:not([type=hidden]):not([type=checkbox]):not([type=radio])').last; u.fill("javascript:alert(1)"); s.mark(); sv.click(); p.wait_for_timeout(2000); msg = okbox(p) or alerts(p)[:160]; bad = [x for x in rows(q) if x not in d0]
        r.add(s, "District social link: a script address is refused", "validation", L, "Platform Pinterest; URL 'javascript:alert(1)'; save", "Refused: only http(s) addresses", not bad, f"{'SAVED: ' + str(bad) if bad else 'refused'}; message: {msg}", "High")
        if not bad:
            u.fill("https://example.org/QA_TEST_deep_dsocial"); s.mark(); sv.dblclick(); p.wait_for_timeout(3500); msg = okbox(p) or alerts(p)[:120]
        mine = [x for x in rows(q) if x not in d0]; calls = list(s.api)
        r.add(s, "District social link: add (double click)", "functional", L, "Pinterest, https://example.org/QA_TEST_deep_dsocial; double-click save", "Exactly one new row; the district's own links untouched", len(mine) == 1, f"new rows: {mine}; message: {msg}; calls: {writes(s)}", "High")
        for x in mine: R.created("club_website_social_link", x["id"], "QA_TEST_deep_dsocial", "web4.py", "deleted by the same run")
        w = [c for c in calls if not c.startswith("GET")]
        if w:
            m_, pth = w[-1].split(" ")[:2]; o = [(x, A.call(m_, pth, role=x, body={})[0]) for x in ("club_admin", "QA_DA2", "QA_MEM1")]
            r.add(None, "District social link: other logins cannot write", "security", pth, "Repeat the save address as a club admin of the district, another district's admin and a member", "403 for all", all(c in (401, 403) for _, c in o), f"{o}", "High", shot=False)
        if mine:
            s.go(L); p.wait_for_timeout(3000); row = p.locator("main tr").filter(has_text="QA_TEST_deep_dsocial").first; row.get_by_role("button", name="More actions").click(); p.wait_for_timeout(600); print("D ROW MENU", p.locator("[role=menuitem]").all_inner_texts(), flush=True)
            p.get_by_role("menuitem", name=re.compile("^Edit")).first.click(); p.wait_for_timeout(1500); scope = p.locator("[role=dialog]").last if p.locator("[role=dialog]").count() else p.locator("main")
            u = scope.locator('input:not([type=hidden]):not([type=checkbox]):not([type=radio])').last; loaded = u.input_value(); u.fill("https://example.org/QA_TEST_deep_dsocial_edited"); s.mark(); scope.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(3000); okbox(p); m2 = [x for x in rows(q) if x["id"] == mine[0]["id"]]
            r.add(s, "District social link: edit", "functional", L, "More actions > Edit; change the address; save", "The saved address loads; row updated", loaded.endswith("dsocial") and m2 and m2[0]["u"].endswith("_edited"), f"loaded: {loaded}; db: {m2}; calls: {writes(s)}", "High")
            s.go(L); p.wait_for_timeout(3000); row = p.locator("main tr").filter(has_text="QA_TEST_deep_dsocial").first; row.get_by_role("button", name="More actions").click(); p.wait_for_timeout(600); s.mark(); p.get_by_role("menuitem", name=re.compile("^Delete")).first.click(); msg = confirm(p); d3 = rows(q)
            r.add(s, "District social link: delete", "functional", L, "More actions > Delete; confirm", "QA row removed; the district's own links exactly as before", d3 == d0, f"rows equal to the start: {d3 == d0} ({len(d0)} before, {len(d3)} after); message: {msg}; calls: {writes(s)}", "High")
    except Exception as ex:
        r.add(s, "District social link: stopped", "functional", B + "/social-media-links", "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    for x in [x for x in rows(q) if "QA_TEST_" in x["u"] or "alert" in x["u"]]: print("d social cleanup", x, A.call("DELETE", f"/api/districts/{D}/website-data/social_media_links/{x['id']}", role="district_admin")[0])
    s.close()
print("LEFT", [x for x in rows(q) if "QA_TEST" in x["u"] or "alert" in x["u"]], len(rows(q)))
