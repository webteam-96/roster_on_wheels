"""Email credits (Super Admin credit management, QA district 484 at district level: no club admin, so no email goes out),
wallet top-up quote (no order paid), Foundation designations (QA member 2219), citation totals, subscription and payout screens.
usage: python cr1.py"""
import json
from common import *
from dlg import DUMP

QD, QC, QM = 484, 31766, 2219
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
CM = "/api/credit-management"
TX = f"QA_TEST_ deep credit {STAMP}"
day = lambda n: time.strftime("%Y-%m-%d", time.gmtime(time.time() + n * 86400))
ST = {}


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


with sync_playwright() as pw:
    for g in ("CRE", "WAL", "FDN", "CIT", "SUB", "PAY"): R.remove(f"DEEP-MNY-{g}-")
    s = Session(pw, "super_admin"); p = s.page; s.go("/settings/wallet?view=offline"); p.wait_for_timeout(2500)
    r = Rec(s, "CRE", "credit-management", "super_admin")
    W = "Super Admin > Settings > Wallet > Offline. "
    live = lambda: one(f"select count(*) from club_credits where fk_district_id={QD} and coalesce(isdeleted,0)=0")

    def credits():
        form = dict(FkDistrictId=QD, FkClubId=0, CreditType="Email", CreditCount=50, ToDate=day(60), TransactionId=TX, PaymentDate=day(0))
        print("COLS:", " ".join(l.split("|")[1].strip() for l in sql("show columns from club_credits").split("\n")[3:-1]))
        for label, over, sev in [("a negative count -50", dict(CreditCount=-50), "High"), ("zero credits", dict(CreditCount=0), "Medium"), ("a text count", dict(CreditCount="abc"), "Medium"), ("an absurd count 2000000000", dict(CreditCount=2000000000), "Medium"),
                                 ("an expiry date in the past", dict(ToDate="2020-01-01"), "Medium"), ("a credit type that does not exist", dict(CreditType="Banana"), "Medium"), ("a district that does not exist", dict(FkDistrictId=99999999), "High"),
                                 ("a 300 character transaction id", dict(TransactionId="QA_TEST_ deep credit " + "x" * 300), "Low")]:
            n0 = one("select count(*) from club_credits"); x = api(s, "POST", CM, form=dict(form, **over)); n1 = one("select count(*) from club_credits")
            r.add(f"Add Credits refuses {label}", "validation", "POST " + CM, W + f"The Add Credit request for district QA_TEST_9901 with {label}", "Refused (400); nothing saved", x[0] >= 400 and n0 == n1, f"HTTP {x[0]} {str(x[1])[:170]}; row saved: {n0 != n1}", sev, str(over)[:100], shot=False)
            if n0 != n1:
                i = one("select max(pk_credit_id) from club_credits"); print("   probe saved -> delete", i, api(s, "DELETE", f"{CM}/{i}")[0])
        b0 = api(s, "GET", f"{CM}/district/{QD}/balance"); print("BALANCE BEFORE:", b0)
        x = api(s, "POST", CM, form=form); x2 = (0, "not sent"); print("ADD", x)
        rows = sql(f"select * from club_credits where fk_district_id={QD} and coalesce(isdeleted,0)=0"); print(rows[:1500])
        ids = [int(v) for v in sql(f"select pk_credit_id from club_credits where fk_district_id={QD} and coalesce(isdeleted,0)=0").split() if v.isdigit()]; ST["ids"] = ids
        b1 = api(s, "GET", f"{CM}/district/{QD}/balance"); print("BALANCE AFTER:", b1)
        r.add("Add 50 email credits to the QA district", "functional", "POST " + CM, W + "Add Credits: district QA_TEST_9901, district level, 50, expiry in 60 days, transaction id", "One credit record; balance up by 50", x[0] < 300 and len(ids) == 1, f"first HTTP {x[0]} {str(x[1])[:100]}; second HTTP {x2[0]} {str(x2[1])[:100]}; live records for the district: {len(ids)}; balance before {str(b0[1])[:80]} after {str(b1[1])[:120]}", "Medium", shot=False)
        if not ids: return
        i = ids[0]
        s.go("/settings/wallet?view=offline"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); shown = "QA_TEST_9901" in t or "9901" in t
        r.add("The credit shows in the Credits list", "functional", "/settings/wallet?view=offline", W + "Reload the page", "A row for district QA_TEST_9901 with credited, current and expiry", shown, t[t.find("DISTRICT\tCLUB"):][:420], "High")
        e = api(s, "PUT", f"{CM}/{i}", form=dict(CreditCount=80, ToDate=day(90), TransactionId=TX + " edited", PaymentDate=day(0))); row = flat(sql(f"select CreditCount, UsedCount, ToDate, TransactionId from club_credits where pk_credit_id={i}"))
        r.add("Edit the credit (count 80, later expiry, transaction id)", "functional", "PUT " + CM + "/{id}", W + "Edit on the QA row: 80 credits, expiry in 90 days", "Saved values read back", e[0] < 300 and "edited" in row and "80" in row, f"HTTP {e[0]} {str(e[1])[:100]}; row {row[-150:]}", "High", shot=False)
        en = api(s, "PUT", f"{CM}/{i}", form=dict(CreditCount=-5, ToDate=day(90), TransactionId=TX + " edited")); row2 = flat(sql(f"select CreditCount from club_credits where pk_credit_id={i}"))
        r.add("Edit refuses a negative count", "validation", "PUT " + CM + "/{id}", W + "Edit: -5 credits", "Refused; count unchanged", en[0] >= 400 and "-5" not in row2, f"HTTP {en[0]} {str(en[1])[:120]}; count now {row2[-30:]}", "High", shot=False)
        if "-5" in row2: print("   restore count", api(s, "PUT", f"{CM}/{i}", form=dict(CreditCount=80, ToDate=day(90), TransactionId=TX + " edited"))[0])
        D = f"{CM}/{i}/deduct"
        bad = {k: api(s, "POST", D, v) for k, v in {"-5": dict(count=-5, reason="QA_TEST_ deep"), "0": dict(count=0, reason="QA_TEST_ deep"), "more than the balance (9999)": dict(count=9999, reason="QA_TEST_ deep"), "no reason": dict(count=1, reason="")}.items()}
        bal = flat(sql(f"select CreditCount, UsedCount from club_credits where pk_credit_id={i}"))
        r.add("Deduct refuses negative, zero, more than the balance, and no reason", "validation", "POST " + D, W + "Deduct credits used outside ROW: -5; 0; 9999; 1 with no reason", "Each refused; balance unchanged", all(v[0] >= 400 for v in bad.values()), f"{ {k: (v[0], str(v[1])[:60]) for k, v in bad.items()} }; record {bal[-40:]}", "High", shot=False)
        b_before = api(s, "GET", f"{CM}/district/{QD}/balance")[1]
        ok = api(s, "POST", D, dict(count=30, reason="QA_TEST_ deep deduct " + XSS)); h = api(s, "GET", f"{CM}/{i}/history"); b_after = api(s, "GET", f"{CM}/district/{QD}/balance")[1]
        print("HISTORY:", str(h[1])[:700])
        r.add("Deduct 30 credits; balance and history add up", "functional", "POST " + D, W + "Deduct 30 with a reason; open History", "Balance before - 30 = balance after; the history lists the credit and the deduction", ok[0] < 300 and isinstance(ok[1], dict) and (ok[1].get("balanceBefore") or 0) - (ok[1].get("balanceAfter") or 0) == 30 and "QA_TEST_ deep deduct" in str(h[1]), f"HTTP {ok[0]} {str(ok[1])[:140]}; district balance {str(b_before)[:70]} -> {str(b_after)[:70]}; history entries {len(h[1]) if isinstance(h[1], list) else str(h[1])[:80]}", "High", shot=False)
        s.go("/settings/wallet?view=offline"); p.wait_for_timeout(3000); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        ex = p.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); return [r.status, (await r.text()).slice(0, 3000)]; }""", f"{CM}?districtId={QD}&page=1&pageSize=20")
        r.add("Filter the list by district", "functional", "GET " + CM + "?districtId=", W + "Choose district QA_TEST_9901 in the filter", "Only that district's credit", ex[0] == 200 and '"totalCount":1' in ex[1].replace(" ", ""), f"HTTP {ex[0]} {ex[1][:260]}; injected img on page: {imgs}", "Medium")
        o = Session(pw, "club_admin"); o.go("/")
        res = {"GET list": api(o, "GET", CM), "POST add": api(o, "POST", CM, form=dict(FkDistrictId=1, FkClubId=CLUB, CreditType="Email", CreditCount=1000, ToDate=day(60), TransactionId="QA_TEST_ deep credit hack")), "PUT edit": api(o, "PUT", f"{CM}/{i}", form=dict(CreditCount=1, ToDate=day(1))),
               "POST deduct": api(o, "POST", D, dict(count=1, reason="QA_TEST_ hack")), "DELETE": api(o, "DELETE", f"{CM}/{i}"), "GET other district balance": api(o, "GET", f"{CM}/district/{QD}/balance"), "GET other club balance": api(o, "GET", f"{CM}/club/{QC}/balance"), "GET history": api(o, "GET", f"{CM}/{i}/history")}
        hk = one("select count(*) from club_credits where TransactionId like 'QA_TEST_ deep credit hack%'")
        r.add("A club admin cannot give itself credits or touch another district's", "authz", CM, "Signed in as ROW Test Club admin: list, add 1000 credits to own club, edit / deduct / delete / read the QA district's credit and balances", "Every call refused (403)", all(v[0] in (401, 403, 404) for v in res.values()) and hk == "0", f"statuses { {k: v[0] for k, v in res.items()} }; hack rows {hk}", "Critical", shot=False, s=o); o.close()
        dl = api(s, "DELETE", f"{CM}/{i}"); left = live(); b_end = api(s, "GET", f"{CM}/district/{QD}/balance")[1]
        r.add("Delete the QA credit", "functional", "DELETE " + CM + "/{id}", W + "Delete on the QA row and confirm", "Record gone; district balance back to its start", dl[0] < 300 and left == "0", f"HTTP {dl[0]} {str(dl[1])[:100]}; live records for the district: {left}; balance now {str(b_end)[:90]} (start {str(b0[1])[:60]})", "High", shot=False)
    block("credits", credits)
    print("CREDIT LEFT:", live(), "| usage rows:", one(f"select count(*) from club_credit_usage_history where fk_district_id={QD}"))

    # ---- Super Admin subscription screens: view + validation only, nothing saved
    r2 = Rec(s, "SUB", "subscriptions", "super_admin")

    def subs():
        s.go("/settings/club-subscription"); p.wait_for_timeout(2500); t = flat(p.inner_text("main")); s.mark()
        p.get_by_role("button", name="Activate subscription").click(); p.wait_for_timeout(1500); m1 = flat(p.inner_text("main"))[-200:]; c1 = s.calls()
        p.locator("#offline-id").fill("999999999"); p.locator("#offline-amount").fill("-5"); p.locator("#offline-currency").fill("USD"); s.mark()
        p.get_by_role("button", name="Activate subscription").click(); p.wait_for_timeout(2000); m2 = flat(p.inner_text("main"))[-220:]; c2 = s.calls()
        r2.add("Activate an offline subscription refuses an empty form and a club that does not exist with amount -5", "validation", "/settings/club-subscription", "Super Admin > Settings > Club subscription: Activate subscription with nothing typed; then club id 999999999, amount -5", "Nothing activated; clear message", "200" not in c1 and " 200" not in c2, f"empty: calls [{c1}] text ...{m1[-110:]}; bad: calls [{c2}] text ...{m2[-140:]}", "High", "999999999 / -5")
        s.mark(); p.locator("#amount").fill("-5"); p.locator("#currency").fill("USD"); price_btn = p.get_by_role("button", name="Save price"); dis = price_btn.is_disabled()
        r2.add("Yearly price: page opens and shows the current price", "functional", "/settings/club-subscription", "Super Admin > Settings > Club subscription", "Current yearly price (or 'Not set') and the price form", "Yearly price" in t, t[:260] + f"; Save price disabled with -5 typed: {dis}", "Medium")
        r2.add("Save a yearly price (negative, text, absurd, valid)", "validation", "/settings/club-subscription", "Type a price and Save price", "Negative / text refused; valid saved", "BLOCKED", "Not saved.", notes="The yearly price is one global value for every club and is 'Not set' today; a saved test value cannot be put back to 'Not set' from the screen and would open paid renewals for real clubs. Activating a subscription for a real club was not done either.", shot=False)
        for path in ("/settings/district-subscription", "/settings/club-email-credits", "/settings/district-email-credits"):
            s.go(path); p.wait_for_timeout(2500); tt = flat(p.inner_text("main")); print("PAGE", path, "->", p.url.replace(BASE, ""), "|", tt[:330])
            r2.add(f"{path} opens", "functional", path, f"Super Admin opens {path}", "Page renders its figures with no error", len(tt) > 60 and "Something went wrong" not in tt and "Application error" not in tt, tt[:300], "Medium")
    block("subs", subs); s.close()

    # ---- club admin: wallet quote, subscription, payment accounts, website purchase
    c = Session(pw, "club_admin"); p = c.page
    r3 = Rec(c, "WAL", "wallet", "club_admin")
    WC = "ROW Test Club admin > "

    def wallet():
        c.go("/club-admin-dashboard/wallet"); p.wait_for_timeout(2500); t = flat(p.inner_text("main")); bal = re.search(r"Email balance \| ([\d,]+)", t)
        sqlbal = one(f"select coalesce(sum(CreditCount-UsedCount),0) from club_credits where fk_club_id={CLUB} and CreditType='Email' and coalesce(isdeleted,0)=0 and ToDate>=curdate()")
        r3.add("Wallet shows the club's email balance", "functional", "/club-admin-dashboard/wallet", WC + "Wallet & Credits", "Email balance = unexpired credits minus used, from the database", bool(bal) and bal.group(1).replace(",", "") == sqlbal, f"page {bal.group(1) if bal else None}; SQL {sqlbal}; {t[:200]}", "High")
        inp = p.locator("main input[type=number]").first; out = {}
        for v in ("-5", "0", "5", "10.555", "99999999999", "25"):
            inp.fill(v); p.wait_for_timeout(900); tt = flat(p.inner_text("main")); btn = p.locator("main button").filter(has_text=re.compile("^Pay")).first
            out[v] = (btn.inner_text().strip(), btn.is_disabled(), (re.search(r"Credits you'll receive \| ([^|]+)", tt) or [0, "?"])[1].strip(), (re.search(r"Total payable \| ([^|]+)", tt) or [0, "?"])[1].strip())
        print("WALLET INPUTS:", out)
        okv = out["25"]
        r3.add("Top-up amount: order summary adds up for 25", "functional", "/club-admin-dashboard/wallet", WC + "Wallet: type 25", "Credits = 25 / 0.30 = 83; amount + tax = total payable 25.00", "83" in okv[2] and "25.00" in okv[3], f"25 -> button '{okv[0]}', credits {okv[2]}, total {okv[3]}", "High")
        r3.add("Top-up amount refuses negative, zero, below the minimum and an absurd amount", "validation", "/club-admin-dashboard/wallet", WC + "Wallet: type -5, 0, 5 (minimum 10), 99999999999", "Pay button disabled or a clear message for each", all(out[v][1] for v in ("-5", "0", "5", "99999999999")), f"(button text, disabled, credits, total): { {v: out[v] for v in ('-5', '0', '5', '10.555', '99999999999')} }", "High")
        q = {v: api(c, "GET", f"/api/wallet/quote?creditType=Email&amount={v}") for v in ("-5", "0", "5", "abc", "99999999999", "25")}; print("QUOTE:", {k: (v[0], str(v[1])[:120]) for k, v in q.items()})
        r3.add("The price quote refuses bad amounts on the server", "validation", "GET /api/wallet/quote", WC + "The quote request with -5, 0, 5, 'abc', 99999999999", "Each refused (400); 25 gives 83 credits", all(q[v][0] >= 400 for v in ("-5", "0", "5", "abc", "99999999999")) and q["25"][0] == 200, f"{ {k: (v[0], str(v[1])[:70]) for k, v in q.items()} }", "High", shot=False)
        n0 = one("select count(*) from club_credits")
        bad = {k: api(c, "POST", "/api/wallet/create-order", v) for k, v in {"amount -5": dict(scope="club", clubId=CLUB, districtId=0, creditType="Email", amount=-5), "amount 1 (below minimum)": dict(scope="club", clubId=CLUB, districtId=0, creditType="Email", amount=1),
                                                                             "another club (QA Club A)": dict(scope="club", clubId=QC, districtId=0, creditType="Email", amount=10), "the district scope": dict(scope="district", clubId=0, districtId=1, creditType="Email", amount=10)}.items()}
        r3.add("A top-up order is refused for a bad amount, for another club and for the district", "authz", "POST /api/wallet/create-order", WC + "The Pay request with amount -5; amount 1; for QA_TEST_ Club A; for district 5656", "400 for the amounts, 403 for the other club and the district; no credits added", all(v[0] >= 400 for v in bad.values()) and one("select count(*) from club_credits") == n0, f"{ {k: (v[0], str(v[1])[:70]) for k, v in bad.items()} }", "Critical", shot=False)
        r3.add("Buy credits (pay the order)", "functional", "/club-admin-dashboard/wallet", WC + "Wallet: Pay $10.00", "Checkout in test mode; credits added after payment", "BLOCKED", "Not paid.", notes="No real purchase allowed; the page does not say whether the gateway is in test mode before the order is created. Earlier wallet history shows a 'sim_' transaction (33 credits for $10.00 on 4 Nov), i.e. a simulated gateway was live then.", shot=False)
        for path, must in (("/club-admin-dashboard/subscription", "Club subscription"), ("/club-admin-dashboard/website-purchase", "Website"), ("/club-admin-dashboard/payment-accounts", "Payment accounts")):
            c.go(path); p.wait_for_timeout(2500); tt = flat(p.inner_text("main")); print("PAGE", path, "|", tt[:260])
            r3.add(f"{path} opens (view only)", "functional", path, WC + path, f"'{must}' and the current state; no purchase started", must in tt, tt[:300], "Medium")
        c.go("/club-admin-dashboard/subscription"); p.wait_for_timeout(2000); b = p.get_by_role("button", name="Renew for one year")
        r3.add("Renew is not offered while no price is published", "validation", "/club-admin-dashboard/subscription", WC + "Subscription: Renew for one year", "Button disabled with the reason shown", b.is_disabled(), f"disabled: {b.is_disabled()}", "High")
        c.go("/club-admin-dashboard/payment-accounts"); p.wait_for_timeout(2000); c.mark(); p.get_by_role("button", name="Connect an account").first.click(); p.wait_for_timeout(1500)
        d = p.locator("[role=dialog]:visible"); dt = flat(d.last.inner_text()) if d.count() else flat(p.inner_text("main"))[:400]; print("CONNECT DIALOG:", dt[:700]); print("DIALOG INPUTS:", json.dumps(p.evaluate(DUMP)["inputs"])[:900])
        sv = d.last.get_by_role("button", name=re.compile("^(Save|Connect|Verify|Add)")) if d.count() else p.get_by_role("button", name="zzz")
        if sv.count():
            dis = sv.last.is_disabled()
            if not dis: sv.last.click(); p.wait_for_timeout(1500)
            r3.add("Connect an account refuses an empty form", "validation", "/club-admin-dashboard/payment-accounts", WC + "Payment accounts > Connect an account > save with nothing typed", "Not saved; fields required", dis or (d.count() and d.last.is_visible() and not [a for a in c.api if a.startswith("POST") and " 20" in a]), f"save disabled: {dis}; calls {c.calls()}; dialog: {dt[:240]}", "High")
        else:
            r3.add("Connect an account", "functional", "/club-admin-dashboard/payment-accounts", WC + "Payment accounts > Connect an account", "A form for the gateway and its keys", "BLOCKED", f"No form opens: {dt[:260]}", notes="The page says online payments are not switched on yet (0 gateways available); connecting needs real gateway keys, which were not used.", shot=False)
        acc = one(f"select count(*) from information_schema.tables where table_schema=database() and table_name like '%payment_account%'")
        print("payment account tables:", acc)
    block("wallet", wallet)

    # ---- Foundation designations (QA member 2219 only)
    r4 = Rec(c, "FDN", "foundation-designations", "club_admin")
    F = f"/api/members/{QM}/foundation-designations"
    WF = WC + "The Rotary Foundation > Foundation Designations. "

    def fdn():
        g0 = api(c, "GET", F); print("FDN BEFORE:", g0[0], str(g0[1])[:300])
        c.go("/club-admin-dashboard/foundation-designations"); p.wait_for_timeout(2500); t0 = flat(p.inner_text("main")); n0 = re.search(r"Members listed \| (\d+)", t0)
        bad = {k: api(c, "POST", F, v) for k, v in {"type 'BANANA'": dict(type="BANANA", level=1, awardedDate=day(-1)), "PHF level 99": dict(type="PHF", level=99, awardedDate=day(-1)), "PHF level -1": dict(type="PHF", level=-1, awardedDate=day(-1)), "a date next year": dict(type="PHF", level=0, awardedDate=day(400)),
                                                   "no date": dict(type="PHF", level=0), "year 1800": dict(type="PHF", level=0, awardedDate="1800-01-01"), "notes of 600 characters": dict(type="PHF", level=0, awardedDate=day(-1), notes="x" * 600), "Bequest Society with a level": dict(type="BEQUEST_SOCIETY", level=2, awardedDate=day(-1))}.items()}
        g1 = api(c, "GET", F)
        r4.add("Assign refuses a wrong type, level, date and long notes", "validation", "POST " + F, WF + "The Assign request for QA_TEST_ Member One with: " + ", ".join(bad), "Each refused (400); nothing saved", all(v[0] >= 400 for v in bad.values()) and str(g1[1]) == str(g0[1]), f"{ {k: v[0] for k, v in bad.items()} }; e.g. {str(bad['PHF level 99'][1])[:80]}", "High", shot=False)
        # through the screen
        p.locator("main select").last.select_option(label="QA_TEST_ Member One"); p.wait_for_timeout(1500); print("ASSIGN PANEL:", flat(p.inner_text("main"))[-700:]); print("PANEL INPUTS:", json.dumps(p.evaluate(DUMP)["inputs"])[-900:]); print("BTNS:", p.evaluate(DUMP)["buttons"][-8:])
        ok = api(c, "POST", F, dict(type="PHF", level=2, awardedDate=day(-2), notes="QA_TEST_ deep designation " + XSS)); dup = api(c, "POST", F, dict(type="PHF", level=2, awardedDate=day(-2), notes="QA_TEST_ deep designation dup"))
        g2 = api(c, "GET", F); print("FDN AFTER ADD:", str(g2[1])[:400])
        c.go("/club-admin-dashboard/foundation-designations"); p.wait_for_timeout(2500); t1 = flat(p.inner_text("main")); n1 = re.search(r"Members listed \| (\d+)", t1); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r4.add("Assign Paul Harris Fellow +2 to the QA member (sent twice)", "functional", "POST " + F, WF + "Assign: QA_TEST_ Member One, Paul Harris Fellow +2, reached two days ago, notes with script text; send again", "Saved once (the repeat refused 409); the member joins the list; Members listed goes up by one", ok[0] < 300 and dup[0] == 409 and "QA_TEST_ Member One" in t1 and n0 and n1 and int(n1.group(1)) == int(n0.group(1)) + 1 and imgs == 0, f"HTTP {ok[0]} {str(ok[1])[:80]}; repeat HTTP {dup[0]}; Members listed {n0 and n0.group(1)} -> {n1 and n1.group(1)}; injected img {imgs}", "High")
        rows = g2[1] if isinstance(g2[1], list) else (g2[1].get("items") or g2[1].get("designations") or []) if isinstance(g2[1], dict) else []
        mine = [x for x in rows if "QA_TEST_ deep" in str(x.get("notes"))]; ST["fd"] = mine[0]["id"] if mine else None
        o = Session(pw, "QA_CA2"); o.go("/")
        res = {"GET member": api(o, "GET", F), "POST": api(o, "POST", F, dict(type="MAJOR_DONOR", level=1, awardedDate=day(-1), notes="QA_TEST_ deep hack")), "DELETE": api(o, "DELETE", f"{F}/{ST['fd']}"), "GET club list": api(o, "GET", f"/api/clubs/{CLUB}/foundation-designations")}
        g3 = api(c, "GET", F)
        r4.add("Another club's admin cannot read or change these designations", "authz", F, "Signed in as the club admin of QA_TEST_ Club A: read, assign, remove for a ROW Test Club member; read the club list", "All refused (403)", all(v[0] in (401, 403, 404) for v in res.values()) and "hack" not in str(g3[1]), f"statuses { {k: v[0] for k, v in res.items()} }", "Critical", shot=False, s=o); o.close()
        m = Session(pw, "QA_MEM1"); m.go("/"); mres = {"POST own": api(m, "POST", F, dict(type="MAJOR_DONOR", level=4, awardedDate=day(-1), notes="QA_TEST_ deep hack self")), "DELETE own": api(m, "DELETE", f"{F}/{ST['fd']}")}; g4 = api(c, "GET", F)
        r4.add("A member cannot give themselves a designation", "authz", F, "Signed in as QA_TEST_ Member One (plain member): assign Major Donor Level 4 to self; remove the PHF", "Refused (403)", all(v[0] in (401, 403) for v in mres.values()) and "hack self" not in str(g4[1]), f"statuses { {k: v[0] for k, v in mres.items()} }", "Critical", shot=False, s=m); m.close()
        if "hack" in str(g4[1]): print("   !! hack designation saved:", str(g4[1])[:500])
        dl = api(c, "DELETE", f"{F}/{ST['fd']}"); g5 = api(c, "GET", F); c.go("/club-admin-dashboard/foundation-designations"); p.wait_for_timeout(2500); t2 = flat(p.inner_text("main")); n2 = re.search(r"Members listed \| (\d+)", t2)
        r4.add("Remove the designation", "functional", "DELETE " + F + "/{id}", WF + "Remove the QA designation", "Gone; member leaves the list; Members listed back to the start", dl[0] < 300 and str(g5[1]) == str(g0[1]) and n2 and n0 and n2.group(1) == n0.group(1), f"HTTP {dl[0]}; member's designations now {str(g5[1])[:80]}; Members listed {n2 and n2.group(1)}", "High")
        mm = Session(pw, "club_admin", mobile=True); mm.go("/club-admin-dashboard/foundation-designations"); mm.page.wait_for_timeout(2500); ov = mm.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r4.add("Foundation designations at phone width", "responsive", "/club-admin-dashboard/foundation-designations", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=mm); mm.close()
    block("fdn", fdn)

    # ---- citation / district awards scoring (read + totals)
    r5 = Rec(c, "CIT", "citation", "club_admin")

    def cit():
        c.go(f"/clubs/{CLUB}/citation/v2"); p.wait_for_timeout(3500); t = flat(p.inner_text("main"))
        rows = [x.split("\t") for x in p.locator("main tbody tr").all_inner_texts()]; tot = [int(x[-1]) for x in rows if len(x) >= 8 and x[0].strip().isdigit() and x[-1].strip().isdigit()]
        calc = [(x[2], x[4], x[5], x[-1]) for x in rows if len(x) >= 8 and x[0].strip().isdigit()]
        wrong = [x for x in calc if x[1].isdigit() and x[2].isdigit() and x[3].isdigit() and int(x[1]) * int(x[2]) != int(x[3])]
        g = re.search(r"Grand total \| ([\d,]+) \| Auto points \| ([\d,]+) \| Manual points \| ([\d,]+)", t); gv = [int(v.replace(",", "")) for v in g.groups()] if g else None
        r5.add("District awards: auto points add up", "functional", f"/clubs/[id]/citation/v2", WC + "District Awards (citation) > Auto Points", "Each row total = base points x count; sum of rows = Auto points card; Grand total = auto + manual", bool(gv) and sum(tot) == gv[1] and gv[0] == gv[1] + gv[2] and not wrong, f"rows (activity, base, count, total) {calc}; sum {sum(tot)}; cards grand/auto/manual {gv}; rows where base x count != total: {wrong}", "High")
        foot = re.search(r"Total Auto Points \| ?([^|]*)", t)
        r5.add("Auto points footer row", "functional", f"/clubs/[id]/citation/v2", WC + "Read the footer row of the Auto Points table", "Footer count and total match the rows", bool(foot) and str(sum(tot)) in foot.group(1) and not foot.group(1).strip().startswith("0\t"), f"footer: {foot.group(1) if foot else None!r}; rows' counts sum {sum(int(x[2]) for x in calc if x[2].isdigit())}, totals sum {sum(tot)}", "Low")
        c.mark(); p.get_by_role("button", name="Refresh Auto Points").click(); p.wait_for_timeout(4000); t2 = flat(p.inner_text("main")); g2 = re.search(r"Grand total \| ([\d,]+)", t2)
        r5.add("Refresh Auto Points", "functional", f"/clubs/[id]/citation/v2", WC + "Refresh Auto Points", "Recalculates with no error; same figures when nothing changed", bool(g2) and bool(g) and g2.group(1) == g.group(1), f"calls {c.calls()}; grand total {g and g.group(1)} -> {g2 and g2.group(1)}", "Medium")
        p.get_by_role("button", name="Manual Points").click(); p.wait_for_timeout(2500); tm = flat(p.inner_text("main")); print("MANUAL TAB:", tm[:900]); print("MANUAL INPUTS:", json.dumps(p.evaluate(DUMP)["inputs"])[:700]); print("MANUAL BTNS:", p.evaluate(DUMP)["buttons"][:20])
        ST["manual"] = tm
        r5.add("Manual Points tab opens", "functional", f"/clubs/[id]/citation/v2", WC + "District Awards > Manual Points", "Manual activities with claim fields, or a clear empty state", len(tm) > 80, tm[:420], "Medium")
        o = Session(pw, "QA_CA2"); o.go(f"/clubs/{CLUB}/citation/v2"); o.page.wait_for_timeout(3000); ot = flat(o.page.inner_text("body"))
        r5.add("Another club's admin cannot open this club's awards score", "authz", f"/clubs/[id]/citation/v2", "Club admin of QA_TEST_ Club A opens ROW Test Club's address", "Access denied; no points shown", "Grand total | 420" not in ot and "Newsletter" not in ot, ot[-300:], "High", s=o); o.close()
    block("cit", cit)
    for x in (r, r2, r3, r4, r5): print(x.tally)
    c.close()
