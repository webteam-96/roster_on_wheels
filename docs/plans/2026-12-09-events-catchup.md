# Events catch-up: kaizen_events_merge 2cb07708 -> e2d29aa9 (9 Dec)

Owner 9 Dec: the Events developer builds in kaizen_events_merge; bringing his changes into ROW is our work.
387 commits since ROW's last integration (2cb07708, 1 Dec): backend 465 files, web 524, mobile 198. 7 new EF migrations
(UbParityCertsMemberLinks, D53OneProfile, D61ReferenceAtConfirm, D62KaizenOwnedAccounts, D64SplitAccountRoles,
D66SplitsGuard, D72MessagingProviderKeys) to run on `row_events` with `Kaizen.Cli migrate` when the instance is updated.

## Breaks ROW when the instance is updated
- **Pass mapping removed** (GET/PUT gate/pass-mapping, /problems, /suggest, /preview, /apply). ROW admin still calls them:
  `admin/src/lib/events/badges.ts:133-139` and the screen that uses them. Find what replaced it in Events, port or remove.
- `GET /s/{code}` moved to `events/{eventId}/short-links/s/{code}`; short links and QR now open the form-only page
  `/register/{slug}` (ROW needs that page, decision E6).

## New API (27 routes) to check for ROW screens
- DELETE /api/v1/platform/payment-accounts/{accountId}
- DELETE /api/v1/platform/payment-accounts/{accountId}/cashfree-vendors/{vendorId}
- DELETE /api/v1/platform/payment-accounts/{accountId}/route-accounts/{id}
- GET /api/v1/badge-fonts/{file}
- GET /api/v1/dev/route-accounts/code
- GET /api/v1/events/{eventId}/kiosk/registrations/{rid}/badge.pdf
- GET /api/v1/events/{eventId}/short-links/api/v1/s/{code}
- GET /api/v1/events/{eventId}/short-links/s/{code}
- GET /api/v1/events/{eventId}/staff/invites/{inviteId}/link
- GET /api/v1/finance/split-holds
- GET /api/v1/orgs/{orgId}/staff/invites/{inviteId}/link
- GET /api/v1/platform/messaging-providers
- GET /api/v1/platform/staff/invites/{inviteId}/link
- GET /api/v1/public/registrations/{registrationId}/badge-link
- POST /api/v1/events/bulk-delete
- POST /api/v1/events/{eventId}/gate/badge-templates/{templateId}/long-text
- POST /api/v1/finance/split-holds/{paymentId}/fund-transfer
- POST /api/v1/finance/split-holds/{paymentId}/send-split
- POST /api/v1/me/photo
- POST /api/v1/platform/payment-accounts/{accountId}/cashfree-vendors/{vendorId}/kaizen-owned
- POST /api/v1/platform/payment-accounts/{accountId}/route-accounts/link
- POST /api/v1/platform/payment-accounts/{accountId}/route-accounts/send-code
- POST /api/v1/platform/payment-accounts/{accountId}/route-accounts/{id}/kaizen-owned
- PUT /api/v1/platform/messaging-providers
- PUT /api/v1/platform/payment-accounts/{accountId}/cashfree-vendors/{vendorId}
- PUT /api/v1/platform/payment-accounts/{accountId}/route-accounts/{id}
- PUT /api/v1/platform/payment-accounts/{accountId}/route-accounts/{id}/product

Not for ROW (decisions E8/E7/E10): platform payment-accounts, cashfree, route-accounts, split-holds (Razorpay/Cashfree),
messaging-providers (WhatsApp keys, Kaizen admin only). Likely for ROW: me/photo, staff invite links, events/bulk-delete,
public badge-link, kiosk badge.pdf, badge long-text, badge-fonts.

## Done (9 Dec)
- Pass mapping tab removed (D-56). Event form: slug field removed (D-57).
- Badge designer: grouped font picker (fontFamilies, D-70), Style, Capitals, Letter spacing, Long text wrap/shrink, and
  "Check long names" with a preview per badge (D-59, long-text route).
- Reference is null until confirmed (D-61): registrations list "Pending", detail, cash, finance, public form, app.
- Org events list: select and "Delete selected" (D-69, events/bulk-delete).
- Instance package: _local/deploy-2026-12-09c/events (api + cli from e2d29aa9, README with the 7 migrations).
  Not uploaded: needs the owner's OK.

## Left out on purpose
- Payments routes (Razorpay/Cashfree, split-holds, payment accounts, badge-link on payment page, kiosk badge.pdf):
  ROW payments are Stripe and off for Events.
- messaging-providers, staff invite links, me/photo (ROW owns identity and staff), copy template from another event.
- shortcut: badge-fonts/{file} is not bridged, so the designer canvas uses browser fonts; the server preview shows the
  real ones. Bridge it if designers complain about the canvas look.
