"""ROW Test Club, QA member 2219 only: meal charge onto an invoice (single diner), invoice and statement PDF figures,
aged balances, QuickBooks export content, voucher PDF content, plain-member checks (QA_MEM1 = member 2219), per-project grant screen.
usage: python n2.py"""
import json
from common import *

QM, MEET = 2219, 741
I = f"/api/clubs/{CLUB}/invoices"
AC = f"/api/clubs/{CLUB}/accounts"
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
W = "ROW Test Club admin > Invoices. "
today = time.strftime("%Y-%m-%d", time.gmtime()); due = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 14 * 86400))
ST = {}


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


def pdf(page, url):
    x = page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), Array.from(b)]; }""", url)
    txt = ""
    if x[0] == 200 and bytes(x[2][:4]) == b"%PDF":
        import fitz
        txt = " ".join(" ".join(pg.get_text() for pg in fitz.open(stream=bytes(x[2]), filetype="pdf")).split())
    return x[0], x[1], len(x[2]), txt


def text(page, url):
    return page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); return [r.status, await r.text()]; }""", url)


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-{g}-{n:02d}" for g, a, b in (("MEA", 1, 30), ("MEM", 1, 20), ("GRL", 1, 5)) for n in range(a, b)])
    s = Session(pw, "club_admin"); p = s.page; s.go(f"/clubs/{CLUB}/invoices"); p.wait_for_timeout(2000)
    r = Rec(s, "MEA", "invoices", "club_admin")
    M = f"{I}/meals/meetings/{MEET}"
    charges = lambda: api(s, "GET", f"{I}/meals/charges?memberId={QM}")[1]

    def meals():
        g = api(s, "GET", M)[1]; print("MEETING:", str(g)[:500]); price0 = (g.get("meeting") or {}).get("meetingPrice"); ST["price0"] = price0
        bad = {"a price of -5": api(s, "PUT", M, dict(price=-5, diners=[dict(memberId=QM, ate=True, guests=[])])), "a price of 1e15": api(s, "PUT", M, dict(price=1e15, diners=[dict(memberId=QM, ate=True, guests=[])])), "a diner from another club (member 2217)": api(s, "PUT", M, dict(price=12.5, diners=[dict(memberId=2217, ate=True, guests=[])]))}
        c0 = api(s, "GET", f"{I}/meals/charges")[1]
        r.add("Meal sheet refuses a negative or absurd price and a diner from another club", "validation", "PUT " + M, W + "Meals > meeting of 19 Nov: " + "; ".join(bad), "Each refused; no charge saved", all(v[0] >= 400 for v in bad.values()) and c0 == [], f"{ {k: (v[0], str(v[1])[:70]) for k, v in bad.items()} }; charges saved: {len(c0)} {str(c0)[:160]}", "High", shot=False)
        if c0: print("   clearing probe charges", api(s, "PUT", M, dict(price=None, diners=[]))[0])
        ok = api(s, "PUT", M, dict(price=12.5, diners=[dict(memberId=QM, ate=True, guests=["QA_TEST_ guest " + XSS])])); c1 = charges(); allc = api(s, "GET", f"{I}/meals/charges")[1]; print("CHARGES:", str(c1)[:600])
        tot = sum(float(x.get("amount") or 0) for x in c1)
        r.add("Meal sheet: the QA member and one guest at 12.50 each", "functional", "PUT " + M, W + "Meals > meeting of 19 Nov: price 12.50, tick QA_TEST_ Member One, add one guest; save", "Two charges of 12.50 for the QA member only (member + guest) = 25.00", ok[0] < 300 and len(c1) == 2 and abs(tot - 25) < 0.01 and len(allc) == 2, f"HTTP {ok[0]} {str(ok[1])[:60]}; the member's charges {[(x.get('guestName') or 'self', x.get('amount')) for x in c1]} sum {tot}; charges in the club {len(allc)}", "High", shot=False)
        s.go(f"/clubs/{CLUB}/invoices"); p.wait_for_timeout(2500); tab = p.locator("button:visible, [role=tab]:visible").filter(has_text=re.compile("^Meals")).first
        if tab.count(): tab.click(); p.wait_for_timeout(2500)
        t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Meals tab shows the meeting with its diners", "functional", f"/clubs/{CLUB}/invoices", W + "Open the Meals tab", "The 19 Nov meeting with 2 diners, nothing billed yet; guest name printed as text", "meeting attendance_1" in t and imgs == 0, f"injected img {imgs}; {t[t.find('meeting attendance_1') - 80:][:300]}", "High")
        n0 = one(f"select count(*) from dues_invoices where fk_club_id={CLUB}") if "dues_invoices" in sql("show tables like 'dues_invoices'") else "?"
        body = dict(month="2026-11", mode="monthly", issueDate=today, dueDate=due)
        badb = {"month '2026-13'": api(s, "POST", f"{I}/meals/bill", dict(body, month="2026-13")), "mode 'banana'": api(s, "POST", f"{I}/meals/bill", dict(body, mode="banana")), "due date before issue date": api(s, "POST", f"{I}/meals/bill", dict(body, dueDate="2026-01-01"))}
        r.add("Meal billing refuses a wrong month, a wrong mode and a due date before the issue date", "validation", "POST " + I + "/meals/bill", W + "Meals > Bill: " + "; ".join(badb), "Each refused; no invoice made", all(v[0] >= 400 for v in badb.values()), f"{ {k: (v[0], str(v[1])[:70]) for k, v in badb.items()} }", "Medium", shot=False)
        b1 = api(s, "POST", f"{I}/meals/bill", body); b2 = api(s, "POST", f"{I}/meals/bill", body); print("BILL:", b1, b2)
        lst = api(s, "GET", I)[1]; invs = lst if isinstance(lst, list) else lst.get("invoices") or lst.get("items") or []
        mine = [x for x in invs if x.get("status") not in ("void", "paid") and x.get("memberId") == QM]; print("OPEN INVOICES:", str(mine)[:500])
        inv = mine[0] if mine else {}; ST["inv"] = inv.get("id"); ST["no"] = inv.get("invoiceNo")
        det = api(s, "GET", f"{I}/{ST['inv']}")[1] if ST["inv"] else {}; lines = det.get("lines") or []
        r.add("Bill the month: one invoice for the QA member with the two meals (sent twice)", "functional", "POST " + I + "/meals/bill", W + "Meals > Bill November 2026, one invoice per member; send again", "One invoice of 25.00 with 2 lines for QA_TEST_ Member One; the second run bills nothing", b1[0] < 300 and len(mine) == 1 and abs(float(inv.get("amount") or 0) - 25) < 0.01 and len(lines) == 2 and (b2[0] >= 400 or "0" in str(b2[1])), f"first HTTP {b1[0]} {str(b1[1])[:120]}; second HTTP {b2[0]} {str(b2[1])[:120]}; invoice {inv.get('invoiceNo')} amount {inv.get('amount')} lines {[(l.get('description'), l.get('amount')) for l in lines]}", "High", shot=False)

    def papers():
        i, no = ST["inv"], ST["no"]
        a = pdf(p, f"{I}/{i}/pdf"); print("INVOICE PDF:", a[3][:500])
        r.add("Printable invoice PDF shows the right figures", "functional", "GET " + I + "/{id}/pdf", W + f"Open the PDF of {no}", "Invoice number, club, member name, both meal lines of 12.50, total 25.00, due date", a[0] == 200 and no in a[3] and "QA_TEST_ Member One" in a[3] and a[3].count("12.50") >= 2 and "25.00" in a[3], f"HTTP {a[0]} {a[2]} bytes; text: {a[3][:420]}", "High", shot=False)
        st = api(s, "GET", f"{I}/members/{QM}/statement")[1]; b = pdf(p, f"{I}/members/{QM}/statement/pdf"); print("STATEMENT:", str(st)[:400]); print("STATEMENT PDF:", b[3][:500])
        bal = next((v for k, v in st.items() if k.lower() in ("balance", "closingbalance", "balancedue")), None) if isinstance(st, dict) else None
        r.add("Printable member statement PDF shows the right balance", "functional", "GET " + I + "/members/{id}/statement/pdf", W + "Balances > QA_TEST_ Member One > Statement PDF", "Lists the member's invoices and payments; closing balance 25.00 (the only open invoice)", b[0] == 200 and "QA_TEST_ Member One" in b[3] and no in b[3] and "25.00" in b[3] and (bal is None or abs(float(bal) - 25) < 0.01), f"HTTP {b[0]} {b[2]} bytes; statement balance from the API {bal}; text: {b[3][:420]}", "High", shot=False)
        bl = api(s, "GET", f"{I}/balances")[1]; rows = bl if isinstance(bl, list) else bl.get("members") or bl.get("items") or []; me = next((x for x in rows if x.get("memberId") == QM), {}); print("BALANCES:", str(bl)[:400])
        r.add("Member balances: the QA member owes 25.00; the list adds up", "functional", "GET " + I + "/balances", W + "Balances tab", "QA_TEST_ Member One 25.00; total outstanding = sum of the rows", abs(float(me.get("balance") or 0) - 25) < 0.01, f"QA member row {me}; rows {len(rows)}; sum of balances {sum(float(x.get('balance') or 0) for x in rows)}", "High", shot=False)
        ag = api(s, "GET", f"{AC}/reports/aged"); print("AGED:", str(ag[1])[:700])
        r.add("Aged balances report includes the open invoice in the current column", "functional", "GET " + AC + "/reports/aged", "ROW Test Club admin > Accounts > Reports > Aged balances", "QA_TEST_ Member One 25.00, not yet due (current); total 25.00", ag[0] == 200 and "QA_TEST_ Member One" in str(ag[1]) and "25" in str(ag[1]), f"HTTP {ag[0]} {str(ag[1])[:420]}", "High", shot=False)
        q1 = text(p, f"{I}/export/quickbooks?format=csv-invoices&from=2026-07-01&to=2026-12-31"); q2 = text(p, f"{I}/export/quickbooks?format=csv-payments&from=2026-07-01&to=2026-12-31"); q3 = text(p, f"{I}/export/quickbooks?format=iif&from=2026-07-01&to=2026-12-31")
        print("QB INVOICES:", q1[1][:500]); print("QB PAYMENTS:", q2[1][:400]); print("QB IIF:", q3[1][:400])
        import csv, io
        pr = list(csv.DictReader(io.StringIO(q2[1]))); amtcol = next((c for c in (pr[0].keys() if pr else []) if "amount" in c.lower()), None); psum = sum(float(x[amtcol]) for x in pr) if amtcol else None
        led = one(f"select coalesce(sum(amount),0) from dues_invoice_payments p join dues_invoices i on i.pk_invoice_id=p.fk_invoice_id where i.fk_club_id={CLUB}") if "dues_invoice_payments" in sql("show tables like 'dues_invoice_payments'") else "?"
        r.add("QuickBooks export files match the invoices and receipts", "functional", "GET " + I + "/export/quickbooks", W + "Export > QuickBooks: invoices CSV, payments CSV, IIF for Jul to Dec 2026", f"Invoices file has {no} with 25.00 and no voided invoice as an open amount; payments file sums to the receipts recorded (30.25); IIF has the same invoice", q1[0] == 200 and no in q1[1] and "25" in q1[1] and q2[0] == 200 and psum is not None and abs(psum - 30.25) < 0.01 and q3[0] == 200 and no in q3[1], f"invoices CSV {len(q1[1].splitlines()) - 1} rows, has {no}: {no in q1[1]}; payments CSV {len(pr)} rows sum {psum} (SQL receipts {led}); IIF {len(q3[1].splitlines())} lines, has {no}: {no in q3[1]}; header {q1[1].splitlines()[0][:120] if q1[1] else ''}", "High", shot=False)
        eid = one(f"select max(pk_entry_id) from club_journal_entries where fk_club_id={CLUB}") if "club_journal_entries" in sql("show tables like 'club_journal_entries'") else ""
        if not eid:
            j = api(s, "GET", f"{AC}/journal")[1]; js = j if isinstance(j, list) else j.get("entries") or j.get("items") or []; eid = js[0].get("id") if js else 0
        v = pdf(p, f"{AC}/journal/{eid}/voucher"); print("VOUCHER:", v[3][:400])
        r.add("Payment voucher PDF carries the entry's figures", "functional", "GET " + AC + "/journal/{id}/voucher", f"ROW Test Club admin > Accounts > Journal > voucher of entry {eid}", "Club name, voucher number, date, accounts with debit = credit", v[0] == 200 and "ROW Test Club" in v[3] and len(v[3]) > 80, f"HTTP {v[0]} {v[2]} bytes; text: {v[3][:330]}", "Medium", shot=False)

    def member():
        try:
            m = Session(pw, "QA_MEM1")
        except Exception as e1:
            print("QA_MEM1 login failed once:", str(e1)[:200]); time.sleep(60)
            try:
                m = Session(pw, "QA_MEM1")
            except Exception as e2:
                R.add(case_id="DEEP-MNY-MEM-01", module="invoices", feature="Plain member: own dues, invoices, statement and balance; no access to others or the ledger", route="/login", role="member", category="authz", steps="Sign in to the admin site as QA_MEM1 (two attempts, 60 s apart)", test_data="", expected="Member signs in and sees only own money records", actual="Login did not complete: " + " ".join(str(e2).split())[:400], status="BLOCKED", severity="", api_calls="", screenshot="", notes="First attempt: " + " ".join(str(e1).split())[:200])
                print("BLOCKED MEM-01"); return
        rm = Rec(m, "MEM", "invoices", "member"); print("MEMBER URL:", m.page.url)
        my = api(m, "GET", "/api/my/invoices"); j = my[1] if isinstance(my[1], dict) else {}; print("MY INVOICES:", str(my[1])[:500])
        rm.add("Member sees own invoices and balance", "functional", "GET /api/my/invoices", "Signed in as QA_TEST_ Member One: My invoices", "Own invoices only; balance 25.00 = the open meal invoice", my[0] == 200 and abs(float(j.get("balance") or 0) - 25) < 0.01 and any(x.get("invoiceNo") == ST["no"] for x in j.get("invoices") or []), f"HTTP {my[0]}; balance {j.get('balance')}; invoices {[(x.get('invoiceNo'), x.get('status'), x.get('balance')) for x in j.get('invoices') or []]}", "High", shot=False)
        a = pdf(m.page, f"/api/my/invoices/{ST['inv']}/pdf"); b = pdf(m.page, "/api/my/invoices/statement/pdf")
        rm.add("Member opens own invoice PDF and own statement PDF", "functional", "GET /api/my/invoices/{id}/pdf", "My invoices > PDF; My statement", "Both open with the member's name and 25.00", a[0] == 200 and "25.00" in a[3] and b[0] == 200 and "QA_TEST_ Member One" in b[3], f"invoice HTTP {a[0]} {a[2]} bytes; statement HTTP {b[0]} {b[2]} bytes; statement text {b[3][:160]}", "High", shot=False)
        res = {"another invoice id (999999)": api(m, "GET", "/api/my/invoices/999999/pdf"), "club invoice list": api(m, "GET", I), "this invoice through the club route": api(m, "GET", f"{I}/{ST['inv']}"), "another member's statement": api(m, "GET", f"{I}/members/2062/statement"), "club balances": api(m, "GET", f"{I}/balances"),
               "club ledger journal": api(m, "GET", f"{AC}/journal"), "ledger reports": api(m, "GET", f"{AC}/reports/aged"), "record a receipt on own invoice": api(m, "POST", f"{I}/{ST['inv']}/payments", dict(amount=25, method="cash", paidOn=today)), "void own invoice": api(m, "POST", f"{I}/{ST['inv']}/void", dict(reason="QA_TEST_ hack")),
               "QuickBooks export": api(m, "GET", f"{I}/export/quickbooks?format=csv-invoices"), "meal sheet": api(m, "PUT", f"{I}/meals/meetings/{MEET}", dict(price=0, diners=[])), "membership dues list": api(m, "GET", "/api/membership-dues"), "TRF list": api(m, "GET", f"/api/clubs/{CLUB}/trf?yearId=47"), "donation campaigns": api(m, "GET", f"/api/clubs/{CLUB}/donation-campaigns")}
        bad = {k: v[0] for k, v in res.items() if v[0] not in (401, 403, 404)}; stt = one(f"select status from dues_invoices where pk_invoice_id={ST['inv']}")
        rm.add("Member cannot open another member's papers, the club's invoices, the ledger, or change own invoice", "authz", I, "Signed in as QA_TEST_ Member One: " + "; ".join(res), "Every call refused (403/404)", not bad and stt not in ("void", "paid"), f"NOT refused: { {k: (v, str(res[k][1])[:80]) for k, v in bad.items()} }; all statuses { {k: v[0] for k, v in res.items()} }; invoice status still {stt}", "Critical", shot=False)
        for path, name in ((f"/clubs/{CLUB}/invoices", "the club's invoices page"), ("/club-admin-dashboard/accounts", "the club ledger page"), ("/settings/wallet", "the Super Admin wallet page")):
            m.go(path); m.page.wait_for_timeout(3000); t = flat(m.page.inner_text("body"))
            rm.add(f"Member cannot open {name}", "authz", path, f"Signed in as QA_TEST_ Member One: open {path}", "Access denied or sent away; no figures shown", "INV-0000" not in t and "Outstanding" not in t and "Email credits in total" not in t and "Journal" not in t, f"lands on {m.page.url.replace(BASE, '')}; {t[-220:]}", "Critical")
        m.go("/my-dues"); m.page.wait_for_timeout(3500); t = flat(m.page.inner_text("body")); print("MY DUES PAGE:", m.page.url, t[:500])
        rm.add("Member's own dues page", "functional", "/my-dues", "Signed in as QA_TEST_ Member One: open My dues", "Own dues and invoices with the balance; no other member's rows", "Vansh" not in t and "Poonam" not in t and len(t) > 60, f"lands on {m.page.url.replace(BASE, '')}; {t[:300]}", "High")
        m.page.set_viewport_size({"width": 390, "height": 800}); m.page.wait_for_timeout(1200); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        rm.add("Member's dues page at phone width", "responsive", "/my-dues", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium"); m.close(); print(rm.tally)

    def tidy():
        i = ST.get("inv")
        if i:
            v = api(s, "POST", f"{I}/{i}/void", dict(reason="QA_TEST_ deep meal test done")); st = one(f"select status from dues_invoices where pk_invoice_id={i}")
            c = api(s, "GET", f"{I}/meals/charges?memberId={QM}")[1]; print("after void: charges", str(c)[:300])
            cl = api(s, "PUT", M, dict(price=ST.get("price0"), diners=[])); c2 = api(s, "GET", f"{I}/meals/charges")[1]; g = api(s, "GET", M)[1]
            r.add("Void the meal invoice and clear the meal sheet", "functional", "POST " + I + "/{id}/void", W + "Void the QA meal invoice with a reason; untick the diner on the meeting", "Invoice void; the meal charges are released and removed; the meeting shows no diners and its old price", v[0] < 300 and st == "void" and c2 == [], f"void HTTP {v[0]} (status {st}); after void the member's charges {[(x.get('amount'), x.get('invoiceId') or x.get('billed')) for x in c]}; clear HTTP {cl[0]} {str(cl[1])[:80]}; charges left in the club {len(c2)}; meeting price now {(g.get('meeting') or {}).get('meetingPrice')}", "Medium", shot=False)
        bl = api(s, "GET", f"{I}/balances")[1]; rows = bl if isinstance(bl, list) else bl.get("members") or bl.get("items") or []; print("QA balance at end:", next((x for x in rows if x.get("memberId") == QM), None))

    def light():
        found = None
        for y in (47, 46, 45, 44):
            g = api(s, "GET", f"/api/clubs/{CLUB}/grants/light?yearId={y}"); print("LIGHT", y, g[0], str(g[1])[:200])
            qa = [x for x in (g[1] if isinstance(g[1], list) else []) if "QA" in str(x.get("title"))]
            if qa: found = (y, qa[0]); break
        s.go("/club-admin-dashboard/grants"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); k = t.find("Projects this year")
        rg = Rec(s, "GRL", "grants", "club_admin")
        rg.add("Club grants screen (per-project mode) opens with its totals", "functional", "/club-admin-dashboard/grants", "ROW Test Club admin > The Rotary Foundation > Grants", "Projects this year, projects with a grant, grant amount, reports dated; a clear empty state and a link to Service Projects", k >= 0 and "Grant amount" in t, t[k:k + 300], "Medium")
        if not found:
            rg.add("Record a grant amount and report date on a project", "functional", "PUT /api/clubs/{id}/grants/light/{year}/{project}", "Grants > a project row > grant amount and report date", "Saved; totals add up; negative refused", "BLOCKED", "No QA_TEST_ project exists in ROW Test Club for 2023-24 to 2026-27 (the list is empty for 2026-27), so there is no row to put a grant amount on.", notes="Creating a service project belongs to another test group; a real club's project was not touched.", shot=False)
            bad = api(s, "PUT", f"/api/clubs/{CLUB}/grants/light/47/999999999", dict(grantAmount=-5, reportDate=today))
            rg.add("Grant amount on a project that does not exist is refused", "validation", "PUT /api/clubs/{id}/grants/light/{year}/{project}", "The Save request for project 999999999 with amount -5", "Refused", bad[0] >= 400, f"HTTP {bad[0]} {str(bad[1])[:120]}", "Medium", shot=False)
        else:
            y, pr = found; U = f"/api/clubs/{CLUB}/grants/light/{y}/{pr['projectId']}"; old = dict(grantAmount=pr.get("grantAmount"), reportDate=pr.get("reportDate"))
            bad = {k2: api(s, "PUT", U, v) for k2, v in {"-5": dict(grantAmount=-5), "1e15": dict(grantAmount=1e15), "report date year 1800": dict(grantAmount=10, reportDate="1800-01-01")}.items()}
            ok = api(s, "PUT", U, dict(grantAmount=123.45, reportDate=today)); g = api(s, "GET", f"/api/clubs/{CLUB}/grants/light?yearId={y}")[1]; now = next(x for x in g if x["projectId"] == pr["projectId"]); rs = api(s, "PUT", U, old)
            rg.add("Record a grant amount and report date on a QA project; bad values refused", "functional", "PUT " + U, f"Grants > project '{pr.get('title')}': amount 123.45 and a report date; before that -5, 1e15, a report date in 1800", "Saved and read back; bad values refused; put back afterwards", ok[0] < 300 and float(now.get("grantAmount") or 0) == 123.45 and all(v[0] >= 400 for v in bad.values()), f"valid HTTP {ok[0]}; read back {now.get('grantAmount')} / {now.get('reportDate')}; bad { {k2: v[0] for k2, v in bad.items()} }; restored HTTP {rs[0]}", "High", shot=False)
        print(rg.tally)

    for name, fn in [("meals", meals), ("papers", papers), ("member", member), ("tidy", tidy), ("light", light)]: block(name, fn)
    print(r.tally); s.close()
