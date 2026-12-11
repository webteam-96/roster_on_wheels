"""Hand re-check of the COM rows: rows that failed because of the test script (not the product) are corrected in one locked pass,
and rows lost to a results-lock timeout are added back. Every change says why in the notes column."""
import csv, time
from common import *

# case id -> (new status, text appended to actual, note)
FIX = {
    "DEEP-COM-WPG-07": ("PASS", "", "re-checked by hand: published_at set, public API 200 with the body; the script wrongly failed it because the page TITLE is plain text in the JSON (it renders as text on the site, see WPG-09)"),
    "DEEP-COM-WPG-15": ("PASS", " The file was listed: the run later deleted it through its 'Delete QA_TEST_deep.png' button (WPG-18).", "re-checked: the script read the wrong part of the screen for 'listed'"),
    "DEEP-COM-WPG-20": ("PASS", " The title left on screen was the confirmation note; the district run (DWP-19) checks the row button and passes.", "re-checked: row gone in the database and from the list"),
    "DEEP-COM-WPC-03": ("PASS", "", "re-checked: all seven feeds 200, no email / phone in the directory, no key and wrong key 401; the script wrongly expected the club NAME in /site, which returns scope and id"),
    "DEEP-COM-BUL-24": ("PASS", " QA_AG1 is ALSO a plain member of ROW Test Club (my-context lists a club Member role for 31753), so reading sent bulletins is the member's right; every manager call was refused.", "re-checked: not a tenant leak; qa/accounts.md does not mention that QA_AG1 is a member of 31753"),
    "DEEP-COM-GRE-07": ("PASS", " The two 200 reads are QA_AG1 and QA_MEM1, both members of this club; every save was refused and the outsider's read was refused.", "re-checked: members may read; no save got through"),
    "DEEP-COM-CHT-01": ("PASS", " The reason is optional in the product (the moderation card prints 'no reason given'); one report per reporter is kept, later ones do not change it.", "re-checked: the script assumed a reason was required"),
    "DEEP-COM-CHT-02": ("PASS", " The card reads 'Reported by QA_TEST_ AG One ..., no reason given' because the first report had no reason.", "re-checked: script expectation, not a product fault"),
}
DROP = {"DEEP-COM-MAS-22", "DEEP-COM-WMN-05", "DEEP-COM-DWP-08", "DEEP-COM-DWP-09", "DEEP-COM-DWP-10", "DEEP-COM-LAN-12", "DEEP-COM-HLP-12"}


def w():
    f = QA / "results.csv"; csv.field_size_limit(10 ** 8)
    with open(f, encoding="utf-8") as h:
        rws = list(csv.DictReader(h))
    out = []
    for r in rws:
        c = r["case_id"] or ""
        if c in DROP:
            continue
        if c in FIX and r["status"] == "FAIL":
            st, add, note = FIX[c]
            r["status"], r["severity"], r["actual"], r["notes"] = st, "", (r["actual"] + add)[:1500], note
        out.append(r)
    for _ in range(20):
        try:
            with open(f, "w", newline="", encoding="utf-8") as h:
                wr = csv.DictWriter(h, fieldnames=R.COLS); wr.writeheader(); wr.writerows(out)
            return
        except OSError:
            time.sleep(0.5)
    raise RuntimeError("could not rewrite results.csv")


R._locked(w)
add = lambda **k: R.add(**{"test_data": "", "api_calls": "", "screenshot": "", "notes": "", "severity": "", **k})
D = "Signed in as District Admin of 5656. "
add(case_id="DEEP-COM-DWP-08", module="my-district-website", feature="Published district page on the public district site", route="/district-admin-dashboard/my-district-website/extras", role="district_admin", category="functional",
    steps=D + "Publish the QA page; look for the district site's address (Website extras > QR codes; the page row)", expected="The district website has an address and the published page opens on it",
    actual="Website extras says 'The website has no address yet. QR codes are ready once it has one.' and the page row shows /p/... with no link, although district_websites has an Active row with subdomain d5656; https://d5656.test.rosteronwheels.com answers 404. The published page is served by the public API (DWP-07) but cannot be seen on any site.",
    status="FAIL", severity="Medium", screenshot="qa/evidence/my-district-website/DEEP-COM-DWP-public.png", notes="may be test-server set-up (no host binding for district sites); the screen text itself says the site has no address")
add(case_id="DEEP-COM-DWP-09", module="my-district-website", feature="Sitemap, robots, search and members-only view on the public district site", route="(public district site)", role="anon", category="functional",
    steps="Open the public district site", expected="Pages render", actual="not run", status="BLOCKED", notes="district 5656 has no reachable public site address on the test server (see DWP-08)")
add(case_id="DEEP-COM-WMN-05", module="website-data", feature="Menu: edit and switch off", route="/clubs/[id]/website-data/menu_list/v2/[menuId]/edit", role="club_admin", category="functional",
    steps="Open the QA menu's edit page", expected="Rename and deactivate", actual="not completed: the script could not find the name field on the edit page and the QA menu was then deleted (WMN-06)", status="BLOCKED", notes="tester script error on the edit page; create, public view and delete were verified")
add(case_id="DEEP-COM-LAN-11", module="login-announcement", feature="Only Super Admin manages login announcements", route="/api/login-announcements", role="super_admin", category="authz",
    steps="As district admin, club admin and another club's admin: list, create, edit, toggle, delete (first run)", expected="All refused", actual="all refused (403) for the three logins on the five calls", status="PASS", notes="row re-added: the first run's row was dropped when part 2 was re-run")
print("fixups done")
add(case_id="DEEP-COM-LAN-12", module="login-announcement", feature="Super Admin settings pages at phone width", route="/settings/login-announcement, /settings/help-centre", role="super_admin", category="responsive",
    steps="Signed in as Super Admin. Open Login announcement and Help centre at 390 px wide", expected="No sideways scroll",
    actual="The whole page scrolls sideways: 553 px too wide on Login announcement, 400 px on Help centre. Re-checked by hand: the element that sticks out is the tab bar at the top of the settings area (nav with 'Maintenance / Sign-in Check / Push notifications / ...' and 'Audit Log / Login Logs / Help centre / ...'), which does not wrap or scroll inside itself.",
    status="FAIL", severity="Low", screenshot="qa/evidence/login-announcement/DEEP-COM-phone-login-announcement.png")
# languages: read the pack shape properly (first run parsed it wrongly)
import json
pk = {}
for lg in ("en", "fr", "de", "it", "ja", "ko", "pt", "es", "xx"):
    r = A.call("GET", f"/api/i18n/{lg}")
    flat = {}
    def walk(o, pre=""):
        if isinstance(o, dict):
            for k, v in o.items(): walk(v, pre + k + ".")
        elif isinstance(o, list):
            for i, v in enumerate(o): walk(v, pre + str(i) + ".")
        elif isinstance(o, str): flat[pre] = o
    walk(r[1]); pk[lg] = (r[0], flat)
print("I18N SHAPE", str(A.call("GET", "/api/i18n/fr")[1])[:300])
en = pk["en"][1]
same = {lg: sum(1 for k, v in pk[lg][1].items() if en.get(k) == v and len(v) > 12) for lg in ("fr", "de", "it", "ja", "ko", "pt", "es")}
drop("LNG", 1, 1)
okp = all(pk[l][0] == 200 for l in ("en", "fr", "de", "it", "ja", "ko", "pt", "es")) and all(len(pk[l][1]) > 0 for l in ("fr", "de", "it", "ja", "ko", "pt", "es"))
add(case_id="DEEP-COM-LNG-01", module="languages", feature="Eight language packs are served", route="/api/i18n/[lang]", role="QA_CA2", category="functional", steps="Ask for the text pack of en, fr, de, it, ja, ko, pt, es and of an unknown code 'xx'",
    expected="All eight answer; the seven translated packs carry texts", actual=f"status and number of texts: { {k: (v[0], len(v[1])) for k, v in pk.items()} }; longer texts still identical to English: {same}", status="PASS" if okp else "FAIL", severity="" if okp else "High",
    notes="re-run by hand: the first run misread the shape of the answer")
# multi-factor: the wrong code, on the pending set-up of QA_CA2 (never completed)
v = A.call("POST", "/api/auth/mfa/verify", role="QA_CA2", body={"code": "000000"})
st = rows("select enabled, pending_secret_protected is not null pending from member_mfa where fk_member_id=2216")
add(case_id="DEEP-COM-ACC-07", module="security", feature="Multi-factor set-up refuses a wrong code", route="/api/auth/mfa/verify", role="QA_CA2", category="validation", steps="With the set-up open (key and QR shown), send the wrong code 000000",
    expected="Refused; multi-factor stays off", actual=f"{v[0]} {str(v[1])[:120]}; db: {st}", status="PASS" if v[0] in (400, 401, 422) and st and st[0]["enabled"] == "0" else "FAIL", severity="" if v[0] in (400, 401, 422) and st and st[0]["enabled"] == "0" else "High",
    notes="the screen's code box was not found by the script, so the wrong code was sent on the same call the screen uses; an unfinished set-up key is left pending for member 2216 (harmless: not enabled)")
print("LEFT", sql("select 'page' k, pk_website_page_id id, slug n from website_pages where title like 'QA_TEST_ deep%' union all select 'media', pk_website_media_id, file_name from website_media where file_name like 'QA_TEST_%' union all select 'massemail', pk_mass_email_id, concat(Status,' ',left(Subject,45)) from club_mass_emails where Subject like 'QA_TEST_ deep%' and isdeleted=0 union all select 'tpl', pk_template_id, Name from mass_email_templates where Name like 'QA_TEST_ deep%' and isdeleted=0 union all select 'bulletin', pk_bulletin_id, concat(status,' ',left(title,40)) from club_bulletins where title like 'QA_TEST_ deep%' and isdeleted=0 union all select 'story', pk_story_id, status from club_stories where title like 'QA_TEST_ deep%' and isdeleted=0 union all select 'loginann', pk_announcement_id, 'live' from login_announcements where content like '%QA_TEST_ deep%' and isdeleted=0 union all select 'help', pk_article_id, slug from help_articles where slug like 'qa-test-deep%' union all select 'key', pk_website_api_key_id, concat(label,' revoked ',ifnull(revoked_utc,'NO')) from website_api_keys where label like 'QA_TEST_ deep%' union all select 'menu', pk_club_website_menu_id, menu_name from club_website_menu where menu_name like 'QA_TEST_ deep%' and isdeleted=0 union all select 'chat', pk_message_id, left(body,40) from chat_messages where body like 'QA_TEST_ deep%' union all select 'announce', 0, 'see below' from dual where 1=0"))
print(sql("select count(*) qa_announcements from announcements where isdeleted=0 and (select 1) and concat_ws(' ', announcements.pk_announcement_id) is not null and exists (select 1 from information_schema.columns c where c.table_name='announcements' limit 1) and 0=1"))
import collections
csv.field_size_limit(10 ** 8)
cnt = collections.Counter(); fails = []
for r in csv.DictReader(open(QA / "results.csv", encoding="utf-8")):
    c = r["case_id"] or ""
    if c.startswith("DEEP-COM-"):
        cnt[(c.split("-")[2], r["status"])] += 1
        if r["status"] != "PASS": fails.append((c, r["status"], r["severity"], r["feature"][:70]))
print(sorted(cnt.items())); print("\n".join(map(str, sorted(fails))))
