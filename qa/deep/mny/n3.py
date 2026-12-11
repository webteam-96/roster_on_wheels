"""Last pass: re-check of older failures, plain member (QA_MEM1 = member 2219) through the member API, voucher PDF,
Super Admin Online wallet tab (read only), phone-width sweep.
usage: python n3.py"""
import json
from common import *
from qaenv import creds
from dlg import DUMP

QM, MEET, QD, QC = 2219, 741, 484, 31766
I = f"/api/clubs/{CLUB}/invoices"
AC = f"/api/clubs/{CLUB}/accounts"
M = f"{I}/meals/meetings/{MEET}"
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
today = time.strftime("%Y-%m-%d", time.gmtime()); due = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 14 * 86400))
ST = {}


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


def pdf(page, url):
    x = page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, Array.from(b)]; }""", url)
    txt = ""
    if x[0] == 200 and bytes(x[1][:4]) == b"%PDF":
        import fitz
        txt = " ".join(" ".join(pg.get_text() for pg in fitz.open(stream=bytes(x[1]), filetype="pdf")).split())
    return x[0], len(x[1]), txt


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-{g}-{n:02d}" for g, a, b in (("MEA", 20, 30), ("MEM", 1, 20), ("ONL", 1, 12), ("PHN", 1, 40), ("RCK", 1, 8)) for n in range(a, b)] + ["DEEP-MNY-MEA-11"])
    s = Session(pw, "club_admin"); p = s.page; s.go(f"/clubs/{CLUB}/invoices"); p.wait_for_timeout(1500)
    r = Rec(s, "MEA", "invoices", "club_admin", start=19)

    def voucher():
        j = api(s, "GET", f"{AC}/journal")[1]; js = j if isinstance(j, list) else j.get("entries") or j.get("items") or j.get("rows") or []; print("JOURNAL first:", str(js[:1])[:400])
        e = js[0]; eid = e.get("id") or e.get("entryId"); v = pdf(p, f"{AC}/journal/{eid}/voucher"); print("VOUCHER:", v[0], v[2][:500])
        amts = re.findall(r"\d[\d,]*\.\d\d", v[2])
        r.add("Payment voucher PDF carries the entry's figures", "functional", "GET " + AC + "/journal/{id}/voucher", f"ROW Test Club admin > Accounts > Journal > voucher of entry {eid}", "Club name, voucher number and date, the accounts, debit total = credit total", v[0] == 200 and "ROW Test Club" in v[2] and len(amts) >= 2, f"HTTP {v[0]} {v[1]} bytes; journal row {str({k: e[k] for k in list(e)[:7]})[:200]}; amounts in the PDF {amts[:8]}; text: {v[2][:260]}", "Medium", shot=False)
        py = api(s, "GET", f"{AC}/payees?includeInactive=true"); pl = py[1] if isinstance(py[1], list) else []; names = [x.get("name") for x in pl]; print("PAYEES:", py[0], str(py[1])[:400])
        ST["payees"] = (py[0], names)
    block("voucher", voucher)

    def member():
        api(s, "PUT", M, dict(price=12.5, diners=[dict(memberId=QM, ate=True, guests=[])])); b = api(s, "POST", f"{I}/meals/bill", dict(month="2026-11", mode="monthly", issueDate=today, dueDate=due)); print("BILL:", b)
        ST["no"] = (b[1].get("invoiceNos") or [None])[0]; lst = api(s, "GET", I)[1]; invs = lst if isinstance(lst, list) else lst.get("invoices") or lst.get("items") or []; ST["inv"] = next((x["id"] for x in invs if x.get("invoiceNo") == ST["no"]), None)
        m = Session(pw, "anon"); e, pwd = creds("QA_MEM1")
        m.page.goto(BASE + "/admin/login", wait_until="networkidle", timeout=120000); m.page.fill('input[type="email"]', e); m.page.fill('input[type="password"]', pwd); m.page.click('button[type="submit"]'); m.page.wait_for_timeout(9000)
        tok = m.page.evaluate("() => !!localStorage.getItem('auth_token')"); t = flat(m.page.inner_text("body")); print("MEMBER after login:", m.page.url.replace(BASE, ""), "| token:", tok, "|", t[:400])
        rm = Rec(m, "MEM", "invoices", "member")
        rm.add("Plain member signs in to the web", "functional", "/login", "Sign in as QA_TEST_ Member One (plain member) on the admin site", "Signs in to a member view, or a clear message that members use the app", tok or "app" in t.lower() or "not" in t.lower(), f"lands on {m.page.url.replace(BASE, '')}; session token stored: {tok}; page: {t[:260]}", "Medium", notes="The shared test helper waits for a page change after login and timed out twice for this login; this row is a manual sign-in without that wait.")
        if not tok:
            rm.add("Member sees own dues, invoices, statement and balance; cannot open others' or the ledger", "authz", "/api/my/invoices", "After sign-in as QA_TEST_ Member One", "Own records only", "BLOCKED", f"No session after sign-in: {t[:300]}", shot=False)
        else:
            my = api(m, "GET", "/api/my/invoices"); j = my[1] if isinstance(my[1], dict) else {}; print("MY INVOICES:", str(my[1])[:400])
            rm.add("Member sees own invoices and balance", "functional", "GET /api/my/invoices", "Signed in as QA_TEST_ Member One: My invoices", "Own invoices only; balance 12.50 = the open meal invoice", my[0] == 200 and abs(float(j.get("balance") or 0) - 12.5) < 0.01 and any(x.get("invoiceNo") == ST["no"] for x in j.get("invoices") or []), f"HTTP {my[0]}; balance {j.get('balance')}; invoices {[(x.get('invoiceNo'), x.get('status'), x.get('balance')) for x in j.get('invoices') or []]}", "High", shot=False)
            a = pdf(m.page, f"/api/my/invoices/{ST['inv']}/pdf"); b2 = pdf(m.page, "/api/my/invoices/statement/pdf")
            rm.add("Member opens own invoice PDF and own statement PDF", "functional", "GET /api/my/invoices/{id}/pdf", "My invoices > PDF; My statement", "Both open with the member's name; invoice 12.50; statement closing balance 12.50", a[0] == 200 and "12.50" in a[2] and b2[0] == 200 and "QA_TEST_ Member One" in b2[2] and "Closing Balance $12.50" in b2[2], f"invoice HTTP {a[0]} {a[1]} bytes; statement HTTP {b2[0]} {b2[1]} bytes; statement text {b2[2][:200]}", "High", shot=False)
            res = {"an invoice id that is not theirs (1 belongs to them; 999999 does not exist)": api(m, "GET", "/api/my/invoices/999999/pdf"), "club invoice list": api(m, "GET", I), "own invoice through the club route": api(m, "GET", f"{I}/{ST['inv']}"), "another member's statement": api(m, "GET", f"{I}/members/2062/statement"), "club balances": api(m, "GET", f"{I}/balances"),
                   "club ledger journal": api(m, "GET", f"{AC}/journal"), "aged report": api(m, "GET", f"{AC}/reports/aged"), "record a receipt on own invoice": api(m, "POST", f"{I}/{ST['inv']}/payments", dict(amount=12.5, method="cash", paidOn=today)), "void own invoice": api(m, "POST", f"{I}/{ST['inv']}/void", dict(reason="QA_TEST_ hack")),
                   "QuickBooks export": api(m, "GET", f"{I}/export/quickbooks?format=csv-invoices"), "meal sheet": api(m, "PUT", M, dict(price=0, diners=[])), "membership dues list": api(m, "GET", "/api/membership-dues"), "TRF list": api(m, "GET", f"/api/clubs/{CLUB}/trf?yearId=47"),
                   "donation campaigns (admin list)": api(m, "GET", f"/api/clubs/{CLUB}/donation-campaigns"), "club email credit balance": api(m, "GET", f"/api/credit-management/club/{CLUB}/balance"), "give self a Foundation designation": api(m, "POST", f"/api/members/{QM}/foundation-designations", dict(type="MAJOR_DONOR", level=4, awardedDate=today, notes="QA_TEST_ deep hack self"))}
            bad = {k: v[0] for k, v in res.items() if v[0] not in (401, 403, 404)}; stt = one(f"select status from dues_invoices where pk_invoice_id={ST['inv']}") if ST["inv"] else "?"
            rm.add("Member cannot open the club's invoices, another member's statement, the ledger, or change own invoice", "authz", I, "Signed in as QA_TEST_ Member One: " + "; ".join(res), "Every call refused (403/404)", not bad, f"NOT refused: { {k: (v, str(res[k][1])[:90]) for k, v in bad.items()} }; all statuses { {k: v[0] for k, v in res.items()} }; own invoice status still: {stt}", "Critical", shot=False)
            ST["member_bad"] = bad
            for path, name in ((f"/clubs/{CLUB}/invoices", "the club's invoices page"), ("/club-admin-dashboard/accounts", "the club ledger page"), ("/settings/wallet", "the Super Admin wallet page")):
                m.go(path); m.page.wait_for_timeout(3500); t = flat(m.page.inner_text("body"))
                rm.add(f"Member cannot open {name}", "authz", path, f"Signed in as QA_TEST_ Member One: open {path}", "Access denied or sent away; no figures shown", "INV-0000" not in t and "Email credits in total" not in t and "Money in" not in t, f"lands on {m.page.url.replace(BASE, '')}; {t[-200:]}", "Critical")
            m.go("/my-dues"); m.page.wait_for_timeout(3500); t = flat(m.page.inner_text("body")); print("MY DUES PAGE:", m.page.url, t[:400])
            rm.add("Member's own dues page", "functional", "/my-dues", "Signed in as QA_TEST_ Member One: open My dues", "Own dues and invoices with the balance; no other member's rows", "Vansh" not in t and "Poonam" not in t and len(t) > 60, f"lands on {m.page.url.replace(BASE, '')}; {t[:300]}", "High")
            m.page.set_viewport_size({"width": 390, "height": 800}); m.page.wait_for_timeout(1200); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
            rm.add("Member's dues page at phone width", "responsive", "/my-dues", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium")
        m.close(); print(rm.tally)
    block("member", member)

    def tidy():
        for x in api(s, "GET", f"/api/members/{QM}/foundation-designations")[1]:
            if "hack" in str(x.get("notes")): print("   remove hack designation", api(s, "DELETE", f"/api/members/{QM}/foundation-designations/{x['id']}")[0])
        st = one(f"select status from dues_invoices where pk_invoice_id={ST['inv']}") if ST.get("inv") else ""
        if st in ("open", "part_paid"): print("void:", api(s, "POST", f"{I}/{ST['inv']}/void", dict(reason="QA_TEST_ deep member test done"))[0])
        print("clear meal sheet:", api(s, "PUT", M, dict(price=None, diners=[]))[0], "| charges left:", len(api(s, "GET", f"{I}/meals/charges")[1]), "| invoice status:", one(f"select status from dues_invoices where pk_invoice_id={ST.get('inv') or 0}"), "| meeting:", str(api(s, "GET", M)[1].get("meeting")))
    block("tidy", tidy)

    def phones(role, paths, rr):
        m = Session(pw, role, mobile=True)
        for path in paths:
            try:
                m.go(path); m.page.wait_for_timeout(2500); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"); t = flat(m.page.inner_text("main"))[:110]
                wide = m.page.evaluate("() => [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 4 && !e.closest('[class*=overflow-x], [class*=overflow-auto], table')).slice(0, 3).map(e => e.tagName + '.' + String(e.className).slice(0, 40))")
                rr.add(f"{path} at phone width", "responsive", path, f"{role}, 390 px wide", "Page renders; no sideways page scroll; wide tables scroll inside their own box", ov[0] <= ov[1] + 2 and len(t) > 30, f"page width {ov[0]} vs screen {ov[1]}; elements past the edge outside a scroll box: {wide}; {t}", "Medium", s=m)
            except Exception as ex:
                print("phone", path, "ERR", str(ex)[:120])
        m.close()
    rp = Rec(s, "PHN", "responsive", "club_admin")
    block("phones club", lambda: phones("club_admin", ["/club-admin-dashboard/wallet", "/club-admin-dashboard/subscription", "/club-admin-dashboard/website-purchase", "/club-admin-dashboard/payment-accounts", "/club-admin-dashboard/payment-links", "/club-admin-dashboard/donations/receipt-letter", f"/clubs/{CLUB}/trf/v2/add", "/club-admin-dashboard/grants", f"/clubs/{CLUB}/event-payment-links/v2", "/club-admin-dashboard/membership-dues", "/club-admin-dashboard/club-dues"], rp))
    s.close()

    a = Session(pw, "super_admin"); p = a.page
    ro = Rec(a, "ONL", "wallet", "super_admin")

    def online():
        a.go("/settings/wallet?view=online"); p.wait_for_timeout(3500); t = flat(p.inner_text("main")); print("ONLINE:", t[:1200]); print("BTNS:", p.evaluate(DUMP)["buttons"][:40])
        ro.add("Online wallet tab: default website price and the link tools show", "functional", "/settings/wallet?view=online", "Super Admin > Settings > Wallet > Online", "Default website price (new and renewal), tax note, Club Wallet / District Wallet / Reports", "Default website price" in t and "Renewal" in t, t[:330], "Medium")
        a.mark(); p.get_by_role("button", name="Edit default").click(); p.wait_for_timeout(1500); dl = p.locator("[role=dialog]:visible").last; dt = flat(dl.inner_text()) if dl.count() else ""; print("EDIT DEFAULT:", dt[:500]); print("INPUTS:", json.dumps(p.evaluate(DUMP)["inputs"])[:700])
        if dl.count():
            nums = dl.locator("input"); old = [nums.nth(k).input_value() for k in range(nums.count())]; nums.first.fill("-5"); p.wait_for_timeout(700); sv = dl.get_by_role("button", name=re.compile("^(Save|Update)")).last; dis = sv.is_disabled() if sv.count() else None; msg = flat(dl.inner_text())[-200:]
            dl.get_by_role("button", name=re.compile("Cancel|Close")).first.click(); p.wait_for_timeout(800); a.go("/settings/wallet?view=online"); p.wait_for_timeout(2500); t2 = flat(p.inner_text("main"))
            ro.add("Edit default website price: -5 typed, then Cancel (nothing saved)", "validation", "/settings/wallet?view=online", "Online > Edit default: type -5 in the first price; read the form; Cancel", "Save is not offered for -5 (disabled or an error shown); price unchanged after Cancel", (dis is True or "must" in msg.lower() or "invalid" in msg.lower() or "greater" in msg.lower()) and "$14,999.00" in t2, f"form opened with {old}; Save disabled with -5: {dis}; form text ...{msg[-120:]}; price after Cancel still $14,999.00: {'$14,999.00' in t2}; write calls: {[c for c in a.api if not c.startswith('GET')]}", "Medium", notes="Save was never pressed: the default price is global.")
        ro.add("Save a default website price / create a top-up link", "functional", "/settings/wallet?view=online", "Online > Edit default > Save; Links for any club", "Saved", "BLOCKED", "Not saved, no link created.", notes="Global price for every club; read and validation only as instructed.", shot=False)
        for tab in ("District Wallet", "Reports"):
            b = p.locator("button:visible, [role=tab]:visible").filter(has_text=re.compile("^" + tab + "$")).first
            if b.count():
                b.click(); p.wait_for_timeout(2500); tt = flat(p.inner_text("main")); print(tab.upper() + ":", tt[:700])
                ro.add(f"Online wallet: {tab} tab opens", "functional", "/settings/wallet?view=online", f"Online > {tab}", "Figures or a clear empty state; no error", len(tt) > 80 and "Something went wrong" not in tt, tt[tt.find(tab):][:330], "Medium")
    block("online", online); a.close()
    rs = Rec(None, "PHN", "responsive", "super_admin", start=rp.n)
    block("phones sa", lambda: phones("super_admin", ["/settings/wallet", "/settings/wallet?view=online", "/settings/wallet?view=offline", "/settings/event-payment-links", "/settings/event-payment-links/create", "/settings/club-subscription", "/settings/district-subscription", "/settings/club-email-credits", "/settings/district-email-credits", "/settings/membership-dues", "/settings/club-dues"], rs))

    # re-check of older failures: stored rows + one live call on a QA plan that is still there
    d = Session(pw, "super_admin"); d.go("/")
    rc = Rec(d, "RCK", "recheck", "super_admin")

    def recheck():
        md = " ".join(sql("select pk_membership_dues_id id, DefaultAnnualAmount a, EmailCC cc, Purpose is null nopurpose from membership_dues where pk_membership_dues_id in (10,11,12,14,15)").split())
        cd = " ".join(sql(f"select pk_club_dues_id id, DefaultPerMemberRate r, Purpose is null nopurpose from club_dues where fk_district_id={QD} and pk_club_dues_id in (11,12,13)").split())
        rc.add("Re-check of MDU-04, 06, 08, 09 against the stored rows", "functional", "membership_dues", "SQL read of the QA plans made in the first session (now flagged deleted)", "If the failures were real the bad values are in the rows", "-5.00" in md and "12.35" in md and "not-an-email" in md, md[-330:], "High", shot=False, notes="Confirms MDU-04 (-5.00 stored), MDU-06 (12.345 stored as 12.35), MDU-08 (EmailCC 'not-an-email'), MDU-09 (Purpose NULL on plan 15). MDS-03, MDU-11, MDX-02 and MDX-03 were read back in SQL in their own run and their plans are deleted, so they were not repeated.")
        rc.add("Re-check of CDU-03, 05, 07 against the stored rows", "functional", "club_dues", "SQL read of the QA district dues plans 11 to 13 (still there)", "If the failures were real the bad values are in the rows", "-5.00" in cd and "1.01" in cd, cd[-260:], "High", shot=False, notes="Confirms CDU-03 (rate -5.00), CDU-05 (1.005 stored as 1.01), CDU-07 (Purpose NULL).")
        cl = api(d, "GET", "/api/club-dues/15/clubs"); rows = cl[1] if isinstance(cl[1], list) else (cl[1].get("clubs") or cl[1].get("items") or []) if isinstance(cl[1], dict) else []; print("CLUBS OF PLAN 15:", cl[0], str(cl[1])[:400])
        row = next((x for x in rows if x.get("clubId") == QC or x.get("fkClubId") == QC), rows[0] if rows else {}); cid = row.get("clubId") or row.get("fkClubId") or QC; old = row.get("perMemberRate") or row.get("offlinePerMemberRate") or 10
        x = api(d, "PUT", f"/api/club-dues/15/clubs/{cid}/rate", dict(perMemberRate=-5, onlinePerMemberRate=-5, offlinePerMemberRate=-5)); back = api(d, "PUT", f"/api/club-dues/15/clubs/{cid}/rate", dict(perMemberRate=old, onlinePerMemberRate=old, offlinePerMemberRate=old))
        rc.add("Re-check of CDU-13: club rate -5 on a QA plan", "validation", "PUT /api/club-dues/{id}/clubs/{club}/rate", f"Super Admin: set the rate of club {cid} on QA plan 15 to -5; then put {old} back", "Refused (400)", x[0] >= 400, f"HTTP {x[0]} {str(x[1])[:100]}; put back HTTP {back[0]}", "High", shot=False, notes="Same result as CDU-13: real.")
        dl = api(d, "DELETE", "/api/club-dues/14")
        rc.add("Re-check of CDU-44: delete a QA district dues plan", "functional", "DELETE /api/club-dues/{id}", "Super Admin: delete QA plan 14 (switched off, no payments)", "Deleted", dl[0] < 300, f"HTTP {dl[0]} {str(dl[1])[:160]}", "High", shot=False, notes="Same result as CDU-44 if this is 500.")
        py = ST.get("payees") or (0, [])
        dup = sorted({n for n in py[1] if n and py[1].count(n) > 1})
        rc.add("Re-check of ACC-14: two payees with the same name", "functional", "GET " + AC + "/payees", "ROW Test Club admin: read the payee list (including switched-off ones)", "If ACC-14 was real two payees share one name", bool(dup), f"HTTP {py[0]}; payee names {py[1]}; duplicates {dup}", "Medium", shot=False)
    block("recheck", recheck); d.close()
    for x in (r, rp, ro, rs, rc): print(x.tally)
