# Role journey: Super Admin

The Super Admin runs the platform. They see every zone, district and club, pass every scope and subscription check, and own all settings. Their side menu has 19 entries (`qa/inventory.json`, `nav.super_admin`).

## What the role can see and do

- Every district and club dashboard, opened through Global Search.
- All master data, module switches, menu switches and feature flags.
- Tenants, editions, subscriptions prices and offline activation.
- Rotary.org manual sync and the sync logs.
- Platform logs: audit log, email log, push log, login log.
- Credits, wallet pricing, club and district websites.
- Events and QR management for any linked scope.

Limits: Super Admin writes are still recorded in `audit_log`. Two-step verification can be required (`AccountSecurity:RequireMfaForSuperAdmins`). Adding or removing a Super Admin needs an emailed code.

## Side menu

| Menu entry | Route | Flow |
|---|---|---|
| Setup | `/admin` | [platform-setup.md#admin](platform-setup.md#admin) |
| Districts | `/districts` | [platform-setup.md#districts](platform-setup.md#districts) |
| Clubs | `/clubs` | [platform-setup.md#clubs](platform-setup.md#clubs) |
| Global Search | `/settings/global-search` | [platform-setup.md#global-search](platform-setup.md#global-search) |
| Global Member Search | `/settings/global-member-search` | [platform-setup.md#global-member-search](platform-setup.md#global-member-search) |
| App Maintenance | `/settings/app-maintenance` | [platform-setup.md#app-maintenance](platform-setup.md#app-maintenance) |
| System | `/settings/audit-log` | [privacy-security.md#audit-log](privacy-security.md#audit-log) |
| Email Log | `/settings/email-log` | [communication.md#email-log](communication.md#email-log) |
| Reports | `/settings/reports` | [egovernance-dashboards.md#reports](egovernance-dashboards.md#reports) |
| Rotary.org | `/settings/rotary-org` | [platform-setup.md#rotary-org](platform-setup.md#rotary-org) |
| Goal Setting, Data Import | `/settings/goal-imports` | [goals.md#goal-imports](goals.md#goal-imports) |
| International President | `/settings/international-president` | [platform-setup.md#international-president](platform-setup.md#international-president) |
| Wallet | `/settings/wallet` | [dues-payments.md#wallet](dues-payments.md#wallet) |
| Razorpay Route Accounts | `/settings/razorpay-route-accounts` | [dues-payments.md#razorpay-route-accounts](dues-payments.md#razorpay-route-accounts) |
| Modules and Features | `/settings/features` | [platform-setup.md#features](platform-setup.md#features) |
| Booth sign-ups | `/settings/booth-signups` | [platform-setup.md#booth-signups](platform-setup.md#booth-signups) |
| Website Data Modules | `/settings/website-data-modules` | [websites.md#website-data-modules](websites.md#website-data-modules) |
| Payments & Dues | `/settings/payments-and-dues` | [dues-payments.md#payments-and-dues](dues-payments.md#payments-and-dues) |
| Events and QR | `/events/manage` | [events.md#events](events.md#events) |

The Settings hub (`/settings`) reaches the pages that are not on the menu: tenants, editions, menus, rotary years, designations, currency, themes, translations, help centre and the rest.

## A real day

```mermaid
flowchart TD
  A["Sign in, two-step code"] --> B["Setup: check zones and districts"]
  B --> C{"New district today?"}
  C -- "Yes" --> D["Add district, set currency"]
  D --> E["Tenant: trial or edition"]
  E --> F["Assign modules, switch menus"]
  F --> G["Assign the District Admin"]
  C -- "No" --> H["Booth sign-ups: mark paid and set up"]
  G --> I["Rotary.org: sync clubs and members"]
  H --> I
  I --> J["Support: Global Search, open a club dashboard"]
  J --> K["Fix a member: Global Member Search"]
  K --> L["Check logs: email, push, audit"]
  L --> M["Subscriptions: prices, offline activation"]
  M --> N["Credits and wallet"]
  N --> O["Reports across districts"]
```

1. **Sign in.** `/login`, then the two-step code. Lands on Setup when Super Admin is the only role.
2. **Onboard a district.** Add the district, set its currency, start a trial or apply an edition in Settings > Tenants, assign modules, switch menu entries on, and assign the District Admin role. See [system-flow.md](system-flow.md), steps 1 to 3.
3. **Process booth sign-ups.** Mark a governor-elect's sign-up paid. The tenant and planning workspace are created.
4. **Keep data in step with Rotary.org.** Compare clubs and members, fix one row at a time, review duplicates.
5. **Support admins.** Find a club or district in Global Search and open its dashboard as they see it. Use "Back to Search" to return. Fix a member's email in Global Member Search. Check Mobile Login Check when someone cannot sign in to the app.
6. **Watch delivery.** Email Log for failed emails, Push Logs for stuck pushes, Audit Log for who changed what.
7. **Money and plans.** Set subscription prices, activate an offline payment, add email credits, review wallet top-ups.
8. **Content and masters.** Login announcement, help centre articles, translations, designations, areas of focus, RI codes.
9. **Before 1 July.** Check Rotary Years has the next year. Review year-wise admin rights. Start planning for districts that asked for it.

## Things to test for this role

- Every `/settings/...` page loads and its save works.
- A page opened from Global Search shows the chosen club or district name, not the Super Admin's own club.
- Hidden menu entries stay hidden for admins until switched on in Settings > Menus, and appear right after.
- A feature switched off in Modules and Features closes both the page and its API (404).
- Offline subscription activation changes the access level of the club or district at once.
