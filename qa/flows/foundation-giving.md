# Foundation and giving flows

Covers The Rotary Foundation (TRF) contributions, foundation designations, district foundation goals, donation campaigns with online giving, and district grants.

Main files: `row/api/Controllers/TrfContributionsController.cs`, `ClubFoundationGoalsController.cs`, `FoundationDesignationsController.cs`, `DonationsController.cs`, `GrantsController.cs`, `DistrictAdminDashboardController.cs` (foundation goal), `row/api/Services/DonationService.cs`, `DonationReceiptPdfBuilder.cs`, `GrantService.cs`, `row/api/Services/Payments/PaymentCheckoutService.cs`.

## foundation

- **Purpose:** The Foundation page. For a club it shows TRF giving against the club's goal. For a district the same key is the "Projects / Events" page with district events, projects and foundation totals.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** Foundation & Giving > The Rotary Foundation (club), Projects & Events > Projects / Events (district); routes `/club-admin-dashboard/foundation`, `/district-admin-dashboard/foundation`.
- **Happy path:**
  1. Pick the Rotary year.
  2. Club: set the club's collection goal (`POST /api/club-foundation-goals`) and review contributions. Remove a wrong entry (`DELETE /api/clubs/{clubId}/trf/{trfId}`).
  3. District: use the tabs to see district events and projects, and delete an entry if needed.
- **Data created or changed:** `club_foundation_collection_goals`, `trf_contributions`.
- **Other modules affected:** `trf`, `foundation-goal`, `goal-setting`, `club-monthly-report`, `citation`.
- **Notifications sent:** none.

## trf

- **Purpose:** Record each TRF contribution of a club: member, fund, amount and date.
- **Who uses it:** Club Admin. The AG reads totals for their clubs (`/ag-dashboard/trf`).
- **Entry points:** from the Foundation page and the monthly report ("Add / Edit TRF Contributions"); routes `/clubs/[id]/trf`, `/clubs/[id]/trf/v2`, `/v2/add`, `/v2/[trfId]/edit`.
- **Happy path:** 1. Add a contribution: member, fund, amount, date (`POST /api/clubs/{clubId}/trf`). 2. Edit or delete later. 3. Totals roll up to the club, AG and district views.
- **Data created or changed:** `trf_contributions`. Funds come from `trf_fund_master`.
- **Other modules affected:** `foundation`, `club-monthly-report`, `foundation-designations`, `engagement` (new Paul Harris Fellows), goals.
- **Notifications sent:** none.

## foundation-designations

- **Purpose:** Record members' foundation recognitions, for example Paul Harris Fellow levels and Major Donor.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** Foundation & Giving > Foundation Designations; routes `/club-admin-dashboard/foundation-designations`, `/district-admin-dashboard/foundation-designations`.
- **Happy path:** 1. Filter the member list. 2. "Add designation" for a member (`POST /api/members/{memberId}/foundation-designations`). 3. Remove with `DELETE /api/members/{memberId}/foundation-designations/{id}`.
- **Data created or changed:** `member_foundation_designations`.
- **Other modules affected:** `edit-v2`, `engagement`, the app profile ("My designations").
- **Notifications sent:** none.

## foundation-goal

- **Purpose:** The district's foundation goal for the year and its project targets.
- **Who uses it:** District Admin.
- **Entry points:** from the district dashboard goal card, route `/districts/[id]/foundation-goal/v2/edit`.
- **Happy path:** 1. Enter the goal amounts. 2. Save (`POST /api/district-admin-dashboard/foundation-goal`). 3. Set project targets (`POST /api/district-admin-dashboard/project-targets`). 4. "Clear goal" removes it.
- **Data created or changed:** `district_foundation_goal`, `district_project_target`.
- **Other modules affected:** `overview`, `foundation`, `goal-imports`.
- **Notifications sent:** none.

## donations

- **Purpose:** Donation campaigns run by a club or district, the donor list and the receipt letter.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** Foundation & Giving > Donations; routes `/club-admin-dashboard/donations`, `/donations/[campaignId]`, `/donations/receipt-letter`, and district equivalents.
- **Happy path:**
  1. "New campaign": title, description, target, image (`POST /api/{scope}/{scopeId}/donation-campaigns`).
  2. Switch it active. Share the public link or the QR code.
  3. Donors give on the public page (see `donate`).
  4. Open the campaign to see donations and download the donor list in Excel.
  5. Set up the receipt letter and preview a sample PDF (`PUT /api/{scope}/{scopeId}/donation-receipt-template`).
  6. Download or resend a receipt for one donation.
- **Data created or changed:** `donation_campaigns`, `donations`, `donation_receipt_templates`.
- **Other modules affected:** `donate`, `payment-accounts` (the campaign owner's connected account receives the money), club and district websites.
- **Notifications sent:** receipt email to the donor after payment.

## donate

- **Purpose:** The public donation page for one campaign.
- **Who uses it:** Anyone with the link. No sign-in.
- **Entry points:** `/public/donate/[id]`, from a shared link, QR code or a club website.
- **Happy path:**
  1. Read the campaign (`GET /api/public/donations/{id}`).
  2. Enter name, email and amount. Accept the terms.
  3. Press Donate (`POST /api/public/donations/{id}/donate`). The server prices the order and opens checkout.
  4. Pay on the Stripe page.
  5. The webhook settles the donation (flow `donation`).
  6. The thank-you view offers "Download receipt".
- **Data created or changed:** `donations`, `payment_checkout_sessions`.
- **Other modules affected:** `donations`, `payment-accounts`.
- **Notifications sent:** receipt email to the donor.

```mermaid
sequenceDiagram
  participant Donor
  participant P as Public donate page
  participant A as ROW API
  participant S as Stripe
  participant D as MySQL
  Donor->>P: Open campaign link
  P->>A: GET campaign
  Donor->>P: Name, email, amount
  P->>A: POST donate
  A->>D: Create donation and checkout session
  A-->>P: Checkout URL
  Donor->>S: Pay
  S->>A: Signed webhook
  A->>D: Mark donation paid
  A-->>Donor: Receipt by email
```

## grants

- **Purpose:** District grants: cycles, club applications, review, sign-off, payments and interim reports.
- **Who uses it:** Club Admin applies. District Admin runs the cycle and decides. Feature `grants`.
- **Entry points:** Foundation & Giving > Grants; routes `/club-admin-dashboard/grants`, `/grants/[applicationId]`, and district equivalents.
- **Happy path:**
  1. District opens a grant cycle and sets its rules.
  2. Club presses "Start an application", adds budget lines, members and files, and saves.
  3. Club submits. Each step is an action (`POST /api/clubs/{scopeId}/grants/applications/{id}/actions/{action}`).
  4. District reviews, comments ("Post comment only"), and approves or returns it.
  5. District records the payment.
  6. Club files an interim report ("File interim report") and the final report.
- **Data created or changed:** `grant_cycles`, `grant_applications`, `grant_application_lines`, `grant_application_members`, `grant_attachments`, `grant_events`, `grant_signoffs`, `grant_payments`, `grant_interim_reports`, `grant_notifications`, `grant_club_qualifications`.
- **Other modules affected:** `attendance` (the page reads attendance data, used for qualification), projects.
- **Notifications sent:** emails for each stage from the notification queue (`GrantNotificationEmailBackgroundService`).

```mermaid
flowchart LR
  A["District opens cycle"] --> B["Club drafts application"]
  B --> C["Club submits"]
  C --> D{"District review"}
  D -- "Return" --> B
  D -- "Approve" --> E["Sign-offs"]
  E --> F["Payment recorded"]
  F --> G["Interim report"]
  G --> H["Final report and close"]
```
