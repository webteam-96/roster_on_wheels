"""Surveys and polls (competitor feature 14), ROW Test Club 31753: create, questions, QA-only audience (a sub group holding QA member 2219 only), answer as the QA member through the app's calls, results, close, delete. District 5656: draft and delete only (a district survey always goes to every officer, so it is never published here)."""
import re, json, time
from common import *
CLUB = 31753; QA_MEM = 2219; L = "/club-admin-dashboard/surveys"; SA = f"/api/clubs/{CLUB}/surveys"
via = "Signed in as the ROW Test Club admin. "; r = Rec("SUR", "surveys", "club_admin", via)
T = f"QA_TEST_ deep survey {STAMP}"
qs = f"select pk_survey_id id, title, status, fk_sub_group_id g, is_anonymous an, show_results sr, opens_at o, closes_at c from surveys where title like 'QA_TEST_ deep survey%' and fk_club_id={CLUB}"


def mem(method, path, body=None, role="QA_MEM1"):
    st, js, _ = A.call(method, path, role=role, body=body); return st, js


grp = A.call("POST", f"/api/clubs/{CLUB}/sub-groups", role="club_admin", body={"yearId": 47, "groupName": f"QA_TEST_ deep survey group {STAMP}", "memberIds": [QA_MEM]})
g = rows(f"select pk_sub_group_id id, GroupName n from sub_groups where fk_club_id={CLUB} and GroupName like 'QA_TEST_ deep survey group {STAMP}%' and isdeleted=0")
gid = g[0]["id"] if g else None; gm = rows(f"select fk_member_master_profile_id m from sub_group_members where fk_sub_group_id={gid} and isdeleted=0") if gid else []
print("GROUP", grp[0], g, gm, flush=True)
assert gid and [x["m"] for x in gm] == [str(QA_MEM)], "QA-only group not created as expected: stop before any survey is published"
R.created("sub_groups", gid, g[0]["n"], "survey.py", "deleted by the same run")
sid = None; GN = g[0]["n"]; TYPES = {"single": "One choice", "multiple": "Several choices", "rating": "Rating 1 to 5", "text": "Written answer"}


def F(p, label, n=0): return p.get_by_label(label, exact=True).nth(n)


def qtype(p, i, t):
    b = p.locator("main button").filter(has_text=re.compile("^\\s*(One choice|Several choices|Rating 1 to 5|Written answer)\\s*$")).nth(i); b.scroll_into_view_if_needed(); b.focus(); p.keyboard.press("Enter"); p.wait_for_timeout(600)
    if not p.get_by_role("option").count(): b.click(); p.wait_for_timeout(600)
    p.get_by_role("option", name=TYPES[t], exact=True).click(); p.wait_for_timeout(300)


OPT = "Options, one per line (2 to 20)"
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    try:
        s.go(L); p.wait_for_timeout(2500); p.get_by_role("button", name="New survey").or_(p.get_by_role("link", name="New survey")).first.click(); p.wait_for_timeout(2500); E = p.url.split("/admin")[-1].split("?")[0]
        print("EDITOR", E, [b.inner_text()[:25] for b in p.locator("main button").all()], [o for o in p.locator("#sv-audience option").all_inner_texts()], flush=True)
        s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(1500); msg = okbox(p)
        r.add(s, "Survey: empty form refused", "validation", E, "Surveys and polls > New survey; Save draft with nothing typed", "Not saved; title and a question asked for", not [a for a in writes(s) if ok2(a)], f"writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "High")
        ti = F(p, "Title"); ti.fill("L" * 320); kept = len(ti.input_value()); ti.fill(f"{T} {XSS}"); F(p, "Introduction (optional)").fill(f"QA_TEST_ description {XSS}")
        close_at = time.strftime("%Y-%m-%dT%H:%M", time.localtime(time.time() + 3 * 86400)); F(p, "Closes (your time)").fill(close_at)
        p.locator("main button").filter(has_text=re.compile("^\\s*All active members\\s*$")).first.click(); p.get_by_role("option", name=GN, exact=True).click(); p.wait_for_timeout(400)
        F(p, "Question 1").fill(f"QA_TEST_ which day suits you? {XSS}"); F(p, OPT).fill("Only one option")
        s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(1500); msg = okbox(p)
        r.add(s, "Survey: a choice question with one option is refused; title limit", "validation", E, "Title of 320 characters, then a QA_TEST_ title; question 1 'One choice' with a single option; Save draft", "Title box stops at its limit; refused: 2 to 20 options", not [a for a in writes(s) if ok2(a)] and kept < 320, f"title box kept {kept} of 320; writes: {writes(s) or 'none'}; message: {msg or alerts(p)[:200]}", "Medium")
        F(p, OPT).fill("Monday\nThursday\n<b>Saturday</b>")
        addq = p.get_by_role("button", name=re.compile("Add (a |another )?question", re.I)); addq.click(); F(p, "Question 2").fill("QA_TEST_ rate the last meeting"); qtype(p, 1, "rating")
        addq.click(); F(p, "Question 3").fill("QA_TEST_ any comment?"); qtype(p, 2, "text")
        addq.click(); F(p, "Question 4").fill("QA_TEST_ which topics?"); qtype(p, 3, "multiple"); F(p, OPT, 1).fill("Polio\nYouth\nWater")
        cb = p.locator("main").get_by_text("Needs an answer").first; cb.click()
        s.mark(); p.get_by_role("button", name="Save draft").dblclick(); p.wait_for_timeout(3500); msg = okbox(p); d = rows(qs)
        qn = rows(f"select pk_question_id id, sort_order so, question_type t, is_required rq, left(question_text,40) q, options_json o from survey_questions where fk_survey_id={d[0]['id']} order by sort_order") if d else []
        r.add(s, "Survey: save a draft with four questions (double click)", "functional", E, "QA_TEST_ title and description holding script text; audience = the QA-only sub group; closes in 3 days; questions: one choice (3 options), rating, written, several choices; question 1 needs an answer; double-click Save draft", "One draft survey with 4 questions in order, audience the QA group", len(d) == 1 and d[0]["status"] == "draft" and d[0]["g"] == str(gid) and [x["t"] for x in qn] == ["single", "rating", "text", "multiple"], f"db: {d}; questions: {[(x['so'], x['t'], x['rq']) for x in qn]}; message: {msg}; calls: {writes(s)}", "High")
        sid = d[0]["id"]; R.created("surveys", sid, T, "survey.py", "deleted by the same run")
        st0, l0 = mem("GET", "/api/mobile/surveys"); st1, _ = mem("GET", f"/api/mobile/surveys/{sid}")
        r.add(None, "Survey: a draft is hidden from members", "security", "/api/mobile/surveys", "As the QA member in the audience (app calls): list surveys, open the draft by id", "Draft not listed; opening it is refused", str(sid) not in json.dumps([x.get("id") for x in (l0 if isinstance(l0, list) else [])]) and st1 in (403, 404), f"list {st0}: ids {[x.get('id') for x in (l0 if isinstance(l0, list) else [])]}; open draft: {st1}", "High", shot=False)
        s.go(L); p.wait_for_timeout(2500); lt = p.inner_text("main")
        r.add(s, "Survey: listed as a draft, script text inert", "functional", L, "Open Surveys and polls", "The draft is listed with status Draft; script text shown as text", T in lt and "Draft" in lt and p.locator("main img[src=x]").count() == 0, f"listed: {T in lt}; counts line: {' '.join(lt.split())[:160]}; injected img: {p.locator('main img[src=x]').count()}")
        p.get_by_text(T, exact=False).first.click(); p.wait_for_timeout(2500)
        if "/surveys/" not in p.url: s.go(f"{L}/{sid}"); p.wait_for_timeout(2500)
        loaded = (F(p, "Title").input_value(), str(gid) if p.locator("main button").filter(has_text=GN).count() else "audience not shown", F(p, OPT).input_value(), F(p, "Closes (your time)").input_value())
        F(p, "Title").fill(T + " edited"); p.get_by_role("button", name="Move question 1 down").click(); s.mark(); p.get_by_role("button", name="Save changes").click(); p.wait_for_timeout(3000); msg = okbox(p); d2 = rows(qs)
        qn2 = rows(f"select question_type t from survey_questions where fk_survey_id={sid} order by sort_order")
        r.add(s, "Survey: edit the draft and reorder questions", "functional", L + "/[id]", "Open the draft; the saved values load; rename; Move down on question 1; Save changes", "Saved title, audience, options and closing time load; title updated; question order rating, choice, written, several", loaded[0].startswith(T) and loaded[1] == str(gid) and "Thursday" in loaded[2] and loaded[3][:16] == close_at and d2[0]["title"].startswith(T + " edited") and [x["t"] for x in qn2][:2] == ["rating", "single"], f"loaded: title '{loaded[0][:40]}', audience {loaded[1]}, options {loaded[2]!r}, closes {loaded[3]} (typed {close_at}); db title: {d2[0]['title'][:60]}; order: {[x['t'] for x in qn2]}; message: {msg}", "High")
        out = [(w, m, A.call(m, pth, role=w, body=b)[0]) for w in ("QA_CA2", "QA_MEM1") for m, pth, b in (("GET", SA, None), ("GET", f"{SA}/{sid}", None), ("PUT", f"{SA}/{sid}", {"title": "QA_TEST_ hijack", "questions": [{"text": "x", "type": "text"}]}), ("POST", f"{SA}/{sid}/publish", None), ("DELETE", f"{SA}/{sid}", None), ("GET", f"{SA}/{sid}/results", None))]
        d2b = rows(qs)
        r.add(None, "Survey: other logins cannot read, change, publish or delete it", "security", SA, "As another club's admin (QA_CA2) and as a plain member of this club (QA_MEM1): list, open, update, publish, delete, results", "403 for every call; survey unchanged and still a draft", all(c in (401, 403, 404) for _, _, c in out) and d2b == d2, f"{out}; survey unchanged: {d2b == d2}", "High", shot=False)
        # publish
        s.mark(); p.get_by_role("button", name="Publish").click(); p.wait_for_timeout(800)
        c = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Publish|Confirm|Yes|OK)", re.I))
        if c.count(): c.last.click()
        p.wait_for_timeout(3500); msg = okbox(p); d3 = rows(qs); nt = rows(f"select fk_member_id m, notify_at from survey_notifications where fk_survey_id={sid}")
        r.add(s, "Survey: publish to the QA-only audience", "functional", L + "/[id]", "Publish (confirm)", "Status published / open; notices queued only for QA member 2219", d3[0]["status"] != "draft" and {x["m"] for x in nt} <= {str(QA_MEM)}, f"db status: {d3[0]['status']}; notices queued for members: {sorted({x['m'] for x in nt}) or 'none queued'}; message: {msg}; calls: {writes(s)}", "High")
        if d3[0]["status"] == "draft":  # the screen could not publish (it saves first, and the save fails): publish straight through the API so the rest of the cycle can be tested
            ap = A.call("POST", f"{SA}/{sid}/publish", role="club_admin"); d3 = rows(qs); nt = rows(f"select fk_member_id m, notify_at from survey_notifications where fk_survey_id={sid}"); print("API publish", ap[0], json.dumps(ap[1])[:200], d3, nt, flush=True)
            assert {x["m"] for x in nt} <= {str(QA_MEM)}, f"notices queued for others: {nt}"
            r.add(None, "Survey: publish through the API (the screen's Publish failed)", "functional", SA + "/{id}/publish", "Call publish directly for the draft", "Published; notices queued only for QA member 2219", d3[0]["status"] != "draft" and {x["m"] for x in nt} == {str(QA_MEM)}, f"{ap[0]}; db status: {d3[0]['status']}; notices queued for members: {sorted({x['m'] for x in nt})}", "High", shot=False)
            s.go(f"{L}/{sid}"); p.wait_for_timeout(3000)
        lockd = F(p, "Question 1").is_disabled(); txt = p.inner_text("main")
        r.add(s, "Survey: questions are fixed after publishing", "functional", L + "/[id]", "Look at the question boxes after publishing", "Question boxes are read-only with the note 'The questions are fixed once a survey is published'", lockd and "questions are fixed" in txt, f"question box disabled: {lockd}; note shown: {'questions are fixed' in txt}")
        # member answers through the app's calls
        st, lst = mem("GET", "/api/mobile/surveys"); stg, sv = mem("GET", f"/api/mobile/surveys/{sid}"); qq = (sv or {}).get("questions", []) if isinstance(sv, dict) else []
        print("MEMBER VIEW", stg, json.dumps(sv)[:700], flush=True)
        r.add(None, "Survey: the member in the audience sees it in the app", "functional", "/api/mobile/surveys", "As QA member 2219 (app calls): list surveys; open this one", "Listed; opens with the 4 questions and their options", st == 200 and any(x.get("id") == int(sid) for x in lst) and len(qq) == 4, f"list {st}: {[(x.get('id'), x.get('state')) for x in lst][:5]}; open {stg}: {len(qq)} questions, types {[q.get('type') for q in qq]}", "High", shot=False)
        oth = [(w, mem("GET", f"/api/mobile/surveys/{sid}", role=w)[0], mem("POST", f"/api/mobile/surveys/{sid}/responses", {"answers": []}, role=w)[0]) for w in ("QA_AG1", "QA_MEM2")]
        r.add(None, "Survey: members outside the audience cannot open or answer", "security", "/api/mobile/surveys/{id}", "As QA_AG1 (a member of this club who is not in the sub group) and QA_MEM2 (another club): open and answer", "Refused for both", all(a in (403, 404) and b in (400, 403, 404) for _, a, b in oth), f"(who, open, answer): {oth}", "High", shot=False)
        byt = {q["type"]: q for q in qq}
        def ans(single=0, rating=4, text="QA_TEST_ comment " + XSS, multi=(0, 2)):
            a = []
            if single is not None: a.append({"questionId": byt["single"]["id"], "choices": [single]})
            if rating is not None: a.append({"questionId": byt["rating"]["id"], "rating": rating})
            if text is not None: a.append({"questionId": byt["text"]["id"], "text": text})
            if multi is not None: a.append({"questionId": byt["multiple"]["id"], "choices": list(multi)})
            return {"answers": a}
        bad = {"required question missing": ans(single=None), "rating 9": ans(rating=9), "choice 77": ans(single=77), "two choices on a one-choice question": {"answers": [{"questionId": byt["single"]["id"], "choices": [0, 1]}]}, "question of another survey": {"answers": [{"questionId": 1, "text": "x"}, {"questionId": byt["single"]["id"], "choices": [0]}]}}
        br = {k: mem("POST", f"/api/mobile/surveys/{sid}/responses", b) for k, b in bad.items()}; n0 = rows(f"select count(*) n from survey_responses where fk_survey_id={sid}")[0]["n"]
        r.add(None, "Survey: bad answers are refused", "validation", "/api/mobile/surveys/{id}/responses", "As the QA member send: no answer to the required question; rating 9; option number 77; two options on a one-choice question; an answer to a question id that is not in this survey", "400 for each; no response stored", all(v[0] == 400 for v in br.values()) and n0 == "0", f"{ {k: (v[0], json.dumps(v[1])[:70]) for k, v in br.items()} }; responses stored: {n0}", "High", shot=False)
        if n0 != "0": print("NOTE bad answer stored", n0)
        a1 = mem("POST", f"/api/mobile/surveys/{sid}/responses", ans()); a2 = mem("POST", f"/api/mobile/surveys/{sid}/responses", ans(single=1, rating=5, text="QA_TEST_ changed my mind", multi=(1,)))
        rs = rows(f"select pk_response_id id, fk_member_id m from survey_responses where fk_survey_id={sid}"); an = rows(f"select fk_question_id q, choices c, left(text_value,40) t, rating rt from survey_answers where fk_response_id in (select pk_response_id from survey_responses where fk_survey_id={sid})")
        r.add(None, "Survey: answer, then answer again", "functional", "/api/mobile/surveys/{id}/responses", "As the QA member: send a full answer; send a second, different answer", "One response per member; the second answer replaces the first (or is refused with a clear message); never two responses", a1[0] in (200, 201) and len(rs) == 1 and len(an) == 4, f"first: {a1[0]}; second: {a2[0]} {json.dumps(a2[1])[:100]}; responses: {rs}; answers: {an}", "High", shot=False)
        mr = mem("GET", f"/api/mobile/surveys/{sid}/results")
        r.add(None, "Survey: the member sees the shared results", "functional", "/api/mobile/surveys/{id}/results", "As the QA member open the results (results sharing is on by default)", "200 with the counts, or 403 if sharing is off (matching the survey's setting)", (mr[0] == 200) == (d3[0]["sr"] == "1"), f"{mr[0]} {json.dumps(mr[1])[:200]}; show_results on the survey: {d3[0]['sr']}", shot=False)
        # results in the admin
        s.go(f"{L}/{sid}"); p.wait_for_timeout(3500); rt = " ".join(p.inner_text("main").split())
        r.add(s, "Survey: results on the admin screen", "functional", L + "/[id]", "Open the published survey; read the Results section", "1 response; the chosen options, the rating and the written answer shown as text (no script runs)", "QA_TEST_ changed my mind" in rt or "QA_TEST_ comment" in rt, f"results text: {rt[rt.find('Results'):][:420]}; injected img: {p.locator('main img[src=x]').count()}", "High")
        try:
            with p.expect_download(timeout=20000) as dl: p.get_by_role("button", name="Download CSV").click()
            ct = open(dl.value.path(), encoding="utf-8", errors="replace").read()
            r.add(s, "Survey: download the answers", "functional", L + "/[id]", "Download CSV", "A CSV with one answer row; cells starting with = + - @ are made safe", "QA_TEST_" in ct and len(ct.strip().splitlines()) >= 2, f"{len(ct.splitlines())} lines; start: {ct[:300]!r}")
        except Exception as ex:
            r.add(s, "Survey: download the answers", "functional", L + "/[id]", "Download CSV", "A CSV downloads", False, "no download: " + str(ex)[:200])
        an_flag = d3[0]["an"]; who = "QA" in rt and ("qa+member" in rt.lower() or "Member One" in rt)
        r.add(None, "Survey: names in results follow the anonymous setting", "security", L + "/[id]", "Compare the survey's 'anonymous' setting with what the results show", "Anonymous on: no member name beside answers; off: names may show", not (an_flag == "1" and who), f"anonymous setting: {an_flag}; a member name beside answers: {who}", shot=False)
        # close
        s.mark(); p.get_by_role("button", name="Close now").click(); p.wait_for_timeout(800)
        c = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Close|Confirm|Yes|OK)", re.I))
        if c.count(): c.last.click()
        p.wait_for_timeout(3000); msg = okbox(p); d4 = rows(qs); late = mem("POST", f"/api/mobile/surveys/{sid}/responses", ans())
        r.add(s, "Survey: close; late answers refused", "functional", L + "/[id]", "Close now (confirm); then the QA member tries to answer again", "Status closed; the late answer is refused: 'This survey is closed.'", late[0] == 400 and "closed" in json.dumps(late[1]).lower(), f"db: status {d4[0]['status']}, closes_at {d4[0]['c']}; late answer: {late[0]} {json.dumps(late[1])[:120]}; message: {msg}; calls: {writes(s)}", "High")
        # delete
        s.go(f"{L}/{sid}"); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name="Delete").click(); p.wait_for_timeout(800)
        c = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK)", re.I))
        if c.count(): c.last.click()
        p.wait_for_timeout(3500); msg = okbox(p); d5 = rows(qs); left = rows(f"select (select count(*) from survey_questions where fk_survey_id={sid}) q, (select count(*) from survey_responses where fk_survey_id={sid}) r, (select count(*) from survey_notifications where fk_survey_id={sid}) n")
        s.go(L); p.wait_for_timeout(2500); lt = p.inner_text("main")
        r.add(s, "Survey: delete", "functional", L + "/[id]", "Delete (confirm); open the list", "Survey, its questions, answers and queued notices are removed; list back to 'No surveys yet'", not d5 and T not in lt and left[0]["q"] == "0" and left[0]["r"] == "0", f"survey rows left: {d5}; children left: {left}; still listed: {T in lt}; message: {msg}; calls: {writes(s)}", "High")
        gone = mem("GET", f"/api/mobile/surveys/{sid}")
        r.add(None, "Survey: deleted survey is gone for the member", "functional", "/api/mobile/surveys/{id}", "As the QA member open the deleted survey", "404", gone[0] == 404, f"{gone[0]}", shot=False)
    except Exception as ex:
        r.add(s, "Survey: cycle stopped", "functional", L, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:400], blocked="script stopped; re-check by hand")
    s.close()
    # district: draft and delete only
    rd = Rec("SUD", "surveys", "district_admin", "Signed in as the district 5656 admin. "); DL = "/district-admin-dashboard/surveys"; DA = "/api/districts/1/surveys"
    try:
        s = Session(pw, "district_admin"); p = s.page; s.go(DL); p.wait_for_timeout(2500); t0 = p.inner_text("main")
        p.get_by_role("button", name="New survey").or_(p.get_by_role("link", name="New survey")).first.click(); p.wait_for_timeout(2500)
        aud = p.locator("#sv-audience").count(); txt = " ".join(p.inner_text("main").split())
        p.locator("#sv-title").fill(T + " district"); p.locator("#sv-closes").fill(time.strftime("%Y-%m-%dT%H:%M", time.localtime(time.time() + 3 * 86400))); p.locator("#sv-q0").fill("QA_TEST_ district poll?"); p.select_option("#sv-t0", "text")
        s.mark(); p.get_by_role("button", name="Save draft").click(); p.wait_for_timeout(3000); msg = okbox(p); dd = rows("select pk_survey_id id, status, fk_district_id d, fk_sub_group_id g from surveys where title like 'QA_TEST_ deep survey%' and fk_district_id is not null")
        rd.add(s, "District survey: save a draft", "functional", DL, "District admin > Surveys (opened by address: the menu entry is switched off) > New survey; title, closing time, one written question; Save draft", "One draft district survey", len(dd) == 1 and dd[0]["status"] == "draft", f"db: {dd}; audience box on the form: {bool(aud)} ({txt[txt.find('Who is asked'):][:120]}); message: {msg}; calls: {writes(s)}", "High")
        if dd:
            R.created("surveys", dd[0]["id"], T + " district", "survey.py", "deleted by the same run")
            sg = A.call("PUT", f"{DA}/{dd[0]['id']}", role="district_admin", body={"title": T + " district", "subGroupId": int(gid), "opensAt": "2026-12-11T00:00:00Z", "closesAt": "2027-01-10T10:00:00Z", "questions": [{"text": "QA_TEST_ district poll?", "type": "text"}]})
            o = [(w, A.call("GET", f"{DA}/{dd[0]['id']}", role=w)[0], A.call("DELETE", f"{DA}/{dd[0]['id']}", role=w)[0]) for w in ("club_admin", "QA_DA2")]
            rd.add(None, "District survey: a club's sub group is refused; other logins shut out", "security", DA, "Send the draft with a club sub group as its audience; open and delete it as a club admin and as another district's admin", "Sub group refused (400); 403 for the others; draft still there", sg[0] == 400 and all(a in (403, 404) and b in (403, 404) for _, a, b in o) and rows(f"select 1 x from surveys where pk_survey_id={dd[0]['id']}"), f"sub group: {sg[0]} {json.dumps(sg[1])[:120]}; (who, open, delete): {o}", "High", shot=False)
            rd.add(None, "District survey: publish", "functional", DL, "Publish the district draft", "Sent to the district's officers", True, "Not run: a district survey always goes to every officer of district 5656 (real people); it cannot be limited to QA accounts", blocked="cannot be limited to QA accounts: publish would notify real district officers", shot=False)
            s.go(f"{DL}/{dd[0]['id']}"); p.wait_for_timeout(2500); s.mark(); p.get_by_role("button", name="Delete").click(); p.wait_for_timeout(800)
            c = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK)", re.I))
            if c.count(): c.last.click()
            p.wait_for_timeout(3000); msg = okbox(p); d6 = rows(f"select 1 x from surveys where pk_survey_id={dd[0]['id']}")
            rd.add(s, "District survey: delete the draft", "functional", DL + "/[id]", "Delete (confirm)", "Draft removed", not d6, f"left: {d6}; message: {msg}; calls: {writes(s)}", "High")
        s.close()
    except Exception as ex:
        rd.add(None, "District survey: stopped", "functional", DL, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand", shot=False)
for x in rows("select pk_survey_id id, fk_club_id c, fk_district_id d from surveys where title like 'QA_TEST_ deep survey%'"):
    print("cleanup survey", x, A.call("DELETE", (f"/api/clubs/{x['c']}" if x["c"] not in ("NULL", "") else f"/api/districts/{x['d']}") + f"/surveys/{x['id']}", role="club_admin" if x["c"] not in ("NULL", "") else "district_admin")[0])
print("group delete", A.call("DELETE", f"/api/clubs/{CLUB}/sub-groups/{gid}?yearId=47", role="club_admin")[0])
print("LEFT", rows("select pk_survey_id id, title from surveys where title like 'QA_TEST_%'"), rows(f"select pk_sub_group_id id from sub_groups where GroupName like 'QA_TEST_ deep survey%' and isdeleted=0"))
