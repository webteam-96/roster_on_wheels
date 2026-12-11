import sys
sys.path.insert(0, "../../tools")
import apiclient as A, results as R
s, b, _ = A.call("GET", "/api/my/invoices/1/pdf", "club_admin", raw=True)
other = (s, b[:60])
s2, b2, _ = A.call("GET", "/api/my/invoices", "club_admin")
print(other, s2, str(b2)[:120])
R.remove("DEEP-MNY-MEM-")
n = 0
def add(feature, cat, route, steps, exp, st, act, sev="", notes=""):
    global n; n += 1
    R.add(case_id=f"DEEP-MNY-MEM-{n:02d}", module="invoices", feature=feature, route=route, role="member (QA_MEM1, app API)", category=cat, steps=steps,
          test_data="QA member 2219, ROW Test Club 31753", expected=exp, actual=act, status=st, severity=sev, api_calls="GET only (two empty-body POSTs refused 403)", screenshot="", notes=notes)
P, F, B = "PASS", "FAIL", "BLOCKED"
add("Member sign-in on the app API", "auth", "/api/mobile/auth/login", "Sign in QA_MEM1 through apiclient.token", "200 and a token", P, "200, token issued (the admin web login refuses plain members, which is why the earlier run saw Invalid credentials)")
add("Own invoices and balance", "happy", "/api/my/invoices", "GET own invoice list", "Own 5 invoices; balance = sum of open ones", P, "200: INV-00001 paid 30.25/30.25, INV-00002..5 void with balance 0; balance 0.00, matches dues_invoices")
add("Own invoice PDF", "happy", "/api/my/invoices/1/pdf", "GET own invoice PDFs 1 and 4, read text", "PDF with own name and right figures", P, "INV-00001: 2 lines 25.00 + 5.25, Total 30.25, Paid 30.25, Balance Due 0.00, Status Paid. INV-00004: two 12.50 meal lines, Total 25.00, Status Void with reason. Script text printed as text")
add("Own statement PDF", "happy", "/api/my/invoices/statement/pdf", "GET statement, read text", "Charges, payments and closing balance match ledger", P, "Charges 30.25, Payments 30.25 (QA-R1 10.00 + QA-R2 20.25), Closing 0.00; void invoices left out")
add("Statement date validation", "validation", "/api/my/invoices/statement/pdf?from>to", "GET with from after to", "400 with reason", P, "400 The end date is before the start date.")
add("Own meal charges", "happy", "/api/my/invoices/meals", "GET own meals", "Own charges only", P, "200 [] (charges were cleared after the meal test)")
add("Own membership dues", "happy", "/api/mobile/my-membership-dues", "GET own dues list", "Own dues only", P, "200 [] : no dues plan is allocated to member 2219 in ROW Test Club, so what is owed could only be checked as empty", notes="No dues plan exists for the QA member; none created because allocation would bill real members of the club")
add("Own donations and club dues", "happy", "/api/mobile/donations ; /api/mobile/club-dues/my-clubs", "GET both", "200, own data", P, "Both 200 []")
add("Another club's dues plan through the member route", "authz", "/api/mobile/my-membership-dues/16 ; payments/1/receipt/data", "GET QA Club A plan 16 and receipt 1", "Refused", P, "404 Club dues not found ; 404 Receipt not found")
add("District dues as a plain member", "authz", "/api/mobile/club-dues/15", "GET district dues plan 15", "Refused", P, "403 Only the Club President, Secretary or Treasurer can pay district dues.")
add("Invoice that is not the caller's", "authz", "/api/my/invoices/{id}/pdf", "Unknown id 999999 as member; invoice 1 (member 2219) fetched by a different member (club admin 2059) on the same route", "404 both", P, f"999999 -> 404 Invoice not found. Other member's invoice -> {other[0]} {other[1]!r}",
    notes="Every invoice in the database belongs to QA member 2219, so the cross-member check was run the other way round")
add("Club invoice admin routes", "authz", "/api/clubs/31753/invoices/*", "GET list, invoice 1, its PDF, balances, statement of member 2062 and own 2219, receipts, products, meal charges, QuickBooks csv and iif; POST {} new invoice", "403 on all", P, "All 12 calls 403 You do not manage this club.")
add("Club ledger and accounts", "authz", "/api/clubs/31753/accounts/*", "GET summary, chart, journal, entry 6, voucher, profit-loss, balance-sheet, aged, vendors, exports; POST {} journal", "403 on all", P, "All 12 calls 403 Only the club's admins can see and keep its accounts.")
add("Dues admin routes", "authz", "/api/membership-dues* ; /api/mobile/club-admin/membership-dues* ; /api/club-dues*", "GET list, plan 16, members, report; mobile admin list and members; district dues list, plan 15, clubs", "403 on all", P, "All 9 calls 403 Access denied.")
add("Another club's money", "authz", "/api/clubs/31766/invoices ; /accounts/summary ; pending-offline-approvals (clubs 1, 31766)", "GET each", "403", P, "All 4 calls 403 You do not have access to this club.")
add("Donation admin routes", "authz", "/api/clubs/31753/donation-campaigns ; donation-receipt-template", "GET each", "403", P, "Both 403 Only this club's or district's admins can manage its donation campaigns.")
add("Pending offline approvals of own club", "authz", "/api/clubs/31753/membership-dues/pending-offline-approvals", "GET as plain member", "403: this is the club admin's approval alert", F, "200 [] . The route checks only that the club is the caller's, not the role (MembershipDuesController.GetPendingOfflineApprovals has no admin check), so any member can read plan id, purpose and count of pending offline payments. Empty now only because nothing is pending", sev="Low")
