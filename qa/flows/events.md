# Events flows

Covers the Events and QR module: event setup, registration, badges, gate scanning and the public event pages.

Main files: `row/api/Controllers/EventsBridgeController.cs`, `EventsLinksController.cs`, `EventsWebhooksController.cs`, `EventMastersController.cs`, `row/api/Services/Events/EventsBridge.cs`, `EventsLinkService.cs`, `EventsTokenService.cs`, `EventsWebhookService.cs`, `EventsRoleSyncBackgroundService.cs`, admin pages under `row/admin/src/app/events`, `e`, `register`, `past-events`, `badge`, and the app screens in `row/mobile/lib/presentation/screens/events_hub`.

What to know first.

- Events is a separate "Kaizen Events" instance with its own database. ROW never talks to it from the browser. The admin and the app call ROW routes under `/api/events/...` and ROW forwards them with the caller's Events token.
- The bridge is default deny. A path must start with an allowed prefix. Money routes are blocked unless `Events:PaymentsEnabled` is on. WhatsApp routes are always blocked.
- The module is a normal ROW module: platform feature `events_qr` plus the module assigned per district or club. The module flag is off on the test server, so these pages show as unavailable there.
- This is different from ROW's own calendar (`upcoming-events`, `district-events`) in [meetings-attendance.md](meetings-attendance.md).

```mermaid
sequenceDiagram
  participant U as Admin or app user
  participant R as ROW API bridge
  participant L as Events link service
  participant E as Kaizen Events API
  participant D as ROW MySQL
  U->>R: Call /api/events/...
  R->>L: Is events_qr on and is this scope linked?
  L->>D: events_org_links, events_user_links
  R->>R: Route allowed? Money and WhatsApp rules
  R->>E: Forward with the caller's Events token
  E-->>R: Response
  R-->>U: Response
  E->>R: Webhook for registrations and notices
  R->>D: events_webhook_deliveries, events_notifications, events_registration_members
```

## events

- **Purpose:** The Events and QR hub in the admin: create events, design registration forms and badges, see registrations, attendees, gate scan summaries, exhibitor engagement and analytics.
- **Who uses it:** District Admin and Club Admin of a linked district or club. Super Admin for any. Signed-in members reach their own event pages. The public sees the event list at `/events`.
- **Entry points:** Events on the club and district menus (`/club-admin-dashboard/events`, `/district-admin-dashboard/events`); Super Admin menu "Events and QR" (`/events/manage`); 32 routes under `/events/...` including `/events/[eventId]/analytics` and `/events/[eventId]/badges`.
- **Happy path:**
  1. A Super Admin switches the `events_qr` feature on and assigns the module to the district or club.
  2. The first visit to the hub creates the link between the ROW scope and an Events organisation (`EventsLinksController`).
  3. The nightly role sync gives the right ROW officers the organiser and accountant roles in Events and removes stale ones.
  4. The admin creates an event, sets up the registration form and a badge template ("Create template", "Design", "Preview with sample data", "Check long names").
  5. People register on the public page (see `register` and `e`).
  6. On the day, staff scan badges at the gate in the app. The hub shows "Gate scan summary" and "Attendees".
  7. After the event, analytics, exhibitor engagement and referrals are read in the hub.
- **Data created or changed:** in ROW: `events_org_links`, `events_user_links`, `events_webhook_deliveries`, `events_notifications`, `events_registration_members`. All event data itself lives in the Events database.
- **Other modules affected:** `modules` (removing the module switches the link off; data stays), the app Events hub, `upcoming-events` (calendar feed of events).
- **Notifications sent:** Events sends its own registration emails. ROW shows event notices in the app inbox from `events_notifications`. No WhatsApp and no SMS.

## event-masters

- **Purpose:** Master lists used by event payment links: food preferences and T-shirt sizes.
- **Who uses it:** Super Admin.
- **Entry points:** menu Payments & Dues (lands here), route `/settings/event-masters`.
- **Happy path:** pick the list, add, edit or delete an entry (`/api/event-masters/food-preferences`, `/api/event-masters/tshirt-sizes`).
- **Data created or changed:** `event_food_preferences`, `event_tshirt_sizes`.
- **Other modules affected:** `event-payment-links`, member forms that read these lists.
- **Notifications sent:** none.

## e

- **Purpose:** The short public link to one event's registration form.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/e/[slug]`, shared by the organiser.
- **Happy path:** 1. Open the link. 2. Fill the form and tick consent. 3. Submit. 4. See the confirmation, or "Back to the form" to correct an error. Calls go through the public bridge routes, which are rate limited.
- **Data created or changed:** the registration in the Events database. ROW may record the member match in `events_registration_members` when the webhook arrives.
- **Other modules affected:** `events`, `badge`.
- **Notifications sent:** registration confirmation from Events.

## register

- **Purpose:** The public registration page of an event, by slug. Same form as `e` with the full address.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/register/[slug]`.
- **Happy path:** same steps as `e`.
- **Data created or changed:** same as `e`.
- **Other modules affected:** `events`, `badge`.
- **Notifications sent:** registration confirmation from Events.

## past-events

- **Purpose:** A public archive of past events with a detail page each.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/past-events`, `/past-events/[slug]`.
- **Happy path:** filter the list, open an event, read its summary. "Back to past events" returns to the list.
- **Data created or changed:** none.
- **Other modules affected:** `events`.
- **Notifications sent:** none.

## badge

- **Purpose:** A registrant's own badge page, opened from a personal link, with a PDF download.
- **Who uses it:** A registered attendee. No sign-in, the link carries the token.
- **Entry points:** `/badge` with the token from the registration email.
- **Happy path:** 1. Open the link. 2. The badge with the QR code is shown. 3. Press download for the PDF. An invalid link shows "Link not valid".
- **Data created or changed:** none.
- **Other modules affected:** `events` (gate scan reads this QR).
- **Notifications sent:** none.
