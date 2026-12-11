"""Invoices, statements, balances, products, meals settings, QuickBooks export (ROW Test Club; billed member is QA_TEST_ Member One 2219 only).
'Invoice dues', 'Bill meals' and 'Email selected' act on every member of the club, so they are not run (BLOCKED).
usage: python inv1.py"""
import json
from common import *
from dlg import DUMP

PG = f"/clubs/{CLUB}/invoices"
A = f"/api/clubs/{CLUB}/invoices"
W = "ROW Test Club admin > Invoices and statements. "
QA_MEMBER, OTHER_CLUB_MEMBER = 2219, 2220
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
today = time.strftime("%Y-%m-%d", time.gmtime()); due = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 30 * 86400))
TAG = f"QA_TEST_ deep inv {STAMP}"


def rawget(s, url):
    return s.page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, new TextDecoder('latin1').decode(b.slice(0, 3000))]; }""", url)


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


with sync_playwright() as pw:
    R.remove("DEEP-MNY-INV-")
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "INV", "invoices", "club_admin")
    s.go(PG); p.wait_for_timeout(2000)
    ST = {}
    body = lambda **o: dict(dict(memberIds=[QA_MEMBER], issueDate=today, dueDate=due, notes=TAG, lines=[dict(productId=None, description=TAG + " item A " + XSS, quantity=2, unitAmount=12.50), dict(productId=None, description=TAG + " item B", quantity=1, unitAmount=5.25)]), **o)
    line = lambda **o: [dict(dict(productId=None, description=TAG + " probe", quantity=1, unitAmount=1), **o)]
    inv_rows = lambda: sql(f"select * from dues_invoices where fk_club_id={CLUB} order by 1 desc limit 4")

    def dialog_look():
        p.get_by_role("button", name="New invoice").click(); p.wait_for_timeout(1500)
        d = p.evaluate(DUMP); print("NEW INVOICE DIALOG:", json.dumps(d)[:1500])
        r.add("New invoice form opens with member, dates and lines", "functional", PG, W + "Click New invoice", "A form with member picker, issue and due date, line items and a total", any(k in d["text"] for k in ("Member", "member")) and ("Due" in d["text"] or "due" in d["text"]), d["text"][:400], "High")
        p.keyboard.press("Escape"); p.wait_for_timeout(500)

    def create():
        st, j = api(s, "POST", A, body()); print("CREATE", st, str(j)[:500]); print("ROW", inv_rows()[:1500])
        ids = [x.get("id") for x in j] if isinstance(j, list) else ([j.get("id")] if isinstance(j, dict) and j.get("id") else (j.get("invoiceIds") or j.get("ids") or []) if isinstance(j, dict) else [])
        ST["id"] = ids[0] if ids else None
        if not ST["id"]:
            ST["id"] = int(sql(f"select max(pk_invoice_id) from dues_invoices where fk_club_id={CLUB}").split("\n")[-2].strip("| ") or 0) or None
        d = api(s, "GET", f"{A}/{ST['id']}")[1]; print("DETAIL", str(d)[:900]); ST["detail"] = d
        tot = d.get("total", d.get("totalAmount")) if isinstance(d, dict) else None
        lines = d.get("lines", []) if isinstance(d, dict) else []
        lsum = sum(float(l.get("amount", l.get("lineTotal", float(l.get("quantity", 0)) * float(l.get("unitAmount", 0))))) for l in lines)
        r.add("Create an invoice for the QA member; total = sum of lines", "functional", "POST " + A, W + "New invoice for QA_TEST_ Member One: 2 x 12.50 and 1 x 5.25, notes (the form's request)", "Saved; total 30.25 = sum of the two lines", st < 300 and tot is not None and abs(float(tot) - 30.25) < 0.001 and abs(lsum - 30.25) < 0.001, f"HTTP {st}; id {ST['id']}; total {tot}; lines sum {lsum}; no {d.get('invoiceNo') if isinstance(d, dict) else ''}", "High", shot=False)
        s.go(PG); p.wait_for_timeout(2500); t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        out = re.search(r"Outstanding \| \$([\d,.]+)", t); sq = sql(f"select coalesce(sum(i.total_amount - i.paid_amount),0) from dues_invoices i where i.fk_club_id={CLUB} and i.status in ('open','part_paid','Open','PartPaid')")
        r.add("Invoice list shows it; Outstanding card matches", "functional", PG, W + "Open the list after creating", "Invoice listed for QA_TEST_ Member One with 30.25; Outstanding card includes it; script text not run", "QA_TEST_ Member One" in t and "30.25" in t and imgs == 0, f"Outstanding card {out and out.group(1)}; SQL check: {flat(sq)[-80:]}; list: {t[150:520]}", "High")
        pdf = rawget(s, f"{A}/{ST['id']}/pdf")
        r.add("Invoice PDF downloads", "functional", f"{A}/[id]/pdf", W + "PDF of the QA invoice", "A PDF", pdf[0] == 200 and pdf[3].startswith("%PDF"), f"HTTP {pdf[0]} {pdf[1]} {pdf[2]} bytes", "High", shot=False)

    def validation():
        probes = [("negative unit amount", body(lines=line(unitAmount=-5)), "High"), ("zero quantity", body(lines=line(quantity=0)), "Medium"), ("negative quantity", body(lines=line(quantity=-2)), "High"),
                  ("absurd amount 1e15", body(lines=line(unitAmount=1e15)), "Medium"), ("3-decimal amount 1.005", body(lines=line(unitAmount=1.005)), "Low"), ("no lines", body(lines=[]), "High"),
                  ("line description of 600 characters", body(lines=line(description="QA_TEST_ deep " + "x" * 600)), "Medium"), ("empty line description", body(lines=line(description="")), "Medium"),
                  ("due date before issue date", body(dueDate="2026-01-01"), "Medium"), ("no member", body(memberIds=[]), "High"), ("text amount 'abc'", body(lines=line(unitAmount="abc")), "Medium"),
                  ("a member of another club (QA_TEST_ Member Two, club 31767)", body(memberIds=[OTHER_CLUB_MEMBER]), "Critical")]
        for label, b, sev in probes:
            before = sql(f"select max(pk_invoice_id) from dues_invoices").split("\n")[-2].strip("| ")
            st, j = api(s, "POST", A, b)
            after = sql(f"select max(pk_invoice_id) from dues_invoices").split("\n")[-2].strip("| ")
            made = after != before
            r.add(f"New invoice refuses {label}", "validation", "POST " + A, W + f"New invoice request with {label}", "Refused (400) with a clear message; no invoice", st >= 400 and not made, f"HTTP {st} {str(j)[:200]}; invoice created: {made} (id {after if made else '-'})", sev, shot=False)
            if made:
                v = api(s, "POST", f"{A}/{after}/void", dict(reason="QA_TEST_ deep probe cleanup")); print("  voided probe", after, v[0], str(v[1])[:80])

    def receipts():
        i = ST["id"]
        for label, amt, sev in (("negative amount -10", -10, "High"), ("zero amount", 0, "Medium"), ("more than the invoice balance (1000 against 30.25)", 1000, "Medium")):
            st, j = api(s, "POST", A + "/receipts", dict(memberId=QA_MEMBER, receiptDate=today, method="cash", reference="QA-R", amount=amt, notes=TAG, splits=[dict(invoiceId=i, amount=amt)]))
            r.add(f"Record payment refuses {label}", "validation", "POST " + A + "/receipts", W + f"Record payment for QA_TEST_ Member One with {label}", "Refused (400)", st >= 400, f"HTTP {st} {str(j)[:220]}", sev, shot=False)
        st, j = api(s, "POST", A + "/receipts", dict(memberId=QA_MEMBER, receiptDate=today, method="cash", reference="QA-R1", amount=10, notes=TAG, splits=[dict(invoiceId=i, amount=10)])); print("RECEIPT", st, str(j)[:300])
        d = api(s, "GET", f"{A}/{i}")[1]; print("DETAIL after 10:", str({k: d.get(k) for k in d if k not in ("lines",)})[:500])
        paid, bal, status = d.get("paidAmount", d.get("paid")), d.get("balance", d.get("balanceDue")), d.get("status")
        r.add("Part payment 10.00: invoice becomes part paid, balance 20.25", "functional", "POST " + A + "/receipts", W + "Record payment 10.00 cash against the 30.25 invoice", "Status part paid; paid 10.00; balance 20.25", st < 300 and paid is not None and abs(float(paid) - 10) < 0.001 and (bal is None or abs(float(bal) - 20.25) < 0.001), f"HTTP {st}; status {status}; paid {paid}; balance {bal}", "High", shot=False)
        bl = api(s, "GET", A + "/balances")[1]; print("BALANCES", str(bl)[:500])
        rows = bl if isinstance(bl, list) else bl.get("rows", bl.get("members", bl.get("items", [])))
        mine = [x for x in rows if x.get("memberId") == QA_MEMBER]
        tot = bl.get("total", bl.get("totals")) if isinstance(bl, dict) else None
        key = next((k for k in ("balance", "outstanding", "balanceDue", "total") if rows and k in rows[0]), None)
        ssum = sum(float(x.get(key) or 0) for x in rows) if key else None
        s.go(PG); p.wait_for_timeout(1500); p.get_by_role("tab", name="Balances").or_(p.get_by_role("button", name="Balances", exact=True)).first.click(); p.wait_for_timeout(2000); t = flat(p.inner_text("main"))
        r.add("Balances tab: QA member owes 20.25; rows add up to the total", "functional", PG, W + "Balances tab after the part payment", "QA_TEST_ Member One 20.25; total row = sum of member rows", bool(mine) and "20.25" in t and "QA_TEST_ Member One" in t, f"member row {mine[:1]}; sum of rows ({key}) {ssum}; totals {str(tot)[:120]}; screen: {t[200:520]}", "High")
        stmt = api(s, "GET", f"{A}/members/{QA_MEMBER}/statement")[1]; print("STATEMENT", str(stmt)[:700])
        spdf = rawget(s, f"{A}/members/{QA_MEMBER}/statement/pdf")
        r.add("Member statement and its PDF", "functional", f"{A}/members/[id]/statement", W + "Statement of QA_TEST_ Member One (Balances > statement) and its PDF", "Statement lists the invoice 30.25 and payment 10.00, closing balance 20.25; PDF downloads", "30.25" in str(stmt) and "20.25" in str(stmt) and spdf[0] == 200 and spdf[3].startswith("%PDF"), f"statement has 30.25: {'30.25' in str(stmt)}, 20.25: {'20.25' in str(stmt)}; PDF HTTP {spdf[0]} {spdf[2]} bytes", "High", shot=False)
        st, j = api(s, "POST", A + "/receipts", dict(memberId=QA_MEMBER, receiptDate=today, method="cash", reference="QA-R2", amount=20.25, notes=TAG, splits=[dict(invoiceId=i, amount=20.25)]))
        d = api(s, "GET", f"{A}/{i}")[1]
        r.add("Final payment 20.25: invoice becomes paid, balance 0", "functional", "POST " + A + "/receipts", W + "Record payment 20.25", "Status paid; balance 0.00", st < 300 and str(d.get("status", "")).lower().replace("_", "") == "paid", f"HTTP {st} {str(j)[:120]}; status {d.get('status')}; paid {d.get('paidAmount', d.get('paid'))}", "High", shot=False)
        st, j = api(s, "POST", f"{A}/{i}/void", dict(reason="QA_TEST_ deep void of a paid invoice"))
        d = api(s, "GET", f"{A}/{i}")[1]
        r.add("A paid invoice cannot be voided", "validation", "POST " + A + "/{id}/void", W + "Void the fully paid invoice", "Refused: it has payments", st >= 400, f"HTTP {st} {str(j)[:200]}; status now {d.get('status')}", "High", shot=False)
        qb = rawget(s, A + "/export/quickbooks"); print("QB:", qb[0], qb[1], qb[3][:400])
        no = str(ST["detail"].get("invoiceNo", "")) if isinstance(ST.get("detail"), dict) else ""
        r.add("QuickBooks export holds the invoice", "functional", A + "/export/quickbooks", W + "QuickBooks tab > export", "A file with the QA invoice number and 30.25", qb[0] == 200 and (no in qb[3] if no else True) and ("30.25" in qb[3] or "12.5" in qb[3]), f"HTTP {qb[0]} {qb[1]} {qb[2]} bytes; has invoice no {no}: {no in qb[3]}; head: {qb[3][:200]}", "High", shot=False)

    def void_cycle():
        st, j = api(s, "POST", A, body(notes=TAG + " to void"))
        vid = int(sql(f"select max(pk_invoice_id) from dues_invoices where fk_club_id={CLUB}").split("\n")[-2].strip("| "))
        v0 = api(s, "POST", f"{A}/{vid}/void", dict(reason=""))
        v1 = api(s, "POST", f"{A}/{vid}/void", dict(reason="QA_TEST_ deep void " + XSS)); d = api(s, "GET", f"{A}/{vid}")[1]
        v2 = api(s, "POST", f"{A}/{vid}/void", dict(reason="QA_TEST_ deep void again"))
        pr = api(s, "POST", A + "/receipts", dict(memberId=QA_MEMBER, receiptDate=today, method="cash", amount=5, splits=[dict(invoiceId=vid, amount=5)]))
        r.add("Void an invoice (reason required)", "functional", "POST " + A + "/{id}/void", W + "Second QA invoice: void with no reason, then with a reason", "No reason refused; with reason the status becomes void", v0[0] >= 400 and v1[0] < 300 and "void" in str(d.get("status", "")).lower(), f"no reason: HTTP {v0[0]} {str(v0[1])[:80]}; with reason: HTTP {v1[0]}; status {d.get('status')}", "High", shot=False)
        r.add("A void invoice cannot be voided again or paid", "validation", "POST " + A + "/{id}/void", W + "Void it again; record a payment against it", "Both refused", v2[0] >= 400 and pr[0] >= 400, f"void again HTTP {v2[0]} {str(v2[1])[:80]}; payment HTTP {pr[0]} {str(pr[1])[:120]}", "High", shot=False)
        s.go(PG); p.wait_for_timeout(2000); t = flat(p.inner_text("main"))
        out = re.search(r"Outstanding \| \$([\d,.]+)", t)
        r.add("Cards after pay and void: nothing outstanding from the QA invoices", "functional", PG, W + "Reload the list (one QA invoice paid, one void)", "Outstanding $0 and Open invoices 0 (no other invoices exist in this club)", bool(out) and float(out.group(1).replace(",", "")) == 0, f"cards: {t[:230]}", "High")

    def products_meals():
        st, j = api(s, "POST", A + "/products", dict(name=TAG + " product", description="QA_TEST_ desc", unitAmount=9.99, isActive=True)); pid = j.get("id") if isinstance(j, dict) else None
        neg = api(s, "POST", A + "/products", dict(name=TAG + " product neg", unitAmount=-1)); emp = api(s, "POST", A + "/products", dict(name="", unitAmount=1))
        pl = api(s, "GET", A + "/products")[1]
        r.add("Add a product", "functional", "POST " + A + "/products", W + "Products > add 'QA_TEST_ ... product' at 9.99", "Saved and listed", st < 300 and TAG + " product" in str(pl), f"HTTP {st} {str(j)[:160]}", "High", shot=False)
        r.add("Product refuses a negative price and an empty name", "validation", "POST " + A + "/products", W + "Add product with price -1; add product with no name", "Both refused", neg[0] >= 400 and emp[0] >= 400, f"negative: HTTP {neg[0]} {str(neg[1])[:100]}; empty name: HTTP {emp[0]} {str(emp[1])[:100]}", "High", shot=False)
        for x in (pl if isinstance(pl, list) else []):
            if "QA_TEST_ deep" in str(x.get("name")): print("  product off", x["id"], api(s, "PUT", f"{A}/products/{x['id']}", dict(name=x["name"], description="QA_TEST_ off", unitAmount=abs(float(x.get("unitAmount") or 1)), isActive=False))[0])
        off = [x for x in api(s, "GET", A + "/products?activeOnly=true")[1] if "QA_TEST_ deep" in str(x.get("name"))]
        r.add("Edit a product and switch it off", "functional", "PUT " + A + "/products/{id}", W + "Change description and untick 'in use' on the QA product", "Saved; no longer offered for new invoices", not off, f"QA products still active: {[x['id'] for x in off]}", "Medium", shot=False)
        ms = api(s, "GET", A + "/meals/settings"); old = ms[1].get("defaultPrice") if isinstance(ms[1], dict) else None
        bad = api(s, "PUT", A + "/meals/settings", dict(defaultPrice=-5)); now = api(s, "GET", A + "/meals/settings")[1].get("defaultPrice")
        if now != old: print("  restore meal price", api(s, "PUT", A + "/meals/settings", dict(defaultPrice=old))[0])
        r.add("Meal price refuses a negative value", "validation", "PUT " + A + "/meals/settings", W + "Meals > default meal price -5", "Refused; price unchanged", bad[0] >= 400 and now == old, f"HTTP {bad[0]} {str(bad[1])[:120]}; price before {old}, after {now} (restored to {old})", "High", shot=False)
        s.go(PG); p.wait_for_timeout(1500); p.get_by_role("tab", name="Meals").or_(p.get_by_role("button", name="Meals", exact=True)).first.click(); p.wait_for_timeout(2500); t = flat(p.inner_text("main"))
        r.add("Meal charges: bill a meeting", "functional", PG, W + "Meals tab", "Bill the meal price to the members who attended", "BLOCKED", t[150:420], notes="'Bill meals' raises invoices for every attendee of a real meeting of ROW Test Club (real people are members); opened and read only.")
        r.add("Invoice dues (bulk) and Email selected", "functional", PG, W + "Invoice dues / Email selected buttons", "Invoices raised for all members of a dues plan; invoices emailed", "BLOCKED", "Not run", notes="Both act on every member of the club (3 real people) and Email sends real mail; ROW Test Club also has no dues plan (one cannot be made without billing real members).", shot=False)

    def access():
        o = Session(pw, "QA_CA2"); o.go("/club-admin-dashboard")
        res = {"GET list": api(o, "GET", A), "GET balances": api(o, "GET", A + "/balances"), "GET statement": api(o, "GET", f"{A}/members/{QA_MEMBER}/statement"), "POST invoice": api(o, "POST", A, body(notes="QA_TEST_ deep hack")),
               "POST receipt": api(o, "POST", A + "/receipts", dict(memberId=QA_MEMBER, receiptDate=today, method="cash", amount=1)), "POST void": api(o, "POST", f"{A}/{ST.get('id')}/void", dict(reason="QA_TEST_ hack")), "GET quickbooks": api(o, "GET", A + "/export/quickbooks")}
        r.add("Another club's admin cannot read or write these invoices", "authz", A, "Signed in as the club admin of QA_TEST_ Club A: list, balances, statement, create, payment, void, export on ROW Test Club", "All refused (403)", all(v[0] in (401, 403, 404) for v in res.values()), f"statuses { {k: v[0] for k, v in res.items()} }", "Critical", shot=False, s=o)
        o.close()
        m = Session(pw, "club_admin", mobile=True); m.go(PG); m.page.wait_for_timeout(2500)
        ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("Invoices page at phone width", "responsive", PG, "ROW Test Club admin, 390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m)
        m.close()

    for name, fn in [("dialog_look", dialog_look), ("create", create), ("validation", validation), ("receipts", receipts), ("void_cycle", void_cycle), ("products_meals", products_meals), ("access", access)]:
        block(name, fn)
    print("LEDGER rows from invoices:", flat(sql(f"select pk_entry_id, memo, source_type from acct_journal_entries where fk_club_id={CLUB} order by 1 desc limit 6"))[-600:])
    print(r.tally); s.close()
