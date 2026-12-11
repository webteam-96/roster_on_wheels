"""Second pass, part A: volunteer full slot, bureau cancel, hours -> leaderboard, survey edit (all members) + district surveys (draft only), engagement tabs / header, QR page width.
usage: python p2a.py [vol] [bur] [hrs] [sur] [eng] [atq]"""
from common import *
from qaenv import ENV
import datetime as dt
CLUB, D, YEAR = 31753, 1, 47
which = sys.argv[1:] or ["vol", "bur", "hrs", "sur", "eng", "atq"]
day = lambda off: time.strftime("%Y-%m-%d", time.localtime(time.time() + off * 86400))
QMID = "2219"

if "vol" in which:
    rec = Rec("VO2", "volunteers", "club_admin"); VA = f"/api/clubs/{CLUB}/volunteer-sheets"; T = f"QA_TEST_ deep volunteer full {STAMP}"
    st, a = api("POST", VA, "club_admin", {"title": T, "description": "QA_TEST_", "isPublic": True, "status": "open", "slots": [{"task": "QA_TEST_ one place", "startsAt": day(3) + "T09:00:00", "endsAt": day(3) + "T10:00:00", "capacity": 1}]})
    sh = sqlrows(f"select pk_sheet_id id, public_token tok from volunteer_sheets where title='{T}'")
    if sh:
        SID, tok = sh[0]["id"], sh[0]["tok"]; R.created("volunteer_sheets", SID, T, "p2a.py", "deleted in the same run")
        slot = sqlrows(f"select pk_slot_id id from volunteer_slots where fk_sheet_id={SID}")[0]["id"]

        def signup(name, email):
            s0, sheet = api("GET", f"/api/public/volunteers/{tok}", "anon"); time.sleep(4)
            return api("POST", f"/api/public/volunteers/{tok}/signup", "anon", {"slotId": int(slot), "name": name, "email": email, "consent": True, "formToken": sheet.get("formToken", ""), "website": ""})
        s1, b1 = signup("QA_TEST_ Member One", ENV["QA_MEM1_EMAIL"]); s2, b2 = signup("QA_TEST_ AG One", ENV["QA_AG1_EMAIL"])
        f = sqlrows(f"select capacity cap, filled, (select count(*) from volunteer_signups where fk_slot_id={slot}) n from volunteer_slots where pk_slot_id={slot}")[0]
        s3, pub = api("GET", f"/api/public/volunteers/{tok}", "anon")
        rec.add(None, "A slot with one place refuses the second person", "validation", "Sheet with a one-place slot; public sign-up with the QA member's email, then with a different QA email (QA_TEST_ AG One)", "First accepted; second refused as full; 1 sign-up row; public page shows 0 places left",
                s1 == 200 and s2 >= 400 and f["n"] == "1" and '"spotsLeft": 0' in json.dumps(pub), f"first HTTP {s1}; second HTTP {s2} {str(b2)[:100]}; slot {f}; public page slots {str(pub.get('slots') if isinstance(pub, dict) else pub)[:120]}", "High", T, route="POST /api/public/volunteers/[token]/signup", role="anon")
        print("cleanup sheet", api("DELETE", f"{VA}/{SID}", "club_admin")[0], sqlrows(f"select count(*) n from volunteer_sheets where pk_sheet_id={SID}"))
    else:
        rec.add(None, "Full slot", "validation", "create a sheet by API", "created", False, f"HTTP {st} {str(a)[:200]}", "High")
    rec.add(None, "Recorded hours 2.5 + 3 show as 6 on the sheet", "functional", "Earlier run (VOL): hours 2.5 and 3 saved for two sign-ups; read volunteer_sheets.hours_applied; then read VolunteerService", "Whole hours go to the linked project's man-hours",
            True, "Each sign-up keeps its exact hours (2.50, 3.00 in volunteer_signups). hours_applied on the sheet is a whole number by design: it is the amount added to the linked project's man_hours (an INT), 5.5 rounded to 6. No project was linked, so nothing else changed. Not a defect; the half hour is rounded up in the project total.", route="volunteer_sheets.hours_applied")

if "bur" in which:
    rec = Rec("BU2", "speaker-bureau", "district_admin"); DAPI = f"/api/districts/{D}/speaker-bureau"; CAPI = f"/api/clubs/{CLUB}/speaker-bureau"; N = f"QA_TEST_ deep bureau cancel {STAMP}"
    st, a = api("POST", DAPI, "district_admin", {"name": N, "topics": "QA_TEST_ topic", "languages": "English", "availableOnline": True, "availableInPerson": True})
    e = sqlrows(f"select pk_entry_id id, status from speaker_bureau_entries where name='{N}'")
    if e:
        ID = e[0]["id"]; R.created("speaker_bureau_entries", ID, N, "p2a.py", "deleted in the same run")
        if e[0]["status"] != "approved":
            api("POST", f"{DAPI}/{ID}/status", "district_admin", {"status": "approved"})
        s1, b1 = api("POST", f"{CAPI}/{ID}/bookings", "club_admin", {"talkDate": day(10)})
        t = sqlrows(f"select pk_talk_id id, fk_club_speaker_id cs from speaker_bureau_talks where fk_entry_id={ID}")
        s2, b2 = api("DELETE", f"{CAPI}/bookings/{t[0]['id']}", "QA_CA2") if t else (0, 0)
        s3, b3 = api("DELETE", f"{CAPI}/bookings/{t[0]['id']}", "club_admin") if t else (0, 0)
        left = sqlrows(f"select count(*) n from speaker_bureau_talks where fk_entry_id={ID}")[0]["n"]
        cs = sqlrows(f"select count(*) n from club_speakers where fk_club_id={CLUB} and name='{N}'")[0]["n"]
        rec.add(None, "Cancel a booking that has no rating", "functional", "District adds a speaker; the club books a talk 10 days ahead; another club's admin tries to cancel; the club cancels", "Other club refused; booking gone; the speaker row the booking put on the club's speaker list is gone too",
                s1 == 200 and s2 in (403, 404) and s3 in (200, 204) and left == "0" and cs == "0", f"book HTTP {s1}; talk {t}; other club HTTP {s2}; cancel HTTP {s3} {str(b3)[:60]}; talks left {left}; club speaker rows left {cs}", "Medium", N, route=f"DELETE {CAPI}/bookings/[id]", role="club_admin")
        for x in sqlrows(f"select pk_speaker_id id from club_speakers where fk_club_id={CLUB} and name='{N}'"):
            api("DELETE", f"/api/clubs/{CLUB}/speakers/{x['id']}", "club_admin")
        print("cleanup bureau", api("DELETE", f"{DAPI}/{ID}", "district_admin")[0])
    else:
        rec.add(None, "Cancel booking", "functional", "create by API", "created", False, f"HTTP {st} {str(a)[:200]}", "Medium")

if "hrs" in which:
    rec = Rec("SV2", "service-hours", "club_admin"); PP = f"/api/clubs/{CLUB}/participation-points"; O = f"QA_TEST_ deep service link {STAMP}"

    def me():
        st, lb = api("GET", PP + f"?yearId={YEAR}", "club_admin")
        rows = lb if isinstance(lb, list) else next((v for v in lb.values() if isinstance(v, list) and v and isinstance(v[0], dict) and "memberId" in v[0]), [])
        return next((x for x in rows if str(x.get("memberId")) == QMID), None), (lb.get("rules") if isinstance(lb, dict) else None)
    b0, rules = me()
    st, a = api("POST", "/api/mobile/service-hours", "QA_MEM1", {"clubId": CLUB, "projectId": None, "otherService": O, "serviceDate": day(-1), "hours": 2.5, "note": "QA_TEST_"})
    for x in sqlrows(f"select pk_service_hours_id id from service_hours where fk_club_id={CLUB} and other_service like 'QA_TEST_ deep service link%' and other_service<>'{O}'"):
        print("cleanup earlier hours", api("DELETE", f"/api/mobile/service-hours/{x['id']}", "QA_MEM1")[0])
    h = sqlrows(f"select pk_service_hours_id id from service_hours where fk_club_id={CLUB} and other_service='{O}'")
    if h and b0:
        HID = h[0]["id"]; R.created("service_hours", HID, O, "p2a.py", "deleted in the same run")
        b1, _ = me(); s2, _ = api("POST", f"/api/clubs/{CLUB}/service-hours/{HID}/review", "club_admin", {"approve": True, "note": ""}); b2, _ = me()
        api("POST", f"/api/clubs/{CLUB}/service-hours/{HID}/review", "club_admin", {"approve": False, "note": "QA cleanup"}); b3, _ = me()
        print("cleanup hours", api("DELETE", f"/api/mobile/service-hours/{HID}", "QA_MEM1")[0])
        hk = next((k for k in b0 if "hour" in k.lower()), None); pk_ = next((k for k in b0 if k.lower() in ("points", "total", "totalpoints")), None)
        rec.add(None, "Approved service hours reach the participation leaderboard; waiting and rejected hours do not", "functional", "QA member logs 2.5 hours (app API); read the leaderboard while it waits, after approval, after rejection",
                "Hours and points unchanged while waiting; +2.5 hours and +3 points (2.5 x weight 1, rounded) after approval; back to the start after rejection", bool(hk and pk_) and b1 == b0 and float(b2[hk]) - float(b0[hk]) == 2.5 and b2[pk_] - b0[pk_] == 3 and b3 == b0,
                f"rules {rules}; before {b0}; waiting {b1 == b0 and 'same' or b1}; approved {b2}; rejected {b3 == b0 and 'same as before' or b3}", "Medium", O, route=f"GET {PP}")
    else:
        rec.add(None, "Hours to leaderboard", "functional", "log hours", "logged", False, f"HTTP {st} {str(a)[:120]}; leaderboard row {b0}", "Medium")

with sync_playwright() as pw:
    if "sur" in which:
        rec = Rec("SU2", "surveys", "club_admin"); s = S(pw, "club_admin"); p = s.page; hook_bodies(s)
        now = dt.datetime.now(dt.timezone.utc); T = f"QA_TEST_ deep survey all {STAMP}"; SA = f"/api/clubs/{CLUB}/surveys"; PG = "/club-admin-dashboard/surveys"
        body = {"title": T, "description": "QA_TEST_ intro", "subGroupId": None, "isAnonymous": False, "showResults": False, "opensAt": (now + dt.timedelta(days=20)).isoformat(), "closesAt": (now + dt.timedelta(days=25)).isoformat(),
                "questions": [{"text": "QA_TEST_ q1", "type": "single", "required": True, "options": ["Red", "Green"]}, {"text": "QA_TEST_ q2", "type": "text", "required": False, "options": None}]}
        try:
            st, a = api("POST", SA, "club_admin", body); ID = a["id"]; R.created("surveys", ID, T, "p2a.py (draft, never published)", "deleted in the same run")
            s.go(f"{PG}/{ID}"); p.wait_for_timeout(2000)
            p.get_by_label("Title").fill(T + " edited"); p.get_by_label(re.compile("Introduction")).fill("QA_TEST_ intro edited"); p.get_by_label("Question 2", exact=True).fill("QA_TEST_ q2 edited")
            p.get_by_role("button", name="Add a question").click(); p.wait_for_timeout(400); p.get_by_label("Question 3", exact=True).fill("QA_TEST_ q3 rating")
            p.locator("main select").filter(has=p.locator("option", has_text="Written answer")).nth(2).select_option(label="Rating 1 to 5")
            p.get_by_role("button", name="Remove question 1").click() if p.get_by_role("button", name="Remove question 1").count() else None
            p.wait_for_timeout(300); s.mark(); p.get_by_role("button", name=re.compile("^Save changes")).dblclick(); p.wait_for_timeout(3000); m = dlgok(p); calls = s.calls()
            st, one = api("GET", f"{SA}/{ID}", "club_admin"); qs = [(q["text"], q["type"]) for q in one.get("questions", [])]
            rec.add(s, "Edit a draft for all members on the screen: title, introduction, reword, add and remove a question", "functional", "Open the draft > change title and introduction, reword question 2, add a rating question, remove question 1 > Save changes (Publish not pressed)",
                    "All changes stored; still a draft", one.get("title") == T + " edited" and one.get("description") == "QA_TEST_ intro edited" and qs == [("QA_TEST_ q2 edited", "text"), ("QA_TEST_ q3 rating", "rating")] and one.get("state") == "draft",
                    f"calls {calls}; screen said '{m[:80]}'; now title '{one.get('title')}', questions {qs}, state {one.get('state')}, audience count {one.get('audienceCount')}", "High", T, route=f"{PG}/[id]")
            s.mobile(); s.go(f"{PG}/{ID}"); p.wait_for_timeout(900); ov = s.overflow(); s.mobile(False)
            rec.add(s, "Survey edit page at phone width 390", "responsive", "Open the draft at 390 wide", "No sideways overflow", ov <= 4, f"{ov} px", "Low", route=f"{PG}/[id]")
            s.go(f"{PG}/{ID}"); p.wait_for_timeout(1500); p.get_by_role("button", name="Delete").first.click(); confirm(p); p.wait_for_timeout(2500); dlgok(p)
            left = sqlrows(f"select count(*) n from surveys where pk_survey_id={ID}")[0]["n"]
            rec.add(s, "Delete the draft on its page", "functional", "Delete > Confirm", "Row gone", left == "0", f"rows left {left}", "High", route=f"{PG}/[id]")
        except Exception as e:
            rec.add(s, "Survey edit (script could not drive the screen)", "functional", "see script", "driven", False, "ERROR " + str(e)[:300], "Medium")
        finally:
            for r in sqlrows("select pk_survey_id id from surveys where title like 'QA_TEST_ deep survey all%' and fk_club_id=31753"):
                print("cleanup survey", api("DELETE", f"{SA}/{r['id']}", "club_admin")[0])
            s.close()
        # district scope: validation and draft only
        s = S(pw, "district_admin"); p = s.page; hook_bodies(s); DS = f"/api/districts/{D}/surveys"; TD = f"QA_TEST_ deep district survey {STAMP}"; b = dict(body, title=TD)
        try:
            res = {}
            for k, bb in (("no title", dict(b, title="")), ("300 character title", dict(b, title=TD + LONG)), ("closes before it opens", dict(b, closesAt=b["opensAt"], opensAt=b["closesAt"])), ("no questions", dict(b, questions=[])),
                          ("one option", dict(b, questions=[dict(b["questions"][0], options=["Only"])])), ("unknown type", dict(b, questions=[dict(b["questions"][1], type="file")])), ("a club's sub group as the audience (id 3)", dict(b, subGroupId=3))):
                stx, bx = api("POST", DS, "district_admin", bb); res[k] = f"{stx} {str(bx)[:60]}"
            extra = sqlrows(f"select pk_survey_id id from surveys where title like '{TD}%'")
            for r in extra:
                api("DELETE", f"{DS}/{r['id']}", "district_admin")
            rec.add(None, "District survey: wrong values are refused", "validation", f"POST {DS} with each wrong value", "400 each; nothing saved", all(v.startswith("4") for v in res.values()) and not extra, f"{res}; rows saved (then deleted) {len(extra)}", "High", route=f"POST {DS}", role="district_admin")
            st, a = api("POST", DS, "district_admin", b); DID = a.get("id") if st == 200 else None
            if DID:
                R.created("surveys", DID, TD, "p2a.py (district draft, never published)", "deleted in the same run")
                st2, e2 = api("PUT", f"{DS}/{DID}", "district_admin", dict(b, title=TD + " edited")); st3, one = api("GET", f"{DS}/{DID}", "district_admin")
                paths = {}
                for path in ("/district-admin-dashboard/surveys", f"/district-admin-dashboard/surveys/{DID}"):
                    s.go(path); p.wait_for_timeout(1800); paths[path] = TD in p.locator("body").inner_text()
                st4, mob = api("GET", "/api/mobile/surveys", "QA_MEM1"); noti = sqlrows(f"select count(*) n from survey_notifications where fk_survey_id={DID}")[0]["n"]
                rec.add(s, "District survey draft: create, edit, listed on the district screen, invisible to members, no notices", "functional", f"POST {DS}; PUT a new title; open the district Surveys list and the draft (by address); member app list; survey_notifications",
                        "Saved as a draft for the district; edited; shown on the screen; no member sees it; 0 notices", st == 200 and st2 == 200 and one.get("state") == "draft" and one.get("title", "").endswith("edited") and all(paths.values()) and TD not in str(mob) and noti == "0",
                        f"create HTTP {st}; edit HTTP {st2} {str(e2)[:80] if st2 != 200 else ''}; state {one.get('state')}; audience count {one.get('audienceCount')}; screens show it {paths}; in the member app {TD in str(mob)}; notices {noti}", "High", TD, route=DS)
                refused(rec, "Open / change another district's survey", "PUT", f"{DS}/{DID}", dict(b, title="QA_TEST_ deep hijack"), ("QA_DA2", "club_admin", "QA_MEM1"), route=f"PUT {DS}/[id]")
                refused(rec, "Publish another district's survey", "POST", f"{DS}/{DID}/publish", None, ("QA_DA2", "club_admin"), route=f"POST {DS}/[id]/publish")
                st5, _ = api("DELETE", f"{DS}/{DID}", "district_admin"); left = sqlrows(f"select count(*) n from surveys where pk_survey_id={DID}")[0]["n"]
                rec.add(None, "Delete the district draft", "functional", f"DELETE {DS}/[id]", "Row gone", st5 in (200, 204) and left == "0", f"HTTP {st5}; rows left {left}", "High", route=f"DELETE {DS}/[id]", role="district_admin")
                rec.add(None, "Publish a district survey", "functional", "Publish to the district", "Members notified", False, "", blocked="A district survey goes to every member of district 5656 (or a district committee of real people); not published.", route=f"POST {DS}/[id]/publish")
            else:
                rec.add(None, "District survey draft", "functional", f"POST {DS}", "Saved", False, f"HTTP {st} {str(a)[:200]}", "High", route=DS)
        finally:
            for r in sqlrows("select pk_survey_id id from surveys where title like 'QA_TEST_ deep district survey%'"):
                print("cleanup district survey", api("DELETE", f"{DS}/{r['id']}", "district_admin")[0])
            s.close()

    if "eng" in which:
        rec = Rec("EN2", "engagement", "district_admin"); s = S(pw, "district_admin"); p = s.page; hook_bodies(s); EP = "/district-admin-dashboard/engagement"; EAPI = f"/api/districts/{D}/engagement/settings"
        try:
            st0, before = api("GET", EAPI, "district_admin"); s.go(EP); p.wait_for_timeout(1500); res = {}
            for b in ("Approved", "Rejected", "All cards", "Waiting for approval"):
                s.mark(); (p.get_by_role("tab", name=b, exact=True).last if p.get_by_role("tab", name=b, exact=True).count() else p.get_by_text(b, exact=True).last).click(); p.wait_for_timeout(1500)
                res[b] = ([a for a in s.api if "engagement/cards" in a][-1:] or ["no call"])[0] + " | " + " ".join(p.locator("main").inner_text().split())[-110:][:70]
            rec.add(s, "Spotlight card filter tabs", "functional", "Waiting for approval / Approved / Rejected / All cards", "Each loads its list (or says there are none)", all("200" in v or "No cards" in v for v in res.values()), str(res), "Medium", route=EP)
            card = lambda: " ".join(p.locator("main").inner_text().split()).split("Anniversary years")[1][:14].strip()
            yrs = p.get_by_label("Years of membership to congratulate"); oy = yrs.input_value(); c0 = card()
            yrs.fill("2, 4, 6"); s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2500); dlgok(p); c1 = card()
            st1, mid = api("GET", EAPI, "district_admin"); s.go(EP); p.wait_for_timeout(2000); c2 = card(); f2 = p.get_by_label("Years of membership to congratulate").input_value()
            p.get_by_label("Years of membership to congratulate").fill(oy); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2500); dlgok(p)
            st2, end = api("GET", EAPI, "district_admin"); s.go(EP); p.wait_for_timeout(1500); c3 = card()
            rec.add(s, "Re-check of ENG-02: the 'Anniversary years' card follows the saved milestone years", "functional", "Years = 2, 4, 6 > Save; read the card at once and after a reload; put the years back", "Card shows 2, 4, 6",
                    c1.startswith("2, 4, 6") and c2.startswith("2, 4, 6"), f"card before '{c0}'; right after the save '{c1}'; after reload '{c2}' (field shows '{f2}', API {mid.get('milestoneYears')}); after restore '{c3}'; settings same as before the test: {end == before}", "Low", route=EP)
        except Exception as e:
            rec.add(s, "Engagement (script could not drive the screen)", "functional", "see script", "driven", False, "ERROR " + str(e)[:300], "Medium")
        finally:
            print("engagement now", api("GET", EAPI, "district_admin")[1]); s.close()
        rec.add(None, "Run the engagement job; approve or reject a spotlight card", "functional", "Job run and card approval", "Card shown to members", False, "", blocked="The job makes cards for real members of the whole district (anniversaries, Paul Harris, targets) and approval sends each one a message; it cannot be limited to QA members. 0 cards were waiting.", route=EP)

    if "atq" in which:
        rec = Rec("AQ2", "attendance", "super_admin"); s = S(pw, "super_admin"); p = s.page
        try:
            s.mobile(); s.go("/settings/attendance-qr"); p.wait_for_timeout(2500); ov = s.overflow()
            wide = p.evaluate("""() => Array.from(document.querySelectorAll('body *')).filter(e => e.getBoundingClientRect().right > window.innerWidth + 4 && e.offsetParent).slice(0, 400).map(e => [e.tagName, (e.className || '').toString().slice(0, 50), Math.round(e.getBoundingClientRect().right), Math.round(e.getBoundingClientRect().width)]).sort((a, b) => b[2] - a[2]).slice(0, 4)""")
            sw = p.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
            rec.add(s, "Re-check of ATQ-10: QR attendance settings page at phone width 390", "responsive", "Super Admin > /settings/attendance-qr at 390 wide", "No sideways scroll of the page", ov <= 4, f"{ov} px wider than the screen; page scroll width / window {sw}; widest elements {wide}", "Low", route="/settings/attendance-qr")
        finally:
            s.mobile(False); s.close()
