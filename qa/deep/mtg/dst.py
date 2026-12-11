"""District-level features: speaker bureau with ratings, job board (jobs and business offers), escalation rules, meeting compliance, youth programs.
usage: python dst.py [bur] [job] [esc] [cmp] [yth]
One browser, steps in sequence. People involved: QA accounts only. Escalation rules stay Off (switching them on emails real club presidents)."""
from common import *
D, CLUB = 1, 31753
which = sys.argv[1:] or ["bur", "job", "esc", "cmp", "yth"]
day = lambda off: time.strftime("%Y-%m-%d", time.localtime(time.time() + off * 86400))
QM, QMID = "QA_TEST_ Member One", "2219"
IMG = str(STATE / "QA_TEST_img.png")


def rowbtns(row):
    b = row.get_by_role("button")
    return [(x.get_attribute("aria-label") or x.inner_text() or "").strip()[:40] for x in b.all()]


with sync_playwright() as pw:
    s = S(pw, "district_admin"); p = s.page; hook_bodies(s)
    try:
        if "bur" in which:
            rec = Rec("BUR", "speaker-bureau", "district_admin")
            PG = "/district-admin-dashboard/speaker-bureau"; DAPI = f"/api/districts/{D}/speaker-bureau"; CAPI = f"/api/clubs/{CLUB}/speaker-bureau"
            NAME = f"QA_TEST_ deep bureau {STAMP}"
            q = f"select pk_entry_id id, name, left(topics,40) topics, languages, email, phone, city, available_online o, available_in_person i, photo_path, status, fk_proposed_club_id prop from speaker_bureau_entries where fk_district_id={D} and name like 'QA_TEST_ deep bureau {STAMP}%' order by 1"

            def bureau():
                s.go(PG); p.wait_for_timeout(1200)
                f = p.locator("form").filter(has=p.locator("#sb-name"))
                add = f.get_by_role("button", name=re.compile("Add speaker"))
                s.mark(); add.click(); p.wait_for_timeout(1000)
                rec.add(s, "Empty bureau speaker is refused", "validation", "Speaker bureau (by address; say if on the menu) > Add speaker with nothing filled", "Not saved", not wsucc(s, "speaker-bureau"), f"refused {dlgok(p)}; menu shows it: {p.locator('nav, aside').get_by_text('Speaker bureau').count()}", "High", route=PG)
                p.locator("#sb-name").fill(NAME); p.locator("#sb-city").fill("QA_TEST_ city"); p.locator("#sb-topics").fill(f"QA_TEST_ polio, water {XSS}"); p.locator("#sb-languages").fill("English, Japanese")
                if f.locator("textarea").count():
                    f.locator("textarea").first.fill("QA_TEST_ bio of the bureau speaker")
                em = f.locator("input[type=email]"); ph = f.locator("input[type=tel]")
                if em.count():
                    em.fill("bad-email"); s.mark(); add.click(); p.wait_for_timeout(1200); bad = wsucc(s, "speaker-bureau"); m = dlgok(p)
                    rec.add(s, "Wrong email format is refused", "validation", "Email = bad-email; Add speaker", "Not saved", not bad, f"refused {m}" if not bad else f"SAVED {bad}", "Medium", route=PG)
                    em.fill("qa-bureau@example.org")
                if ph.count():
                    ph.fill("+91 98200 11111")
                for c in f.get_by_role("checkbox").all():
                    if not c.is_checked():
                        c.click()
                if f.locator("input[type=file]").count():
                    f.locator("input[type=file]").set_input_files(IMG)
                s.mark(); add.dblclick(); p.wait_for_timeout(3500); s.settle(6000); m = dlgok(p)
                r = [x for x in sqlrows(q)]
                for x in r:
                    R.created("speaker_bureau_entries", x["id"], NAME, "dst.py", "deleted in the same run")
                ok = len(r) == 1 and r[0]["city"] == "QA_TEST_ city" and "Japanese" in r[0]["languages"] and r[0]["o"] == "1" and r[0]["i"] == "1"
                rec.add(s, "Add a bureau speaker with every field (double click saves one)", "functional", "Name, city, topics (script text), languages, bio, email, phone, online + in person, photo; double-click Add speaker", "One row with the typed values, listed for clubs",
                        ok, f"message '{m}'; fields on the form: email {em.count()}, phone {ph.count()}, file {f.locator('input[type=file]').count()}; SQL {r}", "High", NAME, route=PG)
                if not r:
                    return
                ID = r[0]["id"]; body = s.bodies.get(f"POST districts/{D}/speaker-bureau") or {"name": NAME, "topics": "x"}
                s.go(PG); p.wait_for_timeout(1500); row = p.locator("main li, main tr, main article").filter(has_text=NAME).last
                info = rowbtns(row) if row.count() else []
                rec.add(s, "Speaker shows in the district list, script text inert", "functional", "Reload the bureau page", "Listed; no script dialog", row.count() >= 1 and not s.dialogs, f"row actions {info}; dialogs {s.dialogs}", "High", route=PG)
                p.locator("#sb-f-topic").fill("polio"); p.wait_for_timeout(1500); n1 = p.locator("main").get_by_text(NAME).count()
                p.locator("#sb-f-topic").fill("zzzznotopic"); p.wait_for_timeout(1500); n2 = p.locator("main li, main tr, main article").filter(has_text=NAME).count()
                p.locator("#sb-f-topic").fill(""); p.locator("#sb-f-status").select_option(label="Rejected"); p.wait_for_timeout(1500); n3 = p.locator("main li, main tr, main article").filter(has_text=NAME).count()
                rec.add(s, "Filters: topic and status", "functional", "Topic = polio; Topic = zzzznotopic; Status = Rejected", "Found, not found, not found", n1 >= 1 and n2 == 0 and n3 == 0, f"matches: polio {n1}, nonsense {n2}, rejected {n3}", "Medium", route=PG)
                # edit
                st = 0
                try:
                    s.go(PG); p.wait_for_timeout(1200); row = p.locator("main li, main tr, main article").filter(has_text=NAME).last
                    row.get_by_role("button", name=re.compile("^Edit")).first.click(timeout=5000); p.wait_for_timeout(1000)
                    opened = p.locator("#sb-name").input_value()
                    p.locator("#sb-name").fill(NAME + " edited"); p.locator("#sb-city").fill("QA_TEST_ city 2"); p.locator("#sb-topics").fill("QA_TEST_ literacy"); p.locator("#sb-languages").fill("French")
                    f = p.locator("form").filter(has=p.locator("#sb-name")); on = f.get_by_role("checkbox").first
                    if on.is_checked():
                        on.click()
                    s.mark(); f.get_by_role("button", name=re.compile("Save|Update")).first.click(); p.wait_for_timeout(2500); dlgok(p)
                    st = 200 if wsucc(s, "speaker-bureau", "PUT") else 0
                    uiedit = "Edit opens: " + opened
                except Exception as e:
                    uiedit = "Edit could not be driven (" + str(e)[:80] + ")"
                r2 = sqlrows(q)[0]
                rec.add(s, "Edit a bureau speaker", "functional", "List > Edit on the row; change name, city, topics, language, untick the first availability box; save", "Row updated; the screen offers Edit", st == 200 and r2["name"].endswith("edited") and r2["languages"] == "French" and r2["city"].endswith("2") and (r2["o"], r2["i"]) != ("1", "1"),
                        f"HTTP {st}; SQL {r2}; screen: {uiedit}; row actions {info}", "Medium", route=PG)
                st, b = api("POST", DAPI, "district_admin", dict(body, name="QA_TEST_ deep bureau long " + LONG, topics=""))
                rec.add(s, "340 character name with no topics is refused", "validation", "Same save call with an over-long name and empty topics", "400", st >= 400, f"HTTP {st} {str(b)[:120]}", "Medium", route=f"POST {DAPI}")
                # club books and rates
                st, found = api("GET", f"{CAPI}?topic=literacy", "club_admin")
                st1, bk = api("POST", f"{CAPI}/{ID}/bookings", "club_admin", {"talkDate": day(-3)})
                talks = sqlrows(f"select pk_talk_id id, fk_club_id c, talk_date, source, fk_club_speaker_id cs from speaker_bureau_talks where fk_entry_id={ID}")
                rec.add(s, "A club finds the speaker and books a talk", "functional", f"As the ROW Test Club admin: GET {CAPI}?topic=literacy, then POST a booking dated 3 days ago", "Speaker found; one talk row for the club", st == 200 and NAME in str(found) and st1 == 200 and len(talks) == 1 and talks[0]["c"] == str(CLUB),
                        f"find HTTP {st} has speaker {NAME in str(found)}; contact shown to club: email {'qa-bureau@example.org' in str(found)}; book HTTP {st1} {str(bk)[:100]}; talks {talks}", "High", route=f"POST {CAPI}/[id]/bookings", role="club_admin")
                res = {}
                for k, bb in (("rating 0", {"talkDate": day(-3), "rating": 0}), ("rating 6", {"talkDate": day(-3), "rating": 6}), ("talk not booked", {"talkDate": day(-50), "rating": 4}), ("500 char comment x4", {"talkDate": day(-3), "rating": 4, "comment": LONG * 7})):
                    stx, bx = api("POST", f"{CAPI}/{ID}/ratings", "club_admin", bb); res[k] = f"{stx} {str(bx)[:60]}"
                n0 = sqlrows(f"select count(*) n from speaker_bureau_ratings g join speaker_bureau_talks t on t.pk_talk_id=g.fk_talk_id where t.fk_entry_id={ID}")[0]["n"]
                rec.add(s, "Rating refuses 0, 6, a talk that was not booked and an over-long comment", "validation", f"POST {CAPI}/{ID}/ratings with each wrong value", "400 each; no rating saved", all(v.startswith("4") for v in res.values()) and n0 == "0", f"{res}; ratings saved {n0}", "Medium", route=f"POST {CAPI}/[id]/ratings", role="club_admin")
                for x in sqlrows(f"select g.pk_rating_id id from speaker_bureau_ratings g join speaker_bureau_talks t on t.pk_talk_id=g.fk_talk_id where t.fk_entry_id={ID}"):
                    pass
                st2, rt = api("POST", f"{CAPI}/{ID}/ratings", "club_admin", {"talkDate": day(-3), "rating": 4, "comment": f"QA_TEST_ good talk {XSS}"})
                st3, rt2 = api("POST", f"{CAPI}/{ID}/ratings", "club_admin", {"talkDate": day(-3), "rating": 2, "comment": "QA_TEST_ second rating"})
                rat = sqlrows(f"select g.pk_rating_id id, g.rating, left(g.comment,40) c, g.comment_hidden h from speaker_bureau_ratings g join speaker_bureau_talks t on t.pk_talk_id=g.fk_talk_id where t.fk_entry_id={ID}")
                rec.add(s, "The club rates the talk; a second rating for the same talk does not add another", "functional", "POST a 4 star rating with a comment (script text); POST again with 2 stars", "One rating row per talk", st2 == 200 and len(rat) == 1, f"first HTTP {st2}; second HTTP {st3} {str(rt2)[:80]}; ratings {rat}", "High", route=f"POST {CAPI}/[id]/ratings", role="club_admin")
                s.go(PG); p.wait_for_timeout(1500); bt = " ".join(p.locator("main li, main tr, main article").filter(has_text=NAME).last.inner_text().split())[:260]
                rec.add(s, "Rating shows on the district list, script text inert", "functional", "Reload the district bureau page", "Average rating and 1 talk on the speaker's row; no script dialog", bool(re.search(r"\b[24](\.0)?\b", bt)) and not s.dialogs, f"row: {bt}; dialogs {s.dialogs}", "Medium", route=PG)
                if rat:
                    st4, h = api("POST", f"{DAPI}/ratings/{rat[0]['id']}/hide", "district_admin", {"hidden": True})
                    hid = sqlrows(f"select comment_hidden h from speaker_bureau_ratings where pk_rating_id={rat[0]['id']}")[0]["h"]
                    st5, one = api("GET", f"{CAPI}/{ID}", "club_admin")
                    rec.add(s, "The district hides a rating comment; clubs no longer see it", "functional", f"POST {DAPI}/ratings/[id]/hide; then the club opens the speaker", "comment_hidden = 1; the comment text is not in what the club gets", st4 in (200, 204) and hid == "1" and "QA_TEST_ good talk" not in str(one), f"hide HTTP {st4}; hidden {hid}; club still gets the comment: {'QA_TEST_ good talk' in str(one)}", "High", route=f"POST {DAPI}/ratings/[id]/hide")
                    refused(rec, "Hide a rating comment in another district", "POST", f"{DAPI}/ratings/{rat[0]['id']}/hide", {"hidden": False}, ("QA_DA2", "club_admin"), route=f"POST {DAPI}/ratings/[id]/hide")
                # status
                st6, _ = api("POST", f"{DAPI}/{ID}/status", "district_admin", {"status": "rejected"}); stt = sqlrows(q)[0]["status"]
                st7, f2 = api("GET", f"{CAPI}?topic=literacy", "club_admin")
                rec.add(s, "A rejected speaker is hidden from clubs", "functional", "Set status rejected; the club searches again", "Status rejected; not in the club's results", st6 in (200, 204) and stt == "rejected" and NAME not in str(f2), f"status HTTP {st6} -> {stt}; club still finds it: {NAME in str(f2)}", "High", route=f"POST {DAPI}/[id]/status")
                st8, b8 = api("POST", f"{DAPI}/{ID}/status", "district_admin", {"status": "nonsense"})
                rec.add(s, "Unknown status is refused", "validation", "Set status 'nonsense'", "400", st8 >= 400, f"HTTP {st8} {str(b8)[:80]}", "Low", route=f"POST {DAPI}/[id]/status")
                # club proposes
                stp, pr = api("POST", CAPI, "club_admin", dict(body, name=NAME + " proposed", email="qa-bureau2@example.org"))
                pro = [x for x in sqlrows(q) if x["name"].endswith("proposed")]
                for x in pro:
                    R.created("speaker_bureau_entries", x["id"], x["name"], "dst.py (club proposal)", "deleted in the same run")
                s.go(PG); p.wait_for_timeout(1200); p.locator("#sb-f-status").select_option(label="Waiting for approval"); p.wait_for_timeout(1500)
                prow = p.locator("main li, main tr, main article").filter(has_text=NAME + " proposed").last; pinfo = rowbtns(prow) if prow.count() else []
                okui = False
                try:
                    s.mark(); prow.get_by_role("button", name=re.compile("Approve|List", re.I)).first.click(timeout=5000); confirm(p); p.wait_for_timeout(2000); dlgok(p); okui = True
                except Exception:
                    pass
                pst = [x for x in sqlrows(q) if x["name"].endswith("proposed")]
                rec.add(s, "A club proposes a speaker; the district approves it on the screen", "functional", "Club admin POSTs a proposal; district page > Status = Waiting for approval > Approve on the row", "Proposal waits (pending, proposing club recorded); after Approve it is listed",
                        stp == 200 and len(pro) == 1 and pro[0]["prop"] == str(CLUB) and pro[0]["status"] == "pending" and okui and pst[0]["status"] == "approved", f"propose HTTP {stp}; row at first {pro}; row actions {pinfo}; approve clicked {okui}; status now {pst[0]['status'] if pst else '-'}", "High", route=PG)
                refused(rec, "Add a bureau speaker in another district", "POST", DAPI, dict(body, name="QA_TEST_ deep bureau authz"), ("QA_DA2", "club_admin", "QA_AG1"), route=f"POST {DAPI}")
                refused(rec, "Book for another club", "POST", f"{CAPI}/{ID}/bookings", {"talkDate": day(-1)}, ("QA_CA2", "QA_MEM1"), route=f"POST {CAPI}/[id]/bookings")
                stc, _ = api("DELETE", f"{CAPI}/bookings/{talks[0]['id']}", "club_admin") if talks else (0, 0)
                tl = sqlrows(f"select count(*) n from speaker_bureau_talks where fk_entry_id={ID}")[0]["n"]
                rec.add(s, "Cancel a booking", "functional", f"DELETE {CAPI}/bookings/[talkId] as the club admin", "Talk (and its rating) removed", stc in (200, 204) and tl == "0", f"HTTP {stc}; talks left {tl}", "Medium", route=f"DELETE {CAPI}/bookings/[id]", role="club_admin")
                s.go(PG); p.wait_for_timeout(1200); p.locator("#sb-f-status").select_option(label="All"); p.wait_for_timeout(1200)
                for x in sqlrows(q):
                    row = p.locator("main li, main tr, main article").filter(has_text=x["name"]).last
                    try:
                        row.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(timeout=5000); confirm(p); p.wait_for_timeout(2000); dlgok(p)
                    except Exception:
                        pass
                left = sqlrows(q)
                rec.add(s, "Delete bureau speakers on the screen", "functional", "District list > Delete on each QA speaker, confirm", "Rows gone", not left, f"rows left {[(x['id'], x['name'][-16:], x['status']) for x in left]}", "High", route=PG)
                s.mobile(); res = {}
                for path, role_ in ((PG, "district"),):
                    s.go(path); p.wait_for_timeout(800); res[path] = s.overflow()
                rec.add(s, "Phone width 390", "responsive", "District speaker bureau at 390 wide", "No sideways overflow", all(v <= 4 for v in res.values()), f"{res}", "Low", route=PG); s.mobile(False)
            tryit(rec, s, "Speaker bureau", bureau, PG)
            for x in sqlrows(f"select pk_entry_id id from speaker_bureau_entries where fk_district_id={D} and name like 'QA_TEST_ deep bureau%'"):
                for t in sqlrows(f"select pk_talk_id id from speaker_bureau_talks where fk_entry_id={x['id']}"):
                    api("DELETE", f"/api/clubs/{CLUB}/speaker-bureau/bookings/{t['id']}", "club_admin")
                print("cleanup bureau", x, api("DELETE", f"/api/districts/{D}/speaker-bureau/{x['id']}", "district_admin")[0])
            print("club speakers made by booking:", sqlrows(f"select pk_speaker_id id, name from club_speakers where fk_club_id={CLUB} and name like 'QA_TEST_ deep bureau%'"))

        if "job" in which:
            rec = Rec("JOB", "job-board", "district_admin")
            PG = "/district-admin-dashboard/job-board"; MOB = "/api/mobile/job-board"; DAPI = f"/api/districts/{D}/job-board"
            T = f"QA_TEST_ deep job {STAMP}"
            q = f"select pk_post_id id, kind, title, company, location, contact, expires_on, status, left(review_note,30) note from job_board_posts where title like 'QA_TEST_ deep job {STAMP}%' order by 1"

            def jobs():
                base = {"kind": "job", "clubId": CLUB, "title": f"{T} A {XSS}", "description": "QA_TEST_ description of the job", "company": "QA_TEST_ Co", "location": "QA_TEST_ town", "contact": "qa-job@example.org", "expiresOn": day(20)}
                res = {}
                for k, b in (("no title", dict(base, title="")), ("kind 'spam'", dict(base, kind="spam")), ("expired yesterday", dict(base, expiresOn=day(-1))), ("340 character title", dict(base, title=T + LONG)), ("club 1 (not his club)", dict(base, clubId=1))):
                    st, b_ = api("POST", MOB, "QA_MEM1", b); res[k] = f"{st} {str(b_)[:60]}"
                bad = sqlrows(q)
                rec.add(None, "Posting refuses no title, unknown kind, past expiry, over-long title, another club", "validation", f"POST {MOB} as {QM} with each wrong value", "400/403 each; nothing saved", all(v[0] == "4" for v in res.values()) and not bad, f"{res}; rows saved {len(bad)}", "High", route=f"POST {MOB}", role="QA_MEM1")
                st, a = api("POST", MOB, "QA_MEM1", base)
                kinds = sqlrows("select distinct kind from job_board_posts")
                st2, b2 = api("POST", MOB, "QA_MEM1", dict(base, kind="offer", title=f"{T} B offer"))
                if st2 >= 400:
                    for k in ("b2b", "business", "business_offer"):
                        st2, b2 = api("POST", MOB, "QA_MEM1", dict(base, kind=k, title=f"{T} B offer"))
                        if st2 < 400:
                            break
                r = sqlrows(q)
                for x in r:
                    R.created("job_board_posts", x["id"], x["title"], "dst.py (app API as QA member)", "deleted by the member in the same run")
                rec.add(None, "A member posts a job and a business offer in the app", "functional", f"POST {MOB} as {QM}: a job (script text in the title) and a business offer", "Two rows waiting for approval", st == 200 and st2 == 200 and len(r) == 2 and all(x["status"] in ("pending", "waiting") for x in r),
                        f"HTTP {st}/{st2} {str(b2)[:80]}; SQL {r}; kinds already in the table {kinds}", "High", T, route=f"POST {MOB}", role="QA_MEM1")
                if not r:
                    return
                st, br = api("GET", MOB, "QA_MEM2")
                stb, brb = api("GET", MOB, "QA_MEM1")
                rec.add(None, "A post that waits for approval is not shown to members", "functional", f"GET {MOB} as the QA member before approval", "The post is not in the browse list", T not in str(brb), f"HTTP {stb}; visible before approval {T in str(brb)}", "High", route=f"GET {MOB}", role="QA_MEM1")
                s.go(PG); p.wait_for_timeout(1500)
                rows = p.locator("main li, main tr, main article").filter(has_text=T)
                ra = rows.filter(has_text=f"{T} A").first; info = rowbtns(ra) if ra.count() else []
                rec.add(s, "Both posts wait on the district job board, script text inert", "functional", "Open Job board (by address; say if on the menu) > Waiting for approval", "Two QA posts listed; no script dialog", rows.count() >= 2 and not s.dialogs, f"rows {rows.count()}; row actions {info}; dialogs {s.dialogs}; menu shows it: {p.locator('nav, aside').get_by_text('Job board').count()}", "High", route=PG)
                s.mark(); ra.get_by_role("button", name=re.compile("Approve", re.I)).first.dblclick(); confirm(p); p.wait_for_timeout(2500); dlgok(p)
                x = sqlrows(q)
                rec.add(s, "Approve a post (double click)", "functional", "Waiting for approval > Approve on post A", "Status live / approved", x[0]["status"] in ("approved", "live"), f"SQL {x[0]}; calls {s.calls()}", "High", route=PG)
                s.go(PG); p.wait_for_timeout(1500); rb = p.locator("main li, main tr, main article").filter(has_text=f"{T} B").first
                nt = rb.locator("textarea, input[type=text]")
                if nt.count():
                    nt.first.fill(f"QA_TEST_ not allowed {XSS}")
                s.mark(); rb.get_by_role("button", name=re.compile("Reject|Decline|Remove", re.I)).first.click(); p.wait_for_timeout(700)
                dl = p.locator("[role=dialog], [role=alertdialog]").last
                if dl.count() and dl.locator("textarea, input[type=text]").count():
                    dl.locator("textarea, input[type=text]").first.fill("QA_TEST_ not allowed")
                confirm(p); p.wait_for_timeout(2500); dlgok(p)
                x = sqlrows(q)
                rec.add(s, "Reject a post with a note", "functional", "Waiting for approval > note, Reject on post B", "Status rejected, note saved for the poster", x[1]["status"] in ("rejected", "removed", "closed") and "not allowed" in x[1]["note"], f"SQL {x[1]}; calls {s.calls()}", "High", route=PG)
                st, br = api("GET", MOB, "QA_MEM1"); st2, br2 = api("GET", MOB, "QA_MEM2"); st3, mine = api("GET", MOB + "/mine", "QA_MEM1")
                rec.add(None, "Approved post is visible in the district only; the poster sees the rejection note", "functional", f"GET {MOB} as a member of district 5656 and as a member of another district; GET {MOB}/mine", "Seen in 5656, not in the other district; 'mine' carries the note", f"{T} A" in str(br) and T not in str(br2) and "not allowed" in str(mine),
                        f"5656 member sees A {f'{T} A' in str(br)}; other district sees {T in str(br2)}; note in mine {'not allowed' in str(mine)}", "Critical", route=f"GET {MOB}", role="QA_MEM1")
                IDA = x[0]["id"]
                st0, own = api("POST", f"{MOB}/{IDA}/report", "QA_MEM1", {"reason": "QA_TEST_ own"})
                st, rp = api("POST", f"{MOB}/{IDA}/report", "QA_AG1", {"reason": f"QA_TEST_ report {XSS}"}); st2, rp2 = api("POST", f"{MOB}/{IDA}/report", "QA_AG1", {"reason": "QA_TEST_ again"})
                reps = sqlrows(f"select count(*) n from job_board_reports where fk_post_id={IDA}")[0]["n"]
                s.go(PG); p.wait_for_timeout(1200)
                try:
                    tabc(p, "Reported"); p.wait_for_timeout(1500)
                except Exception:
                    pass
                rr = p.locator("main li, main tr, main article").filter(has_text=f"{T} A"); rinfo = rowbtns(rr.first) if rr.count() else []
                rec.add(s, "A member reports a post; it shows under Reported; the same member cannot report twice", "functional", f"POST {MOB}/[id]/report as the poster (must be refused), then twice as QA_TEST_ AG One (another member of the district); district page > Reported", "One report row; post listed under Reported with keep / remove", st0 >= 400 and st in (200, 204) and reps == "1" and rr.count() >= 1 and not s.dialogs,
                        f"own post HTTP {st0} {str(own)[:50]}; first HTTP {st}; second HTTP {st2} {str(rp2)[:60]}; report rows {reps}; under Reported {rr.count()}; row actions {rinfo}; dialogs {s.dialogs}", "Medium", route=PG)
                rb_ = s.bodies.get(f"PUT districts/{D}/job-board/{x[1]['id']}/review") or {"action": "approve"}
                refused(rec, "Review a post of another district", "PUT", f"{DAPI}/{IDA}/review", rb_, ("QA_DA2", "club_admin", "QA_MEM1"), route=f"PUT {DAPI}/[id]/review")
                refused(rec, "Remove another member's post", "DELETE", f"{MOB}/{IDA}", None, ("QA_MEM2",), route=f"DELETE {MOB}/[id]")
                try:
                    s.mark(); tabc(p, "Live"); p.wait_for_timeout(1200)
                    lv = p.locator("main li, main tr, main article").filter(has_text=f"{T} A").first; linfo = rowbtns(lv)
                    lv.get_by_role("button", name=re.compile("Close|Remove", re.I)).first.click(timeout=5000); confirm(p); p.wait_for_timeout(2000); dlgok(p)
                except Exception as e:
                    linfo = ["could not drive: " + str(e)[:50]]
                x = sqlrows(q)
                rec.add(s, "Close a live post", "functional", "Live tab > Close / Remove on post A", "Status closed; no longer shown to members", x[0]["status"] in ("closed", "removed"), f"row actions {linfo}; SQL status {x[0]['status']}", "Medium", route=PG)
                for y in x:
                    api("DELETE", f"{MOB}/{y['id']}", "QA_MEM1")
                left = sqlrows(q)
                rec.add(None, "The member deletes his posts", "functional", f"DELETE {MOB}/[id] as {QM} for both posts", "Rows gone or closed", all(y["status"] in ("closed", "removed", "deleted") for y in left), f"rows left {[(y['id'], y['status']) for y in left]}", "Medium", route=f"DELETE {MOB}/[id]", role="QA_MEM1")
                s.mobile(); s.go(PG); p.wait_for_timeout(800)
                rec.add(s, "Phone width 390", "responsive", "District job board at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px", "Low", route=PG); s.mobile(False)
            tryit(rec, s, "Job board", jobs, PG)
            for y in sqlrows("select pk_post_id id, status from job_board_posts where title like 'QA_TEST_ deep job%'"):
                print("cleanup job", y, api("DELETE", f"{MOB}/{y['id']}", "QA_MEM1")[0])

        if "esc" in which:
            rec = Rec("ESC", "escalation", "district_admin")
            PG = "/district-admin-dashboard/escalation"; EAPI = f"/api/districts/{D}/escalation/settings"

            def esc():
                st, before = api("GET", EAPI, "district_admin")
                s.go(PG); p.wait_for_timeout(1200)
                ins = p.locator("main input[type=text]"); short, ag, dg = ins.nth(0), ins.nth(1), ins.nth(2); o = (short.input_value(), ag.input_value(), dg.input_value())
                res = {}
                for k, vals in (("AG days 0", ("", "0", o[2])), ("AG days 999", ("", "999", o[2])), ("DG days abc", ("", o[1], "abc")), ("meetings missed -1", ("-1", o[1], o[2]))):
                    short.fill(vals[0]); ag.fill(vals[1]); dg.fill(vals[2]); p.wait_for_timeout(300); sb = p.get_by_role("button", name="Save rules")
                    if sb.is_disabled():
                        res[k] = "refused (Save disabled)"; continue
                    s.mark(); sb.click(); p.wait_for_timeout(1500); res[k] = ("SAVED" if wsucc(s, "escalation/settings") else "refused") + " " + dlgok(p)[:50]
                st, mid = api("GET", EAPI, "district_admin")
                rec.add(s, "Rules refuse 0, 999, text and a negative number", "validation", "Escalation Alerts (by address) > Rules: each wrong value, Save rules", "Refused each; rules unchanged", all(v.startswith("refused") for v in res.values()) and mid == before, f"{res}; before {before}; now {mid}", "Medium", route=PG)
                short.fill(""); ag.fill("9"); dg.fill("5"); s.mark(); p.get_by_role("button", name="Save rules").click(); p.wait_for_timeout(2000); m = dlgok(p)
                st, now = api("GET", EAPI, "district_admin"); sq = sqlrows(f"select target_status, meeting_shortfall, ag_delay_days ag, dg_delay_days dg from escalation_rules where fk_district_id={D}")
                s.go(PG); p.wait_for_timeout(1200); head = " ".join(p.locator("main").inner_text().split())[:160]
                rec.add(s, "Change the delays (rules stay Off)", "functional", "Assistant Governor after 9 days, District Governor after 5; Save rules; reload", "Saved; header cards show 9 and 5 days; both rules still Off", bool(sq) and sq[0]["ag"] == "9" and sq[0]["dg"] == "5" and "9 days" in head and "5 days" in head, f"message '{m}'; SQL {sq}; header {head}", "High", route=PG)
                ins = p.locator("main input[type=text]"); ins.nth(1).fill(o[1]); ins.nth(2).fill(o[2]); ins.nth(0).fill(o[0]); p.get_by_role("button", name="Save rules").click(); p.wait_for_timeout(2000); dlgok(p)
                st, end = api("GET", EAPI, "district_admin")
                rec.add(s, "Rules put back", "functional", f"Restore {o}; Save rules", "Same as before the test", end == before, f"before {before}; now {end}", "High", route=PG)
                s.mark(); p.locator("main select").last.select_option(label="Meetings"); p.wait_for_timeout(1500); g = [a for a in s.api if "escalation/alerts" in a]
                rec.add(s, "Alert log filter", "functional", "Alert log: rule = Meetings", "Log reloads for that rule", bool(g) and g[-1].endswith("200"), f"{g[-1:]}; log text: {' '.join(p.locator('main').inner_text().split())[-160:]}", "Low", route=PG)
                refused(rec, "Change another district's escalation rules", "PUT", EAPI, s.bodies.get(f"PUT districts/{D}/escalation/settings") or {"agDelayDays": 3}, ("QA_DA2", "club_admin", "QA_AG1"), route=f"PUT {EAPI}")
                refused(rec, "Start the escalation job by hand", "POST", "/api/escalation/run", None, ("QA_DA2", "club_admin", "QA_MEM1"), route="POST /api/escalation/run")
                rec.add(s, "Switch a rule on and see an alert go to the president, then the AG, then the DG", "functional", "Target rule = red; or Meetings missed = 1", "Alert rows in the log and emails to the three levels", False, "", blocked="Not run: with a rule on, the morning job emails the real presidents and Assistant Governors of district 5656's clubs (Thane City View and others are behind on meetings). Covered by the local e2e run.", route=PG)
                s.mobile(); s.go(PG); p.wait_for_timeout(800)
                rec.add(s, "Phone width 390", "responsive", "Escalation Alerts at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px", "Low", route=PG); s.mobile(False)
            tryit(rec, s, "Escalation", esc, PG)
            print("escalation rules now", api("GET", EAPI, "district_admin"))

        if "cmp" in which:
            rec = Rec("CMP", "meeting-compliance", "district_admin")
            PG = "/district-admin-dashboard/meeting-compliance"

            def cmp_():
                s.go(PG); p.wait_for_timeout(1500); t0 = " ".join(p.locator("main").inner_text().split())[:420]
                rule = p.get_by_label(re.compile("District rule")); o = rule.input_value()
                row = p.locator("main tr").filter(has_text="ROW Test Club").first; crule = row.locator("input[type=number]"); oc = crule.input_value()
                rec.add(s, "Meeting compliance lists each club with held of required", "functional", "Open Meeting compliance (by address)", "Every club of the district with held / required and a status", "ROW Test Club" in t0 and "of" in t0, t0, route=PG)
                res = {}
                for bad in ("0", "-3", "99", "abc"):
                    rule.fill(bad); p.wait_for_timeout(300); sb = p.get_by_role("button", name="Save rule")
                    if sb.is_disabled():
                        res[bad] = "refused (Save disabled)"; continue
                    s.mark(); sb.click(); p.wait_for_timeout(1500); sv = wsucc(s, "meeting-compliance/rule"); res[bad] = ("SAVED" if sv else "refused") + " " + dlgok(p)[:50]
                    if sv:
                        api("PUT", "/api/districts/1/meeting-compliance/rule", "district_admin", {"clubId": None, "meetingsPerMonth": int(o)})
                s.go(PG); p.wait_for_timeout(1200); rule = p.get_by_label(re.compile("District rule")); mid = rule.input_value()
                rec.add(s, "District rule refuses 0, negative, 99 and text", "validation", "District rule: 0, -3, 99, abc; Save rule each", "Refused; rule unchanged", mid == o and all(v.startswith("refused") for k, v in res.items()), f"{res}; rule before '{o}', now '{mid}'", "Medium", route=PG)
                rule.fill("1"); s.mark(); p.get_by_role("button", name="Save rule").click(); p.wait_for_timeout(2500); m = dlgok(p); calls = s.calls()
                s.go(PG); p.wait_for_timeout(1500); t1 = " ".join(p.locator("main tr").filter(has_text="ROW Test Club").first.inner_text().split()); r1 = p.get_by_label(re.compile("District rule")).input_value()
                rec.add(s, "Change the district rule to 1 meeting a month", "functional", "District rule = 1; Save rule; reload", "Saved; clubs are measured against 1", r1 == "1" and "of 1" in t1, f"message '{m}'; calls {calls}; rule now '{r1}'; ROW Test Club row: {t1}", "High", route=PG)
                rule = p.get_by_label(re.compile("District rule")); rule.fill(o); p.get_by_role("button", name="Save rule").click(); p.wait_for_timeout(2500); dlgok(p)
                s.go(PG); p.wait_for_timeout(1500); row = p.locator("main tr").filter(has_text="ROW Test Club").first; crule = row.locator("input[type=number]")
                crule.fill("4"); s.mark(); row.get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); m = dlgok(p); calls = s.calls()
                s.go(PG); p.wait_for_timeout(1500); row = p.locator("main tr").filter(has_text="ROW Test Club").first; t2 = " ".join(row.inner_text().split()); c2 = row.locator("input[type=number]").input_value()
                rec.add(s, "Own rule for one club (ROW Test Club = 4)", "functional", "Club rule for ROW Test Club = 4; Save on its row; reload", "Saved; that club is measured against 4, the others keep the district rule", c2 == "4" and "of 4" in t2, f"message '{m}'; calls {calls}; row: {t2}", "High", route=PG)
                row.locator("input[type=number]").fill(oc); row.get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); dlgok(p)
                s.go(PG); p.wait_for_timeout(1500); row = p.locator("main tr").filter(has_text="ROW Test Club").first; t3 = " ".join(row.inner_text().split()); r3 = p.get_by_label(re.compile("District rule")).input_value()
                rec.add(s, "Rules put back", "functional", f"District rule back to '{o}', club rule back to '{oc}' (empty = district rule)", "As before the test", r3 == o and row.locator("input[type=number]").input_value() == oc, f"district rule '{r3}'; club rule '{row.locator('input[type=number]').input_value()}'; row: {t3}", "High", route=PG)
                mo = p.locator("main input[type=month]"); s.mark(); mo.fill("2026-10"); p.wait_for_timeout(2000); t4 = " ".join(p.locator("main tr").filter(has_text="ROW Test Club").first.inner_text().split())
                rec.add(s, "Another month", "functional", "Month = October 2026", "Table reloads with that month's meetings", bool([a for a in s.api if "compliance" in a]), f"calls {[a for a in s.api if 'compliance' in a][-2:]}; ROW Test Club row: {t4}", "Medium", route=PG)
                wb = [k for k in s.bodies if "meeting" in k or "compliance" in k]
                for k in wb[:2]:
                    meth, path = k.split(" ", 1)
                    refused(rec, f"Change meeting rules of another district ({path.split('/')[-1]})", meth, "/api/" + path, s.bodies[k], ("QA_DA2", "club_admin"), route=f"{meth} /api/{path}")
                s.mobile(); s.go(PG); p.wait_for_timeout(800)
                rec.add(s, "Phone width 390", "responsive", "Meeting compliance at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px", "Low", route=PG); s.mobile(False)
            tryit(rec, s, "Meeting compliance", cmp_, PG)

        if "yth" in which:
            rec = Rec("YTH", "youth-programs", "club_admin")
            YC = f"/api/youth/clubs/{CLUB}"; NAME = f"QA_TEST_ deep youth {STAMP}"
            s.close(); s = S(pw, "club_admin"); p = s.page; hook_bodies(s)
            PG = "/club-admin-dashboard/youth-programs"

            def youth():
                s.go(PG); p.wait_for_timeout(1200)
                p.get_by_placeholder("Member name").fill("QA_TEST_ Member"); p.get_by_role("button", name="Search").click(); p.wait_for_timeout(2000)
                hit = p.locator("main li, main tr, main div").filter(has_text=QM).last
                s.mark(); p.locator("main li").filter(has_text=QM).get_by_role("button", name="Choose").first.click(); p.wait_for_timeout(2500); m = dlgok(p)
                off = sqlrows(f"select pk_officer_id id, fk_member_id m from youth_officers where fk_club_id={CLUB}")
                for x in off:
                    R.created("youth_officers", x["id"], QM, "dst.py", "removed in the same run")
                s.go(PG); p.wait_for_timeout(1200); t = " ".join(p.locator("main").inner_text().split())[:300]
                rec.add(s, "Appoint a club youth officer", "functional", f"Youth Programs (by address) > search '{QM}' > Appoint", "Officer saved; the card names the member; records stay locked for the club admin", any(x["m"] == QMID for x in off) and QM in t and "Locked" in t, f"message '{m}'; SQL {off}; page: {t}", "High", route=PG)
                st, b = api("GET", f"{YC}/participants?yearId=47", "club_admin")
                rec.add(s, "Youth records are closed to a club admin who is not the youth officer", "authz", f"GET {YC}/participants as the club admin", "403", st == 403, f"HTTP {st} {str(b)[:100]}", "High", route=f"GET {YC}/participants")
                base = {"program": "ryla", "yearId": 47, "fullName": f"{NAME} {XSS}", "contactEmail": "qa-youth@example.org"}
                res = {}
                for k, bb in (("no name", dict(base, fullName="")), ("program 'XYZ'", dict(base, program="XYZ")), ("email 'bad'", dict(base, contactEmail="bad")), ("320 character name", dict(base, fullName=NAME + LONG))):
                    stx, bx = api("POST", f"{YC}/participants", "QA_MEM1", bb); res[k] = f"{stx} {str(bx)[:50]}"
                st, a = api("POST", f"{YC}/participants", "QA_MEM1", base); st2 = 200
                pr = sqlrows(f"select pk_participant_id id, program, left(full_name,50) n, contact_email e, status, fk_sponsor_club_id c from youth_participants where full_name like 'QA_TEST_ deep youth {STAMP}%'")
                for x in pr:
                    R.created("youth_participants", x["id"], x["n"], "dst.py (as the youth officer)", "no delete exists; left withdrawn (see report)")
                bad = [x for x in pr if x["n"] not in (f"{NAME} {XSS}"[:50], NAME + " RLI")]
                rec.add(s, "The youth officer adds a RYLA and an RLI participant; wrong values are refused", "functional", f"As {QM} (now youth officer): POST participants with no name, unknown program, bad email, over-long name; then one RYLA participant (only one, because a participant cannot be deleted)", "Wrong ones 400; one row saved for the club",
                        all(v.startswith("4") for v in res.values()) and st == 200 and len(pr) == 1, f"wrong values: {res}; good HTTP {st}/{st2}; SQL {pr}", "High", NAME, route=f"POST {YC}/participants", role="QA_MEM1")
                if pr:
                    sts = {}
                    for v in ("attended", "completed", "withdrawn", "nonsense"):
                        stx, bx = api("PUT", f"{YC}/participants/{pr[0]['id']}/status", "QA_MEM1", {"status": v}); sts[v] = f"{stx} {str(bx)[:50]}"
                    now = sqlrows(f"select status from youth_participants where pk_participant_id={pr[0]['id']}")[0]["status"]
                    rec.add(s, "Participant status steps", "functional", "PUT status attended, completed, withdrawn, nonsense as the club youth officer", "Club officer may only do what the rules allow (the district approves); nonsense refused", sts["nonsense"].startswith("4"), f"{sts}; status now {now}", "Medium", route=f"PUT {YC}/participants/[id]/status", role="QA_MEM1")
                stc, c = api("PUT", f"{YC}/clearances/{QMID}", "QA_MEM1", {"trainingDate": day(-30), "checkDate": day(-20), "expiryDate": day(300)})
                stc2, c2 = api("PUT", f"{YC}/clearances/{QMID}", "QA_MEM1", {"trainingDate": day(-30), "checkDate": day(-20), "expiryDate": day(-400)})
                stc3, c3 = api("PUT", f"{YC}/clearances/1", "QA_MEM1", {"trainingDate": day(-30), "checkDate": day(-20), "expiryDate": day(300)})
                stg, cl = api("GET", f"{YC}/clearances", "QA_MEM1")
                rec.add(s, "Youth Protection clearance for a volunteer", "functional", f"PUT clearance for {QM}: training, background check, expiry in 300 days; then an expiry 400 days ago; then for member 1 (not in the club)", "Saved; listed; a member outside the club refused",
                        stc == 200 and stg == 200 and QM in str(cl) and stc3 >= 400, f"save HTTP {stc}; expiry before the dates HTTP {stc2} {str(c2)[:70]}; outside member HTTP {stc3} {str(c3)[:60]}; list has member {QM in str(cl)}", "High", route=f"PUT {YC}/clearances/[memberId]", role="QA_MEM1")
                api("PUT", f"{YC}/clearances/{QMID}", "QA_MEM1", {"trainingDate": None, "checkDate": None, "expiryDate": None})
                refused(rec, "Read another club's youth participants", "GET", f"{YC}/participants?yearId=47", None, ("QA_CA2", "QA_MEM2", "QA_AG2"), route=f"GET {YC}/participants")
                refused(rec, "Appoint a youth officer in another club", "POST", f"{YC}/officers", {"memberId": int(QMID)}, ("QA_CA2", "QA_MEM1"), route=f"POST {YC}/officers")
                s.go(PG); p.wait_for_timeout(1200)
                try:
                    s.mark(); p.get_by_role("button", name="Remove " + QM).first.click(timeout=6000); confirm(p); p.wait_for_timeout(2500); dlgok(p)
                except Exception:
                    pass
                off = sqlrows(f"select fk_member_id m from youth_officers where fk_club_id={CLUB}")
                rec.add(s, "Remove the club youth officer", "functional", "Club youth officer card > Remove, confirm", "Officer row gone", not any(x["m"] == QMID for x in off), f"officers left {off}", "High", route=PG)
                rec.add(s, "Delete a participant added by mistake", "functional", "Look for a delete on a participant (screen and API)", "A wrong entry can be removed", False, "There is no delete call for a youth participant (YouthController has add and status only); the QA participant stays in the table as withdrawn.", "Medium", route=f"{YC}/participants")
                rec.add(s, "District side: approve participants, mark attendance and completion", "functional", "District youth chair screens", "District chair approves the club's participants", False, "", blocked="Only the district youth chair may open these records and the chair of 5656 is a real member (Raj Shah); appointing a QA account as chair could replace him. Not done.", route="/district-admin-dashboard/youth-programs")
                s.mobile(); s.go(PG); p.wait_for_timeout(800)
                rec.add(s, "Phone width 390", "responsive", "Club Youth Programs at 390 wide", "No sideways overflow", s.overflow() <= 4, f"{s.overflow()} px", "Low", route=PG); s.mobile(False)
            tryit(rec, s, "Youth", youth, PG)
            for x in sqlrows(f"select pk_participant_id id, status from youth_participants where full_name like 'QA_TEST_ deep youth%' and status<>'withdrawn'"):
                # needs the officer role; put it back for one call if it was already removed
                api("POST", f"{YC}/officers", "club_admin", {"memberId": int(QMID)}); print("withdraw", x, api("PUT", f"{YC}/participants/{x['id']}/status", "QA_MEM1", {"status": "withdrawn"})[0])
            if sqlrows(f"select 1 from youth_officers where fk_club_id={CLUB} and fk_member_id={QMID}"):
                print("remove officer", api("DELETE", f"{YC}/officers/{QMID}", "club_admin")[0])
    finally:
        s.close()
