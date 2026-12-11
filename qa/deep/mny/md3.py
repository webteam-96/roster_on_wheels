"""Club dues from members, part 3: Super Admin member-fee edit, totals, revert, export, pay page, access, phone, delete.
Runs on the QA_TEST_ plan made by md1.py (QA_TEST_ Club A, all QA members, email OFF).
usage: python md3.py b | c"""
import csv, io, json, sys
from common import *
from dlg import DUMP

IDS = json.loads((Path(__file__).parent / "_ids.json").read_text())
D = IDS["keep"]
stage = sys.argv[1]
SAM = f"/settings/membership-dues/{D}/members"
MEM = f"/clubs/31766/membership-dues/v2/{D}/members"
W = "Super Admin > Settings > Club Dues > QA_TEST_ plan > members. "
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
fees = lambda: sql(f"select pk_id, fk_member_profile_id m, CategoryType, AnnualAmount from membership_dues_member_fees where fk_membership_dues_id={D} and isdeleted=0 order by 1")
pay = lambda: sql(f"select pk_id, fk_member_profile_id m, Amount, IsPaid, PaymentStatus, OfflineStatus, isdeleted d from membership_dues_payments where fk_membership_dues_id={D} order by 1")
money = lambda x: [float(v.replace(",", "")) for v in re.findall(r"\$(-?[\d,]+(?:\.\d+)?)", x)]


def msg(p):
    d = p.locator("[role=alertdialog]:visible, [data-sonner-toast], [role=alert]:visible")
    return " / ".join(" ".join(t.split())[:160] for t in d.all_inner_texts() if t.strip())[:300]


def ok(p):
    b = p.get_by_role("button", name="OK", exact=True)
    if b.count(): b.first.click(); p.wait_for_timeout(500)


def totals(p):
    t = flat(p.inner_text("main"))
    shown = money(t.split("Balance due")[1].split("|")[1]) if "Balance due" in t else []
    rows = [flat(x) for x in p.locator("main tbody tr").all_inner_texts()]
    bal = [money(x)[-1] for x in rows if money(x)]
    return t, (shown[0] if shown else None), bal, rows


def menu(p, row, item):
    p.get_by_role("button", name="More actions").nth(row).click(); p.wait_for_timeout(700)
    items = [x.strip() for x in p.get_by_role("menuitem").all_inner_texts()]
    if item:
        p.get_by_role("menuitem").filter(has_text=item).first.click(); p.wait_for_timeout(1200)
    else:
        p.keyboard.press("Escape"); p.wait_for_timeout(600)
    return items


def one(q):
    return sql(q).split("\n")[-2].strip("| ")


def expect_balance():
    f = one(f"select coalesce(sum(AnnualAmount),0) from membership_dues_member_fees where fk_membership_dues_id={D} and isdeleted=0")
    q = one(f"select coalesce(sum(Amount),0) from membership_dues_payments where fk_membership_dues_id={D} and isdeleted=0 and IsPaid=1")
    return float(f) - float(q)


def ag_fee():
    return next((l for l in fees().split("\n") if "| 2217 |" in l), "")


with sync_playwright() as pw:
    if stage == "b":
        R.remove("DEEP-MNY-MDS-")
        s = Session(pw, "super_admin"); p = s.page
        r = Rec(s, "MDS", "membership-dues", "super_admin")
        s.go(SAM); p.wait_for_timeout(2000)
        t, shown, bal, rows = totals(p)
        r.add("Members page totals add up", "functional", SAM, W + "Read the Balance due card and the Annual Balance column (one member paid 100 offline)", "Balance due card = sum of the row balances = SQL (fees minus paid)", shown is not None and abs(shown - sum(bal)) < 0.01 and abs(shown - expect_balance()) < 0.01, f"SQL fees minus paid = {expect_balance()}; card {shown}; rows {bal} sum {sum(bal)}; head: {t[:230]}", "High")
        items = menu(p, 0, None); items_paid = menu(p, 1, None)
        r.add("Email is off: no reminder or receipt action offered", "functional", SAM, W + "Open More actions on an unpaid and on the paid member", "No 'Send Reminder' / 'Send Receipt' while the plan's email switch is off", not any("Remind" in i or "Receipt" in i for i in items + items_paid), f"unpaid member menu: {items}; paid member menu: {items_paid}", "High")
        # edit fee
        menu(p, 0, "Edit Fee"); d = p.evaluate(DUMP); print("EDIT FEE DIALOG:", json.dumps(d)[:1200])
        dl = p.locator("[role=dialog]:visible").last
        num = dl.locator("input[type=number]").first
        res = {}
        for v in ["-5", "99999999999999", "250"]:
            s.mark(); num.fill(v)
            if v == "250": dl.get_by_placeholder("Category type").fill("QA_TEST_ cat")
            dl.get_by_role("button", name=re.compile("^(Save|Update)")).first.click(); p.wait_for_timeout(2500)
            res[v] = (msg(p), [a for a in s.api if not a.startswith("GET")], ag_fee()); ok(p)
            if not dl.is_visible():
                if v != "250": menu(p, 0, "Edit Fee"); dl = p.locator("[role=dialog]:visible").last; num = dl.locator("input[type=number]").first
        for v, sev in (("-5", "High"), ("99999999999999", "Medium")):
            m, calls, row = res[v]
            r.add(f"Member fee edit refuses {v}", "validation", SAM, W + f"More actions > Edit Fee on QA_TEST_ AG Two, amount {v}, save", "Refused (400) with a message; fee not changed to it", not any(" 200" in c for c in calls) and v not in row, f"message: {m}; calls: {calls}; fee row after: {row}", sev, v)
        m, calls, row = res["250"]
        s.go(SAM); p.wait_for_timeout(2000); t, shown, bal, rows = totals(p)
        r.add("Member fee edit: amount 250 and category", "functional", SAM, W + "Edit Fee on QA_TEST_ AG Two: amount 250, category 'QA_TEST_ cat'; save; reload", "SQL fee 250.00 with the category; row shows $250; Balance due card = sum of rows = SQL", "250.00" in row and "QA_TEST_ cat" in row and shown is not None and abs(shown - sum(bal)) < 0.01 and abs(shown - expect_balance()) < 0.01, f"{m}; row: {row}; card {shown}; rows {bal}", "High", "250 / QA_TEST_ cat")
        # revert the offline payment
        s.mark(); its = menu(p, 1, None)
        rv = [i for i in its if "Revert" in i]
        if rv:
            menu(p, 1, rv[0]); dl = p.locator("[role=dialog]:visible").last
            print("REVERT DIALOG:", json.dumps(p.evaluate(DUMP))[:700])
            dl.locator("textarea, input[type=text]").first.fill("QA_TEST_ deep revert " + STAMP)
            dl.get_by_role("button", name="Mark as Unpaid").click(); p.wait_for_timeout(3000)
            m = msg(p); ok(p); pr = pay(); s.go(SAM); p.wait_for_timeout(2000); t, shown, bal, rows = totals(p)
            r.add("Revert an offline payment to unpaid", "functional", SAM, W + "More actions on the paid member > Revert, with a reason", "Payment no longer counts as paid; member back to Unpaid; Balance due = all fees", shown is not None and abs(shown - expect_balance()) < 0.01 and abs(shown - sum(bal)) < 0.01 and "Offline" not in " ".join(rows), f"{m}; payments: {pr[-200:]}; card {shown}; rows {bal}", "High")
        else:
            r.add("Revert an offline payment to unpaid", "functional", SAM, W + "More actions on the paid member", "A Revert action is offered", False, f"menu has no Revert item: {its}", "Medium")
        # export from the club admin list
        c = Session(pw, "QA_CA2"); cp = c.page; c.go("/clubs/31766/membership-dues/v2"); cp.wait_for_timeout(1500); c.mark()
        try:
            with cp.expect_download(timeout=30000) as dlw:
                cp.get_by_role("button", name="Download CSV report").first.click()
            f = dlw.value; path = f.path(); raw = Path(path).read_bytes(); txt = raw.decode("utf-8-sig", "replace")
            names = [n for n in ("AG Two", "Club Admin Two", "District Admin Two") if n in txt]
            r.add("Dues report downloads with every member", "functional", "/clubs/[id]/membership-dues/v2", "Club admin of QA_TEST_ Club A > Club Dues > Download CSV report", "A file downloads with the 3 members and their amounts (250, 100, 100)", len(names) == 3 and "250" in txt, f"{f.suggested_filename} {len(raw)} bytes; members found {names}; first lines: {txt[:300]}", "High", s=c)
        except Exception as e:
            r.add("Dues report downloads with every member", "functional", "/clubs/[id]/membership-dues/v2", "Club admin > Club Dues > Download CSV report", "A file downloads", False, f"no download: {str(e)[:200]}; calls {c.calls(False)}", "High", s=c)
        c.close()
        # public pay page
        link = sql(f"select WeblinkUrl from membership_dues where pk_membership_dues_id={D}").split("\n")[-2].strip("| ")
        a = Session(pw, "anon"); a.page.goto(link, wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(2500); pt = flat(a.page.inner_text("body"))
        r.add("Public pay page opens for the plan", "functional", "/pay/dues/[id]", "Open the plan's payment page link signed out", "Page shows the plan title and asks the member to identify themself; no card form until a member is verified", "QA_TEST_ deep dues" in pt and "404" not in pt[:40], pt[:400], "High", s=a)
        a.close()
        print(r.tally); s.close()
    if stage == "c":
        R.remove("DEEP-MNY-MDX-")
        R.remove("DEEP-MNY-MDS-07")
        c = Session(pw, "QA_CA2"); cp = c.page; r = Rec(c, "MDX", "membership-dues", "club_admin")
        c.go("/clubs/31766/membership-dues/v2"); cp.wait_for_timeout(1500); c.mark()
        with cp.expect_download(timeout=30000) as dlw:
            cp.get_by_role("button", name="Download CSV report").first.click()
        f = dlw.value; raw = Path(f.path()).read_bytes()
        import zipfile
        is_zip = raw[:2] == b"PK"
        txt = " ".join(zipfile.ZipFile(io.BytesIO(raw)).read(n).decode("utf-8", "replace") for n in zipfile.ZipFile(io.BytesIO(raw)).namelist() if n.endswith(".xml")) if is_zip else raw.decode("utf-8-sig", "replace")
        names = [n for n in ("AG Two", "Club Admin Two", "District Admin Two") if n in txt]
        r.add("Dues report: content has every member", "functional", "/clubs/[id]/membership-dues/v2", "Club admin of QA_TEST_ Club A > Club Dues > Download CSV report", "File holds the 3 members and the 250 fee", len(names) == 3 and "250" in txt, f"{f.suggested_filename} {len(raw)} bytes; members found {names}; has 250: {'250' in txt}", "High")
        r.add("Dues report: 'Download CSV report' gives a CSV file", "functional", "/clubs/[id]/membership-dues/v2", "Same download; look at the file type", "A .csv text file (the button says CSV)", not is_zip, f"{f.suggested_filename}: first bytes {raw[:4]!r} = an Excel workbook (zip) saved with a .csv name; Excel warns about the mismatch and a text editor shows binary", "Medium", shot=False)
        c.close()
        o = Session(pw, "club_admin"); r.s = o
        fid = ag_fee().split("|")[1].strip()
        o.go("/club-admin-dashboard"); res = {}
        res["GET members"] = api(o, "GET", f"/api/membership-dues/{D}/members")
        res["PUT fee"] = api(o, "PUT", f"/api/membership-dues/{D}/members/{fid}", {"categoryType": "QA_TEST_ hack", "annualAmount": 1, "semi1Amount": 0, "semi2Amount": 0})
        res["POST offline"] = api(o, "POST", f"/api/membership-dues/{D}/members/{fid}/offline-payment", form={"feeType": "1", "offlineTransactionType": "Cash", "offlineGivenTo": "QA_TEST_ hack", "paymentDate": time.strftime("%Y-%m-%d")})
        res["PUT plan"] = api(o, "PUT", f"/api/membership-dues/{D}", form={"purpose": "QA_TEST_ hack"})
        res["DELETE plan"] = api(o, "DELETE", f"/api/membership-dues/{D}")
        after = fees() + pay() + sql(f"select Purpose, isdeleted from membership_dues where pk_membership_dues_id={D}")
        bad = {k: v[0] for k, v in res.items() if v[0] < 400}
        r.add("Another club's admin cannot read or change the plan (API)", "authz", "/api/membership-dues/{id}", "Signed in as ROW Test Club admin (other club, other district): read members, edit fee, record offline payment, edit plan, delete plan of QA_TEST_ Club A", "Every call refused (403/404); nothing changes", not bad and "QA_TEST_ hack" not in after, f"statuses: { {k: v[0] for k, v in res.items()} }; leaked: {str(res['GET members'][1])[:120] if res['GET members'][0] < 400 else 'nothing'}", "Critical", shot=False)
        o.go(MEM); o.page.wait_for_timeout(2500); t = flat(o.page.inner_text("body"))
        r.add("Another club's admin cannot open the members page", "authz", MEM, "ROW Test Club admin opens the QA_TEST_ Club A dues members address", "Access denied; no member names", "QA_TEST_ AG Two" not in t, t[-300:], "Critical")
        o.close()
        m = Session(pw, "QA_CA2", mobile=True); m.go(MEM); m.page.wait_for_timeout(2500)
        ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth, [...document.querySelectorAll('main button')].filter(b => b.getBoundingClientRect().right > window.innerWidth + 2 && !b.closest('[class*=overflow]')).length]")
        r.role = "club_admin"; r.add("Dues members page at phone width", "responsive", MEM, "Club admin of QA_TEST_ Club A, 390 px wide", "No sideways page scroll; table scrolls inside its own box; Offline Entry reachable", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}; buttons cut off outside a scroll box: {ov[2]}", "Medium", s=m)
        dcall = api(m, "DELETE", f"/api/membership-dues/{D}"); still = sql(f"select isdeleted from membership_dues where pk_membership_dues_id={D}")
        r.add("Club admin cannot delete the plan (Super Admin only)", "authz", "DELETE /api/membership-dues/{id}", "Club admin of the same club sends the delete call (the club screen has no delete button)", "Refused, or allowed by design: record which", dcall[0] >= 400 and still.strip().endswith("0 |"), f"HTTP {dcall[0]} {str(dcall[1])[:120]}; isdeleted now: {still[-6:]}", "Medium", shot=False, s=m)
        m.close()
        s = Session(pw, "super_admin"); p = s.page; r.s = s; r.role = "super_admin"
        if sql(f"select isdeleted from membership_dues where pk_membership_dues_id={D}").strip().endswith("0 |"):
            s.go("/settings/membership-dues"); p.wait_for_timeout(2500)
            p.get_by_placeholder("Search title, club or district").fill("QA_TEST_ deep"); p.wait_for_timeout(1500); s.mark()
            listed = flat(p.inner_text("main tbody"))
            p.get_by_role("button", name=re.compile("More actions")).first.click(); p.wait_for_timeout(700)
            p.get_by_role("menuitem", name="Delete", exact=True).click(); p.wait_for_timeout(1200)
            print("DELETE CONFIRM:", json.dumps(p.evaluate(DUMP))[:500])
            b = p.locator("[role=alertdialog]:visible, [role=dialog]:visible").last.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK)"))
            if b.count(): b.last.click()
            p.wait_for_timeout(3000); mm = msg(p); ok(p)
            row = sql(f"select isdeleted, IsActive from membership_dues where pk_membership_dues_id={D}"); left = sql(f"select count(*) from membership_dues_member_fees where fk_membership_dues_id={D} and isdeleted=0")
            s.go("/settings/membership-dues"); p.wait_for_timeout(2000); gone = "QA_TEST_ deep" not in p.inner_text("main")
            r.add("Delete the plan (Super Admin list > More actions > Delete)", "functional", "/settings/membership-dues", "Search the QA_TEST_ plan, More actions > Delete, confirm", "Plan leaves the list; SQL isdeleted=1", gone and "| 1 " in row.replace("|         1", "| 1 "), f"listed before: {listed[:120]}; {mm}; calls {s.calls()}; row {row[-40:]}; live fee rows left {left[-6:]}", "High")
        link = sql(f"select WeblinkUrl from membership_dues where pk_membership_dues_id={D}").split("\n")[-2].strip("| ")
        a = Session(pw, "anon"); a.page.goto(link, wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(2500); pt = flat(a.page.inner_text("body"))
        r.add("Pay page of a deleted plan is closed", "functional", "/pay/dues/[id]", "Open the deleted plan's payment link signed out", "Says the dues are not available; no member search", "QA_TEST_ AG" not in pt and ("not" in pt.lower() or "404" in pt or "unavailable" in pt.lower()), pt[:300], "High", s=a)
        a.close(); print(r.tally); s.close()
