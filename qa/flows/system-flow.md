# ROW system flow: the life of a district

This file follows one district from the day it is created to the Rotary-year rollover. Every step names the page, the API route and the main code file, so a tester can follow it in the product.

Sources: `qa/inventory.json` (pages, API calls, menus, jobs, tables), the controllers and services named in each step, `row/README.md`, `row/ROW-CHANGES.md` (2026-11-16, subscriptions) and `row/HANDOFF.md`.

## 1. Architecture

```mermaid
flowchart LR
  Browser["Browser: admin web app (Next.js, row/admin)"]
  App["Member app (Flutter, row/mobile)"]
  Sites["Public club and district websites"]
  Mkt["Marketing site (row/website)"]
  API["ROW API (ASP.NET Core, Dapper)"]
  Jobs["Background services inside the API (35)"]
  Workers["Worker programs (6, scheduled)"]
  DB[("MySQL: row_production")]
  Brevo["Brevo: email"]
  FCM["Firebase: push"]
  Stripe["Stripe: Checkout and Connect"]
  RI["Rotary.org API"]
  Events["Kaizen Events instance"]

  Browser --> API
  App --> API
  Sites --> API
  Mkt --> API
  API --> DB
  Jobs --> DB
  Workers --> DB
  API --> Brevo
  Jobs --> Brevo
  Jobs --> FCM
  Workers --> Brevo
  Workers --> FCM
  API --> Stripe
  Stripe -- "signed webhook" --> API
  Brevo -- "delivery webhook" --> API
  Workers --> RI
  API --> RI
  API -- "bridge /api/events" --> Events
  Events -- "webhook" --> API
```

Notes on the diagram.

- The admin web app serves all four admin roles plus the public pages under `/` (home, legal pages, pay pages).
- The API runs 35 hosted background services (push, scheduled email, reminders, subscriptions, rollover). They are registered in `row/api/Program.cs` and most are behind `BackgroundJobs:Enabled`.
- Six worker programs live in `row/workers`: `RotaryOrgSyncWorker`, `GreetingsWorker`, `AwardsAutoCalcWorker`, `RccGoalsFetcher`, `RotaryOrgReportsFetcher`, `AssistantIndexWorker`. They run from a scheduler, outside the API process.
- Notifications are email (Brevo) and in-app push (Firebase) only. ROW sends no SMS and no WhatsApp (`row/api/Services/OtpChannelPolicy.cs`, `row/README.md`).
- Timestamps are stored in UTC and go out with a "Z". Each district has its own time zone (`district_master.Timezone`), used by reminders, greetings and reports.
- The UI is offered in 8 languages. A member's language is saved with `PUT /api/members/me/language`.
- Eight inbound webhooks exist: Brevo, Events, Stripe, and five older payment webhooks kept from the ported code (club dues, event payment, membership dues, wallet, website billing).

## 2. Hierarchy

```mermaid
flowchart TD
  SA["Super Admin: whole platform"]
  Zone["Zone (zone_master)"]
  District["District (district_master)"]
  DA["District Admin"]
  AGGroup["AG group: clubs assigned to one Assistant Governor (district_ag)"]
  AG["Assistant Governor"]
  Club["Club (club_master)"]
  CA["Club Admin"]
  Member["Member (member_master_profile, club_members)"]
  Anon["Anonymous visitor: public pages and pay links"]

  SA --> Zone
  Zone --> District
  District --> DA
  District --> AGGroup
  AGGroup --> AG
  AGGroup --> Club
  Club --> CA
  Club --> Member
  Anon -.-> Club
```

Scope rules that hold everywhere.

- Roles are rows in `member_roles`. They are read from the database on each call, not trusted from the token.
- `ScopeWriteGuardMiddleware` limits writes on `api/clubs/{id}` and `api/districts/{id}` to the managers of that club or district. Reads are open to members of that scope unless the controller narrows them.
- Year-wise admin rights (`AdminYearService`) can limit an admin to the Rotary years they hold office in.
- `SubscriptionGateMiddleware` can lock a club or district that has no working subscription (only when `Subscriptions:Enforce` is on).

## 3. End to end flow

```mermaid
flowchart TD
  A["1. Super Admin creates zone and district"] --> B["2. Tenant: edition, trial or subscription"]
  B --> C["3. District Admin role assigned"]
  C --> D["4. Clubs and members arrive: Rotary.org sync or manual"]
  D --> E["5. AG groups and Club Admins set"]
  E --> F["6. Daily use: members, meetings, projects, communication"]
  F --> G["7. Reporting: monthly report, e-governance, custom reports"]
  F --> H["8. Payments: dues, donations, event links through Stripe"]
  G --> I["9. Year end: rollover page, officer progression"]
  H --> I
  I --> J["10. 1 July: Rotary year changes, next year starts"]
  J --> F
```

### Step 1. Onboarding: district is created

1. Super Admin signs in and lands on Setup (`/admin`). The page lists zones (`ZonesController`).
2. Super Admin opens a zone (`/zones/[id]/districts`) and chooses to add a district (`/districts/new`). Save calls `POST /api/districts` (`DistrictsController`, `DistrictService`). A row is written to `district_master`. A logo can be uploaded with `POST /api/districts/upload`.
3. Super Admin sets the district currency in Settings > Currency (`PUT /api/districts/{id}/default-currency`).
4. Alternative start: a governor-elect fills the public booth form (`/public/booth`). The sign-up waits in Settings > Booth sign-ups. "Mark paid and set up" creates the district tenant, gives every club the Club Basic edition and starts planning with that governor-elect, who is emailed (`BoothSignupController`). This needs the `planning_mode` feature.

### Step 2. Tenant, trial and subscription

1. Settings > Tenants (`/settings/tenants`, `TenantsController`) holds the tenant record for each district: edition, term end, auto renew.
2. "Start a 60-day trial" calls `POST /api/tenants/{districtId}/trial`. A trial is an ordinary tenant with an end date.
3. "Apply edition" calls `POST /api/tenants/{districtId}/apply-edition`. It switches module rows on or off in `district_modules` and `club_modules`. It never deletes data.
4. "Convert to paid" calls `POST /api/tenants/{districtId}/convert-trial`. It clears the end date.
5. The newer subscription flow (spec KIS/ROW/SUB/01) uses `tenant_subscriptions`. A district row has `fk_club_id = 0`. A club can have its own row.
   - District subscribed: its clubs get the Reporting level.
   - Club subscribed: that club gets the Full level.
   - Neither: level None.
6. Buying: the District Admin or Club Admin opens Settings > Subscription and presses buy. `POST /api/subscriptions/orders` prices the order on the server (`subscription_prices`), checks the buyer holds an office on record at Rotary International (`ri_club_officers`) and opens a hosted checkout. The Stripe webhook settles it (flow `subscription`). Paying while active adds one year to the end of the term.
7. Offline payment: Super Admin activates the subscription from Settings > District Subscription or Club Subscription (`POST /api/subscriptions/activate-offline`).
8. Enforcement is behind `Subscriptions:Enforce` (default off) with `Subscriptions:GraceDays` (default 30). When on, locked routes answer 403 with a code such as `subscription_required` and the app shows a full-screen lock.

See [subscriptions.md](subscriptions.md).

### Step 3. Setup: people and structure

1. District Admin role: Super Admin (or an existing admin) assigns it from the member list with `POST /api/admin/assign-role` (`RoleService`). The person gets a role email with a temporary password.
2. Clubs: Super Admin adds a club at `/clubs/new` (`POST /api/clubs`, `club_master`), or clubs arrive from Rotary.org. `ClubSyncService` matches on the Rotary club id, updates only the fields Rotary.org owns and never deletes a club.
3. Members: three ways in.
   - `RotaryOrgSyncWorker` pulls clubs and members on a schedule. It refuses to run against any database whose name does not start with "row".
   - Super Admin compares ROW and Rotary.org side by side in Settings > Rotary.org and fixes one row at a time (`RotaryOrgManualSyncController`).
   - A Club Admin adds a member at `/members/new-v2` (`POST /api/clubs/{clubId}/members`). The member gets a welcome email (`MemberService`, `EmailService.SendNewMemberWelcomeEmailAsync`).
4. AG groups: District Admin opens Members & Clubs > Assistant Governors (`/district-admin-dashboard/ag`), picks a member and the clubs they look after. `POST /api/districts/{districtId}/ag` writes `district_ag`. The AG gets an email.
5. Club Admins: assigned per club from the member list, or by Super Admin in Settings > Club Leadership ("make admin", scheduled leadership emails).
6. District committee, club board of directors, sub groups and past presidents are filled in by their admins.
7. Modules and menus: Super Admin switches platform features (Settings > Modules and Features), assigns modules to districts and clubs, and shows or hides menu entries (Settings > Menus). Entries marked `defaultOff` stay hidden until switched on.

See [platform-setup.md](platform-setup.md) and [members.md](members.md).

### Step 4. Daily use

| Area | What happens | Flow file |
|---|---|---|
| Members | Directory, profile edits, family, designations, prospects | [members.md](members.md) |
| Meetings | Attendance, makeups, speakers, duties, upcoming events | [meetings-attendance.md](meetings-attendance.md) |
| Projects | Service projects by avenue, photos, Rotary.org showcase sync | [projects.md](projects.md) |
| Foundation | TRF contributions, donations, grants | [foundation-giving.md](foundation-giving.md) |
| Goals | RCC goals, district set goals, targets, citation points | [goals.md](goals.md) |
| Communication | Announcements, newsletters, documents, mass email, bulletins | [communication.md](communication.md) |
| Engagement | Milestones, points, member map, chat moderation | [engagement.md](engagement.md) |
| Websites | Club and district public sites | [websites.md](websites.md) |
| Events | Kaizen Events through the ROW bridge | [events.md](events.md) |

Members do most of this in the mobile app. Admins use the web app.

### Step 5. Reporting

1. Club monthly report: the Club Admin opens the month, the report is initialised (`POST /api/clubs/{clubId}/monthly-reports/init/{yearId}/{month}`), meetings, projects and TRF figures are pulled in, and the admin submits it with "upload to district". `CmrSubmissionMailer` emails the PDF to the district recipients.
2. E-governance: the district sees every club's report status, OCV documents and citation points in one place.
3. District report: Word and Excel downloads built from goals, awards and report data.
4. Custom reports: saved report definitions (`custom_reports`), run on demand, exported, or emailed to officers on a schedule (`CustomReportScheduleBackgroundService`).
5. Platform reports for Super Admin: daily stats report and district performance report, both sent by scheduled jobs.

See [egovernance-dashboards.md](egovernance-dashboards.md).

### Step 6. Payments

```mermaid
sequenceDiagram
  participant Payer
  participant Admin as Admin web or app
  participant API as ROW API
  participant Stripe
  participant DB as MySQL
  Payer->>Admin: Opens a pay page or presses Pay
  Admin->>API: Create order for the flow
  API->>DB: Price on the server and store a checkout session
  API-->>Admin: Hosted checkout URL
  Payer->>Stripe: Pays on the Stripe page
  Stripe->>API: Signed webhook checkout.session.completed
  API->>DB: Claim the session and mark the record paid
  API-->>Payer: Thank-you page and receipt email
```

- Seven flows settle through one service (`PaymentSettlementService` in `row/api/Services/Payments/PaymentCheckoutService.cs`): `wallet`, `website`, `club_dues`, `membership_dues`, `event_link`, `subscription`, `donation`.
- The Stripe webhook (`POST /api/public/payments/stripe/webhook`, `StripeWebhookController`) is the only place a Stripe payment is marked paid. Settling is idempotent and checks amount and currency.
- The gateway fee is added on top so the receiver gets the full price. Rates come from configuration per currency.
- Money owed to a club or district goes to its own connected account. Stripe Connect creates an Express account and the owner finishes onboarding on Stripe's page. Only the account id is stored (`payment_accounts`, `PaymentAccountsController`).
- Each club or district can switch collection to offline (`payment_collection_settings`). Offline payments are recorded by an admin and approved or rejected.
- The Cashfree and Razorpay code paths from the source product are kept but never run on ROW.

See [dues-payments.md](dues-payments.md) and [foundation-giving.md](foundation-giving.md).

### Step 7. Year end and Rotary-year rollover

1. Before 1 July, a district in planning mode lets the governor-elect appoint next year's officers and invite them (`/planning`, `PlanningController`). `PlanningCutoverBackgroundService` takes the district live when its cut-over time passes.
2. Officer progression suggests the chain President-Nominee, President-Elect, President, Immediate Past President. Nothing is written until an admin confirms each step (`OfficerProgressionController`).
3. Club Admin and District Admin open Settings > Year-end Rollover. The page previews every change, then "Confirm" applies it (`POST /api/rollover/{scope}/{scopeId}/apply`, `YearRolloverService`). It carries committees with the picked members and chosen officers into the next Rotary year, and puts the outgoing club president in as Immediate Past President. Every inserted row is recorded in `year_rollover_item`, so "Undo last rollover" removes exactly those rows.
4. On 1 July `RotaryYearRolloverBackgroundService` inserts the next year in `rotary_year_master` if it is missing and moves the `IsCurrent` flag. Super Admin can also add the next year by hand in Settings > Rotary Years.
5. Subscriptions run on their own term dates. `SubscriptionDailyService` sends renewal reminders 30, 7 and 1 days before the end. `TenantRenewalService` sends notices for older tenant terms.
6. After rollover the new year's admins take over. With the year rule on, last year's admins can no longer edit the new year.

## 4. Background work at a glance

| Job | What it does | Notifies |
|---|---|---|
| `AnnouncementPushBackgroundService`, `EventPushBackgroundService`, `NewsletterPushBackgroundService`, `DocumentPushBackgroundService`, `ProjectPushBackgroundService` | Every 60 seconds: push for items whose publish time has passed | Push |
| `ReminderPushBackgroundService` | Push for announcement and event reminders that are due | Push |
| `EmailScheduledSendBackgroundService` | Emails announcements, events, newsletters and reminders; reserves email credits | Email |
| `MeetingReminderBackgroundService`, `VolunteerReminderBackgroundService`, `VolunteerFollowupBackgroundService`, `YouthReminderBackgroundService` | Reminders in the district's local time | Email, push |
| `SubscriptionDailyBackgroundService`, `TenantRenewalBackgroundService` | Renewal reminders, officer sync, role clean-up | Email |
| `RotaryYearRolloverBackgroundService` | Moves the current Rotary year on 1 July | none |
| `PlanningCutoverBackgroundService` | Takes planning districts live | Email |
| `CustomReportScheduleBackgroundService`, `DailyStatsReportBackgroundService`, `DistrictPerformanceReportBackgroundService` | Scheduled reports | Email |
| `EngagementBackgroundService`, `TargetAlertsBackgroundService`, `ProspectFollowUpBackgroundService`, `InvitePromptBackgroundService` | Milestones, target alerts, prospect and invite nudges | Email, push |
| `PrivacyRetentionBackgroundService` | Retention rules for personal data | none |
| `WebsiteProvisioningBackgroundService`, `ClubWebsiteReminderBackgroundService` | Sets up paid club websites, renewal reminders | Email |
| `EventsRoleSyncBackgroundService` | Nightly role sync to the Events instance | none |
| `GreetingsWorker` | Birthday and anniversary greetings per club and district settings | Email, push |
| `RotaryOrgSyncWorker` | Clubs and members from Rotary.org | Email to the person who started it |
| `AwardsAutoCalcWorker`, `CitationAutoPointsBackgroundService` | Citation auto points | Email on completion |

Jobs and workers skip owners whose subscription no longer works when enforcement is on.
