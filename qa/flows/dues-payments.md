# Dues and payments flows

Covers member dues collected by a club, district dues collected from clubs, event payment links, club accounts and invoices, connected payment accounts, the public pay pages, the wallet and the legacy gateway pages.

Main files: `row/api/Controllers/MembershipDuesController.cs`, `PublicMembershipDuesController.cs`, `PublicDuesApprovalController.cs`, `ClubDuesController.cs`, `PublicClubDuesController.cs`, `PublicClubDuesApprovalController.cs`, `EventPaymentLinksController.cs`, `PublicEventPaymentController.cs`, `PaymentAccountsController.cs`, `PublicPaymentCheckoutController.cs`, `StripeWebhookController.cs`, `ClubAccountsController.cs`, `InvoicesController.cs`, `WalletController.cs`, `row/api/Services/Payments/PaymentCheckoutService.cs`, `StripePaymentGateway.cs`.

How money moves.

- Every online payment is a hosted checkout session (`payment_checkout_sessions`). The server sets the price. The payer pays price plus the gateway fee, the receiver gets the full price.
- Stripe is the gateway. The signed webhook `POST /api/public/payments/stripe/webhook` is the only place a Stripe payment is marked paid. A repeated event changes nothing.
- Money owed to a club or district goes to its own Stripe Connect account (`payment_accounts`).
- A club or district can switch collection to offline (`payment_collection_settings`). A club's payments also stop when its district is set to offline.
- Offline payments (bank transfer, cheque) are recorded with proof and then approved or rejected.
- Pay links stop working when the owner's subscription no longer works and enforcement is on ("This payment link is closed.").

```mermaid
flowchart TD
  A["Admin creates dues or a payment link"] --> B["Members or clubs get a pay link by email"]
  B --> C{"Collection mode"}
  C -- "Online" --> D["Public pay page creates order"]
  D --> E["Stripe hosted checkout"]
  E --> F["Signed webhook settles the flow"]
  F --> G["Record marked paid, receipt emailed"]
  C -- "Offline" --> H["Payer or admin records offline payment with proof"]
  H --> I{"Approver decision"}
  I -- "Approve" --> G
  I -- "Reject" --> J["Back to unpaid"]
  G --> K["Money lands in the owner's connected account"]
```

## membership-dues

- **Purpose:** Club dues. The club sets up a dues run for its members, sends reminders and tracks who paid.
- **Who uses it:** Club Admin. Super Admin can remove a payment. Members pay from the email link or in the app ("My dues"). Module key `membership_dues`.
- **Entry points:** Club Dues > Club Dues; routes `/club-admin-dashboard/membership-dues`, `/clubs/[id]/membership-dues`, `/clubs/[id]/membership-dues/edit/[duesId]`, `/clubs/[id]/membership-dues/[duesId]/members`, and `v2` equivalents.
- **Happy path:**
  1. "Create Dues Setup": title, period, amount, vendors (who receives which part) (`POST /api/membership-dues`).
  2. Allocate the fee to members (`POST /api/membership-dues/{id}/allocate`). Adjust one member's amount if needed.
  3. "Send reminders" to all unpaid (`POST /api/membership-dues/{duesId}/bulk-reminder-email`) or one member.
  4. A member opens the pay link and pays online (see `pay`).
  5. Or record "Offline entry" with proof (`POST /api/membership-dues/{duesId}/members/{memberFeeId}/offline-payment`), then Approve or Reject (`POST /api/membership-dues/payments/{paymentId}/approve-reject`).
  6. Send the receipt (`POST /api/membership-dues/member-fees/{memberFeeId}/send-receipt`).
  7. "Download CSV report" or open the settlement report.
- **Data created or changed:** `membership_dues`, `membership_dues_member_fees`, `membership_dues_payments`, `membership_dues_vendors`, `membership_dues_member_vendors`, `membership_dues_settlements`, `payment_checkout_sessions`.
- **Other modules affected:** `pay`, `dues-approval`, `report`, `invoices`, `accounts` (ledger entries), `payment-accounts`.
- **Notifications sent:** reminder emails, receipt emails, approval request email to the approver. No SMS.

## dues-approval

- **Purpose:** One-click page for an approver to approve or reject an offline member dues payment.
- **Who uses it:** The approver named by the club, from the email link. The route is in the signed-in area of the inventory, and the API call is the public token route.
- **Entry points:** `/dues-approval/[token]`.
- **Happy path:** 1. Open the link. 2. Review the amount and "Open attachment" for the proof. 3. Approve or Reject with a remark (`POST /api/public/dues-approval/{token}`).
- **Data created or changed:** `membership_dues_payments`, `membership_dues_member_fees`.
- **Other modules affected:** `membership-dues`.
- **Notifications sent:** result email to the payer (receipt on approval).

## club-dues

- **Purpose:** District dues. The district bills its clubs (often per member), and each club's officer pays.
- **Who uses it:** District Admin sets up and tracks. Club Admin or club officer pays. Super Admin has the older setup pages.
- **Entry points:** Dues & Payments > District Dues (district); Club Dues > District Dues (club, hidden by default); routes `/district-admin-dashboard/club-dues`, `/club-admin-dashboard/club-dues`, `/settings/club-dues`, `/settings/club-dues/create`, `/settings/club-dues/[duesId]/clubs`.
- **Happy path:**
  1. District creates the dues: title, rate, period, bank accounts for offline payment (`POST /api/club-dues`).
  2. District syncs the club list and member counts (`POST /api/club-dues/{id}/sync`) and can set a rate per club.
  3. District presses "Email all" or reminds one club (`POST /api/club-dues/{id}/reminder`).
  4. Club officer opens its page: "Pay online" (`POST /api/club-dues/officer/{duesId}/pay`) or "Copy 3-hour pay link" for someone else to pay.
  5. Or "Record offline payment" with reference and proof, then "Submit for approval" (`POST /api/club-dues/officer/{duesId}/offline-payment`).
  6. District reviews offline payments: Approve or Reject (`POST /api/club-dues/payments/{paymentId}/approve-reject`).
  7. Receipts and the dues report are available to both sides.
- **Data created or changed:** `club_dues`, `club_dues_clubs`, `club_dues_members`, `club_dues_payments`, `club_dues_vendors`, `club_dues_club_vendors`, `club_dues_settlements`, `club_dues_member_account_payments`, `payment_checkout_sessions`.
- **Other modules affected:** `pay`, `club-dues-approval`, `report`, `payment-accounts`, `accounts`.
- **Notifications sent:** reminder and thank-you emails to club officers ("Test reminder", "Test thank-you" send samples), approval request email, receipt email.

```mermaid
sequenceDiagram
  participant DA as District Admin
  participant A as ROW API
  participant CO as Club officer
  participant S as Stripe
  DA->>A: Create district dues and sync clubs
  DA->>A: Email all clubs
  A-->>CO: Email with pay link
  alt Online
    CO->>A: Pay online
    A-->>CO: Checkout URL
    CO->>S: Pays
    S->>A: Signed webhook, flow club_dues
    A-->>CO: Receipt email
  else Offline
    CO->>A: Record offline payment with proof
    A-->>DA: Approval request
    DA->>A: Approve or reject
    A-->>CO: Result and receipt
  end
```

## club-dues-approval

- **Purpose:** One-click page to approve or reject an offline district dues payment.
- **Who uses it:** The district's approver, from the email link.
- **Entry points:** `/club-dues-approval/[token]`.
- **Happy path:** open the link, review, press Approve or Reject (`POST /api/public/club-dues-approval/{token}`).
- **Data created or changed:** `club_dues_payments`, `club_dues_clubs`.
- **Other modules affected:** `club-dues`.
- **Notifications sent:** result email to the club.

## event-payment-links

- **Purpose:** A payment link for an event or any collection: who must pay, how much, by designation, with offline entries and reminders.
- **Who uses it:** Club Admin, District Admin, Super Admin.
- **Entry points:** club and district pages; routes `/clubs/[id]/event-payment-links`, `/edit`, `/[linkId]/members`, `/[linkId]/members/[memberId]/offline-payment`, `v2` equivalents, district and settings equivalents.
- **Happy path:**
  1. Create the link: title, amount by designation, options such as food preference and T-shirt size, vendors.
  2. Add or import the members who should pay.
  3. Share the link. Payers open `/pay/[linkId]`.
  4. "Bulk email reminder" to the unpaid list (`POST /api/event-payment-links/{linkId}/members/bulk-reminder-email`).
  5. Record an "Offline payment" for a member.
  6. Switch between Paid and Unpaid lists. Send a receipt.
- **Data created or changed:** `event_payment_links`, `event_payment_members`, `event_payment_registrations`, `event_payment_designations`, `event_payment_vendor_splits`, `event_payment_settlements`, `event_payment_otp`.
- **Other modules affected:** `pay`, `report`, `payment-links`, `event-masters`, `payment-accounts`.
- **Notifications sent:** reminder emails and receipt emails. The payer's one-time code goes by email.

## payment-links

- **Purpose:** A read-only summary of the club's event payment links with shortcuts to the full editor.
- **Who uses it:** Club Admin.
- **Entry points:** `/club-admin-dashboard/payment-links` (by URL or dashboard card).
- **Happy path:** open the page, read totals per link, press "Manage in full editor" or Members.
- **Data created or changed:** none.
- **Other modules affected:** `event-payment-links`.
- **Notifications sent:** none.

## pay

- **Purpose:** All public pay pages: event link, member dues, district dues, club website order, wallet top-up and the checkout result pages.
- **Who uses it:** Anyone with a valid link. No sign-in.
- **Entry points:** `/pay/[linkId]`, `/pay/[linkId]/thank-you`, `/pay/club-dues/[duesId]`, `/pay/club-dues/[duesId]/thank-you`, `/pay/club-website/[token]`, and the other `/pay/...` pages (10 in all).
- **Happy path:**
  1. Open the link. The page loads what is owed.
  2. Event link: prove identity with an emailed code ("send code", "verify code": `POST /api/public/event-payment/{linkId}/send-otp`, `/verify-otp`).
  3. Press "Pay online". The API creates the order (`.../create-order` or `.../pay`) and returns the checkout URL.
  4. Pay on the hosted page.
  5. Land on the thank-you page. The record shows paid once the webhook arrives.
  6. Or choose "Record offline payment", upload proof and "Submit for verification".
  7. If the link expired, "Email me a new link".
- **Data created or changed:** `payment_checkout_sessions` and the payment table of the flow (`membership_dues_payments`, `club_dues_payments`, `event_payment_registrations`, `wallet_topup_orders`, `club_website_orders`).
- **Other modules affected:** `membership-dues`, `club-dues`, `event-payment-links`, `wallet`, `website-purchase`.
- **Notifications sent:** code email, receipt email.

## report

- **Purpose:** Public or link-based payment reports for one event link, one district dues run or one member dues run.
- **Who uses it:** People given the report link (for example a treasurer).
- **Entry points:** `/report/[linkId]`, `/report/club-dues/[duesId]`, `/report/dues/[duesId]`.
- **Happy path:** open the link and read who paid, how and when (`GET /api/event-payment-links/{linkId}/report`, `/api/club-dues/{id}/report`, `/api/membership-dues/{id}/report`). Export where offered.
- **Data created or changed:** none.
- **Other modules affected:** the three dues and link modules.
- **Notifications sent:** none.

## payment-accounts

- **Purpose:** Connect the club's or district's own payment account and choose online or offline collection.
- **Who uses it:** Club Admin, District Admin. Features `payments.connect`, `payments.accounts`, `payments.collection`.
- **Entry points:** Payments in the dues menu group; routes `/club-admin-dashboard/payment-accounts`, `/district-admin-dashboard/payment-accounts`.
- **Happy path:**
  1. Press connect (`POST /api/payments/accounts`). ROW creates a Stripe Express account.
  2. The owner is sent to Stripe's own onboarding page and completes it.
  3. Stripe sends `account.updated`. The account can take payments once charges are enabled. "Verify" re-checks (`POST /api/payments/accounts/{id}/verify`).
  4. Switch the account active or inactive (`PUT /api/payments/accounts/{id}/active`).
  5. Switch collection Online or Offline (`PUT /api/payments/collection`).
- **Data created or changed:** `payment_accounts` (only the account id, never a key), `payment_collection_settings`.
- **Other modules affected:** every flow that pays a club or district: dues, event links, donations.
- **Notifications sent:** none from ROW. Stripe emails the owner during onboarding.

```mermaid
sequenceDiagram
  participant AD as Club or District Admin
  participant A as ROW API
  participant S as Stripe
  participant D as MySQL
  AD->>A: Connect account
  A->>S: Create Express account
  A->>D: Store account id in payment_accounts
  A-->>AD: Onboarding link
  AD->>S: Complete onboarding on Stripe
  S->>A: Webhook account.updated
  A->>D: Mark charges enabled
  AD->>A: Set collection to online
```

## payments

- **Purpose:** Short link. `/club-admin-dashboard/payments` redirects to `/club-admin-dashboard/membership-dues`.
- **Who uses it:** Club Admin.
- **Entry points:** `/club-admin-dashboard/payments`.
- **Happy path:** open the route and land on Club Dues.
- **Data created or changed:** none.
- **Other modules affected:** `membership-dues`.
- **Notifications sent:** none.

## payments-and-dues

- **Purpose:** Short link on the Super Admin menu. `/settings/payments-and-dues` redirects to `/settings/event-masters`, the first tab of the payments and dues settings group.
- **Who uses it:** Super Admin.
- **Entry points:** menu Payments & Dues.
- **Happy path:** open the menu entry and land on Event Masters. Use the tabs to reach the other dues settings.
- **Data created or changed:** none.
- **Other modules affected:** `event-masters`, `club-dues`, `membership-dues`.
- **Notifications sent:** none.

## accounts

- **Purpose:** Club accounts: chart of accounts, journal, vouchers, budget, bank statement import and reconciliation.
- **Who uses it:** Club Admin (and the district's all-clubs admin, Super Admin). Members cannot read it.
- **Entry points:** Club Dues > Accounts (hidden by default), route `/club-admin-dashboard/accounts`.
- **Happy path:** 1. "Add account". 2. "New entry", add lines, "Post entry" (`POST /api/clubs/{clubId}/accounts/journal`). 3. Import a bank statement (`.../reconciliation/{accountId}/import`). 4. Auto-match or match lines by hand. 5. "Save budget". 6. Reverse a wrong entry. 7. Export.
- **Data created or changed:** `acct_accounts`, `acct_journal_entries`, `acct_journal_lines`, `acct_statement_lines`, `acct_budgets`, `acct_vendors`.
- **Other modules affected:** `invoices` and dues payments post to the ledger (`ClubLedgerInvoiceListener`).
- **Notifications sent:** none.

## invoices

- **Purpose:** Club invoices to members: dues invoices, meal charges and other products, with receipts.
- **Who uses it:** Club Admin. Members see their invoices in the app ("My invoices").
- **Entry points:** `/clubs/[id]/invoices`.
- **Happy path:** 1. "Add product" and prices. 2. "Invoice dues" generates invoices for a dues run (`POST /api/clubs/{clubId}/invoices/generate-dues`), or "New invoice" by hand. 3. "Bill meals" from meal attendance (`.../invoices/meals/bill`). 4. "Email selected". 5. Record a receipt (`.../invoices/receipts`). 6. Download the PDF or Void. 7. Export for accounting software.
- **Data created or changed:** `dues_invoices`, `dues_invoice_lines`, `dues_invoice_payments`, `dues_invoice_counters`, `invoice_products`, `invoice_receipts`, `invoice_receipt_allocations`, `meal_prices`, `meal_charges`.
- **Other modules affected:** `membership-dues`, `attendance`, `accounts`.
- **Notifications sent:** invoice email to the member.

## wallet

- **Purpose:** The credit wallet: a club or district buys email credits online, and Super Admin sets prices and manages offline credits.
- **Who uses it:** Club Admin, District Admin (feature `modules.wallet`), Super Admin.
- **Entry points:** Wallet in the dues menu group; routes `/club-admin-dashboard/wallet`, `/district-admin-dashboard/wallet`, Super Admin menu Wallet `/settings/wallet`.
- **Happy path:**
  1. Admin opens the wallet, sees the balance and usage.
  2. Picks an amount, gets a quote (`GET /api/wallet/quote`) and creates the order (`POST /api/wallet/create-order`).
  3. Pays on the hosted page. The webhook settles flow `wallet` and credits are added.
  4. Super Admin: set pricing, add or deduct credits offline, view all top-ups.
- **Data created or changed:** `wallet_topup_orders`, `club_credits`, `club_credit_usage_history`, `club_credit_offline_log`, `payment_checkout_sessions`.
- **Other modules affected:** `mass-emails`, `greetings`, `club-email-credits`, `credit-management`.
- **Notifications sent:** receipt email after a top-up (not confirmed in code).

## cashfree-kyc

- **Purpose:** Legacy page from the source product for registering payout vendors with the Cashfree gateway.
- **Who uses it:** Super Admin, if at all. Not on the Super Admin menu.
- **Entry points:** `/settings/cashfree-kyc` (by URL).
- **Happy path:** the page lists vendors and offers "Add Vendor" with a one-time code check (`/api/cashfree-kyc/...`).
- **Data created or changed:** `cashfree_kyc`, `cashfree_otp`.
- **Other modules affected:** none on ROW. The code states the Cashfree and Razorpay paths are kept but never run on ROW, and no setting turns them on.
- **Notifications sent:** the one-time code step exists in code. Whether it can send anything on ROW was not confirmed.

## razorpay-route-accounts

- **Purpose:** Legacy page from the source product for linked payout accounts with the Razorpay gateway.
- **Who uses it:** Super Admin. It is still on the Super Admin menu ("Razorpay Route Accounts").
- **Entry points:** menu Razorpay Route Accounts, route `/settings/razorpay-route-accounts`.
- **Happy path:** the page lists accounts and offers "Add account", status refresh and removal (`/api/admin/razorpay-route-accounts/...`).
- **Data created or changed:** `razorpay_route_accounts`.
- **Other modules affected:** none on ROW. ROW collects through Stripe Connect (`payment-accounts`).
- **Notifications sent:** none confirmed.
