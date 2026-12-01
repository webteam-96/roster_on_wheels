# Plan: Events + QR in ROW through the Kaizen Events API

Date: 2026-12-01. Status: plan, not started. Owner decisions: "all modules, go with your recommendation" (2026-12-01).

## 1. Task card

**Goal:** ROW admins, members and guests use every Kaizen Events + QR feature from ROW's own admin (Next.js) and ROW's
own app (Flutter), while Kaizen Events stays a separate, live product (qrdemo.kaizenevents.live) that ROW only calls
over HTTP.

**Done when:**
- [ ] ROW API forwards ROW users' calls to the Events API (`/api/v1/...`) through one bridge, with ROW sign-in, a
      route allowlist, timeouts, and the user's own Events token.
- [ ] Every ROW district and club that turns Events on has a linked Events organization; ROW roles map to Events
      memberships automatically.
- [ ] Each module in section 6 has its ROW admin screens and ROW app screens, in ROW's design, reading and writing
      live Events data.
- [ ] No Events code, tables or secrets are copied into `row/`; `reference/kaizen_events_merge` stays pull-only.
- [ ] `dotnet test row/api.Tests` and `.github/workflows/ci.yml` stay green; each phase is verified on a test
      Events org (section 9).

**Out of scope:** changing the Events repo (we send the asks in section 8 to the Events developer), the Events
React web app and Flutter app (not ported, they stay Kaizen's), migrating Events data into ROW's database.

**Risk:** MED. Two live systems, money flows in M11-M14. Nothing in ROW's database is changed except new link tables.

## 2. Decisions taken (recommended options)

| # | Decision | Why |
|---|---|---|
| E1 | **ROW API is the only caller of the Events API.** Admin and app never call Events directly; no Events URL or key in any frontend. | One trust boundary; ROW sign-in, ROW branding, one place to log and limit. |
| E2 | **Per-user token exchange.** ROW API trades "ROW user X" for an Events access token for X (signed server-to-server call), caches it, and forwards with it. Events then applies its own roles and scope checks (`RequireScope`). | Events already knows who may see which org or event; ROW does not re-implement 686 endpoints' authorization. Audit logs in Events show the real person. |
| E3 | **One guarded pass-through, not 686 hand-written endpoints.** ROW exposes `/api/events/{**path}` and forwards to `/api/v1/{path}` for an allowlist of path prefixes (section 5). | The smallest code that covers every module. ROW-only logic (linking, roles, ROW notifications) gets its own small controller. |
| E4 | **Tenancy:** ROW district = one Events organization; each ROW club that uses Events = one Events organization. District-wide events live in the district org; club events in the club org. Event groups (shared wallet) stay inside one org. | Matches Events' Platform > Organization > Event model and ROW's district > club structure. |
| E5 | **Role mapping** (synced by ROW, never typed by hand): DG, DGE, district secretary, district admin -> `org_admin` on the district org; district treasurer -> `accountant`; club president, secretary, club admin -> `org_admin` on the club org; club treasurer -> `accountant`; event volunteers picked in ROW -> `event_admin` or `scanner` on that event; every ROW member -> plain user (registrant/visitor/member are created by Events when they register). `super_admin` is never given through ROW. | Admins see exactly their district's or club's events; nobody gets platform powers via ROW. |
| E6 | **Every page is in ROW; nobody is sent to a Kaizen Events site** (owner, 2026-12-01). Public registration form, event page, badge page, QR scan page are ROW pages reading `/api/events/public/*`. Kaizen Events is one independent product used as ROW's Events backend: one API, one database, nothing duplicated; API changes reach ROW through the bridge, new features need only ROW screens. | Owner: "I don't need to manage two different projects of the same thing." |
| E7 | **Notifications:** ROW-linked orgs use email + push only. ROW screens hide WhatsApp provider/template settings. | ROW rule: no WhatsApp, no SMS. |
| E8 | **Payments (M11-M14, M19): Stripe only** (owner, 2026-12-01: "in ROW it's only Stripe, build the whole payment flow, just wait for the Stripe integration"). ROW builds the whole event payment flow on Stripe; no Razorpay, Cashfree or Instamojo screens or calls for ROW events. Phase 6 waits for ROW's Stripe integration; phases 0-5 and 7 go ahead now. How the paid state reaches Events (Events Stripe adapter vs ROW records the Stripe payment on the Events registration) is settled when phase 6 starts. | Owner decision. |
| E11 | **ROW runs its own instance of the Events code** (owner, 2026-12-01: "events created through ROW, forms, QR, anything stay in ROW and never touch Kaizen Events"). Same code, unmodified, deployed on ROW's IIS (internal only, reached by ROW API) with its own database `row_events` on ROW's MySQL server. Never connects to qrdemo or Kaizen's database. Its `Public:BaseUrl` and `Media:PublicBaseUrl` point at ROW's hosts, so every link and QR is ROW's (A9 no longer needed); no WhatsApp keys; email/push in ROW's name. Updating = deploy the Events developer's new release + run its migrations. Not merged into ROW's API project (would fork the code). | Data never leaves ROW; still one codebase. |
| E12 | **Events + QR is a normal ROW module** (owner, 2026-12-01). Platform feature `events_qr` (Settings > Features) + module assignable per district/club. Access now: ROW SuperAdmin all; district admins their district; club admins their club; members the member/app side where the module is on. Finer permissions later. Org link is created automatically on first use (no "Turn on Events" step). ROW SuperAdmin = Events super_admin on ROW's instance (no separate operator account). Replaces the manual switch in E4/E5. | Owner: "it is a module in ROW, access it like normal modules with permissions." |
| E9 | **ROW's existing event code stays.** `EventMastersController`, `UpcomingEventsController`, `EventPaymentLinksController` and attendance QR keep serving club meetings, calendar and attendance. Kaizen Events is for registered/ticketed events (conference, fundraisers, expos). The ROW calendar shows both (phase 7). | No regression in working ROW modules; merging them is a later, separate decision (backlog). |
| E10 | **Infrastructure modules stay inside Events:** M01 sign-in, M02 security, M26 jobs, M27 web shell, M28 app shell. M04 platform settings and M15 Instamojo archive stay in the Events admin (Kaizen staff only). | They are Events' internals or Kaizen-only data. |

## 3. Ground truth (recon 2026-12-01)

- **Events backend:** .NET 10, `Kaizen.Api` clean architecture, ~150 controllers, ~686 endpoints, routes `api/v1/...`,
  envelope `{ ok, data }` / `{ ok:false, error:{ code, message, fields? } }`, camelCase, JWT access + refresh rotation,
  roles in `Kaizen.Domain/Identity/Roles.cs` (super_admin, org_admin, accountant, event_admin, scanner,
  exhibitor_staff, vendor, visitor, member, registrant), scopes platform / organization / event / company.
  Existing machine auth is only per-event `X-Kaizen-Token` for Google Forms (`IntegrationsController`): no general
  service-client auth yet (section 8, ask A1).
- **Events deploy:** `deploy/` migrations include all 28 modules (through `P13jFinalRun`, `D44ContactInquirySource`);
  live at qrdemo.kaizenevents.live. API host name and production config not read here (secrets).
- **Events web routes** used as the screen inventory: `event/:eventId/{form, registrations, members, payments, finance,
  gate, wallet, kiosk, content, schedule, sessions, sponsors, zones, exhibitors, cct, analytics, messaging, staff,
  coupons, landing, integrations, reviews, announcements}`, `finance/*`, `orgs`, `exhibitor/*`, `scan*`, `wallet*`.
- **Events app features** (`mobile/lib/features`): account, auth, badges, catalogue, cct, content, engagement,
  enquiries, events, exhibitor_area, exhibitors, form, home, inbox, members, onboarding, payments, profile, receipts,
  registrations, scanner, visitor, wallet.
- **ROW:** `row/api` .NET 8, `[Authorize]` + scope helpers (`ClubAdminAccessHelper`, `ClubScopeSql`), named rate-limit
  policies in `Program.cs`, camelCase JSON. Admin: Next.js, per-module clients in `admin/src/lib/*.ts`. App: Flutter,
  `lib/presentation/{screens,providers,widgets}`, `lib/data/models`. Existing event pieces listed in E9.

## 4. Architecture

```
ROW admin (Next.js) ─┐  ROW JWT                               Events JWT for this user
                     ├──► ROW API ── EventsBridge ─────────────────────► Events API (qrdemo / prod)
ROW app (Flutter) ───┘    │  1 ROW auth + allowlist + rate limit          api/v1/...
                          │  2 token exchange (cached per user)                 │
                          │  3 forward, stream body/files back                  ▼
                          └─ ROW DB: events_links, events_user_links      Events MySQL
Guests ── public pages (phase 1: Events form link; phase 7: ROW site via /api/events/public/*)
Gateways ── webhooks ──────────────────────────────────────────────────► Events API directly
```

New code in `row/api` (names follow the repo's existing style):

| Piece | What it does |
|---|---|
| `Services/Events/EventsOptions.cs` | Config: `Events:BaseUrl`, `Events:ClientId`, `Events:ClientSecret`, `Events:TimeoutSeconds`, `Events:Enabled`. Values only in server `api\web.config` / gitignored `appsettings.Local.json` (memory: IIS server API settings). |
| `Services/Events/EventsTokenService.cs` | Signed token exchange (ask A1), cache per ROW user until 1 minute before expiry, refresh on 401 once. |
| `Services/Events/EventsLinkService.cs` | Creates/links Events orgs for a district or club, syncs role memberships (E5) on demand and when ROW roles change (hook into the existing role-change paths; nightly re-sync in `workers`). |
| `Controllers/EventsBridgeController.cs` | `[Authorize]` `/api/events/{**path}`: checks the path against the allowlist and ROW's own guard (org belongs to the caller's district/club), forwards with the user's Events token via `IHttpForwarder` (YARP's forwarder: streams multipart uploads, PDFs, CSV/XLSX exports and badge images without buffering). Anonymous `/api/events/public/{**path}` with the `public-read` / `public-form` rate limits. |
| `Controllers/EventsLinksController.cs` | ROW-only endpoints: turn Events on for a district/club, show link status, re-sync roles. |
| DB migration | `events_org_links (row_scope_type, row_scope_id, events_org_id, created_at)` and `events_user_links (row_user_id, events_user_id)`. Reversible script in `row/database`. |

Rules the bridge enforces:
- Timeout 30 s (exports 120 s); retry only GET, once, with backoff + jitter; never retry POST/PUT/PATCH/DELETE.
- Pass through the Events envelope unchanged; map network failure and timeout to ROW's error shape
  (`EVENTS_UNAVAILABLE`), never "invalid credentials".
- Never forward ROW's JWT, cookies or client IP headers beyond `X-Forwarded-For`; strip `Authorization` from the
  inbound request and set the Events one.
- Log path, status, duration, ROW user id; never tokens, bodies or attendee PII.
- `Events:Enabled=false` turns every bridge route into 503 with a plain message (kill switch).
- Health check entry for the Events API (`api/v1/health`).

## 5. Route allowlist

Forwarded (Events still checks scope on each):

| Prefix | Modules |
|---|---|
| `orgs/{orgId}` (read, staff, event-groups, group wallet) | M05, M06, M19 |
| `events`, `events/{eventId}/**` | M06-M14, M16-M24 |
| `me/**` | M09, M17, M19 (attendee: my registrations, badges, wallets, events, notifications, companies) |
| `exhibitor/companies/{companyId}/**`, `visitor/**`, `referrals/**` | M21-M23 |
| `finance/**` (except `finance/instamojo-archive/**`) | M14 |
| `gate/**`, `registration-files/**`, `media/**` | M17, M18, M25 |
| `public/**` (anonymous bridge) | M07, M17, M19 public pages |

Blocked always: `platform/**`, `dev/**`, `impersonation/**`, `panel/auth/**`, `auth/**` (ROW does sign-in),
`payments/webhooks/**`, `webhooks/**`, `integrations/**`, `orgs` POST/PUT (only `EventsLinkService` creates orgs, with
the service client), `finance/instamojo-archive/**`, WhatsApp provider/template routes.

## 6. Module plan

Screens are built in ROW's design (admin look of `dcfbb8fa`, memory "admin design revert"; app keeps its current look),
with ROW's components, skeleton loaders, empty and error states, and the 8 UI languages via LocalizationService. Each
admin module gets one `admin/src/lib/events/<module>.ts` client; each app module one provider + models under
`mobile/lib`.

| Module | ROW admin (who) | ROW app (who) | Phase |
|---|---|---|---|
| M01 Identity | none: ROW sign-in, token exchange | none | 1 |
| M02 Security | none (Events side) | none | — |
| M03 Users, roles & audit | "Event team" page per org: synced admins, add event_admin/scanner volunteers from ROW members; event activity log read-only | — | 1 |
| M04 Platform settings | stays in Events admin | — | — |
| M05 Organizations | "Events" switch on district and club settings; link status; org dashboard | — | 1 |
| M06 Events & groups | Events list, create, edit, status (draft/active/archived), invite-only toggle, app-visible toggle, recycle bin, event groups (district/club admins) | Events tab: upcoming events for my clubs/district, event detail (members) | 2 |
| M07 Public site | Landing page builder for the event; share form link | share link | 2 (link), 7 (ROW site pages) |
| M08 Form builder & pricing | Form builder: fields, options, pages, field/page rules, templates, live preview, coupons, preview link | — | 2 |
| M09 Registration | Registrations list, detail, edit, approve, export, uploads, Google Form/Sheet sync settings | Register in app (native form renderer from the form schema), my registrations, receipts | 3 |
| M10 Members & invitations | Invite lists: import from ROW member list (club/district picker) or CSV; invitations | invited events show in app | 3 |
| M11 Payments | Payments list, review, refunds, payment status refresh | Pay for a registration (gateway handoff via Events), payment status | 6 |
| M12 Accounts, splits, fees | Payment account per org, splits, fee rules (org-scoped parts only; platform fee rules stay in Events) | — | 6 |
| M13 Cash & kiosk | Cash desk, kiosk, kiosk volunteers | kiosk volunteer mode | 6 |
| M14 Finance | Event finance, statement, transfers, approvals, settlements, reconciliation, reports, letters, daily report recipients (accountant, org_admin) | — | 6 |
| M15 Instamojo archive | stays in Events admin | — | — |
| M16 Notifications | Event messaging: email templates and sends, push, announcements, delivery status; WhatsApp hidden | event inbox and push (ROW app's Firebase receives Events pushes, ask A4) | 4 |
| M17 Badges & QR | Badge template designer, print jobs, blank badges, badge sends, pass mapping | My badge (QR) offline-capable, add to wallet image | 4 |
| M18 Gate | Gate categories, limits, settings, scanners/booths, live view, gate reports and analytics | Scanner mode for scanner role (camera scan, offline queue), scan log | 4 |
| M19 Wallet | Event wallet, group wallet, vendor booths, top-ups | My wallet, history, receipts, pay at booth | 6 |
| M20 Content & programme | Schedule, sessions, speakers, sponsors, zones, gallery, banners, about, venue map, content settings | Agenda, speakers, sponsors, map, gallery, bookmarks | 5 |
| M21 Exhibitors | Exhibitors list, import, QR cards, removed, participation detail, exhibitor logins | Exhibitor area (console: leads, enquiries, scan leads, stall editing) | 5 |
| M22 Visitor engagement | Engagement dashboard, reviews moderation, meetings overview | Directory, stall pages, enquiries, chat, meetings, reviews, member directory | 5 |
| M23 CCT | CCT settings, sessions, present screen | Contact and referral exchange | 5 |
| M24 Reports & dashboards | Org dashboard, event analytics, gate and engagement reports, exports | — | 3-6 (each module brings its reports) |
| M25 Files & media | uploads through the bridge (streamed) | photo/file upload through the bridge | 2 |
| M26 Jobs & ops | stays in Events | — | — |
| M27 / M28 Shells | ROW admin and ROW app are the shells | | — |

## 7. Phases (one verify per phase, owner reviews before the next)

| # | Phase | Contents | Verify by |
|---|---|---|---|
| 0 | Asks sent | Section 8 list to the Events developer; get a test org on qrdemo (or staging) and ROW client credentials | written answers; credentials stored only in gitignored config |
| 1 | Bridge + identity | Options, token service, bridge controller with allowlist, link tables + migration, EventsLinkService (org link, role sync), "Events" switch and Event team page | api.Tests with a stub Events handler: allowlist (blocked routes 403), token cache/refresh, timeout -> `EVENTS_UNAVAILABLE`, no retry on POST, no token in logs; live: switch on test district 5656 creates/links an org, district admin sees it, club member cannot |
| 2 | Events, forms, landing | M06, M07 (share link), M08, M25 admin screens; app events tab | Playwright: create event, build form with a rule, preview, publish, open form link; app shows the event |
| 3 | Registration & members | M09, M10, M24 (registration reports); app native registration + my registrations | register from app and form link, both appear in admin; invite list from ROW members; export opens |
| 4 | Badges, gate, notifications | M16, M17, M18; app badge + scanner | badge issued and shown in app; scanner checks it in; limit blocks a second scan; email captured |
| 5 | Content & exhibitors | M20, M21, M22, M23 | agenda/speakers visible in app; exhibitor console lead scan; enquiry thread |
| 6 | Money (WAITS for ROW Stripe integration) | M11, M12, M13, M14, M19 on Stripe only | test-mode payment end to end, refund, cash desk entry, settlement and finance report, wallet top-up and booth payment |
| 7 | Public + calendar | ROW club/district site event pages from `public/*`; ROW calendar shows Events events next to ROW events | public page loads without sign-in, rate limit holds; calendar shows both |

Each phase: ROW review gates (code review, security review for phases 1 and 6, accessibility for UI), skeleton,
empty and error states on every data view, screenshots at 375 / 768 / 1440, and records in `row/STATUS.md`,
`row/TRACKER.md`, decisions in `row/ROW-CHANGES.md`.

## 8. Asks for the Events developer (ROW cannot change their repo)

| # | Ask | Why |
|---|---|---|
| A1 | Service-client auth: `POST /api/v1/integrations/clients/token-exchange` signed with a ROW client id + secret (HMAC or client-credentials), body `{ externalId, email, phone, name }`; finds or creates the Events user and returns a short access token (+ refresh) for them. Client limited to orgs it created. | E2: per-user calls without a second sign-in. |
| A2 | Service-client endpoints to create an organization and to set/remove memberships (`org_admin`, `accountant`, `event_admin`, `scanner`) for users in orgs the client owns. | E4, E5 role sync. |
| A3 | Org-level switch "WhatsApp off" (or provider = none) that blocks WhatsApp sends for that org's events. | E7. |
| A4 | Push to the ROW app: either Events sends FCM to ROW's Firebase project (roww-54213) using device tokens ROW registers through `me/devices`, or a webhook to ROW for each push so ROW sends it. | M16 in the ROW app. |
| A5 | Outbound webhooks to ROW (registration created/cancelled, payment captured/refunded, check-in) signed with a shared secret. | ROW notifications, member activity, calendar; optional until phase 3. |
| A6 | The API base URL(s) for test and production, CORS not needed (server-to-server), and a test org with Fake payments on qrdemo or staging. | Phase 0. |
| A7 | Confirm the Swagger/OpenAPI document is available on the test host. | ROW reads request/response shapes from it instead of their source. |
| A9 | Per-organization public base URL (today `Public:BaseUrl` is one setting for the whole install). ROW-linked orgs' badge links, badge QR codes (`/scan/<token>`), form links, reset links and message links must point at ROW's host. | E6: nobody is sent to a Kaizen site. Already-printed QR codes keep Events' address. |
| A10 | Confirm token exchange returns the Events `userId`, provide a list-memberships route, and sign method + path + timestamp + body (not only timestamp + body) to stop replay on another route. | Bridge contract (backend report 2026-12-01). |
| A11 | Creating an event, archive/unarchive, delete/restore and the deleted-events list are `super_admin` only in Events. Either open them to `org_admin` (org-scoped recycle bin), or let ROW's service client do them for an org it owns (fits E11: the instance is ROW's own). | ROW org admins get 403 today (admin part 1 finding). |
| A12 | Gate scan accepts only a booth token (`gate/login`), not a person's token. Accept scans from users with `scanner`/`event_admin` on that event, or document the booth-login flow ROW should proxy. | App scanner mode (app finding). |
| A13 | No approve endpoint for registrations, no send endpoint for invitations, no app gallery route, no org-level activity log. | Admin/app gaps; ROW screens hide these until they exist. |
| A14 | Public events list filterable by organization (and `organizationId` on each public card), so ROW's calendar shows an org's public events to plain members. | Calendar (backend finding 2026-12-01). |
| A8 | For phase 6: either a Stripe gateway adapter in Events, or an endpoint where ROW records a Stripe payment against an Events registration. | E8, Stripe only. |

## 9. Testing

- **Unit/integration (ROW):** `api.Tests` with a stub `HttpMessageHandler` standing in for Events: allowlist,
  blocked routes, token exchange and cache, 401 refresh, timeout, no retry on writes, kill switch, scope guard
  (club admin cannot reach another club's org id), log redaction.
- **Live:** against the Events test org from A6 only, never the production Events org. ROW side on `row_prod_copy`
  with test district 5656 (memory "test district 5656").
- We do not run the Events repo from `reference/` (pull-only rule). If the owner wants a local Events instance for
  faster testing, that is a separate yes/no.

### Local ROW Events instance (E11), set up 2026-12-01
- Database `row_events_dev` on the local MySQL (port 3317), schema from `dotnet run --project backend/Kaizen.Cli -- migrate`.
- Keys generated locally in `_local/events-instance/local.env` (gitignored; `Jwt__SigningKey`, `Badges__TokenKey`,
  `Finance__BankDataKey`, `Finance__ActionCodeKey`, `Payments__Mode=Fake`, `Jobs__Enabled=false`, local super admin
  `row-local-admin@example.com`). Run: source that file, then `dotnet run --no-launch-profile --project
  backend/Kaizen.Api` from `reference/kaizen_events_merge` with `ASPNETCORE_URLS=http://127.0.0.1:5180`.
- ROW API locally: `Events__Enabled=true`, `Events__BaseUrl=http://127.0.0.1:5180`; links tables applied to
  `row_prod_copy` with `row/database/maintenance/2026-12-01-events-links.sql`.
- Live check passed: `/api/health/events` ok, `/api/events/public/events/row-test-conference` returns the event from
  the ROW instance, blocked routes 403 `EVENTS_ROUTE_BLOCKED`, signed-in routes need ROW sign-in. Signed-in calls
  wait for A1 (token exchange).

## 10. Risks

| Risk | Mitigation |
|---|---|
| Events changes a route or response shape | Allowlist is by prefix; admin/app clients typed from the A7 OpenAPI document; ROW smoke test per phase against the test host |
| Events API down or slow | Timeouts, kill switch, plain "Events is unavailable" state on every screen; ROW's other modules unaffected |
| Wrong person gets org powers | Roles only from ROW's role data (E5), never `super_admin`, nightly re-sync removes stale memberships |
| Two event systems confuse users | E9 split stated in the UI ("Club meetings" vs "Events & registrations"); calendar merge in phase 7 |
| Money disputes across two systems | Payments, refunds and finance stay single-sourced in Events; ROW never stores amounts |
| Secrets | Client secret only in server `web.config` / gitignored local file; scan before every commit (memory "no secrets in commits") |

## 11. Backlog (not in this plan)

- Merging ROW `EventMasters`/attendance into Kaizen Events.
- ROW-branded public event pages before the website themes are done.
- Running Events locally from `reference/`.
- Any WhatsApp use.
