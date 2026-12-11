# Subscription flows

Covers district and club subscriptions under spec KIS/ROW/SUB/01: access levels, buying, offline activation, executive access, reminders and what happens at expiry.

Main files: `row/api/Controllers/SubscriptionsController.cs`, `row/api/Services/SubscriptionAccess.cs`, `SubscriptionGateMiddleware.cs`, `SubscriptionBillingService.cs`, `SubscriptionOfficers.cs`, `SubscriptionDailyService.cs`, `ExecutiveSignInService.cs`, `TenantRenewalService.cs`, admin pages under `row/admin/src/app/*/subscription` and `row/admin/src/components/subscriptions/`. Design note: `row/ROW-CHANGES.md`, section 2026-11-16.

Key facts.

- Both kinds of subscription are rows of `tenant_subscriptions`. A district row has `fk_club_id = 0`.
- Access level of a club: **None** (nothing bought), **Reporting** (its district subscribed), **Full** (the club subscribed).
- Everything is behind `Subscriptions:Enforce` (default off). `Subscriptions:GraceDays` defaults to 30.
- Super Admins always pass the gate.
- Nothing is deleted at expiry. Access closes and scheduled sends stop.

```mermaid
flowchart TD
  A["Officer opens Subscription page"] --> B{"Holds an office on record at RI?"}
  B -- "No" --> X["Cannot buy"]
  B -- "Yes" --> C["POST /api/subscriptions/orders: server prices the order"]
  C --> D["Stripe hosted checkout"]
  D --> E["Webhook settles flow subscription"]
  E --> F["tenant_subscriptions row active for one year"]
  F --> G["District: clubs get Reporting level"]
  F --> H["Club: club gets Full level"]
  F --> I["Daily pass: officer sync and invitations"]
  I --> J["Reminders 30, 7 and 1 days before the end"]
  J --> K{"Renewed?"}
  K -- "Yes" --> F
  K -- "No" --> L["After grace days: routes answer 403, sends stop"]
```

## subscription

- **Purpose:** The subscription page of a club or a district: current level, end date, price and the buy or renew button.
- **Who uses it:** Club Admin, District Admin, and club executives who signed in with an email code.
- **Entry points:** Settings > Subscription; routes `/club-admin-dashboard/subscription`, `/district-admin-dashboard/subscription`.
- **Happy path:**
  1. Open the page. It reads `GET /api/subscriptions/club/{clubId}` or `/district/{districtId}`.
  2. Press buy or renew. `POST /api/subscriptions/orders` checks the buyer's office against Rotary International officers and prices the order from `subscription_prices`.
  3. The browser goes to the hosted checkout. The price plus the processing fee is shown.
  4. After payment the webhook settles the order. The term starts, or one year is added to the end if it was still active.
  5. The page polls `GET /api/subscriptions/orders/{orderId}` and shows the new end date.
  6. For a district, its clubs' officers are read from Rotary International in the background after activation.
- **Data created or changed:** `subscription_orders`, `tenant_subscriptions`, `payment_checkout_sessions`, `ri_club_officers`, `member_roles` (roles marked `via_subscription`).
- **Other modules affected:** every club and district route through the gate. Locked pages show "Available with Club subscription" and locked menu entries are marked. Chat, wallet, club website, payment accounts, mass email and logs need a working seat.
- **Notifications sent:** invitations by email to officers newly on record. Reminder emails to the buyer 30, 7 and 1 days before the end (`SubscriptionDailyService`).

```mermaid
sequenceDiagram
  participant O as Officer
  participant W as Subscription page
  participant A as ROW API
  participant S as Stripe
  participant D as MySQL
  O->>W: Press buy
  W->>A: POST /api/subscriptions/orders
  A->>D: Check office, read price, create order and session
  A-->>W: Checkout URL
  O->>S: Pay
  S->>A: Signed webhook
  A->>D: Settle order, activate or extend tenant_subscriptions
  W->>A: GET order status
  A-->>W: Active until end date
```

## subscriptions

- **Purpose:** Short link. `/settings/subscriptions` redirects to `/settings/club-subscription`.
- **Who uses it:** Super Admin.
- **Entry points:** `/settings/subscriptions`.
- **Happy path:** open the route and land on the club subscription settings.
- **Data created or changed:** none.
- **Other modules affected:** `club-subscription`, `district-subscription`.
- **Notifications sent:** none.

## club-subscription

- **Purpose:** Super Admin settings for club subscriptions: the price and offline activation.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Subscriptions (club tab), route `/settings/club-subscription`.
- **Happy path:** 1. Set the club price (`PUT /api/subscriptions/prices/{kind}`). 2. For a club that paid outside the product, pick the club and activate (`POST /api/subscriptions/activate-offline`).
- **Data created or changed:** `subscription_prices`, `tenant_subscriptions`.
- **Other modules affected:** `subscription`, the gate.
- **Notifications sent:** officer invitations follow from the daily pass.

## district-subscription

- **Purpose:** Super Admin settings for district subscriptions: the price and offline activation.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Subscriptions (district tab), route `/settings/district-subscription`.
- **Happy path:** 1. Set the district price (`PUT /api/subscriptions/prices/{kind}`). 2. Activate a district offline (`POST /api/subscriptions/activate-offline`). Its clubs' officers are then read in the background.
- **Data created or changed:** `subscription_prices`, `tenant_subscriptions`, `ri_club_officers`.
- **Other modules affected:** `subscription`, `tenants`, the gate.
- **Notifications sent:** officer invitations follow from the daily pass.

## Related flows in other files

- Trial, edition and paid conversion of a district tenant: `tenants` in [platform-setup.md](platform-setup.md).
- Executive sign-in by email code: `exec-signin` in [auth-account.md](auth-account.md).
- The app shows a full-screen lock when the API answers `app_subscription_required` (`row/mobile/lib/presentation/widgets/common/subscription_lock_screen.dart`).
- The daily pass can be run by hand by a Super Admin: `POST /api/subscriptions/run-daily`.
