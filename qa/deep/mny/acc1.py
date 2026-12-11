"""Club accounts ledger (ROW Test Club, club admin): money in / out, journal, payees, chart, reconciliation, voucher, reports, access.
The ledger has no delete (entries are reversed, payees and accounts are switched off): every QA entry is reversed at the end.
usage: python acc1.py"""
import json, zipfile, io
from common import *
from dlg import DUMP

PG = "/club-admin-dashboard/accounts"
A = f"/api/clubs/{CLUB}/accounts"
W = "ROW Test Club admin > Accounts. "
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split("\n")[-2].strip("| ") if "\n" in sql(q) else ""
TAG = f"QA_TEST_ deep acct {STAMP}"
today = time.strftime("%Y-%m-%d")


def cards(p):
    t = flat(p.inner_text("main"))
    g = lambda k: float(re.search(re.escape(k) + r" \| (-?)\$([\d,.]+)", t).expand(r"\1\2").replace(",", "")) if re.search(re.escape(k) + r" \| -?\$[\d,.]+", t) else None
    return {k: g(k) for k in ("Cash in Bank", "Money In", "Money Out", "Surplus")}


def note(p):
    d = p.locator("[role=alertdialog]:visible, [role=dialog]:visible, [data-sonner-toast], [role=alert]:visible, [role=status]:visible")
    return " / ".join(" ".join(t.split())[:160] for t in d.all_inner_texts() if t.strip())[:300]


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:500]}")


with sync_playwright() as pw:
    import sys
    ONLY = sys.argv[1:]
    if ONLY:
        for n in list(range(1, 10)) + list(range(18, 25)) + list(range(30, 90)): R.remove(f"DEEP-MNY-ACC-{n:02d}")
    else:
        R.remove("DEEP-MNY-ACC-")
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "ACC", "accounts", "club_admin", start=30 if ONLY else 0)
    s.go(PG); p.wait_for_timeout(2000)
    st, accts = api(s, "GET", A)
    print("ACCOUNTS SAMPLE:", str(accts)[:400])
    alist = accts if isinstance(accts, list) else accts.get("accounts", accts.get("items", []))
    byc = {str(a.get("code")): a.get("id") for a in alist}
    BANK, DON, EXP = byc.get("1000"), byc.get("4100"), byc.get("5500")
    c0 = cards(p); print("CARDS0", c0)

    def quick_validation():
        s.mark(); dis = p.get_by_role("button", name="Record", exact=True).is_disabled()
        r.add("Money in: empty form cannot be recorded", "validation", PG, W + "Overview > Record money in or out with nothing filled", "Record is disabled or refuses", dis, f"Record button disabled: {dis}", "High", "(empty)")
        base = dict(kind="in", entryDate=today, categoryAccountId=DON, bankAccountId=BANK, amount=10, memo=TAG + " probe")
        out = {}
        for label, over in [("negative amount -5", dict(amount=-5)), ("zero amount", dict(amount=0)), ("text amount 'abc'", dict(amount="abc")), ("absurd amount 1e15", dict(amount=1e15)),
                            ("3-decimal amount 1.005", dict(amount=1.005)), ("empty description", dict(memo="")), ("description of 300 characters", dict(memo="QA_TEST_ deep " + "x" * 300)),
                            ("date in year 1900", dict(entryDate="1900-01-01")), ("another club's bank account id", dict(bankAccountId=1)), ("income account used as the bank side", dict(bankAccountId=DON))]:
            stt, j = api(s, "POST", A + "/journal/quick", dict(base, **over)); out[label] = (stt, j)
            saved = stt < 300
            r.add(f"Money in refuses {label}", "validation", "POST " + A + "/journal/quick", W + f"The Record request with {label}", "Refused (400) with a clear message; nothing posted", not saved, f"HTTP {stt} {str(j)[:220]}", "High" if "negative" in label or "another club" in label or "bank side" in label else "Medium", str(over), shot=False)
            if saved and isinstance(j, dict):
                eid = j.get("id") or j.get("entryId")
                print("  probe saved -> reversing", eid, api(s, "POST", f"{A}/journal/{eid}/reverse", {"memo": TAG + " probe reversal"})[0])

    def money_in_out():
        s.go(PG); p.wait_for_timeout(2000); before = cards(p); s.mark()
        sel = p.locator("main select")
        sel.nth(0).select_option(label="4100 Donations received")
        p.locator("#q-amount").fill("123.45"); p.locator("#q-ref").fill("QA-REF-1"); p.locator("#q-memo").fill(TAG + " in " + XSS)
        p.get_by_role("button", name="Record", exact=True).dblclick(); p.wait_for_timeout(3500)
        n = one(f"select count(*) from acct_journal_entries where fk_club_id={CLUB} and memo like '{TAG} in%'")
        eid = one(f"select max(pk_entry_id) from acct_journal_entries where fk_club_id={CLUB} and memo like '{TAG} in%'")
        lines = sql(f"select fk_account_id, debit, credit from acct_journal_lines where fk_entry_id={eid or 0}")
        bal = one(f"select sum(debit)-sum(credit) from acct_journal_lines where fk_entry_id={eid or 0}")
        s.go(PG); p.wait_for_timeout(2000); after = cards(p)
        okc = after["Cash in Bank"] is not None and abs(after["Cash in Bank"] - (before["Cash in Bank"] or 0) - 123.45) < 0.01 and abs(after["Money In"] - (before["Money In"] or 0) - 123.45) < 0.01
        r.add("Record money in 123.45 (double click on Record)", "functional", PG, W + "Money in: Donations received, Bank account, 123.45, reference, description with script text; double click Record", "One entry; debit = credit = 123.45; Cash in Bank and Money In cards rise by 123.45 (cards show cents)", n == "1" and bal in ("0.00", "0") and okc, f"entries saved: {n}; debit-credit: {bal}; cards before {before} after {after}; calls {s.calls()}; lines {flat(lines)[-160:]}", "High", "123.45")
        imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length"); t = flat(p.inner_text("main"))
        r.add("Script text in the description shows as text", "validation", PG, W + "Read Latest entries after saving a description with script text", "Printed as text", imgs == 0 and "onerror" in t, f"injected img elements: {imgs}; text present: {'onerror' in t}", "High", XSS)
        s.mark(); p.get_by_text("Money out", exact=True).last.click(); p.wait_for_timeout(800)
        print("MONEY OUT FORM:", json.dumps(s.form_dump()["inputs"])[:900])
        sel = p.locator("main select"); sel.nth(0).select_option(label="5500 Printing and supplies")
        p.locator("#q-amount").fill("23.45"); p.locator("#q-memo").fill(TAG + " out")
        p.get_by_role("button", name="Record", exact=True).click(); p.wait_for_timeout(3500)
        s.go(PG); p.wait_for_timeout(2000); c2 = cards(p)
        exp = dict(cash=(before["Cash in Bank"] or 0) + 100.0, out=(before["Money Out"] or 0) + 23.45)
        arith = c2["Surplus"] is not None and abs(c2["Surplus"] - (c2["Money In"] - c2["Money Out"])) < 0.01
        r.add("Record money out 23.45; cards add up", "functional", PG, W + "Money out: Printing and supplies, Bank account, 23.45", "Money Out +23.45; Cash in Bank = +100.00 net; Surplus = Money In - Money Out", c2["Cash in Bank"] is not None and abs(c2["Cash in Bank"] - exp["cash"]) < 0.01 and abs(c2["Money Out"] - exp["out"]) < 0.01 and arith, f"cards {c2}; expected cash {exp['cash']} out {exp['out']}; surplus = in - out: {arith}; calls {s.calls()}", "High", "23.45")

    def journal():
        stt, j = api(s, "POST", A + "/journal", dict(entryDate=today, memo=TAG + " unbalanced", lines=[dict(accountId=BANK, debit=10, credit=0), dict(accountId=DON, debit=0, credit=5)]))
        r.add("Journal refuses an entry whose debits and credits differ", "validation", "POST " + A + "/journal", W + "New entry with Dr Bank 10 and Cr Donations 5", "Refused: entry does not balance", stt >= 400, f"HTTP {stt} {str(j)[:200]}", "Critical", "Dr 10 / Cr 5", shot=False)
        stt, j = api(s, "POST", A + "/journal", dict(entryDate=today, memo=TAG + " negative line", lines=[dict(accountId=BANK, debit=-10, credit=0), dict(accountId=DON, debit=0, credit=-10)]))
        r.add("Journal refuses negative debit and credit", "validation", "POST " + A + "/journal", W + "New entry with Dr -10 / Cr -10", "Refused", stt >= 400, f"HTTP {stt} {str(j)[:200]}", "High", "Dr -10 / Cr -10", shot=False)
        if stt < 300 and isinstance(j, dict): api(s, "POST", f"{A}/journal/{j.get('id')}/reverse", {"memo": TAG + " probe reversal"})
        p.get_by_role("tab", name="Journal").or_(p.get_by_role("button", name="Journal", exact=True)).first.click(); p.wait_for_timeout(2000)
        p.locator("main select").first.select_option(label="5500 Printing and supplies"); p.wait_for_timeout(2000)
        rows = [flat(x) for x in p.locator("main tbody tr").all_inner_texts()]
        r.add("Journal: filter by account", "functional", PG, W + "Journal tab > Account = 5500 Printing and supplies", "Only entries that touch 5500", len(rows) >= 1 and all("5500" in x for x in rows), f"{len(rows)} row(s): {rows[:2]}", "Medium")
        p.locator("main select").first.select_option(label="All accounts"); p.wait_for_timeout(1500)
        for kind, sig in (("CSV", None), ("Excel", b"PK"), ("PDF", b"%PDF")):
            try:
                s.mark()
                with p.expect_download(timeout=30000) as dl:
                    p.get_by_role("button", name=kind, exact=True).click()
                raw = Path(dl.value.path()).read_bytes()
                body = raw.decode("utf-8-sig", "replace") if kind == "CSV" else (" ".join(zipfile.ZipFile(io.BytesIO(raw)).read(n).decode("utf-8", "replace") for n in zipfile.ZipFile(io.BytesIO(raw)).namelist() if n.endswith(".xml")) if raw[:2] == b"PK" else "")
                good = (TAG in body and "123.45" in body) if kind != "PDF" else raw[:4] == b"%PDF"
                if sig and raw[:len(sig)] != sig: good = False
                r.add(f"Journal export: {kind}", "functional", PG, W + f"Journal tab > {kind}", "File downloads, right type, holds the QA entries and 123.45" if kind != "PDF" else "A PDF downloads", good, f"{dl.value.suggested_filename} {len(raw)} bytes, starts {raw[:5]!r}; has QA entry: {TAG in body}", "High", shot=False)
            except Exception as e:
                r.add(f"Journal export: {kind}", "functional", PG, W + f"Journal tab > {kind}", "File downloads", False, f"no download: {str(e)[:160]}; calls {s.calls(False)}", "High")
        eid = one(f"select max(pk_entry_id) from acct_journal_entries where fk_club_id={CLUB} and memo like '{TAG} out%'")
        v = p.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, String.fromCharCode(...b.slice(0, 5))]; }""", f"{A}/journal/{eid}/voucher")
        r.add("Payment voucher PDF for a money-out entry", "functional", f"{A}/journal/[id]/voucher", W + "Voucher of the 23.45 money-out entry (the voucher link on the entry)", "A PDF is returned", v[0] == 200 and v[3].startswith("%PDF"), f"HTTP {v[0]} {v[1]} {v[2]} bytes starts {v[3]!r}", "High", shot=False)

    def payees():
        s.go(PG); p.wait_for_timeout(1500); p.get_by_role("tab", name="Payees").or_(p.get_by_role("button", name="Payees", exact=True)).first.click(); p.wait_for_timeout(1200)
        p.get_by_role("button", name="Add payee").click(); p.wait_for_timeout(1000)
        d = p.evaluate(DUMP); print("PAYEE DIALOG:", json.dumps(d)[:900])
        root = p.locator("[role=dialog]:visible").last if d["where"] == "dialog" else p.locator("main")
        inp = root.locator("input[type=text], input[type=email], input[type=tel], input:not([type]), textarea")
        s.mark(); name = f"QA_TEST_ deep payee {STAMP}"
        inp.nth(0).fill(name)
        for i, v in enumerate(["qa+payee@example.org", "5550100", "QA_TEST_ address", "QA_TEST_ notes"], start=1):
            if inp.count() > i: inp.nth(i).fill(v)
        root.get_by_role("button", name=re.compile("^(Save|Add|Create)")).last.dblclick(); p.wait_for_timeout(3000)
        row = sql(f"select * from acct_vendors where fk_club_id={CLUB} and name like 'QA_TEST_ deep payee {STAMP}%'")
        n = row.count(name); t = flat(p.inner_text("main"))
        r.add("Add a payee (double click on Save)", "functional", PG, W + "Payees > Add payee: name, email, phone, address, notes; double click Save", "One payee row with the typed values; listed", n == 1 and name in t, f"rows in SQL: {n}; {note(p)}; calls {s.calls()}; row: {flat(row)[-260:]}", "High", name)
        out = {}
        for label, body in [("empty name", dict(name="")), ("email 'not-an-email'", dict(name=name + " e", email="not-an-email")), ("name of 300 characters", dict(name="QA_TEST_ deep payee " + "x" * 300)), ("a second payee with the same name", dict(name=name))]:
            stt, j = api(s, "POST", A + "/vendors", body); out[label] = stt
            r.add(f"Payee refuses {label}", "validation", "POST " + A + "/vendors", W + f"Add payee with {label}", "Refused (400)", stt >= 400, f"HTTP {stt} {str(j)[:200]}", "Medium" if "empty" not in label else "High", str(body)[:120], shot=False)
            if stt < 300 and isinstance(j, dict) and j.get("id"): api(s, "PUT", f"{A}/vendors/{j['id']}", dict(name=f"QA_TEST_ deep payee off {STAMP} {label[:8]}", isActive=False))
        vid = one(f"select min(pk_vendor_id) from acct_vendors where fk_club_id={CLUB} and name = '{name}'")
        stt, j = api(s, "PUT", f"{A}/vendors/{vid}", dict(name=name + " ed", email="qa+payee2@example.org", phone="5550101", address="QA_TEST_ address 2", notes="QA_TEST_ notes 2", isActive=True))
        row = sql(f"select name, email, phone, is_active from acct_vendors where pk_vendor_id={vid}")
        r.add("Edit a payee", "functional", "PUT " + A + "/vendors/{id}", W + "Change every field of the QA payee (the Edit dialog's request)", "SQL shows the new values", stt < 300 and "payee2@example.org" in row and " ed" in row, f"HTTP {stt}; row {flat(row)[-200:]}", "High", shot=False)
        stt, j = api(s, "PUT", f"{A}/vendors/{vid}", dict(name=name + " ed", isActive=False)); print("payee switched off:", stt)

    def chart():
        code = "49" + STAMP[-2:]
        stt, j = api(s, "POST", A + "/chart", dict(code=code, name=f"QA_TEST_ deep account {STAMP}", type="income", isActive=True)); print("CHART CREATE", stt, str(j)[:300])
        if stt >= 400:
            s.go(PG); p.wait_for_timeout(1500); p.get_by_role("tab", name="Chart of accounts").or_(p.get_by_role("button", name="Chart of accounts", exact=True)).first.click(); p.wait_for_timeout(800)
            p.get_by_role("button", name="Add account").click(); p.wait_for_timeout(1000); print("CHART DIALOG:", json.dumps(p.evaluate(DUMP))[:900])
        row = sql(f"select * from acct_accounts where fk_club_id={CLUB} and name like 'QA_TEST_ deep account {STAMP}%'")
        r.add("Add an account to the chart", "functional", "POST " + A + "/chart", W + f"Chart of accounts > Add account: code {code}, name, type Income (the dialog's request)", "Saved and listed", stt < 300 and code in row, f"HTTP {stt} {str(j)[:160]}; row {flat(row)[-200:]}", "High", shot=False)
        st2, j2 = api(s, "POST", A + "/chart", dict(code="1000", name=f"QA_TEST_ deep dup {STAMP}", type="asset", isActive=True))
        r.add("Chart refuses a duplicate account code", "validation", "POST " + A + "/chart", W + "Add account with code 1000 (Bank account already uses it)", "Refused", st2 >= 400, f"HTTP {st2} {str(j2)[:200]}", "High", "code 1000", shot=False)
        if stt < 300 and isinstance(j, dict) and j.get("id"):
            st3, j3 = api(s, "PUT", f"{A}/chart/{j['id']}", dict(code=code, name=f"QA_TEST_ deep account {STAMP} off", type="income", isActive=False)); print("account switched off:", st3, str(j3)[:120])

    def reconcile():
        f = Path(__file__).parent / "_QA_TEST_statement.csv"
        f.write_text(f"date,description,amount\n{today},QA_TEST_ deep stmt in {STAMP},123.45\n{today},QA_TEST_ deep stmt out {STAMP},-23.45\n{today},QA_TEST_ deep stmt odd {STAMP},7.77\n", encoding="utf-8")
        s.go(PG); p.wait_for_timeout(1500); p.get_by_role("tab", name="Reconcile").or_(p.get_by_role("button", name="Reconcile", exact=True)).first.click(); p.wait_for_timeout(1500); s.mark()
        p.locator("main input[type=file]").set_input_files(str(f)); p.wait_for_timeout(3500)
        t = flat(p.inner_text("main")); g = lambda k: re.search(re.escape(k) + r" \| (-?\$[\d,.]+)", t)
        r.add("Reconcile: import a 3-line statement CSV", "functional", PG, W + "Reconcile > Import statement CSV (123.45, -23.45, 7.77)", "3 statement lines listed; Statement lines total = 107.77", f"stmt in {STAMP}" in t and f"stmt odd {STAMP}" in t and g("Statement lines total") and g("Statement lines total").group(1).replace(",", "") == "$107.77", f"{note(p)}; calls {s.calls()}; total {g('Statement lines total') and g('Statement lines total').group(1)}; books {g('Balance in the books') and g('Balance in the books').group(1)}", "High")
        s.mark(); p.get_by_role("button", name="Match same amounts").click(); p.wait_for_timeout(3000)
        t = flat(p.inner_text("main"))
        rec = g("Reconciled balance"); rec = rec.group(1) if rec else None
        r.add("Reconcile: match same amounts", "functional", PG, W + "Click 'Match same amounts'", "The 123.45 and -23.45 lines match their book entries; Reconciled balance = $100.00; the 7.77 line stays unmatched", rec is not None and rec.replace(",", "") in ("$100.00", "$100"), f"{note(p)}; calls {s.calls()}; reconciled {rec}; not on statement {g('Not yet on a statement') and g('Not yet on a statement').group(1)}", "High")
        stt, j = api(s, "GET", f"{A}/reconciliation/{BANK}"); print("RECON JSON:", str(j)[:500])
        lines = [l for l in (j.get("statementLines") or j.get("lines") or []) if "QA_TEST_ deep stmt" in str(l.get("description"))] if isinstance(j, dict) else []
        m = [l for l in lines if l.get("journalLineId") or l.get("journalEntryId")]
        if m:
            u = api(s, "POST", f"{A}/statement-lines/{m[0]['id']}/unmatch")
            j2 = api(s, "GET", f"{A}/reconciliation/{BANK}")[1]
            still = [l for l in (j2.get("statementLines") or j2.get("lines") or []) if l.get("id") == m[0]["id"] and (l.get("journalLineId") or l.get("journalEntryId"))]
            r.add("Reconcile: undo a match", "functional", "POST " + A + "/statement-lines/{id}/unmatch", W + "Undo the match on one statement line (the Undo button's request)", "Line is unmatched again", u[0] < 300 and not still, f"HTTP {u[0]} {str(u[1])[:120]}; still matched: {bool(still)}", "High", shot=False)
        bad = api(s, "POST", f"{A}/reconciliation/{BANK}/lines", dict(lines=[dict(lineDate=today, description="QA_TEST_ deep stmt bad", amount="abc")]))
        r.add("Reconcile: hand-added line refuses a text amount", "validation", "POST " + A + "/reconciliation/{id}/lines", W + "Add a statement line with amount 'abc'", "Refused", bad[0] >= 400, f"HTTP {bad[0]} {str(bad[1])[:160]}", "Medium", shot=False)
        dels = {l["id"]: api(s, "DELETE", f"{A}/statement-lines/{l['id']}")[0] for l in (api(s, "GET", f"{A}/reconciliation/{BANK}")[1].get("statementLines") or api(s, "GET", f"{A}/reconciliation/{BANK}")[1].get("lines") or []) if "QA_TEST_" in str(l.get("description"))}
        left = [l for l in (api(s, "GET", f"{A}/reconciliation/{BANK}")[1].get("statementLines") or api(s, "GET", f"{A}/reconciliation/{BANK}")[1].get("lines") or []) if "QA_TEST_" in str(l.get("description"))]
        r.add("Reconcile: delete statement lines", "functional", "DELETE " + A + "/statement-lines/{id}", W + "Delete the QA statement lines (matched ones are unmatched first if the app asks)", "All QA lines removed", not left, f"delete statuses {dels}; QA lines left: {[(l.get('id'), l.get('description')) for l in left]}", "Medium", shot=False)
        for l in left:
            api(s, "POST", f"{A}/statement-lines/{l['id']}/unmatch"); api(s, "DELETE", f"{A}/statement-lines/{l['id']}")

    def reports():
        pl = api(s, "GET", f"{A}/reports/profit-loss")[1]; bs = api(s, "GET", f"{A}/reports/balance-sheet")[1]; ag = api(s, "GET", f"{A}/reports/aged")
        print("PL:", str(pl)[:500]); print("BS:", str(bs)[:600]); print("AGED:", ag[0], str(ag[1])[:300])
        s.go(PG); p.wait_for_timeout(1500); p.get_by_role("tab", name="Reports").or_(p.get_by_role("button", name="Reports", exact=True)).first.click(); p.wait_for_timeout(2500)
        t = flat(p.inner_text("main")); nums = lambda k: [float(x.replace(",", "")) for x in re.findall(re.escape(k) + r"\s*\|?\s*-?\$([\d,.]+)", t)]
        inc, exp, sur = nums("Total income"), nums("Total expenses"), nums("Surplus")
        r.add("Profit and loss adds up", "functional", PG, W + "Reports > Profit and loss for the year", "Total income - Total expenses = Surplus, and they include the QA 123.45 in and 23.45 out", bool(inc and exp and sur) and abs(inc[0] - exp[0] - sur[-1]) < 0.01 and inc[0] >= 123.45, f"income {inc} expenses {exp} surplus {sur}; text: {t[-330:]}", "High")
        p.get_by_text("Balance sheet", exact=True).first.click(); p.wait_for_timeout(2500); t2 = flat(p.inner_text("main"))
        tot = {k: [float(x.replace(",", "")) for x in re.findall(k + r"[^|]*\|\s*(-?)\$([\d,.]+)", t2) for x in [x[0] + x[1]]] for k in ("Total assets", "Total liabilities", "Total club funds", "Total liabilities and club funds")}
        print("BS TEXT:", t2[-700:])
        okb = bool(tot["Total assets"]) and bool(tot["Total liabilities and club funds"]) and abs(tot["Total assets"][0] - tot["Total liabilities and club funds"][0]) < 0.01
        r.add("Balance sheet balances", "functional", PG, W + "Reports > Balance sheet", "Total assets = Total liabilities and club funds", okb, f"{tot}; tail: {t2[-260:]}", "High")
        p.get_by_text("Dues owed by age", exact=True).first.click(); p.wait_for_timeout(2500); t3 = flat(p.inner_text("main"))
        r.add("Dues owed by age report opens", "functional", PG, W + "Reports > Dues owed by age", "Aged buckets (current, 30, 60, 90+) with a total, or a clear empty state", ag[0] == 200 and ("30" in t3 or "Nothing" in t3 or "No " in t3), f"API {ag[0]}; text: {t3[-300:]}", "Medium")

    def reverse_all():
        ids = [x for x in sql(f"select e.pk_entry_id from acct_journal_entries e where e.fk_club_id={CLUB} and e.memo like 'QA_TEST_ deep acct%' and e.reverses_entry_id is null and not exists (select 1 from acct_journal_entries x where x.reverses_entry_id=e.pk_entry_id)").split() if x.isdigit()]
        out = {i: api(s, "POST", f"{A}/journal/{i}/reverse", {"memo": f"QA_TEST_ deep acct reversal of {i}"})[0] for i in ids}
        again = api(s, "POST", f"{A}/journal/{ids[0]}/reverse", {"memo": "QA_TEST_ deep acct second reversal"}) if ids else (0, "")
        s.go(PG); p.wait_for_timeout(2500); c = cards(p)
        r.add("Reverse the QA entries; cards return to where they started", "functional", "POST " + A + "/journal/{id}/reverse", W + "Reverse each QA entry (the Reverse action's request); reload Overview", "Each reversal saved; cards equal the starting figures", all(v < 300 for v in out.values()) and all(abs((c[k] or 0) - (c0[k] or 0)) < 0.01 for k in c0), f"reversals {out}; cards start {c0} now {c}", "High")
        r.add("An entry cannot be reversed twice", "validation", "POST " + A + "/journal/{id}/reverse", W + "Send Reverse again for an entry that is already reversed", "Refused", again[0] >= 400, f"HTTP {again[0]} {str(again[1])[:160]}", "High", shot=False)

    def access():
        o = Session(pw, "QA_CA2"); o.go("/club-admin-dashboard")
        res = {"GET journal": api(o, "GET", A + "/journal"), "GET summary": api(o, "GET", A + "/summary"), "POST quick": api(o, "POST", A + "/journal/quick", dict(kind="in", entryDate=today, categoryAccountId=DON, bankAccountId=BANK, amount=1, memo="QA_TEST_ deep acct hack")),
               "POST vendor": api(o, "POST", A + "/vendors", dict(name="QA_TEST_ deep payee hack")), "GET export": api(o, "GET", A + "/export/journal")}
        leak = one(f"select count(*) from acct_journal_entries where fk_club_id={CLUB} and memo='QA_TEST_ deep acct hack'")
        r.add("Another club's admin cannot read or post in this ledger", "authz", A, "Signed in as the club admin of QA_TEST_ Club A: read journal and summary, post money in, add payee, export, all on ROW Test Club", "All refused (403)", all(v[0] in (401, 403, 404) for v in res.values()) and leak == "0", f"statuses { {k: v[0] for k, v in res.items()} }; hack rows saved: {leak}", "Critical", shot=False, s=o)
        o.close()
        d = Session(pw, "QA_AG1"); d.go("/"); g = api(d, "GET", A + "/journal"); w = api(d, "POST", A + "/journal/quick", dict(kind="in", entryDate=today, categoryAccountId=DON, bankAccountId=BANK, amount=1, memo="QA_TEST_ deep acct hack ag"))
        r.add("An Assistant Governor cannot post in a club's ledger", "authz", A, "Signed in as QA_TEST_ AG One (AG of another club in the district): read journal, post money in on ROW Test Club", "Post refused", w[0] in (401, 403, 404), f"GET {g[0]}; POST {w[0]} {str(w[1])[:120]}", "Critical", shot=False, s=d)
        d.close()
        m = Session(pw, "club_admin", mobile=True); m.go(PG); m.page.wait_for_timeout(2500)
        ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("Accounts page at phone width", "responsive", PG, "ROW Test Club admin, 390 px wide", "No sideways page scroll; the Record form is usable", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m)
        m.close()

    for name, fn in [("quick_validation", quick_validation), ("money_in_out", money_in_out), ("journal", journal), ("payees", payees), ("chart", chart), ("reconcile", reconcile), ("reports", reports), ("reverse_all", reverse_all), ("access", access)]:
        if not ONLY or name in ONLY: block(name, fn)
    print(r.tally); s.close()
