"""Grants lifecycle in the QA district (QA_TEST_9901, id 484: district admin QA_DA2; club QA_TEST_ Club A 31766: club admin QA_CA2).
Every account in that district is a QA account, so workflow notices reach QA addresses only. One login at a time.
usage: python gr1.py"""
import json
from common import *
from dlg import DUMP

QD, QC, YEAR = 484, 31766, 47
DA, CA = f"/api/districts/{QD}/grants", f"/api/clubs/{QC}/grants"
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
TAG = f"QA_TEST_ deep grant {STAMP}"
day = lambda n: time.strftime("%Y-%m-%d", time.gmtime(time.time() + n * 86400))
ST = {}
R.remove("DEEP-MNY-GRA-")
r = Rec(None, "GRA", "grants", "district_admin")
WD, WC = "District admin of QA_TEST_9901 > Grants. ", "Club admin of QA_TEST_ Club A > Grants. "


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:700]}")


def app(s, side="club"):
    j = api(s, "GET", f"{CA if side == 'club' else DA}/applications/{ST['app']}")[1]
    if isinstance(j, dict): print(f"   APP status={j.get('status')} requested={j.get('amountRequested')} approved={j.get('amountApproved')} paid={j.get('amountPaid')} actions={[a.get('action', a) if isinstance(a, dict) else a for a in (j.get('actions') or [])]}")
    return j if isinstance(j, dict) else {}


def act(s, side, transition, **body):
    return api(s, "POST", f"{CA if side == 'club' else DA}/applications/{ST['app']}/actions/{transition}", body)


with sync_playwright() as pw:
    # ---------- district: cycle ----------
    d = Session(pw, "QA_DA2"); r.s = d

    def cycle():
        d.go("/district-admin-dashboard/grants"); d.page.wait_for_timeout(3000); t = flat(d.page.inner_text("main")); print("DISTRICT GRANTS PAGE:", t[:900]); print("BUTTONS:", d.page.evaluate(DUMP)["buttons"][:40])
        cy = api(d, "GET", DA + "/cycles"); print("CYCLES:", cy[0], str(cy[1])[:600])
        st0 = api(d, "GET", DA + "/settings"); ST["settings"] = st0[1]; print("SETTINGS:", st0)
        base = dict(yearId=YEAR, status="open", ddfBudget=5000, maxRequest=2000, minQualifiedMembers=0, opensOn=day(-1), closesOn=day(30), reportDueOn=day(90), interimDueOn=day(60), rules=TAG + " rules " + XSS)
        ST["cbase"] = base
        existing = [c for c in (cy[1] if isinstance(cy[1], list) else []) if c.get("yearId") == YEAR]
        for label, over, sev in [("negative budget -100", dict(ddfBudget=-100), "High"), ("absurd budget 1e15", dict(ddfBudget=1e15), "Medium"), ("negative largest request", dict(maxRequest=-1), "High"), ("status 'banana'", dict(status="banana"), "Medium"),
                                 ("close date before open date", dict(opensOn=day(10), closesOn=day(1)), "Medium"), ("a year id that does not exist", dict(yearId=999999), "Medium"), ("negative qualified members -3", dict(minQualifiedMembers=-3), "Medium")]:
            n0 = one(f"select count(*) from grant_cycles"); x = api(d, "PUT", f"{DA}/cycles/{existing[0]['id']}", dict(base, **over)) if existing else api(d, "POST", DA + "/cycles", dict(base, **over)); n1 = one(f"select count(*) from grant_cycles")
            r.add(f"Grant cycle refuses {label}", "validation", DA + "/cycles", WD + f"The cycle Save request with {label}", "Refused (400)", x[0] >= 400 and n0 == n1, f"HTTP {x[0]} {str(x[1])[:170]}; new row: {n0 != n1}", sev, str(over), shot=False)
        x = api(d, "PUT", f"{DA}/cycles/{existing[0]['id']}", base) if existing else api(d, "POST", DA + "/cycles", base); print("CYCLE SAVE", x[0], str(x[1])[:300])
        row = sql(f"select * from grant_cycles where fk_district_id={QD}"); print(row[:1500])
        cy = api(d, "GET", DA + "/cycles")[1]; mine = [c for c in cy if c.get("yearId") == YEAR]; ST["cycle"] = mine[0]["id"] if mine else None
        r.add("Create (or reopen) the grant cycle for 2026-27", "functional", DA + "/cycles", WD + "New cycle: 2026-27, open, DDF budget 5,000, largest request 2,000, dates, rules (the cycle form's request)", "Saved with the typed values", x[0] < 300 and bool(mine) and float(mine[0].get("ddfBudget", 0)) == 5000 and mine[0].get("status") == "open", f"HTTP {x[0]}; cycle {str(mine[:1])[:300]}", "High", shot=False)
        dup = api(d, "POST", DA + "/cycles", base); n = one(f"select count(*) from grant_cycles where fk_district_id={QD} and fk_year_id={YEAR}") if "fk_year_id" in row else "?"
        r.add("A second cycle for the same year is refused", "validation", "POST " + DA + "/cycles", WD + "Send the create again (double click)", "Refused; one cycle per year", dup[0] >= 400, f"HTTP {dup[0]} {str(dup[1])[:150]}; cycles for the year: {n}", "Medium", shot=False)
        if isinstance(ST["settings"], dict) and ST["settings"].get("requireQualification"):
            print("settings -> requireQualification off for the test:", api(d, "PUT", DA + "/settings", dict(requireQualification=False))[0]); ST["settings_changed"] = True
        rc = api(d, "POST", f"{DA}/cycles/{ST['cycle']}/receipts", dict(amount=3000, receivedOn=day(0), source="QA_TEST_ deep DDF", reference="QA-DDF-1")); print("RECEIPT", rc)
        bad = api(d, "POST", f"{DA}/cycles/{ST['cycle']}/receipts", dict(amount=-50, receivedOn=day(0), source="QA_TEST_ deep DDF neg")); bad2 = api(d, "POST", f"{DA}/cycles/{ST['cycle']}/receipts", dict(amount="abc", receivedOn=day(0), source="x"))
        cf = api(d, "GET", f"{DA}/cycles/{ST['cycle']}/cashflow"); print("CASHFLOW:", cf[0], str(cf[1])[:700]); ST["receipt"] = rc[1].get("id") if isinstance(rc[1], dict) else None
        r.add("Record DDF money received 3,000; cash flow shows it", "functional", DA + "/cycles/{id}/receipts", WD + "Cash flow > add money received 3,000", "Saved; cash flow received total 3,000", rc[0] < 300 and "3000" in str(cf[1]).replace(".0", ""), f"HTTP {rc[0]} {str(rc[1])[:100]}; cashflow {str(cf[1])[:260]}", "High", shot=False)
        r.add("Money received refuses a negative and a text amount", "validation", DA + "/cycles/{id}/receipts", WD + "Add money received -50; then 'abc'", "Both refused", bad[0] >= 400 and bad2[0] >= 400, f"-50: HTTP {bad[0]} {str(bad[1])[:100]}; abc: HTTP {bad2[0]}", "High", shot=False)
        d.go("/district-admin-dashboard/grants"); d.page.wait_for_timeout(3000); t = flat(d.page.inner_text("main")); imgs = d.page.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("District grants page shows the cycle and its budget", "functional", "/district-admin-dashboard/grants", WD + "Open Grants", "Cycle 2026-27 open, budget 5,000, nothing committed yet; rules text not run as script", ("5,000" in t or "5000" in t) and imgs == 0, t[:500], "High")
        q = api(d, "GET", DA + "/qualifications"); print("QUALIFICATIONS:", q[0], str(q[1])[:500])
        sq = api(d, "PUT", f"{DA}/qualifications/{QC}/{YEAR}", dict(mouSignedOn=day(-5), trainingOn=day(-4), expiresOn=day(300), note="QA_TEST_ deep qualification", members=[]))
        q2 = api(d, "GET", DA + "/qualifications")
        r.add("Qualified clubs: record MOU, training and expiry for a club", "functional", DA + "/qualifications/{club}/{year}", WD + "Qualified clubs > QA_TEST_ Club A: MOU signed, training date, expiry, note", "Saved and shown for the club", sq[0] < 300 and "QA_TEST_ deep qualification" in str(q2[1]), f"HTTP {sq[0]} {str(sq[1])[:120]}; listed: {'QA_TEST_ deep qualification' in str(q2[1])}", "High", shot=False)
    block("cycle", cycle); d.close()

    # ---------- club: application ----------
    c = Session(pw, "QA_CA2"); r.s = c; r.role = "club_admin"

    def application():
        c.go("/club-admin-dashboard/grants"); c.page.wait_for_timeout(3000); t = flat(c.page.inner_text("main")); print("CLUB GRANTS PAGE:", t[:900]); print("BUTTONS:", c.page.evaluate(DUMP)["buttons"][:30])
        ov = api(c, "GET", CA); print("CLUB OVERVIEW:", ov[0], str(ov[1])[:900])
        r.add("Club sees the open cycle", "functional", "/club-admin-dashboard/grants", WC + "Open Grants", "The 2026-27 cycle is open for applications with its largest request and closing date", ov[0] == 200 and ("2,000" in t or "2000" in t or "open" in t.lower()), t[:420], "High")
        base = dict(cycleId=ST["cycle"], title=TAG + " " + XSS, description="QA_TEST_ description", location="QA_TEST_ town", startDate=day(5), endDate=day(40), beneficiaries=120, amountRequested=1500, rulesAccepted=True,
                    lines=[dict(kind="expense", description="QA_TEST_ books", detail="100 x 20", amount=2000, category="Education", supplier="QA_TEST_ supplier"), dict(kind="income", description="QA_TEST_ club funds", amount=500), dict(kind="income", description="QA_TEST_ district grant", amount=1500)], members=[])
        ST["abase"] = base
        for label, over, sev in [("empty title", dict(title=""), "High"), ("negative amount requested -500", dict(amountRequested=-500), "High"), ("more than the cycle's largest request (9,999 against 2,000)", dict(amountRequested=9999), "High"),
                                 ("a budget line of -100", dict(lines=[dict(kind="expense", description="QA_TEST_ neg", amount=-100)]), "High"), ("a cycle id of another district", dict(cycleId=1), "Critical"),
                                 ("end date before start date", dict(startDate=day(40), endDate=day(5)), "Medium"), ("negative beneficiaries -10", dict(beneficiaries=-10), "Medium"), ("title of 600 characters", dict(title="QA_TEST_ deep grant " + "x" * 600), "Medium")]:
            n0 = one("select coalesce(max(pk_application_id),0) from grant_applications"); x = api(c, "POST", CA + "/applications", dict(base, **over)); n1 = one("select coalesce(max(pk_application_id),0) from grant_applications")
            r.add(f"Application refuses {label}", "validation", "POST " + CA + "/applications", WC + f"The application Save request with {label} (as a draft)", "Refused (400), or kept as a draft and refused at Submit", x[0] >= 400 and n0 == n1, f"HTTP {x[0]} {str(x[1])[:170]}; draft saved: {n0 != n1} (id {n1 if n0 != n1 else '-'})", sev, str(over)[:120], shot=False)
            if n0 != n1:
                ST.setdefault("probes", []).append((int(n1), label))
        x = api(c, "POST", CA + "/applications", base); print("APP CREATE", x[0], str(x[1])[:400])
        ST["app"] = x[1].get("id") if isinstance(x[1], dict) else int(one(f"select coalesce(max(pk_application_id),0) from grant_applications"))
        row = sql(f"select * from grant_applications where pk_application_id={ST['app']}"); print(row[:1600])
        a = app(c); lines = a.get("lines") or []
        exp = sum(float(l.get("amount") or 0) for l in lines if l.get("kind") == "expense"); inc = sum(float(l.get("amount") or 0) for l in lines if l.get("kind") != "expense")
        r.add("Create a grant application (draft) with a budget", "functional", "POST " + CA + "/applications", WC + "New application: title, description, place, dates, 120 beneficiaries, request 1,500; budget: expense 2,000, income 500 + 1,500", "Draft saved with every value; expenses 2,000 = income 2,000", x[0] < 300 and a.get("status") == "draft" and abs(exp - 2000) < 0.01 and abs(inc - 2000) < 0.01 and float(a.get("amountRequested") or 0) == 1500, f"HTTP {x[0]}; status {a.get('status')}; expenses {exp}; income {inc}; requested {a.get('amountRequested')}; beneficiaries {a.get('beneficiaries')}", "High", shot=False)
        e = api(c, "PUT", f"{CA}/applications/{ST['app']}", dict(base, title=TAG + " edited", beneficiaries=150, location="QA_TEST_ town 2", description="QA_TEST_ description 2")); a = app(c)
        r.add("Edit the draft application", "functional", "PUT " + CA + "/applications/{id}", WC + "Change title, description, place and beneficiaries; save", "Values changed", e[0] < 300 and a.get("title") == TAG + " edited" and a.get("beneficiaries") == 150, f"HTTP {e[0]} {str(e[1])[:100]}; title {a.get('title')}; beneficiaries {a.get('beneficiaries')}; location {a.get('location')}", "High", shot=False)
        up = c.page.evaluate("""async ([u, name, type, text]) => { const f = new FormData(); f.append('file', new Blob([text], {type}), name); f.append('kind', 'document'); const r = await fetch(u, {method: 'POST', headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}, body: f}); return [r.status, (await r.text()).slice(0, 200)]; }""", [f"{CA}/applications/{ST['app']}/attachments", "QA_TEST_quote.pdf", "application/pdf", "%PDF-1.4 QA_TEST_ deep"])
        bad = c.page.evaluate("""async ([u, name, type, text]) => { const f = new FormData(); f.append('file', new Blob([text], {type}), name); f.append('kind', 'document'); const r = await fetch(u, {method: 'POST', headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}, body: f}); return [r.status, (await r.text()).slice(0, 200)]; }""", [f"{CA}/applications/{ST['app']}/attachments", "QA_TEST_evil.exe", "application/octet-stream", "MZ QA_TEST_"])
        a = app(c); att = a.get("attachments") or []; print("ATTACH", up, bad, str(att)[:300])
        r.add("Attach a document to the application", "functional", CA + "/applications/{id}/attachments", WC + "Documents > upload QA_TEST_quote.pdf", "Saved and listed on the application", up[0] < 300 and any("QA_TEST_quote" in str(x) for x in att), f"HTTP {up[0]} {up[1][:120]}; attachments {len(att)}", "High", shot=False)
        r.add("Documents refuse an .exe file", "validation", CA + "/applications/{id}/attachments", WC + "Upload QA_TEST_evil.exe", "Refused", bad[0] >= 400, f"HTTP {bad[0]} {bad[1][:140]}", "High", shot=False)
        if bad[0] < 300:
            for x in att:
                if "evil" in str(x): print("  remove exe", api(c, "DELETE", f"{CA}/applications/{ST['app']}/attachments/{x.get('id')}")[0])
        s1 = act(c, "club", "submit", signature="QA_TEST_ Club Admin Two", comment="QA_TEST_ deep submit"); print("SUBMIT", s1); a = app(c)
        s2 = act(c, "club", "submit", signature="QA_TEST_ Club Admin Two")
        r.add("Submit the application (double click)", "functional", CA + "/applications/{id}/actions/submit", WC + "Submit with the signature; send Submit a second time", "Status submitted once; the second Submit refused", s1[0] < 300 and a.get("status") == "submitted" and s2[0] >= 400, f"first HTTP {s1[0]} {str(s1[1])[:140]}; status {a.get('status')}; second HTTP {s2[0]} {str(s2[1])[:100]}", "High", shot=False)
        e2 = api(c, "PUT", f"{CA}/applications/{ST['app']}", dict(base, amountRequested=1999, title=TAG + " changed after submit")); a = app(c)
        r.add("A submitted application cannot be edited by the club", "validation", "PUT " + CA + "/applications/{id}", WC + "Change the amount to 1,999 after submitting", "Refused; amount stays 1,500", e2[0] >= 400 and float(a.get("amountRequested") or 0) == 1500, f"HTTP {e2[0]} {str(e2[1])[:120]}; requested now {a.get('amountRequested')}", "High", shot=False)
        own = api(c, "POST", f"{DA}/applications/{ST['app']}/actions/approve", dict(amount=1500, signature="QA_TEST_ hack")); a = app(c)
        r.add("The club cannot approve its own application", "authz", DA + "/applications/{id}/actions/approve", WC + "Send the district's Approve request", "Refused (403); still submitted", own[0] in (401, 403) and a.get("status") == "submitted", f"HTTP {own[0]} {str(own[1])[:120]}; status {a.get('status')}", "Critical", shot=False)
        c.go(f"/club-admin-dashboard/grants/{ST['app']}"); c.page.wait_for_timeout(3000); t = flat(c.page.inner_text("main")); imgs = c.page.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Application page shows the saved values", "functional", "/club-admin-dashboard/grants/[applicationId]", WC + "Open the application", "Title, status Submitted, request 1,500, budget lines and the document; script text not run", TAG in t and ("1,500" in t or "1500" in t) and imgs == 0, t[:520], "High")
    block("application", application); c.close()

    # ---------- district: review, approve, pay ----------
    d = Session(pw, "QA_DA2"); r.s = d; r.role = "district_admin"

    def review():
        a = app(d, "district")
        q0 = act(d, "district", "request_information"); q1 = act(d, "district", "request_information", comment="QA_TEST_ deep please add a quote " + XSS); a = app(d, "district")
        r.add("Request information needs a comment", "functional", DA + "/applications/{id}/actions/request_information", WD + "Request information with no comment, then with one", "No comment refused; with comment status = information requested", q0[0] >= 400 and q1[0] < 300 and a.get("status") == "information_requested", f"no comment HTTP {q0[0]} {str(q0[1])[:90]}; with comment HTTP {q1[0]}; status {a.get('status')}", "High", shot=False)
    block("review", review); d.close()

    c = Session(pw, "QA_CA2"); r.s = c; r.role = "club_admin"

    def answer():
        a = app(c); acts = [x.get("action", x) if isinstance(x, dict) else x for x in (a.get("actions") or [])]
        t = next((x for x in acts if "inform" in str(x) or "provide" in str(x) or "respond" in str(x)), "provide_information")
        x = act(c, "club", t, comment="QA_TEST_ deep here is the quote"); a = app(c); ST["answer"] = (t, x[0])
        cm = api(c, "POST", f"{CA}/applications/{ST['app']}/comments", dict(comment="QA_TEST_ deep comment " + XSS)); em = api(c, "POST", f"{CA}/applications/{ST['app']}/comments", dict(comment=""))
        r.add("Club answers the information request and adds a comment", "functional", CA + f"/applications/{{id}}/actions/{t}", WC + f"Action '{t}' with a comment; then a plain comment; then an empty comment", "Status = information provided; comment saved; empty comment refused", x[0] < 300 and a.get("status") == "information_provided" and cm[0] < 300 and em[0] >= 400, f"{t}: HTTP {x[0]} {str(x[1])[:100]}; status {a.get('status')}; comment HTTP {cm[0]}; empty comment HTTP {em[0]}", "High", shot=False)
    block("answer", answer); c.close()

    d = Session(pw, "QA_DA2"); r.s = d; r.role = "district_admin"

    def approve_pay():
        neg = act(d, "district", "approve", amount=-100, signature="QA_TEST_ DA Two"); big = act(d, "district", "approve", amount=999999, signature="QA_TEST_ DA Two"); a = app(d, "district")
        r.add("Approve refuses a negative amount and more than the budget", "validation", DA + "/applications/{id}/actions/approve", WD + "Approve with -100; approve with 999,999 (budget 5,000, request 1,500)", "Both refused; still awaiting a decision", neg[0] >= 400 and big[0] >= 400 and a.get("status") == "information_provided", f"-100: HTTP {neg[0]} {str(neg[1])[:110]}; 999,999: HTTP {big[0]} {str(big[1])[:110]}; status {a.get('status')}", "High", shot=False)
        if a.get("status") != "information_provided": print("   !! state moved by a refused-value probe:", a.get("status"), a.get("amountApproved"))
        ok = act(d, "district", "approve", amount=1200, signature="QA_TEST_ DA Two", comment="QA_TEST_ deep approved at 1200") if a.get("status") in ("information_provided", "submitted") else (0, "skipped"); a = app(d, "district")
        r.add("Approve the application at 1,200", "functional", DA + "/applications/{id}/actions/approve", WD + "Approve with amount 1,200 and a signature", "Status approved; approved amount 1,200", a.get("status") == "approved" and float(a.get("amountApproved") or 0) == 1200, f"HTTP {ok[0]} {str(ok[1])[:120]}; status {a.get('status')}; approved {a.get('amountApproved')}", "High", shot=False)
        sm = api(d, "GET", DA + "/summary"); print("SUMMARY:", str(sm[1])[:700])
        P = f"{DA}/applications/{ST['app']}/payments"
        n = api(d, "POST", P, dict(amount=-10, paidOn=day(0), method="bank", reference="QA-NEG")); o = api(d, "POST", P, dict(amount=5000, paidOn=day(0), method="bank", reference="QA-OVER")); a = app(d, "district")
        r.add("Payment refuses a negative amount and more than was approved", "validation", P, WD + "Record payment -10; record payment 5,000 against 1,200 approved", "Both refused", n[0] >= 400 and o[0] >= 400, f"-10: HTTP {n[0]} {str(n[1])[:100]}; 5,000: HTTP {o[0]} {str(o[1])[:100]}; paid now {a.get('amountPaid')}", "High", shot=False)
        p1 = api(d, "POST", P, dict(amount=700, paidOn=day(0), method="bank", reference="QA-PAY-1", note="QA_TEST_ deep first payment")); a1 = app(d, "district")
        p2 = api(d, "POST", P, dict(amount=500, paidOn=day(0), method="bank", reference="QA-PAY-2", note="QA_TEST_ deep second payment")); a2 = app(d, "district")
        p3 = api(d, "POST", P, dict(amount=1, paidOn=day(0), method="bank", reference="QA-PAY-3"))
        pays = a2.get("payments") or []; psum = sum(float(x.get("amount") or 0) for x in pays)
        r.add("Pay the grant in two parts (700 + 500); totals add up", "functional", P, WD + "Record payment 700, then 500, then 1 more", "Paid total 1,200 = sum of payments; status paid; the extra 1 refused", p1[0] < 300 and p2[0] < 300 and abs(psum - 1200) < 0.01 and a2.get("status") == "paid" and p3[0] >= 400, f"700: HTTP {p1[0]} (status {a1.get('status')}); 500: HTTP {p2[0]}; payments {[x.get('amount') for x in pays]} sum {psum}; status {a2.get('status')}; extra 1: HTTP {p3[0]} {str(p3[1])[:80]}", "High", shot=False)
        cf = api(d, "GET", f"{DA}/cycles/{ST['cycle']}/cashflow")[1]; print("CASHFLOW:", str(cf)[:900])
        ex = d.page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, new TextDecoder('latin1').decode(b.slice(0, 40))]; }""", f"{DA}/cycles/{ST['cycle']}/export")
        mo = api(d, "GET", f"{DA}/cycles/{ST['cycle']}/monthly"); print("MONTHLY:", mo[0], str(mo[1])[:400])
        r.add("Cash flow after payment and its export", "functional", DA + "/cycles/{id}/cashflow", WD + "Cash flow for the cycle; Export", "Received 3,000, paid out 1,200, balance 1,800; committed 1,200 of the 5,000 budget; a file downloads", "1200" in str(cf).replace(".0", "") and "1800" in str(cf).replace(".0", "") and ex[0] == 200 and ex[2] > 200, f"cashflow {str(cf)[:330]}; export HTTP {ex[0]} {ex[1]} {ex[2]} bytes", "High", shot=False)
        d.go(f"/district-admin-dashboard/grants/{ST['app']}"); d.page.wait_for_timeout(3000); t = flat(d.page.inner_text("main")); imgs = d.page.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("District application page shows the history", "functional", "/district-admin-dashboard/grants/[applicationId]", WD + "Open the application", "Status Paid, approved 1,200, both payments, comments as text", ("1,200" in t or "1200" in t) and imgs == 0 and "QA-PAY-1" in t, t[:600], "High")
    block("approve_pay", approve_pay); d.close()

    c = Session(pw, "QA_CA2"); r.s = c; r.role = "club_admin"

    def reports():
        I = f"{CA}/applications/{ST['app']}/interim-reports"
        n = api(c, "POST", I, dict(progress="QA_TEST_ deep interim neg", amountSpent=-5)); e = api(c, "POST", I, dict(progress="", amountSpent=100))
        ok = api(c, "POST", I, dict(progress="QA_TEST_ deep interim report: half the books delivered " + XSS, amountSpent=600)); a = app(c)
        r.add("Interim report", "functional", I, WC + "Interim report: progress text and 600 spent; before that -5 spent, and an empty progress text", "Saved and listed; negative and empty refused", ok[0] < 300 and len(a.get("interimReports") or []) >= 1 and n[0] >= 400 and e[0] >= 400, f"valid HTTP {ok[0]} {str(ok[1])[:90]}; -5: HTTP {n[0]} {str(n[1])[:80]}; empty: HTTP {e[0]}; reports listed {len(a.get('interimReports') or [])}", "High", shot=False)
        lines = [l for l in (a.get("lines") or []) if l.get("kind") == "expense"]
        bad = act(c, "club", "submit_report", reportSummary="", reportAmountSpent=-1, signature="QA_TEST_ Club Admin Two")
        fin = act(c, "club", "submit_report", reportSummary="QA_TEST_ deep final report " + XSS, reportAmountSpent=1950, reportBeneficiaries=140, signature="QA_TEST_ Club Admin Two", lineActuals=[dict(lineId=l["id"], amount=1950) for l in lines]); a = app(c)
        var = [(l.get("amount"), l.get("actualAmount"), l.get("variance")) for l in (a.get("lines") or []) if l.get("kind") == "expense"]
        r.add("Final report with actual spending", "functional", CA + "/applications/{id}/actions/submit_report", WC + "Final report: summary, spent 1,950, 140 beneficiaries, actual 1,950 on the 2,000 line, signature; before that an empty report with -1", "Status report submitted; line shows actual 1,950 and variance 50; the empty / negative report refused", fin[0] < 300 and a.get("status") == "report_submitted" and bad[0] >= 400, f"empty: HTTP {bad[0]} {str(bad[1])[:90]}; valid HTTP {fin[0]} {str(fin[1])[:100]}; status {a.get('status')}; line budget/actual/variance {var}", "High", shot=False)
    block("reports", reports); c.close()

    d = Session(pw, "QA_DA2"); r.s = d; r.role = "district_admin"

    def close():
        a = app(d, "district"); acts = [x.get("action", x) if isinstance(x, dict) else x for x in (a.get("actions") or [])]
        rr0 = act(d, "district", "return_report"); cl = act(d, "district", "close", comment="QA_TEST_ deep closed"); a = app(d, "district")
        r.add("Close the grant after the final report", "functional", DA + "/applications/{id}/actions/close", WD + f"Offered actions: {acts}. Return report with no comment; then Close", "Return without a comment refused; Close sets status closed", rr0[0] >= 400 and cl[0] < 300 and a.get("status") == "closed", f"return w/o comment HTTP {rr0[0]} {str(rr0[1])[:80]}; close HTTP {cl[0]} {str(cl[1])[:80]}; status {a.get('status')}", "High", shot=False)
        late = api(d, "POST", f"{DA}/applications/{ST['app']}/payments", dict(amount=1, paidOn=day(0), method="bank")); re_ = act(d, "district", "approve", amount=1, signature="x")
        r.add("A closed grant takes no more payments or decisions", "validation", DA + "/applications/{id}", WD + "Record a payment and send Approve on the closed grant", "Both refused", late[0] >= 400 and re_[0] >= 400, f"payment HTTP {late[0]} {str(late[1])[:80]}; approve HTTP {re_[0]} {str(re_[1])[:80]}", "High", shot=False)
        sm = api(d, "GET", DA + "/summary")[1]; print("SUMMARY END:", str(sm)[:600])
        tp = api(d, "GET", DA + "/email-templates"); print("TEMPLATES:", tp[0], str(tp[1])[:300])
        m = Session(pw, "QA_DA2", mobile=True); m.go("/district-admin-dashboard/grants"); m.page.wait_for_timeout(3000); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("District grants page at phone width", "responsive", "/district-admin-dashboard/grants", WD + "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()
        # tidy: cancel the draft probes is a club action; close the cycle and put the setting back
        if ST.get("receipt"): print("remove DDF receipt:", api(d, "DELETE", f"{DA}/cycles/{ST['cycle']}/receipts/{ST['receipt']}")[0])
        print("cycle -> closed:", api(d, "PUT", f"{DA}/cycles/{ST['cycle']}", dict(ST["cbase"], status="closed", rules="QA_TEST_ deep closed cycle"))[0])
        if ST.get("settings_changed"): print("settings restored:", api(d, "PUT", DA + "/settings", ST["settings"])[0])
    block("close", close); d.close()

    def outsider(role, who):
        x = Session(pw, role); x.go("/")
        res = {"GET club grants": api(x, "GET", CA), "GET application": api(x, "GET", f"{CA}/applications/{ST['app']}"), "PUT application": api(x, "PUT", f"{CA}/applications/{ST['app']}", dict(ST["abase"], title="QA_TEST_ deep grant hack")),
               "POST application": api(x, "POST", CA + "/applications", dict(ST["abase"], title="QA_TEST_ deep grant hack")), "GET district cycles": api(x, "GET", DA + "/cycles"), "GET district apps": api(x, "GET", DA + "/applications"),
               "POST cycle": api(x, "POST", DA + "/cycles", dict(ST["cbase"], yearId=46)), "POST payment": api(x, "POST", f"{DA}/applications/{ST['app']}/payments", dict(amount=1, method="bank")), "GET cashflow": api(x, "GET", f"{DA}/cycles/{ST['cycle']}/cashflow")}
        hk = one("select count(*) from grant_applications where title like 'QA_TEST_ deep grant hack%'")
        r.s = x; r.role = role
        r.add(f"{who} cannot read or change the QA district's grants", "authz", DA, f"Signed in as {who}: read and write the club's applications and the district's cycles, payments and cash flow", "Every call refused (403/404)", all(v[0] in (401, 403, 404) for v in res.values()) and hk == "0", f"statuses { {k: v[0] for k, v in res.items()} }; hack rows {hk}", "Critical", shot=False)
        x.close()
    block("out1", lambda: outsider("club_admin", "ROW Test Club admin (other district)"))
    block("out2", lambda: outsider("district_admin", "District 5656 admin (other district)"))
    print("PROBE DRAFTS LEFT:", ST.get("probes"))
    print("APPS:", flat(sql(f"select pk_application_id id, left(title,34) t, status from grant_applications where fk_club_id={QC}"))[-700:])
    print(r.tally)
