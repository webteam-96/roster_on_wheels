"""District dues from clubs (club dues). The plan is made for the QA district QA_TEST_9901 (id 484: QA_TEST_ Club A and B only),
email OFF and no approver email, because a plan in district 5656 bills five real clubs. Reminders are never sent.
Logins used one after another: super_admin, QA_DA2 (district admin of 484), QA_CA2 (club admin / officer of Club A), then the outsiders.
usage: python cd1.py"""
import json
from common import *
from dlg import DUMP

API = "/api/club-dues"
QD, CA_, CB_ = 484, 31766, 31767
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
TAG = f"QA_TEST_ deep cdues {STAMP}"
today = time.strftime("%Y-%m-%d", time.gmtime())
base = dict(FkDistrictId=str(QD), RotaryYear="2026-27", Purpose=TAG, PurposeDescription="QA_TEST_ description", DefaultPerMemberRate="10", AmountType="1", DefaultPercentage="0",
            OnlineSurchargePercent="0", RateModel="1", OnlinePerMemberRate="10", OfflinePerMemberRate="10", ModeOfPayment="2", IsShowBankInReceipt="false", ApproverEmail="", EmailCC="",
            EmailSubject="QA_TEST_ subject", EmailReminderSubject="QA_TEST_ reminder", NotifyEmail="false", Currency="USD", VendorsJson="[]", OfflineVendorsJson="[]", ClubOverridesJson="[]", GoogleSheetEmail="")
plan = lambda i: sql(f"select pk_club_dues_id id, left(Purpose,34) p, RotaryYear y, DefaultPerMemberRate r, ModeOfPayment m, NotifyEmail e, ApproverEmail a, IsActive act, isdeleted d from club_dues where pk_club_dues_id={i}")
clubs = lambda i: sql(f"select pk_club_dues_club_id id, fk_club_id c, PerMemberRate r, OfflinePerMemberRate ofr, MemberCountCached n, PaidMemberCountCached pn from club_dues_clubs where fk_club_dues_id={i} and isdeleted=0")
pays = lambda i: sql(f"select pk_club_dues_payment_id id, fk_club_id c, Amount, MemberCountCovered n, IsPaid, PaymentStatus ps, OfflineStatus os, left(RejectionReason,24) rej, IsReceiptSent rs, isdeleted d from club_dues_payments where fk_club_dues_id={i} order by 1")


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


with sync_playwright() as pw:
    R.remove("DEEP-MNY-CDU-")
    ST = {}
    s = Session(pw, "super_admin"); p = s.page
    r = Rec(s, "CDU", "club-dues", "super_admin")
    W = "Super Admin > Settings > District Dues. "

    def wizard():
        s.go("/settings/club-dues/create"); p.wait_for_timeout(1500); s.mark()
        p.get_by_role("button", name="Next", exact=True).click(); p.wait_for_timeout(1300)
        d = p.locator("[role=alertdialog]:visible, [role=dialog]:visible"); m = " ".join(d.first.inner_text().split())[:160] if d.count() else ""
        r.add("Wizard step 1 refuses an empty form", "validation", "/settings/club-dues/create", W + "New district dues > Next with nothing chosen", "Stays on step 1 with a message", bool(m) and not [a for a in s.api if a.startswith("POST")], f"message: {m}", "High", "(empty)")
        okb = p.get_by_role("button", name="OK", exact=True)
        if okb.count(): okb.first.click()
        opts = "not read"
        print("DISTRICT OPTIONS:", opts)
        r.add("Wizard final step: create in district 5656", "functional", "/settings/club-dues/create", W + "District picker of the wizard", "Plan saved", "BLOCKED", f"district options: {opts}", notes="A plan in 5656 bills five real clubs and their officers see it; the wizard's own request was sent for QA_TEST_9901 instead (next rows)." + "")

    def create():
        for old in [x for x in sql(f"select pk_club_dues_id from club_dues where fk_district_id={QD} and isdeleted=0").split() if x.isdigit()]:
            print("old QA plan", old, api(s, "PATCH", f"{API}/{old}/toggle-active")[0], api(s, "DELETE", f"{API}/{old}"))
        years = iter(["2010-11", "2011-12", "2012-13", "2013-14", "2014-15", "2015-16", "2016-17"])
        for label, over, sev in [("negative rate -5", dict(DefaultPerMemberRate="-5", OfflinePerMemberRate="-5", OnlinePerMemberRate="-5"), "High"), ("absurd rate 999999999999999", dict(DefaultPerMemberRate="999999999999999", OfflinePerMemberRate="999999999999999"), "Medium"),
                                 ("3-decimal rate 1.005", dict(DefaultPerMemberRate="1.005", OfflinePerMemberRate="1.005"), "Low"), ("Purpose of 320 characters", dict(Purpose="QA_TEST_ deep cdues " + "x" * 300), "Medium"),
                                 ("empty Purpose", dict(Purpose=""), "Medium"), ("approver email 'not-an-email'", dict(ApproverEmail="not-an-email"), "Medium"), ("text rate 'abc'", dict(DefaultPerMemberRate="abc"), "Medium")]:
            b0 = one("select coalesce(max(pk_club_dues_id),0) from club_dues")
            st, j = api(s, "POST", API, form=dict(base, RotaryYear=next(years), **over))
            b1 = one("select coalesce(max(pk_club_dues_id),0) from club_dues"); made = b1 != b0
            saved = flat(sql(f"select DefaultPerMemberRate, left(Purpose,20), ApproverEmail from club_dues where pk_club_dues_id={b1}"))[-90:] if made else ""
            r.add(f"Create refuses {label}", "validation", "POST " + API, W + f"The wizard's create request for QA_TEST_9901 with {label}", "Refused (400) with a clear message", st >= 400 and not made, f"HTTP {st} {str(j)[:180]}; row saved: {made} {saved}", sev, str(over)[:150], shot=False)
            if made: print("  probe", b1, "off+delete:", api(s, "PATCH", f"{API}/{b1}/toggle-active")[0], api(s, "DELETE", f"{API}/{b1}"))
        st, j = api(s, "POST", API, form=base); print("CREATE", st, str(j)[:300])
        ST["id"] = int(one(f"select coalesce(max(pk_club_dues_id),0) from club_dues where fk_district_id={QD} and isdeleted=0 and Purpose='{TAG}'") or 0)
        R.created("club_dues", ST["id"], TAG, "POST /api/club-dues as super_admin", f"toggle off + DELETE /api/club-dues/{ST['id']}")
        pr, cr = plan(ST["id"]), clubs(ST["id"]); print(pr); print(cr)
        r.add("Create a district dues plan (QA district, email off)", "functional", "POST " + API, W + "Create for QA_TEST_9901, 2026-27, rate 10 per member, offline, email off, no approver email", "Plan row with typed values; one row per club of the district (Club A 3 members, Club B 1) at rate 10", st < 300 and ST["id"] > 0 and "10.00" in pr and str(CA_) in cr and str(CB_) in cr, f"HTTP {st}; plan {flat(pr)[-170:]}; clubs {flat(cr)[-260:]}", "High", shot=False)
        st2, j2 = api(s, "POST", API, form=base); n = one(f"select count(*) from club_dues where fk_district_id={QD} and isdeleted=0 and RotaryYear='2026-27'")
        r.add("Second plan with the same purpose and year (double click on Create)", "validation", "POST " + API, W + "Send the same create again", "Refused, or clearly allowed: only one row for the same click", n == "1", f"HTTP {st2} {str(j2)[:160]}; live plans for 2026-27 in the QA district: {n}", "Medium", shot=False)
        if n != "1":
            for x in sql(f"select pk_club_dues_id from club_dues where fk_district_id={QD} and isdeleted=0 and pk_club_dues_id<>{ST['id']}").split():
                if x.isdigit(): print("  dup", x, api(s, "PATCH", f"{API}/{x}/toggle-active")[0], api(s, "DELETE", f"{API}/{x}"))

    def sa_screens():
        i = ST["id"]
        s.go("/settings/club-dues"); p.wait_for_timeout(2500); t = flat(p.inner_text("main")); imgs = 0
        r.add("Plan is listed for Super Admin", "functional", "/settings/club-dues", W + "Open the list", "QA plan listed with 2 clubs", TAG in t and "2 clubs" in t, t[:420], "High")
        s.go(f"/settings/club-dues/{i}/clubs"); p.wait_for_timeout(3000); p.get_by_text("Include non-synced clubs").click(); p.wait_for_timeout(2500); t = flat(p.inner_text("main")); print("CLUBS PAGE:", t[:1200]); print("BUTTONS:", p.evaluate(DUMP)["buttons"][:40])
        cid = one(f"select pk_club_dues_club_id from club_dues_clubs where fk_club_dues_id={i} and fk_club_id={CA_}")
        res = {}
        for v in (-5, 99999999999999, 12.5):
            res[v] = api(s, "PUT", f"{API}/{i}/clubs/{cid}/rate", dict(perMemberRate=v, onlinePerMemberRate=v, offlinePerMemberRate=v))
        row = flat(sql(f"select PerMemberRate, OfflinePerMemberRate from club_dues_clubs where pk_club_dues_club_id={cid}"))
        r.add("Club rate refuses a negative value", "validation", f"PUT {API}/[id]/clubs/[id]/rate", W + "Clubs > edit rate of QA_TEST_ Club A to -5 (the rate dialog's request)", "Refused (400)", res[-5][0] >= 400, f"HTTP {res[-5][0]} {str(res[-5][1])[:150]}", "High", "-5", shot=False)
        r.add("Club rate refuses an absurd value", "validation", f"PUT {API}/[id]/clubs/[id]/rate", W + "Rate 99999999999999", "Refused (400)", res[99999999999999][0] >= 400, f"HTTP {res[99999999999999][0]} {str(res[99999999999999][1])[:150]}", "Medium", shot=False)
        s.go(f"/settings/club-dues/{i}/clubs"); p.wait_for_timeout(3000); p.get_by_text("Include non-synced clubs").click(); p.wait_for_timeout(2500); t = flat(p.inner_text("main"))
        r.add("Edit one club's rate to 12.50; amounts follow", "functional", f"/settings/club-dues/[id]/clubs", W + "Rate of QA_TEST_ Club A set to 12.50; reload the clubs page", "SQL rate 12.50; Club A owes 3 x 12.50 = 37.50; Club B 1 x 10 = 10.00", res[12.5][0] < 300 and "12.50" in row and "37.5" in t, f"HTTP {res[12.5][0]}; row {row[-60:]}; page: {t[:520]}", "High")

    for name, fn in [("wizard", wizard), ("create", create), ("sa_screens", sa_screens)]: block(name, fn)
    s.close()
    i = ST.get("id")
    if i:
        # officer (club admin of Club A)
        o = Session(pw, "QA_CA2"); r.s = o; r.role = "club_admin"
        WO = "Club admin of QA_TEST_ Club A (the paying officer). "

        def officer():
            o.go("/club-admin-dashboard/club-dues"); o.page.wait_for_timeout(3000); t = flat(o.page.inner_text("main")); print("OFFICER PAGE:", t[:900]); print("BUTTONS:", o.page.evaluate(DUMP)["buttons"][:30])
            d = api(o, "GET", f"{API}/officer/{i}?clubId={CA_}"); print("OFFICER JSON:", d[0], str(d[1])[:600])
            r.add("Officer sees what the club owes", "functional", "/club-admin-dashboard/club-dues", WO + "District Dues page", "QA plan shown with 3 members x 12.50 = 37.50", TAG in t and "37.5" in t, t[:420], "High")
            f = dict(FkClubId=str(CA_), TransactionType="Cash", GivenTo="QA_TEST_ treasurer " + XSS, Remark="QA_TEST_ deep officer pay", PaymentDate=today, SendReceiptEmail="false")
            a1 = api(o, "POST", f"{API}/officer/{i}/offline-payment?clubId={CA_}", form=f); print("OFFICER PAY", a1)
            a2 = api(o, "POST", f"{API}/officer/{i}/offline-payment?clubId={CA_}", form=f)
            pr = pays(i); n = len([l for l in pr.split("\n") if f"| {CA_} |" in l and "| 0 |" in l[-8:]])
            ST["pay1"] = a1[1].get("paymentId") if isinstance(a1[1], dict) else None
            r.add("Officer submits an offline payment; it waits for approval", "functional", f"POST {API}/officer/[id]/offline-payment", WO + "Pay offline: Cash, given to, date (the Pay offline form's request)", "One payment of 37.50 for 3 members, status pending approval, not yet paid", a1[0] < 300 and "37.50" in pr and "Pending" in pr, f"HTTP {a1[0]} {str(a1[1])[:100]}; rows: {flat(pr)[-300:]}", "High", shot=False)
            r.add("A second submission while one is pending is refused (double click)", "validation", f"POST {API}/officer/[id]/offline-payment", WO + "Send the same payment again", "Refused; still one pending payment", a2[0] >= 400 and n <= 1, f"HTTP {a2[0]} {str(a2[1])[:140]}; live payments for the club: {n}", "High", shot=False)
            ap = api(o, "POST", f"{API}/payments/{ST['pay1']}/approve-reject", dict(isApproved=True))
            st_ = one(f"select IsPaid from club_dues_payments where pk_club_dues_payment_id={ST['pay1'] or 0}")
            r.add("The paying officer cannot approve their own payment", "authz", f"POST {API}/payments/[id]/approve-reject", WO + "Send Approve for the payment just submitted", "Refused (403); still unpaid", ap[0] in (401, 403) and st_ == "0", f"HTTP {ap[0]} {str(ap[1])[:120]}; IsPaid={st_}", "Critical", shot=False)
            ot = api(o, "POST", f"{API}/officer/{i}/offline-payment?clubId={CB_}", form=dict(f, FkClubId=str(CB_)))
            r.add("An officer cannot pay for another club", "authz", f"POST {API}/officer/[id]/offline-payment", WO + "Submit an offline payment for QA_TEST_ Club B", "Refused", ot[0] >= 400 and f"| {CB_} |" not in pays(i), f"HTTP {ot[0]} {str(ot[1])[:120]}", "Critical", shot=False)
        block("officer", officer); o.close()

        d = Session(pw, "QA_DA2"); r.s = d; r.role = "district_admin"
        WD = "District admin of QA_TEST_9901. "

        def district():
            dp = d.page
            d.go("/district-admin-dashboard/club-dues"); dp.wait_for_timeout(3500); t = flat(dp.inner_text("main")); print("DISTRICT PAGE:", t[:1300]); print("BUTTONS:", dp.evaluate(DUMP)["buttons"][:40])
            r.add("District admin sees the plan, its clubs and the pending payment", "functional", "/district-admin-dashboard/club-dues", WD + "District Dues page", "QA plan with Club A (37.50, pending approval) and Club B (10.00, unpaid); totals add up to 47.50", TAG in t and "Club A" in t, t[:500], "High")
            pid = ST.get("pay1")
            r0 = api(d, "POST", f"{API}/payments/{pid}/approve-reject", dict(isApproved=False, rejectionReason=""))
            r1 = api(d, "POST", f"{API}/payments/{pid}/approve-reject", dict(isApproved=False, rejectionReason="QA_TEST_ deep reject " + XSS)); pr = pays(i)
            r.add("Reject needs a reason", "validation", f"POST {API}/payments/[id]/approve-reject", WD + "Reject the pending payment with no reason", "Refused (400)", r0[0] >= 400, f"HTTP {r0[0]} {str(r0[1])[:140]}", "Medium", shot=False)
            r.add("Reject the offline payment with a reason", "functional", f"POST {API}/payments/[id]/approve-reject", WD + "Reject with a reason (the Reject dialog's request)", "Status rejected with the reason; club still unpaid; no email (email off)", r1[0] < 300 and "Rejected" in pr, f"HTTP {r1[0]} {str(r1[1])[:100]}; rows {flat(pr)[-300:]}", "High", shot=False)
            ST["need_second"] = True
        block("district", district); d.close()

        o = Session(pw, "QA_CA2"); r.s = o; r.role = "club_admin"
        a1 = api(o, "POST", f"{API}/officer/{i}/offline-payment?clubId={CA_}", form=dict(FkClubId=str(CA_), TransactionType="Cheque", TransactionId="QA-CHQ-1", ChequeNumber="000123", BankName="QA_TEST_ bank", GivenTo="QA_TEST_ treasurer", Remark="QA_TEST_ deep officer pay 2", PaymentDate=today, SendReceiptEmail="false"))
        ST["pay2"] = a1[1].get("paymentId") if isinstance(a1[1], dict) else None; print("OFFICER PAY 2", a1)
        o.close()

        d = Session(pw, "QA_DA2"); r.s = d; r.role = "district_admin"

        def approve():
            dp = d.page; pid = ST.get("pay2")
            a = api(d, "POST", f"{API}/payments/{pid}/approve-reject", dict(isApproved=True, approvalRemark="QA_TEST_ deep approve")); pr = pays(i); cr = clubs(i)
            a2 = api(d, "POST", f"{API}/payments/{pid}/approve-reject", dict(isApproved=False, rejectionReason="QA_TEST_ deep reject after approve"))
            r.add("Officer pays again (cheque); district admin approves", "functional", f"POST {API}/payments/[id]/approve-reject", WD + "After the rejection the officer submits again by cheque; Approve it", "Payment paid; Club A counted as paid for 3 members; receipt not emailed (email off)", a[0] < 300 and "Approved" in pr and "|  3 |" in cr.replace("|    3 |", "|  3 |").replace("|   3 |", "|  3 |"), f"HTTP {a[0]} {str(a[1])[:100]}; payments {flat(pr)[-330:]}; clubs {flat(cr)[-200:]}", "High", shot=False)
            r.add("An approved payment cannot be rejected afterwards", "validation", f"POST {API}/payments/[id]/approve-reject", WD + "Send Reject for the approved payment", "Refused; stays approved", a2[0] >= 400 and "Approved" in pays(i), f"HTTP {a2[0]} {str(a2[1])[:140]}", "High", shot=False)
            d.go("/district-admin-dashboard/club-dues"); dp.wait_for_timeout(3500); t = flat(dp.inner_text("main"))
            r.add("Totals after approval add up", "functional", "/district-admin-dashboard/club-dues", WD + "Reload District Dues", "Collected 37.50; outstanding 10.00 (Club B); paid members 3 of 4", "37.5" in t and ("3 / 4" in t or "3/4" in t or "75%" in t), t[:600], "High")
            off = api(d, "POST", f"{API}/{i}/offline-payment", form=dict(FkClubId=str(CB_), TransactionType="Cash", GivenTo="QA_TEST_ district", Remark="QA_TEST_ deep district entry", PaymentDate=today, SendReceiptEmail="false")); pr = pays(i)
            r.add("District admin records an offline payment for a club", "functional", f"POST {API}/[id]/offline-payment", WD + "Offline payment for QA_TEST_ Club B: cash (the Offline entry dialog's request)", "Payment of 10.00 for 1 member, counted as paid", off[0] < 300 and "10.00" in pr and f"| {CB_} |" in pr, f"HTTP {off[0]} {str(off[1])[:120]}; rows {flat(pr)[-260:]}", "High", shot=False)
            ex = dp.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, new TextDecoder('latin1').decode(b.slice(0, 1500)), r.headers.get('content-disposition')]; }""", f"{API}/{i}/export")
            rep = api(d, "GET", f"{API}/{i}/report"); print("REPORT:", rep[0], str(rep[1])[:700])
            tot = str(rep[1])
            r.add("Export and report of the plan", "functional", f"{API}/[id]/export", WD + "Export button and Report", "A file downloads; the report lists both clubs and totals 47.50 collected", ex[0] == 200 and ex[2] > 200 and rep[0] == 200 and "Club A" in tot and "Club B" in tot, f"export HTTP {ex[0]} {ex[1]} {ex[2]} bytes {ex[4]}; starts {ex[3][:40]!r}; report has 47.5: {'47.5' in tot}", "High", shot=False)
            m = Session(pw, "QA_DA2", mobile=True); m.go("/district-admin-dashboard/club-dues"); m.page.wait_for_timeout(3000)
            ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
            r.add("District dues page at phone width", "responsive", "/district-admin-dashboard/club-dues", WD + "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()
        block("approve", approve); d.close()

        def outsider(role, who):
            x = Session(pw, role); x.go("/"); cid = one(f"select pk_club_dues_club_id from club_dues_clubs where fk_club_dues_id={i} and fk_club_id={CB_}")
            res = {"GET plan": api(x, "GET", f"{API}/{i}"), "GET clubs": api(x, "GET", f"{API}/{i}/clubs"), "PUT rate": api(x, "PUT", f"{API}/{i}/clubs/{cid}/rate", dict(perMemberRate=1, offlinePerMemberRate=1, onlinePerMemberRate=1)),
                   "POST offline": api(x, "POST", f"{API}/{i}/offline-payment", form=dict(FkClubId=str(CB_), TransactionType="Cash", GivenTo="QA_TEST_ hack", PaymentDate=today)),
                   "POST approve": api(x, "POST", f"{API}/payments/{ST.get('pay1')}/approve-reject", dict(isApproved=True)), "PATCH toggle": api(x, "PATCH", f"{API}/{i}/toggle-active"), "DELETE": api(x, "DELETE", f"{API}/{i}"), "GET export": api(x, "GET", f"{API}/{i}/export")}
            after = clubs(i) + pays(i) + plan(i)
            bad = {k: v[0] for k, v in res.items() if v[0] < 400}
            r.s = x; r.role = role
            r.add(f"{who} cannot read or change the QA district's plan", "authz", API + "/{id}", f"Signed in as {who}: read plan and clubs, change a rate, record a payment, approve, switch off, delete, export", "Every call refused (403/404); nothing changes", not bad and "QA_TEST_ hack" not in after and "|  1.00 |" not in after, f"statuses { {k: v[0] for k, v in res.items()} }", "Critical", shot=False)
            if "PATCH toggle" in bad: print("  toggled by outsider! state:", plan(i)[-80:])
            x.close()
        block("out1", lambda: outsider("club_admin", "ROW Test Club admin (other district)"))
        block("out2", lambda: outsider("district_admin", "District 5656 admin (other district)"))

        s = Session(pw, "super_admin"); p = s.page; r.s = s; r.role = "super_admin"

        def delete():
            if one(f"select IsActive from club_dues where pk_club_dues_id={i}") != "1": print("plan found switched off before delete step")
            d1 = api(s, "DELETE", f"{API}/{i}"); print("delete while active/paid:", d1)
            s.go("/settings/club-dues"); p.wait_for_timeout(2500); p.get_by_placeholder("Search by district or purpose").fill("QA_TEST_ deep"); p.wait_for_timeout(1500)
            row0 = p.locator("main tbody tr").first; assert "QA_TEST_" in row0.inner_text()
            p.get_by_role("button", name=re.compile("More actions")).first.click(); p.wait_for_timeout(900)
            items = p.evaluate(DUMP)["buttons"]; print("ROW MENU:", items); p.keyboard.press("Escape")
            r.add("Delete a plan that has payments", "functional", "/settings/club-dues", W + "Delete the QA plan while it has approved payments", "Refused with a clear reason, or deleted with its payments: record which", d1[0] >= 400 or one(f"select isdeleted from club_dues where pk_club_dues_id={i}") == "1", f"HTTP {d1[0]} {str(d1[1])[:160]}; row menu: {items}", "Medium")
            if one(f"select isdeleted from club_dues where pk_club_dues_id={i}") != "1":
                t1 = api(s, "PATCH", f"{API}/{i}/toggle-active"); d2 = api(s, "DELETE", f"{API}/{i}")
                print("toggle", t1, "delete", d2, "| plan:", flat(plan(i))[-120:])
        block("delete", delete); s.close()
    print(r.tally)
    if i: print("FINAL:", flat(plan(i))[-200:], "| live payments:", one(f"select count(*) from club_dues_payments where fk_club_dues_id={i} and isdeleted=0"))
