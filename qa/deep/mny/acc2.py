"""Club accounts ledger, part 2: clean reconciliation cycle (add line, match, undo, delete) and the balance sheet check.
Replaces the reconciliation rows of acc1.py, whose figures were mixed with lines left by an earlier run.
usage: python acc2.py"""
from common import *

PG = "/club-admin-dashboard/accounts"
A = f"/api/clubs/{CLUB}/accounts"
W = "ROW Test Club admin > Accounts. "
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
TAG = f"QA_TEST_ deep acct {STAMP}"
today = time.strftime("%Y-%m-%d", time.gmtime())  # the server works in UTC
local = time.strftime("%Y-%m-%d")

with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-ACC-{n:02d}" for n in (19, 21, 52, 53, 55, 57) + tuple(range(61, 80))])
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "ACC", "accounts", "club_admin", start=60)
    s.go(PG); p.wait_for_timeout(1500)
    BANK = 37
    DON = next(a["id"] for a in api(s, "GET", A)[1] if a["code"] == "4100")
    rec = lambda: api(s, "GET", f"{A}/reconciliation/{BANK}")[1]
    qa = lambda: [l for l in rec()["statement"] if "QA_TEST_" in l["description"]]
    def reverse_open():
        ids = [i for i in sql(f"select e.pk_entry_id from acct_journal_entries e where e.fk_club_id={CLUB} and e.memo like 'QA_TEST_ deep%' and e.reverses_entry_id is null and not exists (select 1 from acct_journal_entries x where x.reverses_entry_id=e.pk_entry_id)").split() if i.isdigit()]
        return {i: api(s, "POST", f"{A}/journal/{i}/reverse", {"entryDate": local, "memo": f"QA_TEST_ deep acct reversal of {i}"}) for i in ids}
    print("reverse leftovers:", {k: (v[0], str(v[1])[:90]) for k, v in reverse_open().items()})
    # remove the statement lines left by the first runs
    old = qa()
    for l in old:
        if l.get("journalLineId"): api(s, "POST", f"{A}/statement-lines/{l['id']}/unmatch")
        api(s, "DELETE", f"{A}/statement-lines/{l['id']}")
    print("old QA statement lines removed:", len(old), "left:", len(qa()))
    e = api(s, "POST", A + "/journal/quick", dict(kind="in", entryDate=today, categoryAccountId=DON, bankAccountId=BANK, amount=61.37, memo=TAG + " recon in"))
    eid = e[1].get("id") if isinstance(e[1], dict) else None
    print("entry", e[0], str(e[1])[:200])
    base = rec(); print("RECON before:", {k: base[k] for k in ("bookBalance", "reconciledBalance", "statementTotal", "unreconciledBook")})
    # add a line by hand in the UI
    p.get_by_role("tab", name="Reconcile").or_(p.get_by_role("button", name="Reconcile", exact=True)).first.click(); p.wait_for_timeout(1500); s.mark()
    box = p.locator("main input:not([type=file])")
    box.nth(1).fill(f"QA_TEST_ deep stmt {STAMP}"); box.nth(2).fill("61.37")
    p.get_by_role("button", name="Add", exact=True).dblclick(); p.wait_for_timeout(2500)
    mine = [l for l in qa() if STAMP in l["description"]]
    r.add("Reconcile: add a statement line by hand (double click on Add)", "functional", PG, W + "Reconcile > Add a statement line: today, description, 61.37; double click Add", "Exactly one statement line of 61.37", len(mine) == 1 and abs(mine[0]["amount"] - 61.37) < 0.001, f"lines saved: {len(mine)} {[(l['id'], l['amount']) for l in mine]}; calls {s.calls()}", "Medium")
    s.mark(); p.get_by_role("button", name="Match same amounts").click(); p.wait_for_timeout(3000)
    after = rec(); mine = [l for l in after["statement"] if STAMP in l["description"]]
    okm = bool(mine) and mine[0].get("journalEntryId") == eid and abs(after["reconciledBalance"] - base["reconciledBalance"] - 61.37) < 0.01
    t = flat(p.inner_text("main"))
    r.add("Reconcile: 'Match same amounts' pairs the line with its book entry", "functional", PG, W + "Book entry of 61.37 exists; click 'Match same amounts'", "The 61.37 line is matched to that entry; Reconciled balance rises by 61.37", okm, f"matched entry {mine and mine[0].get('journalEntryId')} (expected {eid}); reconciled {base['reconciledBalance']} -> {after['reconciledBalance']}; calls {s.calls()}", "High")
    # undo in the UI
    s.mark(); u = p.get_by_role("button", name=re.compile("Undo|Unmatch"))
    if u.count():
        u.first.click(); p.wait_for_timeout(2500)
    else:
        print("no Undo button; buttons:", [b for b in p.locator("main button").all_inner_texts() if b.strip()][:30])
        if mine: api(s, "POST", f"{A}/statement-lines/{mine[0]['id']}/unmatch")
    a2 = rec(); m2 = [l for l in a2["statement"] if STAMP in l["description"]]
    r.add("Reconcile: undo a match", "functional", PG, W + "Undo the match on the 61.37 line", "Line unmatched; Reconciled balance back to the figure before", bool(m2) and not m2[0].get("journalEntryId") and abs(a2["reconciledBalance"] - base["reconciledBalance"]) < 0.01, f"UI undo button found: {bool(u.count())}; matched entry now {m2 and m2[0].get('journalEntryId')}; reconciled {a2['reconciledBalance']}; calls {s.calls()}", "High")
    s.mark()
    for l in m2: api(s, "DELETE", f"{A}/statement-lines/{l['id']}")
    left = qa()
    r.add("Reconcile: delete a statement line", "functional", "DELETE " + A + "/statement-lines/{id}", W + "Delete the QA statement line (the bin button's request)", "No QA statement line left", not left, f"QA lines left: {[(l['id'], l['description']) for l in left]}", "Medium", shot=False)
    # balance sheet
    p.get_by_role("tab", name="Reports").or_(p.get_by_role("button", name="Reports", exact=True)).first.click(); p.wait_for_timeout(1500); p.get_by_text("Balance sheet", exact=True).first.click(); p.wait_for_timeout(2500)
    t = flat(p.inner_text("main")); g = lambda k: [float(a + b.replace(",", "")) for a, b in re.findall(k + r"\s*(-?)\$([\d,.]+)", t)]
    ta, tl = g("Total assets"), g("Liabilities and club funds")
    r.add("Balance sheet balances", "functional", PG, W + "Reports > Balance sheet (one QA entry of 61.37 open)", "Total assets = Liabilities and club funds", bool(ta and tl) and abs(ta[0] - tl[-1]) < 0.01, f"total assets {ta}; liabilities and club funds {tl}; tail {t[-240:]}", "High")
    rv = reverse_open()
    openq = sql(f"select count(*) from acct_journal_entries e where e.fk_club_id={CLUB} and e.memo like 'QA_TEST_ deep%' and e.reverses_entry_id is null and not exists (select 1 from acct_journal_entries x where x.reverses_entry_id=e.pk_entry_id)").split("\n")[-2].strip("| ")
    print("reversed", {k: (v[0], str(v[1])[:90]) for k, v in rv.items()}, "QA entries not reversed:", openq, "summary:", str(api(s, "GET", A + "/summary")[1])[:300])
    print(r.tally); s.close()
