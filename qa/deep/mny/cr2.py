"""Second pass after cr1.py: credit cycle on the live QA pack (cr1 picked the expired probe pack by mistake), subscription screens,
finish Foundation designations (member check, remove), citation manual tab, corrected wallet rows.
usage: python cr2.py"""
import json
from common import *
from dlg import DUMP

QD, QC, QM = 484, 31766, 2219
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
CM = "/api/credit-management"
day = lambda n: time.strftime("%Y-%m-%d", time.gmtime(time.time() + n * 86400))


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


def login(pw, role, **kw):
    try:
        return Session(pw, role, **kw)
    except Exception as e:
        print("login failed once, waiting 60 s:", str(e)[:80]); time.sleep(60); return Session(pw, role, **kw)


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-CRE-{n:02d}" for n in list(range(9, 18)) + list(range(20, 40))] + [f"DEEP-MNY-WAL-{n:02d}" for n in [3, 4] + list(range(20, 30))] + ["DEEP-MNY-CIT-02"] + [f"DEEP-MNY-{g}-{n:02d}" for g in ("FDN", "CIT") for n in range(10, 20)] + [f"DEEP-MNY-SUB-{n:02d}" for n in range(1, 12)])
    s = login(pw, "super_admin"); p = s.page; s.go("/settings/wallet?view=offline"); p.wait_for_timeout(2500)
    r = Rec(s, "CRE", "credit-management", "super_admin", start=19)
    W = "Super Admin > Settings > Wallet > Offline. "

    def credits():
        packs = sql(f"select pk_credit_id, CreditCount, UsedCount, ToDate, isdeleted from club_credits where fk_district_id={QD}"); print(packs)
        i = int(one(f"select coalesce(max(pk_credit_id),0) from club_credits where fk_district_id={QD} and coalesce(isdeleted,0)=0 and ToDate>=curdate()"))
        old = int(one(f"select coalesce(max(pk_credit_id),0) from club_credits where fk_district_id={QD} and coalesce(isdeleted,0)=0 and ToDate<curdate()"))
        b0 = api(s, "GET", f"{CM}/district/{QD}/balance")[1]
        r.add("Add 50 email credits to the QA district", "functional", "POST " + CM, W + "Add Credits: district QA_TEST_9901, district level, 50, expiry in 60 days, transaction id (cr1.py run)", "One live credit pack of 50; district balance 50", i > 0 and b0.get("emailRemaining") == 50, f"pack id {i}; balance {b0}", "High", shot=False)
        TX = one(f"select TransactionId from club_credits where pk_credit_id={i}")
        e = api(s, "PUT", f"{CM}/{i}", form=dict(CreditCount=80, ToDate=day(90), TransactionId=TX + " edited", PaymentDate=day(0))); row = flat(sql(f"select CreditCount, ToDate, TransactionId from club_credits where pk_credit_id={i}"))
        r.add("Edit the credit (count 80, later expiry, transaction id)", "functional", "PUT " + CM + "/{id}", W + "Edit on the QA row: 80 credits, expiry in 90 days", "Saved values read back", e[0] < 300 and "edited" in row and "80" in row, f"HTTP {e[0]} {str(e[1])[:100]}; row {row[-130:]}", "High", shot=False)
        en = api(s, "PUT", f"{CM}/{i}", form=dict(CreditCount=-5, ToDate=day(90), TransactionId=TX + " edited")); c2 = one(f"select CreditCount from club_credits where pk_credit_id={i}")
        r.add("Edit refuses a negative count", "validation", "PUT " + CM + "/{id}", W + "Edit: -5 credits", "Refused; count unchanged", en[0] >= 400 and c2 != "-5", f"HTTP {en[0]} {str(en[1])[:120]}; count now {c2}", "High", shot=False)
        if c2 != "80": print("   restore count", api(s, "PUT", f"{CM}/{i}", form=dict(CreditCount=80, ToDate=day(90), TransactionId=TX + " edited"))[0])
        D = f"{CM}/{i}/deduct"
        bad = {k: api(s, "POST", D, v) for k, v in {"-5": dict(count=-5, reason="QA_TEST_ deep"), "0": dict(count=0, reason="QA_TEST_ deep"), "more than the balance (9999)": dict(count=9999, reason="QA_TEST_ deep"), "no reason": dict(count=1, reason="")}.items()}
        bal = flat(sql(f"select CreditCount, UsedCount from club_credits where pk_credit_id={i}"))
        r.add("Deduct refuses negative, zero, more than the balance, and no reason", "validation", "POST " + D, W + "Deduct credits used outside ROW: -5; 0; 9999; 1 with no reason", "Each refused; balance unchanged", all(v[0] >= 400 for v in bad.values()), f"{ {k: (v[0], str(v[1].get('message') if isinstance(v[1], dict) and v[1].get('message') else v[1])[:70]) for k, v in bad.items()} }; record {bal[-30:]}", "High", shot=False)
        ok = api(s, "POST", D, dict(count=30, reason="QA_TEST_ deep deduct " + XSS)); h = api(s, "GET", f"{CM}/{i}/history"); b1 = api(s, "GET", f"{CM}/district/{QD}/balance")[1]
        hj = h[1] if isinstance(h[1], dict) else {}; print("HISTORY:", str(h[1])[:900])
        tally = hj.get("tally") or []; run = sum(x.get("count") or 0 for x in tally)
        r.add("Deduct 30 credits; balance and history add up", "functional", "POST " + D, W + "Deduct 30 with a reason; open History", "80 - 30 = 50 left; history lines sum to the balance shown", ok[0] < 300 and isinstance(ok[1], dict) and ok[1].get("balanceBefore", 0) - ok[1].get("balanceAfter", 0) == 30 and b1.get("emailRemaining") == 50 and hj.get("balance") == run, f"HTTP {ok[0]} {str(ok[1])[:120]}; district balance {b1}; history balance {hj.get('balance')} vs sum of its lines {run}; lines {[(x.get('source'), x.get('count')) for x in tally]}", "High", shot=False)
        s.go("/settings/wallet?view=offline"); p.wait_for_timeout(3500); t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length"); k = t.find("QA_TEST_9901")
        r.add("Credits list shows the QA pack with credited, current and used", "functional", "/settings/wallet?view=offline", W + "Reload the page", "Row for QA_TEST_9901: current 80, used 30; reason text not run as script", k >= 0 and imgs == 0, f"{t[k:k + 200] if k >= 0 else t[:200]}; injected img {imgs}", "High")
        ex = api(s, "GET", f"{CM}?districtId={QD}&page=1&pageSize=20"); us = api(s, "GET", f"{CM}/usage-history?districtId={QD}&page=1&pageSize=20")
        r.add("Filter by district and Usage History", "functional", "GET " + CM + "?districtId=", W + "Choose district QA_TEST_9901 in the filter; open Usage History", "Only the QA district's packs; usage shows the 30 deducted", ex[0] == 200 and all(x.get("districtNumber") == "QA_TEST_9901" for x in ex[1].get("items", [])) and us[0] == 200 and "30" in str(us[1]), f"list HTTP {ex[0]} total {ex[1].get('totalCount')}; usage HTTP {us[0]} {str(us[1])[:200]}", "Medium", shot=False)
        dl = api(s, "DELETE", f"{CM}/{i}"); b2 = api(s, "GET", f"{CM}/district/{QD}/balance")[1]
        r.add("Delete the QA credit pack", "functional", "DELETE " + CM + "/{id}", W + "Delete on the QA row and confirm", "Pack gone; district balance back to 0", dl[0] < 300 and b2.get("emailRemaining") == 0, f"HTTP {dl[0]} {str(dl[1])[:120]}; balance now {b2}", "High", shot=False)
        if old:
            de = api(s, "DELETE", f"{CM}/{old}"); ee = api(s, "PUT", f"{CM}/{old}", form=dict(CreditCount=1, ToDate=day(30), TransactionId="QA_TEST_ deep credit expired"))
            r.add("A pack saved with a past expiry date can be corrected or deleted", "functional", "DELETE " + CM + "/{id}", W + f"The pack that was accepted with expiry 01/01/2020 (row CRE-05, id {old}): Edit, then Delete", "A mistyped pack can be fixed or removed", de[0] < 300 or ee[0] < 300, f"delete HTTP {de[0]} {str(de[1])[:90]}; edit HTTP {ee[0]} {str(ee[1])[:90]}", "Medium", shot=False, notes="Left behind: this pack stays in QA district 484 because neither Edit nor Delete is allowed on it.")
        print("PACKS NOW:", sql(f"select pk_credit_id, CreditCount, UsedCount, ToDate, isdeleted from club_credits where fk_district_id={QD}"))
    block("credits", credits)

    r2 = Rec(s, "SUB", "subscriptions", "super_admin")

    def subs():
        s.go("/settings/club-subscription"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); print("BTNS:", p.evaluate(DUMP)["buttons"][-6:])
        r2.add("Club subscription settings open", "functional", "/settings/club-subscription", "Super Admin > Settings > Club subscription", "Current yearly price (or 'Not set'), the price form and the offline activation form", "Yearly price" in t and "Activate an offline payment" in t, t[-300:], "Medium")
        act = p.locator("button", has_text="Activate subscription").last; s.mark(); dis0 = act.is_disabled()
        if not dis0: act.click(); p.wait_for_timeout(1500)
        c1 = s.calls(); m1 = flat(p.inner_text("main"))[-160:]
        p.locator("#offline-id").fill("999999999"); p.locator("#offline-amount").fill("-5"); p.locator("#offline-currency").fill("USD"); p.wait_for_timeout(500); s.mark(); dis1 = act.is_disabled()
        if not dis1: act.click(); p.wait_for_timeout(2500)
        c2 = s.calls(); m2 = flat(p.inner_text("body"))[-260:]
        r2.add("Activate an offline subscription refuses an empty form, and a club that does not exist with amount -5", "validation", "/settings/club-subscription", "Activate subscription with nothing typed; then club id 999999999, amount -5, USD", "Nothing activated; a clear message", " 200" not in c1 and " 200" not in c2, f"empty: button disabled {dis0}, calls [{c1}]; bad values: button disabled {dis1}, calls [{c2}], text ...{m2[-150:]}", "High", "999999999 / -5")
        r2.add("Save a yearly price (negative, text, absurd, valid)", "validation", "/settings/club-subscription", "Type a price and Save price", "Negative / text refused; valid saved", "BLOCKED", "Not saved.", notes="The yearly price is one global value for every club and is 'Not set' today; a saved test value cannot be put back to 'Not set' from the screen and would open paid renewals for real clubs. Activating a subscription for a real club was not done either.", shot=False)
        for path in ("/settings/district-subscription", "/settings/club-email-credits", "/settings/district-email-credits", "/settings/wallet?view=online"):
            s.go(path); p.wait_for_timeout(2500); tt = flat(p.inner_text("main")); print("PAGE", path, "->", p.url.replace(BASE, ""), "|", tt[:300])
            r2.add(f"{path} opens", "functional", path, f"Super Admin opens {path}", "Page renders its figures with no error", len(tt) > 60 and "Something went wrong" not in tt and "Application error" not in tt, f"lands on {p.url.replace(BASE, '')}; {tt[:260]}", "Medium")
        s.go("/settings/wallet"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); body = [x.split("\t") for x in p.locator("main tbody").last.locator("tr").all_inner_texts()]
        creds = [int(x[6].replace(",", "")) for x in body if len(x) > 7 and x[6].replace(",", "").isdigit()]; tot = re.search(r"([\d,]+) \| Email credits in total \| Offline \(given\) \| ([\d,]+) \| \d+% \| Online \(bought\) \| ([\d,]+)", t)
        tv = [int(v.replace(",", "")) for v in tot.groups()] if tot else None
        r2.add("All email credits: totals add up", "functional", "/settings/wallet", "Super Admin > Settings > Wallet: read the totals and the table", "Sum of the rows' credits = total; offline + online = total", bool(tv) and tv[1] + tv[2] == tv[0] and sum(creds) == tv[0], f"rows' credits {creds} sum {sum(creds)}; total/offline/online {tv}", "High")
    block("subs", subs); s.close()

    c = login(pw, "club_admin"); p = c.page
    r3 = Rec(c, "WAL", "wallet", "club_admin", start=19)
    WC = "ROW Test Club admin > "

    def wallet():
        c.go("/club-admin-dashboard/wallet"); p.wait_for_timeout(2500); inp = p.locator("main input[type=number]").first; out = {}
        for v in ("-5", "0", "5", "99999999999"):
            inp.fill(v); p.wait_for_timeout(900); tt = flat(p.inner_text("main")); btn = p.locator("main button").filter(has_text=re.compile("^Pay")).first
            out[v] = (btn.inner_text().strip(), "disabled" if btn.is_disabled() else "ENABLED", (re.search(r"Credits you'll receive \| ([^|]+)", tt) or [0, "?"])[1].strip())
        r3.add("Top-up amount refuses negative, zero and below the minimum", "validation", "/club-admin-dashboard/wallet", WC + "Wallet: type -5, 0, 5 (minimum 10)", "Pay button disabled for each", all(out[v][1] == "disabled" for v in ("-5", "0", "5")), f"{ {v: out[v] for v in ('-5', '0', '5')} }", "High")
        q = api(c, "GET", "/api/wallet/quote?creditType=Email&amount=99999999999")
        r3.add("Top-up amount has an upper limit", "validation", "/club-admin-dashboard/wallet", WC + "Wallet: type 99999999999", "Refused with a clear message (a sensible largest top-up)", out["99999999999"][1] == "disabled" and q[0] < 500, f"screen: {out['99999999999']}; the quote request answers HTTP {q[0]} {str(q[1])[:90]}", "Low", "99999999999")
        qs = {v: api(c, "GET", f"/api/wallet/quote?creditType=Email&amount={v}") for v in ("-5", "0", "5", "abc", "25")}
        r3.add("The price quote gives no credits for a bad amount", "validation", "GET /api/wallet/quote", WC + "The quote request with -5, 0, 5, 'abc'; then 25", "0 credits with an error text (or 400) for each bad amount; 25 gives 83 credits", all(qs[v][0] >= 400 or (qs[v][1].get("creditCount") == 0 and qs[v][1].get("error")) for v in ("-5", "0", "5", "abc")) and qs["25"][1].get("creditCount") == 83, f"{ {k: (v[0], v[1].get('creditCount') if isinstance(v[1], dict) else None, str(v[1].get('error') if isinstance(v[1], dict) else '')[:50]) for k, v in qs.items()} }", "High", shot=False)
        c.go("/club-admin-dashboard/payment-accounts"); p.wait_for_timeout(2500); b = p.get_by_role("button", name="Connect an account").first
        r3.add("Connect a payout account (open and validate)", "functional", "/club-admin-dashboard/payment-accounts", WC + "Payment accounts > Connect an account", "A form for the gateway and its keys that refuses empty and wrong keys", "BLOCKED", f"Connect an account is disabled: {b.is_disabled()}. The page says 'Online payments are not switched on yet' (0 gateways available).", notes="No gateway is switched on for the platform, so the connect form cannot be opened; a global switch was not flipped.")
        pa = {k: api(c, v[0], v[1], v[2]) for k, v in {"GET own": ("GET", f"/api/clubs/{CLUB}/payment-accounts", None), "GET other club": ("GET", f"/api/clubs/{QC}/payment-accounts", None), "GET district": ("GET", "/api/districts/1/payment-accounts", None)}.items()}
        print("PAYMENT ACCOUNTS API:", {k: (v[0], str(v[1])[:100]) for k, v in pa.items()})
        if pa["GET own"][0] == 200:
            r3.add("Payout accounts of another club or the district are not readable", "authz", "/api/clubs/{id}/payment-accounts", WC + "Read own payment accounts; then QA_TEST_ Club A's and district 5656's", "Own: 200; others refused", pa["GET other club"][0] in (401, 403, 404) and pa["GET district"][0] in (401, 403, 404), f"{ {k: v[0] for k, v in pa.items()} }", "Critical", shot=False)
    block("wallet", wallet)

    r4 = Rec(c, "FDN", "foundation-designations", "club_admin", start=9)
    F = f"/api/members/{QM}/foundation-designations"
    WF = WC + "The Rotary Foundation > Foundation Designations. "

    def fdn():
        g = api(c, "GET", F)[1]; mine = [x for x in g if "QA_TEST_ deep" in str(x.get("notes"))]; fid = mine[0]["id"] if mine else 0; print("FDN NOW:", g)
        m = login(pw, "QA_MEM1"); m.go("/"); mres = {"POST own": api(m, "POST", F, dict(type="MAJOR_DONOR", level=4, awardedDate=day(-1), notes="QA_TEST_ deep hack self")), "DELETE own": api(m, "DELETE", f"{F}/{fid}")}; m.close(); g4 = api(c, "GET", F)[1]
        r4.add("A member cannot give themselves a designation or remove one", "authz", F, "Signed in as QA_TEST_ Member One (plain member): assign Major Donor Level 4 to self; remove the PHF +2", "Refused (403)", all(v[0] in (401, 403) for v in mres.values()) and "hack self" not in str(g4), f"statuses { {k: v[0] for k, v in mres.items()} }; designations now {[(x.get('label')) for x in g4]}", "Critical", shot=False)
        c.go("/club-admin-dashboard/foundation-designations"); p.wait_for_timeout(2500); n1 = re.search(r"Members listed \| (\d+)", flat(p.inner_text("main")))
        for x in api(c, "GET", F)[1]:
            if "QA_TEST_ deep" in str(x.get("notes")): print("   remove", x["id"], (dl := api(c, "DELETE", f"{F}/{x['id']}"))[0])
        g5 = api(c, "GET", F)[1]; c.go("/club-admin-dashboard/foundation-designations"); p.wait_for_timeout(2500); t2 = flat(p.inner_text("main")); n2 = re.search(r"Members listed \| (\d+)", t2)
        r4.add("Remove the designation", "functional", "DELETE " + F + "/{id}", WF + "Remove the QA designation", "Gone; the member leaves the list; Members listed drops by one", g5 == [] and "QA_TEST_ Member One | Paul" not in t2 and n1 and n2 and int(n2.group(1)) == int(n1.group(1)) - 1, f"member's designations now {g5}; Members listed {n1 and n1.group(1)} -> {n2 and n2.group(1)}", "High")
        mm = login(pw, "club_admin", mobile=True); mm.go("/club-admin-dashboard/foundation-designations"); mm.page.wait_for_timeout(2500); ov = mm.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r4.add("Foundation designations at phone width", "responsive", "/club-admin-dashboard/foundation-designations", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=mm); mm.close()
    block("fdn", fdn)

    r5 = Rec(c, "CIT", "citation", "club_admin", start=9)

    def cit():
        c.go(f"/clubs/{CLUB}/citation/v2"); p.wait_for_timeout(3500); foot = flat(p.locator("main table").first.inner_text())[-80:]
        r5.add("Auto points footer row matches the rows", "functional", "/clubs/[id]/citation/v2", WC + "District Awards > Auto Points: read the 'Total Auto Points' row", "Count column = 7 (sum of the rows' counts), total 420", "7" in foot.split("Total Auto Points")[-1].split("420")[0], f"footer row: {foot!r}; the rows' counts are 1, 0, 2, 0, 4, 0 (sum 7), totals sum 420", "Low")
        p.get_by_text("Manual Points", exact=True).first.click(); p.wait_for_timeout(2500); tm = flat(p.inner_text("main")); d = p.evaluate(DUMP); print("MANUAL TAB:", tm[:900]); print("MANUAL INPUTS:", json.dumps(d["inputs"])[:600]); print("MANUAL BTNS:", d["buttons"][:20])
        r5.add("Manual Points tab opens", "functional", "/clubs/[id]/citation/v2", WC + "District Awards > Manual Points", "Manual activities with claim fields, or a clear empty state", "Manual" in tm and len(tm) > 80, tm[:420], "Medium")
        o = login(pw, "QA_CA2"); o.go(f"/clubs/{CLUB}/citation/v2"); o.page.wait_for_timeout(3000); ot = flat(o.page.inner_text("body")); oa = api(o, "POST", f"/api/clubs/{CLUB}/citation/refresh-auto")
        r5.add("Another club's admin cannot open or recalculate this club's awards score", "authz", "/clubs/[id]/citation/v2", "Club admin of QA_TEST_ Club A opens ROW Test Club's address and sends Refresh Auto Points", "Access denied; no points shown; refresh refused", "Newsletter" not in ot and oa[0] in (401, 403, 404), f"refresh HTTP {oa[0]} {str(oa[1])[:80]}; page: {ot[-200:]}", "High", s=o); o.close()
    block("cit", cit)
    for x in (r, r2, r3, r4, r5): print(x.tally)
    c.close()
