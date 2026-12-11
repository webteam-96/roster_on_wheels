"""Club dues from members, part 2 (club admin of QA_TEST_ Club A, dues made by md1.py): list, edit, members, offline entry,
approve / reject, fee edit, export, pay page, access, phone, delete. Email is OFF on the plan and every member is a QA account.
usage: python md2.py [stage]   stage: a (list/edit/members/offline) | b (approve/reject/fee edit/export) | c (access/phone/delete)"""
import json, sys
from common import *
from dlg import DUMP

IDS = json.loads((Path(__file__).parent / "_ids.json").read_text())
D = IDS["keep"]
stage = sys.argv[1] if len(sys.argv) > 1 else "a"
LIST, MEM, EDIT = "/clubs/31766/membership-dues/v2", f"/clubs/31766/membership-dues/v2/{D}/members", f"/clubs/31766/membership-dues/v2/edit/{D}"
W = "Signed in as the club admin of QA_TEST_ Club A (all members are QA accounts; plan email is OFF). "
pay = lambda: sql(f"select pk_id, fk_member_profile_id m, Amount, IsPaid, PaymentStatus, OfflineTransactionType t, OfflineGivenTo, OfflineStatus, left(RejectionReason,30) rej, IsReceiptSent rs, isdeleted d from membership_dues_payments where fk_membership_dues_id={D} order by 1")
dues = lambda: sql(f"select Purpose, EmailCC, EmailSubject, NotifyEmail, isdeleted from membership_dues where pk_membership_dues_id={D}")
flat = lambda t: " | ".join(t.split("\n"))
today = time.strftime("%d%m%Y")


def dialog(p):
    return p.locator("[role=dialog]:visible, [role=alertdialog]:visible").last


def toast(p):
    d = p.locator("[role=dialog]:visible, [role=alertdialog]:visible, [data-sonner-toast], [role=alert]:visible")
    return " / ".join(" ".join(t.split())[:140] for t in d.all_inner_texts() if t.strip())[:300]


def ok(p):
    b = p.get_by_role("button", name="OK", exact=True)
    if b.count(): b.first.click(); p.wait_for_timeout(500)


def offline(p, row, given, mode="Cash", fill=True, dbl=False):
    p.get_by_role("button", name="Offline Entry").nth(row).click(); p.wait_for_timeout(1200)
    d = p
    if fill:
        p.get_by_text("Select fee type").last.click(); p.wait_for_timeout(500)
        p.get_by_role("option").first.click(); p.wait_for_timeout(400)
        d.locator(f'input[name=offlineMode][value="{mode}"]').click(force=True); p.wait_for_timeout(300)
        d.get_by_placeholder("Enter name").fill(given)
        dt = d.get_by_placeholder("dd/mm/yyyy"); dt.click(); p.keyboard.press("Control+A"); dt.type(today, delay=30); p.keyboard.press("Tab")
        d.get_by_placeholder("Optional remark").fill("QA_TEST_ deep offline " + STAMP)
    sv = d.get_by_role("button", name="Save", exact=True)
    sv.dblclick() if dbl else sv.click()
    p.wait_for_timeout(3000)


with sync_playwright() as pw:
    s = Session(pw, "QA_CA2"); p = s.page
    if stage == "a":
        R.remove("DEEP-MNY-MDM-")
        r = Rec(s, "MDM", "membership-dues", "club_admin")
        s.go(LIST); t = flat(p.inner_text("main"))
        r.add("Dues list shows the plan and its counts", "functional", LIST, W + "Club Dues list", "1 record, 0 paid, 3 unpaid, 3 members (matches the 3 fee rows in SQL)", "QA_TEST_ deep dues" in t and "Unpaid Members | 3" in t and "Total Members | 3" in t, t[:300])
        # edit
        s.go(EDIT); p.wait_for_timeout(1500)
        ti = p.get_by_placeholder("Title / Purpose")
        shown = ti.input_value()
        s.mark(); ti.fill(""); p.get_by_role("button", name="Save Changes").click(); p.wait_for_timeout(2000)
        m = toast(p); row = dues(); ok(p)
        r.add("Edit refuses an empty title", "validation", EDIT, W + "Edit dues, clear Purpose / Title, Save Changes", "Not saved; title marked required", "QA_TEST_ deep dues" in row and not [a for a in s.api if a.startswith("PUT") and " 2" in a], f"title shown on open: {shown!r}; message: {m}; row: {row[-150:]}", "High", "(empty)")
        new = f"QA_TEST_ deep dues ed {STAMP} {XSS}"
        s.go(EDIT); p.wait_for_timeout(1500); s.mark()
        p.get_by_placeholder("Title / Purpose").fill(new); p.get_by_placeholder("Subject", exact=True).fill("QA_TEST_ receipt subject"); p.get_by_placeholder("Reminder subject").fill("QA_TEST_ reminder subject")
        p.get_by_role("button", name="Save Changes").dblclick(); p.wait_for_timeout(3500)
        m = toast(p); row = dues(); ok(p)
        puts = [a for a in s.api if a.startswith("PUT")]
        r.add("Edit title and email subjects; email flag stays off", "functional", EDIT, W + "Change title (with script text) and both subjects; double click Save Changes", "Saved once; SQL shows new values; NotifyEmail still 0 (club admin cannot switch email on)", f"ed {STAMP}" in row and "QA_TEST_ receipt subject" in row and "|           0 |" in row, f"{m}; PUT calls: {puts}; row: {row[-260:]}", "High", new)
        s.go(LIST); t = flat(p.inner_text("main")); alerts = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Edited title shows in the list as text", "validation", LIST, W + "Open the list after the edit", "New title listed; script text printed as text", f"ed {STAMP}" in t and alerts == 0, f"injected <img> elements: {alerts}; list: {t[150:420]}", "High", XSS)
        # members: filter and search
        s.go(MEM); p.wait_for_timeout(1500)
        rows = lambda: p.locator("main tbody tr").count()
        n0 = rows(); p.locator("main select").first.select_option(label="Paid"); p.wait_for_timeout(1000); n1 = rows(); t1 = flat(p.inner_text("main"))[-200:]
        p.locator("main select").first.select_option(label="All Members"); p.get_by_placeholder("Search by name…").fill("Club Admin"); p.wait_for_timeout(1000); n2 = rows(); t2 = flat(p.inner_text("main tbody"))
        p.get_by_placeholder("Search by name…").fill("")
        r.add("Members: status filter and name search", "functional", MEM, W + "Filter Paid; then search 'Club Admin'", "Paid filter shows no member (nobody paid); search shows only QA_TEST_ Club Admin Two", n0 == 3 and "Club Admin Two" in t2 and n2 == 1 and "AG Two" not in t1, f"all={n0} rows; Paid={n1} row(s): {t1[-120:]}; search={n2}: {t2[:120]}")
        # offline entry
        s.go(MEM); p.wait_for_timeout(1500); s.mark()
        offline(p, 1, "", fill=False); m = toast(p); before = pay()
        r.add("Offline entry refuses an empty form", "validation", MEM, W + "Offline Entry on QA_TEST_ Club Admin Two; Save with nothing filled", "Not saved; required fields named", "pk_id" not in before and not [a for a in s.api if a.startswith("POST") and "offline" in a], f"message: {m}; payments in SQL: {before or 'none'}", "High", "(empty)")
        print("DIALOG after empty save:", json.dumps(p.evaluate(DUMP))[:900])
        s.go(MEM); p.wait_for_timeout(1500); s.mark()
        offline(p, 1, "QA_TEST_ treasurer " + XSS, dbl=True); m = toast(p); after = pay(); ok(p)
        posts = [a for a in s.api if a.startswith("POST")]
        n = after.count("QA_TEST_ treasurer")
        r.add("Record an offline (cash) payment, double click on Save", "functional", MEM, W + "Offline Entry on QA_TEST_ Club Admin Two: Annual, Cash, Given To, today, remark; double click Save", "Exactly one payment row of 100.00 for member 2216; no receipt email (email off)", n == 1 and "100.00" in after, f"{m}; POSTs: {posts}; rows: {after[-420:]}", "High" if n != 1 else "Medium", "Annual / Cash / today")
        s.go(MEM); p.wait_for_timeout(2000); t = flat(p.inner_text("main"))
        print("MEMBERS AFTER:", t[:900]); print("BUTTONS:", p.evaluate(DUMP)["buttons"])
        print(r.tally)
    s.close()
