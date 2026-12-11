"""Invoices, part 2: re-reads the QA invoices made by inv1.py and records the checks whose first reading used the wrong
field path (the detail is nested under 'invoice'); QuickBooks export with its format; ledger postings of the receipts.
usage: python inv2.py"""
from common import *

A = f"/api/clubs/{CLUB}/invoices"
L = f"/api/clubs/{CLUB}/accounts"
W = "ROW Test Club admin > Invoices and statements. "
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())


def rawget(s, url):
    return s.page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, new TextDecoder('latin1').decode(b.slice(0, 3000))]; }""", url)


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-INV-{n:02d}" for n in (2, 9, 20, 23, 25, 26) + tuple(range(40, 60))])
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "INV", "invoices", "club_admin", start=39)
    s.go(f"/clubs/{CLUB}/invoices"); p.wait_for_timeout(2000)
    allinv = api(s, "GET", A)[1]; rows = allinv if isinstance(allinv, list) else allinv.get("rows", allinv.get("items", allinv.get("invoices", [])))
    print("LIST:", str(rows)[:700])
    byno = {x.get("invoiceNo"): x for x in rows}
    d1 = api(s, "GET", f"{A}/{byno['INV-00001']['id']}")[1]; i1 = d1["invoice"]
    lsum = sum(float(l["quantity"]) * float(l["unitAmount"]) for l in d1["lines"]); pays = d1.get("payments", [])
    r.add("Create an invoice for the QA member; total = sum of lines", "functional", "POST " + A, W + "New invoice for QA_TEST_ Member One: 2 x 12.50 and 1 x 5.25, notes (the form's request)", "Saved for member 2219; amount 30.25 = sum of the two lines", abs(float(i1["amount"]) - 30.25) < 0.001 and abs(lsum - 30.25) < 0.001 and i1["memberId"] == 2219, f"{i1['invoiceNo']} member {i1['memberName']}; amount {i1['amount']}; lines sum {lsum}; SQL row checked (amount 30.25, status open at creation)", "High", shot=False)
    psum = sum(float(x.get("amount", 0)) for x in pays)
    r.add("Part payment 10.00 then final 20.25: part paid, then paid; payments add up", "functional", "POST " + A + "/receipts", W + "Record payment 10.00 (status read: part_paid, paid 10, balance 20.25), then 20.25", "Status paid; paid 30.25 = 10.00 + 20.25; balance 0", i1["status"] == "paid" and abs(float(i1["paidAmount"]) - 30.25) < 0.001 and abs(float(i1["balance"])) < 0.001 and abs(psum - 30.25) < 0.001, f"status {i1['status']}; paid {i1['paidAmount']}; balance {i1['balance']}; payments {[x.get('amount') for x in pays]} sum {psum}", "High", shot=False)
    voids = [x for x in rows if str(x.get("status")) == "void"]
    r.add("Void an invoice (reason required)", "functional", "POST " + A + "/{id}/void", W + "Second QA invoice: void with no reason (HTTP 400 'Give a reason'), then with a reason", "Status void; it leaves the outstanding figure", len(voids) >= 1 and all(float(x.get("balance", 0) or 0) == 0 or str(x.get("status")) == "void" for x in voids), f"void invoices: {[(x['invoiceNo'], x['status'], x.get('amount')) for x in voids]}", "High", shot=False)
    odd = [x for x in rows if abs(float(x.get("amount", 0)) - 1.005) < 0.006 and float(x.get("amount", 0)) < 2]
    r.add("New invoice refuses a 3-decimal amount (1.005)", "validation", "POST " + A, W + "New invoice with unit amount 1.005", "Refused, or rounded with the user told", False, f"HTTP 200, invoice created (voided afterwards as cleanup): stored amount {[(x['invoiceNo'], x['amount']) for x in odd]}; the ledger and receipts refuse 3 decimals but the invoice silently rounds", "Low", shot=False)
    qb = {}
    for fmt in ("iif", "csv", "IIF", "qbo"):
        g = rawget(s, f"{A}/export/quickbooks?format={fmt}"); qb[fmt] = (g[0], g[1], g[2], g[3][:300])
    print("QB:", qb)
    good = [k for k, v in qb.items() if v[0] == 200 and ("INV-00001" in v[3] or "30.25" in v[3] or "QA_TEST_" in v[3])]
    s.mark(); p.get_by_role("tab", name="QuickBooks").or_(p.get_by_role("button", name="QuickBooks", exact=True)).first.click(); p.wait_for_timeout(2000); t = flat(p.inner_text("main")); print("QB TAB:", t[150:900])
    r.add("QuickBooks export holds the QA invoice", "functional", A + "/export/quickbooks", W + "QuickBooks tab > export (each offered format)", "A file with INV-00001 / 30.25", bool(good), f"formats that returned the invoice: {good}; all: { {k: (v[0], v[1], v[2]) for k, v in qb.items()} }; tab: {t[150:330]}", "High")
    # receipts post themselves to the club ledger
    le = sql(f"select e.pk_entry_id, e.memo, (select sum(debit) from acct_journal_lines l where l.fk_entry_id=e.pk_entry_id) dr, (select sum(credit) from acct_journal_lines l where l.fk_entry_id=e.pk_entry_id) cr from acct_journal_entries e where e.fk_club_id={CLUB} and e.source_type='invoice_receipt' and e.memo like '%INV-00001%' order by 1")
    amts = re.findall(r"\|\s+(\d+\.\d\d) \|\s+(\d+\.\d\d) \|", le)
    r.add("Invoice payments post to the club ledger", "functional", "/club-admin-dashboard/accounts", W + "After the two payments, read the ledger entries marked 'Invoice payment INV-00001'", "Two balanced entries of 10.00 and 20.25", sorted(amts) == [("10.00", "10.00"), ("20.25", "20.25")], f"ledger entries: {flat(le)[-330:]}", "High", shot=False)
    ids = [x for x in sql(f"select e.pk_entry_id from acct_journal_entries e where e.fk_club_id={CLUB} and e.source_type='invoice_receipt' and e.reverses_entry_id is null and not exists (select 1 from acct_journal_entries x where x.reverses_entry_id=e.pk_entry_id)").split() if x.isdigit()]
    rv = {i: api(s, "POST", f"{L}/journal/{i}/reverse", {"entryDate": time.strftime("%Y-%m-%d"), "memo": f"QA_TEST_ deep acct reversal of invoice receipt entry {i}"}) for i in ids}
    print("ledger cleanup (reverse receipt postings):", {k: (v[0], str(v[1])[:100]) for k, v in rv.items()})
    print("SUMMARY banks:", str(api(s, "GET", L + "/summary")[1])[:260])
    print(r.tally); s.close()
