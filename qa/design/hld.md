# High level system design

Roster On Wheels (ROW). Written 10 Dec 2026 from the code in this repository and the documents named in each section. Nothing here was taken from a running server. Where a fact could not be read from the code or an existing document, the text says "not confirmed from code".

Companion files: [lld-common.md](lld-common.md) (shared building blocks, code level) and the per-module low level design pages that a script generates from `qa/inventory.json`.

## 1 Purpose and users

**In plain words.** ROW is one online system that Rotary districts and clubs use to keep their member lists, meetings, projects, reports, money and websites in one place. District officers see all clubs of their district. Club officers see their own club. Members use a phone app. The public sees club and district websites and pay pages.

**Users and what each one may do.**

| User | Where they work | Scope |
|---|---|---|
| Super Admin | Admin web app | Whole platform: zones, districts, clubs, modules, features, tenants, prices, translations |
| District Admin | Admin web app, phone app | One district and, with all-clubs access, every club in it |
| AG (Assistant Governor) | Admin web app, phone app | The clubs assigned to them in `district_ag`, for the years assigned |
| Club Admin | Admin web app, phone app | One club |
| Member | Phone app (and a few web pages) | Their own profile, their club's and district's shared records |
| Anonymous visitor | Club site, district site, marketing site, pay and form pages | Public data only |

A seventh sign-in case exists in code: an "Elect" (governor-elect, president-elect, secretary-elect) with no admin role may sign in to plan next year (`row/api/Services/AuthService.cs`, `row/api/Services/PlanningAccess.cs`).

**Size today** (from `qa/inventory.md`): 218 controllers, 1,842 endpoints, 595 admin routes, 41 jobs, 8 webhooks, 215 database tables in the schema file.

## 2 System context diagram

**In plain words.** ROW sits in the middle. People reach it through a browser or the phone app. ROW talks to a small number of outside services: Rotary International for official club and member data, Stripe for card payments, Brevo for email, Firebase for phone notifications, a translation service for the eight languages, the Plesk control panel of its own server for club site addresses, and a separate Events system for event registration and QR check-in.

```mermaid
flowchart LR
  SA["Super Admin"]
  DA["District Admin and AG"]
  CA["Club Admin"]
  MB["Member (phone app)"]
  AN["Anonymous visitor"]
  ROW["ROW platform"]
  RI["Rotary.org Data Integration API"]
  ST["Stripe: Checkout and Connect"]
  BR["Brevo: transactional email"]
  FB["Firebase Cloud Messaging: push"]
  TR["Translation provider (configurable)"]
  PL["Plesk API: subdomains and certificates"]
  EV["Events system (Kaizen Events instance)"]

  SA --> ROW
  DA --> ROW
  CA --> ROW
  MB --> ROW
  AN --> ROW
  ROW -- "pull clubs, members, officers" --> RI
  ROW -- "create checkout, onboard accounts" --> ST
  ST -- "signed webhook" --> ROW
  ROW -- "send email" --> BR
  BR -- "delivery webhook" --> ROW
  ROW -- "send push" --> FB
  ROW -- "translate new text" --> TR
  ROW -- "create site address, SSL" --> PL
  ROW -- "bridge calls" --> EV
  EV -- "signed webhook" --> ROW
```

ROW sends no SMS and no WhatsApp (decision 2026-10-19, `row/ROW-CHANGES.md`; `row/api/Services/OtpChannelPolicy.cs`).

## 3 Container diagram

**In plain words.** ROW is made of several separate programs. One API holds all the rules and is the only program that the web app, the phone app and the public sites call. Background jobs run inside that API. A few heavier jobs run as separate programs on a timer. Everything stores its data in one MySQL database and keeps uploaded files on the server disk.

```mermaid
flowchart TD
  AD["Admin web app: Next.js, row/admin"]
  MO["Member app: Flutter, row/mobile"]
  CS["Club websites: React and Vite static app, row/club-website"]
  DS["District websites: static theme pages, row/district-website"]
  MK["Marketing site: Next.js, row/website"]
  API["ROW API: ASP.NET Core with Dapper, row/api"]
  HS["Hosted background services (inside the API process)"]
  HUB["Chat hub: SignalR at /api/chat/hub"]
  WK["Worker programs: .NET console apps, row/workers"]
  DB[("MySQL: row_production")]
  FS[("Server disk: wwwroot uploads and App_Data")]
  EXT["Outside services: Rotary.org, Stripe, Brevo, Firebase, translation, Plesk"]
  EVI["Events instance with its own database row_events"]

  AD -- "HTTPS JSON, bearer token" --> API
  MO -- "HTTPS JSON, bearer token" --> API
  CS -- "HTTPS JSON, anonymous api/public" --> API
  DS -- "HTTPS JSON, anonymous api/public" --> API
  MK -- "server side fetch, api/public/help" --> API
  AD -- "WebSocket" --> HUB
  API --> DB
  HS --> DB
  WK --> DB
  API --> FS
  API --> EXT
  HS --> EXT
  WK --> EXT
  API -- "bridge /api/events" --> EVI
```

| Container | What it is | Technology | Where it runs | How it talks |
|---|---|---|---|---|
| ROW API | All business rules, 218 controllers | ASP.NET Core (net10.0), Dapper, MySqlConnector, project `RotaryApi.csproj` | IIS application `/api`, in-process hosting (`row/api/web.config`) | JSON over HTTPS; SignalR for chat |
| Hosted background services | Timed loops for push, scheduled email, reminders, subscriptions, year rollover | `BackgroundService` classes registered in `row/api/Program.cs` | Same process as the API | Direct database access, Brevo, Firebase |
| Worker programs | Six console programs: `RotaryOrgSyncWorker`, `GreetingsWorker`, `AwardsAutoCalcWorker`, `RccGoalsFetcher`, `RotaryOrgReportsFetcher`, `AssistantIndexWorker` | .NET console apps that link shared files from the API | Windows Task Scheduler on the same server (XML task files sit next to each worker) | Direct database access, Rotary.org, Brevo, Firebase |
| Admin web app | All four admin roles plus public pay, legal and form pages | Next.js (App Router), TypeScript, axios, Astryx components | IIS application `/admin`, one `node server.js` behind HttpPlatformHandler (`row/admin/web.config`) | Calls the API from the browser |
| Member app | Member and officer app, ids and Firebase project outside the repo | Flutter | App stores | Calls the API; token in secure storage (`row/mobile/lib/core/network/api_client.dart`) |
| Club websites | One static single page app serves every club host | React and Vite (`row/club-website/README.md`) | Its own IIS site with a wildcard host binding | Browser calls `api/public` routes |
| District websites | Seven prebuilt themes, one folder each | React and Vite source built to static pages (`row/district-website/README.md`) | Inside the club site folder under `district`, chosen by host name `d<number>.` (`row/club-website/public/web.config`) | Browser calls `api/public` routes |
| Marketing site | Public product site and help centre | Next.js (`row/website`) | Site root `/` on the same host | Server side fetch of `api/public/help` (`row/website/lib/help.ts`) |
| MySQL | Single database for everything | MySQL 8, utf8mb4 | Same Windows server (finding PERF-001) | MySqlConnector pool |
| Events instance | Event registration and QR check-in, a separate product instance | Not part of this repo's main code; database `row_events` (`row/ROW-CHANGES.md`, 2026-12-01) | Where it is hosted: not confirmed from code. `row/HANDOFF.md` says the package was built but not yet on the server on 9 Dec | ROW API bridge plus signed webhooks |

Note: `kb/README.md` and `row/README.md` still call the club website a Next.js app. The code and `row/club-website/README.md` show it was replaced by the static React and Vite app on 2026-11-17.

## 4 Tenancy model

**In plain words.** All districts and clubs share one database. Every record carries the id of the club or the district it belongs to, and most carry the Rotary year. The API checks on every request that the signed-in person belongs to, or manages, the club or district named in the address.

**Hierarchy.** Zone (`zone_master`) > District (`district_master`) > AG group (`district_ag`) > Club (`club_master`) > Member (`member_master_profile` linked through `club_members`). A member can belong to several clubs.

**How a record is tied to a tenant.**

- Club records carry `fk_club_id`. District records carry `fk_district_id` with `fk_club_id` NULL or 0 (the rule is stated in `row/api/Services/ScopeWriteGuardMiddleware.cs` and reused by `row/api/Services/ClubAdminAccessHelper.cs`).
- Year-bound records carry `fk_year_id` pointing to `rotary_year_master`. Projects are also split into one table per year (`rotary_projects_<year>`, resolved by `row/api/Services/YearTableResolver.cs`).
- The address tells the API the scope: `api/clubs/{clubId}/...`, `api/districts/{districtId}/...`, `api/district-modules/{districtId}/...`.

**Where scoping is enforced, in the order a request meets it.**

| Layer | File | What it checks |
|---|---|---|
| Module switch | `row/api/Services/FeatureGate.cs` | The whole module is on (platform wide) |
| Subscription | `row/api/Services/SubscriptionGateMiddleware.cs` | The club or district has a working subscription (only when `Subscriptions:Enforce` is true) |
| Scope guard | `row/api/Services/ScopeWriteGuardMiddleware.cs` | Writes: the caller manages this club or district. Reads: the caller manages it or is an active member of it |
| Trial lock | `row/api/Services/TrialLock.cs` | The caller's district trial has not ended |
| Planning guard | `row/api/Services/PlanningWriteGuardMiddleware.cs` | A district in planning cannot change its current year |
| Record ownership | `row/api/Services/OwnedByAttribute.cs`, `row/api/Services/Owns.cs` | The record id in the address belongs to the club or district in the same address (stops a record id from another club being used under one's own club) |
| Year rights | `row/api/Services/AdminYearGuard.cs`, `row/api/Services/AdminYearService.cs` | The caller may edit this Rotary year |
| Kill switch | `row/api/Services/KillSwitchHelper.cs`, `row/api/Services/HierarchyScopeSql.cs` | The club, its district and its zone are active |
| Service and SQL | Each service | Every query filters by the club or district id it was given |

Roles are read from `member_roles` and `district_ag` on each guarded request, not trusted from the token, so a removed role stops working at once on the guarded routes. Many controller level checks still read the role claim from the token (finding SEC-S-002, SEC-S-018).

**Routes that sit outside the guarded prefixes** carry their own checks in the controller or service. One of them, the global member list, has none (finding SEC-S-001).

**Zone level.** `member_roles` has an `fk_zone_id` column, but the scope guard has no zone branch. Whether a zone level admin role is in use is not confirmed from code.

## 5 Identity and access

**In plain words.** A person signs in with email and password. The API answers with a signed token. The web app or phone app sends that token with every later call. The token says who the person is and which roles they hold. The API then checks, per request, whether that person may touch the club or district in the address.

**Sign-in paths.**

| Client | Route | Code | Notes |
|---|---|---|---|
| Admin web | `POST /api/Auth/login` | `row/api/Controllers/AuthController.cs`, `row/api/Services/AuthService.cs` | Email and password only (sign-in by mobile number removed 2026-11-25). Needs an active Admin, SuperAdmin or AG role, or Elect status |
| Phone app | `POST /api/mobile/auth/login` | `row/api/Controllers/MobileAuthController.cs`, `row/api/Services/MobileAuthService.cs` | Password sign-in; returns a 90 day rolling token |
| Second factor | `POST api/auth/mfa/verify` | `row/api/Services/AccountSecurityService.cs` | When MFA is due the login returns a short challenge instead of a token. Internals not read |
| Password reset | `POST /api/Auth/forgot-password`, `POST /api/Auth/reset-password` | `row/api/Services/AuthService.cs` | Reset tokens stored hashed; lifetime finding SEC-S-013 |
| Context refresh | `GET /api/auth/my-context` | `row/api/Controllers/MobileAuthController.cs`, `row/api/Services/MemberScopesHelper.cs` | Returns roles with their scope and the clubs, districts and zones the person can open |

All sign-in routes use the `auth` rate limit: 10 requests a minute per IP. Five wrong passwords lock that email from that IP for 15 minutes (`row/api/Services/LoginLockout.cs`, in memory).

**Token contents and lifetime.**

| Token | Claims | Lifetime | Signed with |
|---|---|---|---|
| Web | `memberId`, `name`, `email`, `roles` (comma joined), optional `mustChangePassword` | `JwtSettings:ExpiryMinutes`, default 480 minutes | HS256, `JwtSettings:Secret` |
| Phone app | The same plus `loginType=mobile`, `memberType`, optional `familyMemberId`, `imei` | 90 days, renewed through the `X-Refreshed-Token` response header once the token is a day old (`row/api/Services/MobileJwtRefreshMiddleware.cs`) | Same key, issuer and audience |

Web and phone tokens share one issuer, audience and key (finding SEC-S-020). Logout does not revoke a token (finding SEC-S-004). The issuer and audience values in use on the server are not confirmed from code.

**Roles.** Stored in `roles` and `member_roles`. Role ids used in code: 2 Admin, 3 SuperAdmin, 6 AG (`row/api/Services/ScopeWriteGuardMiddleware.cs`). District Admin and Club Admin are the same role name, "Admin". They differ by the row's scope: a club id means Club Admin; no club id with a district id means District Admin; `AllClubsAccess = 1` lets a District Admin manage every club of that district. AG assignments are rows of `district_ag` per club and year.

**How one request is authorized end to end.**

```mermaid
sequenceDiagram
  participant C as Client
  participant P as API pipeline
  participant G as Guards
  participant K as Controller and filters
  participant S as Service
  participant D as MySQL
  C->>P: Request with bearer token
  P->>P: Feature gate, rate limit, JWT validation
  P->>G: Temporary password, subscription, scope, trial, planning
  G->>D: Read member_roles, district_ag, club_members
  D-->>G: Rows
  G-->>C: 403 with message when refused
  G->>K: Allowed
  K->>D: OwnedBy check and year rights
  K->>S: Call with club or district id
  S->>D: Query filtered by that id
  S-->>K: Result
  K-->>C: 200 JSON
  P->>D: Audit row for a successful write
```

The admin app repeats some of these rules in the browser (`row/admin/src/components/ProtectedRoute.tsx`, `row/admin/src/components/dashboard/DashboardGuard.tsx`, `row/admin/src/components/FeatureGate.tsx`) only to hide pages. The API is the authority.

## 6 Data architecture

**In plain words.** One MySQL database holds everything. Records are never physically removed in normal use: a "deleted" flag hides them. Uploaded photos and documents are files on the server disk. Very little is cached, which is safe but slow under load.

**Database.** MySQL 8, database `row_production` on the live server, a copy `row_prod_copy` for local work (`row/HANDOFF.md`). Every connection runs in UTC: `row/api/Services/RowDb.cs` sets `SET time_zone = '+00:00'` on every open. The base schema is `row/database/schema.sql` (215 `CREATE TABLE` statements), later tables are added by the start-up initializer and by dated scripts in `row/database/maintenance`. `qa/scale-review.md` notes that `schema.sql` is behind the live schema.

**Main table families.**

| Family | Tables (examples) |
|---|---|
| Hierarchy | `zone_master`, `district_master`, `club_master`, `district_ag` |
| People and access | `member_master_profile`, `club_members`, `member_credentials`, `roles`, `member_roles`, `member_admin_years` |
| Years | `rotary_year_master`, per-year project tables `rotary_projects_<year>` |
| Modules and switches | `module_master`, `club_modules`, `district_modules`, `platform_features`, `menu_switches` |
| Tenants and subscriptions | `tenant_subscriptions`, `subscription_prices`, `subscription_orders`, `ri_club_officers` |
| Club work | `club_attendance`, `board_of_directors`, `past_presidents`, `trf_contributions`, `club_monthly_reports`, `club_documents` |
| Communication | `announcements`, `upcoming_events`, `newsletters`, `club_mass_emails`, `email_log`, push log tables such as `announcement_push_log` |
| Money | `payment_checkout_sessions`, `payment_accounts`, `payment_collection_settings`, `membership_dues`, `club_dues_payments`, `club_credits` |
| Websites | `club_websites`, `district_websites`, `theme_master`, `club_website_menu` |
| Privacy and audit | `member_consents`, `privacy_requests`, `member_erasure_tombstone`, `audit_log` |
| Translation | `translation_memory`, `translation_usage`, `server_strings` |

**Core tables and keys.** Column names are as in `row/database/schema.sql`, `row/database/maintenance` and `row/api/Services/DatabaseInitializer.cs`. Relationships are by column convention; whether each one is a declared foreign key constraint was not checked.

```mermaid
erDiagram
  zone_master ||--o{ district_master : "has"
  district_master ||--o{ club_master : "has"
  club_master ||--o{ club_members : "has"
  member_master_profile ||--o{ club_members : "joins"
  member_master_profile ||--o{ member_roles : "holds"
  member_master_profile ||--o| member_credentials : "signs in with"
  roles ||--o{ member_roles : "typed by"
  district_master ||--o{ district_ag : "assigns"
  club_master ||--o{ district_ag : "watched by"
  rotary_year_master ||--o{ district_ag : "for year"
  district_master ||--o{ tenant_subscriptions : "subscribes"
  module_master ||--o{ club_modules : "assigned"
  module_master ||--o{ district_modules : "assigned"
  club_master ||--o{ club_modules : "uses"
  district_master ||--o{ district_modules : "uses"
  club_master ||--o{ announcements : "posts"
  club_master ||--o{ club_attendance : "records"
  rotary_year_master ||--o{ club_attendance : "in year"
  club_master ||--o{ board_of_directors : "appoints"
  club_master ||--o| club_websites : "publishes"
  district_master ||--o| district_websites : "publishes"
  member_master_profile ||--o{ audit_log : "acts"
  zone_master {
    int pk_zone_id PK
    bool IsActive
    bool isdeleted
  }
  district_master {
    int pk_district_id PK
    int fk_zone_id FK
    string Timezone
    bool IsActive
  }
  club_master {
    int pk_club_id PK
    int fk_district_id FK
    string Timezone
    bool IsActive
  }
  member_master_profile {
    int pk_member_master_profile_id PK
    int fk_primary_country_id FK
    bool isdeleted
  }
  club_members {
    int pk_club_member_id PK
    int fk_club_id FK
    int fk_member_master_profile_id FK
    bool IsActive
  }
  roles {
    int pk_role_id PK
  }
  member_roles {
    int pk_member_role_id PK
    int fk_member_master_profile_id FK
    int fk_role_id FK
    int fk_club_id FK
    int fk_district_id FK
    int fk_zone_id FK
    bool AllClubsAccess
  }
  member_credentials {
    int pk_member_credential_id PK
    int fk_member_master_profile_id FK
  }
  district_ag {
    int id PK
    int fk_district_id FK
    int fk_member_id FK
    int fk_club_id FK
    int fk_year_id FK
    bool is_active
  }
  rotary_year_master {
    int pk_year_id PK
    date StartDate
    date EndDate
    bool IsCurrent
  }
  tenant_subscriptions {
    int pk_subscription_id PK
    int fk_district_id FK
    int fk_club_id
    string edition_code
    date term_end
    string state
  }
  module_master {
    int pk_module_id PK
    int fk_category_id FK
  }
  club_modules {
    int pk_club_module_id PK
    int fk_club_id FK
    int fk_module_id FK
  }
  district_modules {
    int pk_district_module_id PK
    int fk_district_id FK
    int fk_module_id FK
  }
  announcements {
    int pk_announcement_id PK
    int fk_club_id FK
    int fk_district_id FK
  }
  club_attendance {
    int pk_attendance_id PK
    int fk_club_id FK
    int fk_year_id FK
  }
  board_of_directors {
    int pk_board_director_id PK
    int fk_club_id FK
    int fk_member_master_profile_id FK
    int fk_year_id FK
  }
  club_websites {
    int pk_id PK
    int fk_club_id FK
    string Subdomain
  }
  district_websites {
    int pk_id PK
    int fk_district_id FK
    string theme_key
  }
  audit_log {
    int pk_audit_id PK
    int fk_member_master_profile_id FK
  }
```

**File storage.**

| What | Where | Served how |
|---|---|---|
| Public media (photos, logos, documents, newsletters) | `wwwroot/uploads/...` and `wwwroot/Documents/...` under the API's web root; the root can be moved with `Media:WebRoot` | Static files by the API, any origin allowed for reads (`row/api/Program.cs`) |
| Temporary project photos | `wwwroot/tempdocument` | Static |
| Private files (payment proofs, offline payment attachments) | `App_Data/private-uploads` outside the web root | Only through `/api/private-files` with a signed link valid for 2 hours (`row/api/Services/PrivateFiles.cs`) |
| Privacy exports | `Privacy:ExportRoot`, outside the web root | Signed link, 7 days (`row/README.md`) |
| Firebase service account | `App_Data/firebase-admin.json` by default | Not served |
| Data Protection keys (encrypt each club's Rotary.org login) | `App_Data/dp-keys` | Not served |

Files live on the local disk of the one server (finding PERF-012).

**What is cached and where.**

| Cache | Where | Lifetime |
|---|---|---|
| Platform features that are on | Static field in `row/api/Services/FeatureGate.cs` | 30 seconds, cleared on change |
| Trial lock result per member | Static dictionary in `row/api/Services/TrialLock.cs` | 2 minutes |
| Subscription state per club, district, member | Per-process cache in `row/api/Services/SubscriptionGateMiddleware.cs` | Duration not read |
| Translation memory | In-process dictionary in `row/api/Services/Localization/LocalizationService.cs`, up to 50,000 entries | Until restart or version change |
| Server text translations | Loaded at start by `row/api/Services/Localization/ServerStrings.cs` | Until restart |
| Login lockout counters and rate limit windows | Process memory | 15 minutes, 1 to 10 minutes |
| HTTP response cache | `UseResponseCaching`; 23 `[ResponseCache]` attributes (finding PERF-013) | Per attribute |
| Admin: menu switches | Module variable in `row/admin/src/lib/menuSwitches.ts` | Page lifetime |
| Admin: club and district dashboard data | `row/admin/src/contexts/ClubAdminDashboardCacheContext.tsx`, `row/admin/src/contexts/DistrictAdminDashboardCacheContext.tsx` | Layout lifetime |
| Marketing site help pages | Next.js fetch revalidate | 60 seconds (`row/website/lib/help.ts`) |
| Club site | `CacheTimeInMinutes`, default 0 (`row/club-website/src/config.js`) | Off by default |

There is no shared cache (no Redis). See finding PERF-011.

## 7 Integrations

**In plain words.** Each outside service has one small piece of code in the API that knows how to call it. Keys are never in the repository: they are set on the server. When an outside service is down, ROW keeps working and the affected message or action waits or is skipped.

### 7.1 Rotary.org

- Direction: ROW pulls. No data is pushed to Rotary.org by the main sync. A separate project showcase sync exists (`RotaryOrgProjectSyncController`), not read.
- Code: `row/api/Services/RotaryOrg/RotaryOrgApiClient.cs`, `row/api/Services/RotaryOrg/ClubSyncService.cs`, worker `row/workers/RotaryOrgSyncWorker/Program.cs`.
- Auth: the client first obtains a token, then sends it in a custom `auth_token` header. Base address from `RotaryOrgApi:BaseUrl`. The credential key names were not read. Each club can also store its own Rotary.org login, encrypted with Data Protection.
- Trigger: scheduled worker runs (club delta, member sweep, daily delta and others, one Task Scheduler file each), an hourly-style cache refresh service inside the API (`ClubCacheRefreshBackgroundService`), and manual actions by Super Admin.
- Failure handling: 90 second client timeout; a 401 forces a new token. The worker refuses to run against a database whose name does not start with "row". Retry policy inside the worker: not confirmed from code.

### 7.2 Stripe

- Direction: both. ROW creates Checkout Sessions and connected accounts; Stripe calls ROW's webhook.
- Code: `row/api/Services/Payments/StripePaymentGateway.cs`, `row/api/Services/Payments/PaymentCheckoutService.cs`, `row/api/Controllers/StripeWebhookController.cs`, `row/api/Controllers/PaymentAccountsController.cs`.
- Auth: `Payments:Stripe:SecretKey` outbound. Inbound events are verified against `Payments:Stripe:WebhookSecret` or `Payments:Stripe:ConnectWebhookSecret`; an unsigned or wrongly signed event gets 400.
- Trigger: a payer presses Pay; an admin connects a payment account.
- Failure handling: 30 second timeout, two network retries with an idempotency key (`row-checkout-` plus the session token). Stripe errors become one plain message for the payer; details go to the log. Stripe retries the webhook on any non-2xx answer.

### 7.3 Brevo

- Direction: ROW sends email; Brevo posts delivery events back.
- Code: `row/api/Services/EmailService.cs` (class `EmailService` and helper `BrevoEmailLog`), webhook in `row/api/Controllers/CommsController.cs` (`POST api/webhooks/brevo`).
- Auth: `Brevo:ApiKey` in the `api-key` header outbound. Inbound: a bearer secret `Brevo:WebhookSecret` compared in constant time; with no secret configured the route answers 404.
- Trigger: any feature that emails (credentials, resets, announcements, reports, greetings).
- Failure handling: 30 second timeout (180 with an attachment, configurable). Each send writes a log row first, then marks it sent or failed. A failure is logged and swallowed unless the caller asked for it to be thrown. No automatic retry in `EmailService`.

### 7.4 Firebase

- Direction: ROW sends push notifications.
- Code: `row/api/Services/Push/FirebasePushService.cs`, `row/api/Services/Push/PushDispatcher.cs`.
- Auth: a service account file (`Firebase:ServiceAccountAbsolutePath`, else `Firebase:ServiceAccountPath`).
- Trigger: the push background services, every 60 seconds.
- Failure handling: with no file, push is switched off and due items wait. Invalid device tokens are cleared from the member record. Each send is written to a push log table.

### 7.5 Translation provider

- Direction: ROW sends English text and receives the translation.
- Code: `row/api/Services/Localization/LocalizationService.cs`, `row/api/Controllers/I18nController.cs`.
- Auth and choice: `Translation:Provider` is one of `none`, `deepl`, `libretranslate`, `google`, `mymemory`, with `Translation:ApiUrl` and `Translation:ApiKey`. Default `none`. `row/deploy/iis/install-libretranslate.ps1` installs a self-hosted LibreTranslate. Which provider the live server uses is not confirmed from code.
- Trigger: a page or the app asks for text not yet in the translation memory.
- Failure handling: 8 second timeout, no retry, 30 second pause after a failure, English shown. Monthly and visitor character limits. See findings PERF-027 and SEC-S-012.

### 7.6 Plesk

- Direction: ROW calls the Plesk API of its own server.
- Code: `row/api/Services/PleskService.cs`, `WebsiteProvisioningBackgroundService` (registered in `row/api/Program.cs`).
- Purpose: create a subdomain for a club website, set its document root, add a custom domain alias, request a Let's Encrypt certificate.
- Auth: settings under `PleskSettings`. The exact auth scheme was not read. Certificate validation default: finding SEC-S-015.
- Failure handling: not confirmed from code.

### 7.7 Events system

- Direction: both. ROW forwards allowed routes to the Events instance and receives signed webhooks.
- Code: `row/api/Services/Events/EventsBridge.cs`, `row/api/Services/Events/EventsWebhookService.cs`, `row/api/Services/Events/EventsRoleSyncBackgroundService.cs`, `row/api/Controllers/EventsWebhooksController.cs`.
- Rules: default deny; only listed route prefixes are forwarded; money routes are blocked unless `Events:PaymentsEnabled`; WhatsApp routes are always blocked.
- Auth: inbound webhooks carry `X-Kaizen-Signature`, an HMAC-SHA256 over the timestamp and body with `Events:WebhookSecret`, accepted within 5 minutes. How ROW authenticates to the Events instance (`EventsTokenService`) was not read.
- Failure handling: the four Events HTTP clients have no client-wide timeout and rely on per-request timeouts (finding PERF-027).

## 8 Background processing

**In plain words.** Some work happens without anyone pressing a button: sending a notification when an announcement's publish time arrives, emailing reminders, greeting members on their birthday, pulling data from Rotary.org at night. Light jobs run inside the API. Heavy jobs are separate programs started by the Windows scheduler.

| Kind | Where | How it is scheduled | On failure |
|---|---|---|---|
| Hosted services | Inside the API process, registered in `row/api/Program.cs` | Each is a loop with its own delay (60 seconds for push, 6 hours for year rollover, daily for reports) | The loop catches the error, logs it and tries again on the next pass. Work in flight is lost if the process restarts |
| Fire and forget work | `BackgroundWork.Run` in `row/api/Services/BackgroundWork.cs` and `Task.Run` | Started by a request | Logged; not retried; lost on restart (finding PERF-010) |
| Worker programs | `row/workers/*` | Windows Task Scheduler; task XML files sit beside each worker (for example `row/workers/GreetingsWorker/TaskScheduler-Greetings-Morning.xml`, hourly) | Exit code and console log; an admin summary email for greetings. Which tasks are installed on the server is not confirmed from code |

Master switch: `BackgroundJobs:Enabled` (default true) starts or stops most hosted services. A few have their own switches so they can run alone on a test copy (`Meetings:ReminderJob`, `CustomReports:ScheduleJob`, `Planning:CutoverJob`, `ProspectFollowUp:Job`, `VolunteerReminders:Enabled`, `WebsiteProvisioning:Enabled`). The legacy payment reconcilers never start (`LegacyGateways.Enabled` is a constant false).

Safety when two copies run: the push services claim a row with a guarded UPDATE before sending; the scheduled email sender does not (finding PERF-003). The greetings worker is idempotent through a unique key on `greeting_send_log`.

With subscription enforcement on, jobs skip owners whose subscription no longer works (`SubscriptionAccess.OwnerWorksSql`).

The full job list with what each sends is in `qa/flows/system-flow.md` section 4 and `qa/inventory.json` key `jobs`.

## 9 Notifications

**In plain words.** ROW tells people things in three ways: inside the app (lists and badges read from the database), by email, and by a push notification on the phone. An admin writes an announcement once; the system does the rest when the publish time arrives. Members who have not accepted the privacy policy are left out of broadcasts.

```mermaid
sequenceDiagram
  participant A as Admin web app
  participant API as ROW API
  participant DB as MySQL
  participant PJ as Push service (60 s loop)
  participant EJ as Scheduled email service
  participant FCM as Firebase
  participant BR as Brevo
  participant M as Member app
  A->>API: Create announcement with publish time
  API->>DB: Insert announcements row
  M->>API: Open announcements list
  API-->>M: In-app list from the database
  PJ->>DB: Find rows past publish time and not pushed
  PJ->>DB: Claim row with guarded UPDATE
  PJ->>DB: Read device tokens of consenting active members
  PJ->>FCM: Multicast push
  FCM-->>M: Notification with deep link data
  PJ->>DB: Write push log and clear dead tokens
  EJ->>DB: Find rows with send email set and not sent
  EJ->>BR: One email per recipient
  EJ->>DB: Mark sent and deduct email credits
  BR-->>API: Delivery webhook
  API->>DB: Update email status
```

Code: `row/api/Services/Push/AnnouncementPushBackgroundService.cs`, `row/api/Services/Push/PushDispatcher.cs`, `row/api/Services/EmailScheduledSendBackgroundService.cs`, `row/api/Services/EmailService.cs`. The email service step is taken from `qa/scale-review.md` (PERF-003); its file was not read line by line. Message language follows the recipient's language, then the club's or district's (`row/api/Services/Localization/MessageCulture.cs`).

## 10 Payments

**In plain words.** ROW never handles card numbers. It prepares an order, sends the payer to Stripe's own payment page, and waits for Stripe to confirm. Only Stripe's signed confirmation marks something as paid. Money owed to a club or district goes straight to that club's or district's own Stripe account. The payer pays the card fee on top of the price, so the receiver gets the full amount.

```mermaid
sequenceDiagram
  participant P as Payer
  participant W as Pay page or app
  participant API as ROW API
  participant DB as MySQL
  participant S as Stripe
  participant O as Club or district Stripe account
  P->>W: Press Pay
  W->>API: Create order for a flow
  API->>DB: Price on the server, add fee, store checkout session
  API->>S: Create Checkout Session with idempotency key
  S-->>API: Hosted page address
  API-->>W: Redirect address
  P->>S: Pay on the Stripe page
  S->>O: Destination charge to the owner account
  S->>API: Signed webhook checkout.session.completed
  API->>API: Verify signature
  API->>DB: Claim session atomically, check amount and currency
  API->>DB: Mark the business record paid
  API-->>S: 200
  P->>W: Return to thank-you page, status read from the API
```

- Seam: `IPaymentGateway` with two implementations, `StripePaymentGateway` and `SimulatedPaymentGateway`; `Payments:Provider` picks one; unset means online payments are off (`row/api/Services/Payments/PaymentCheckoutService.cs`).
- Seven flows settle through `PaymentSettlementService`: `wallet`, `website`, `club_dues`, `membership_dues`, `event_link`, `subscription`, `donation`.
- Who pays fees: the payer. `GatewayFee.Compute` adds a fee so that price plus fee, minus Stripe's percent and fixed part, leaves the price. Rates come from `Payments:Stripe:Fees:<CUR>:Percent` and `:Fixed`. A currency with no rate gets no fee. ROW takes no platform fee (`row/ROW-CHANGES.md`, 2026-12-03).
- Connect: connected accounts are created with Stripe Accounts v2, Express dashboard; the owner finishes onboarding on Stripe's page; ROW stores only the account id in `payment_accounts.gateway_account_id`. ROW pays Stripe's fees for the connected account and is liable for losses the owner's balance cannot cover (comment in `row/api/Services/Payments/StripePaymentGateway.cs`). No connected and enabled account means the payment is refused.
- Idempotency: `TryCloseAsync` moves a session out of `open` exactly once; a repeated event finds it closed. An amount or currency mismatch settles nothing and is logged for a person to check.
- Offline option: each club or district can switch collection to offline (`payment_collection_settings`); an admin then records and approves payments.
- The Cashfree and Razorpay code from the source product stays in the code base but cannot run (feature `legacy_gateways` is permanently skipped).

## 11 Subscriptions and module switches

**In plain words.** Five separate switches decide whether a club or district sees a feature. A feature shows only when all of them allow it.

| Switch | Who sets it | Stored in | Enforced by | Effect when off |
|---|---|---|---|---|
| 1. Platform feature | Super Admin, Settings > Features | `platform_features` (plus the fixed list in `row/api/Services/FeatureGate.cs`) | `FeatureGateMiddleware`; admin `row/admin/src/components/FeatureGate.tsx` | API answers 404 for the module's routes; admin hides links and pages |
| 2. Module per tenant | Super Admin, or "Apply edition" on a tenant | `module_master`, `district_modules`, `club_modules` | Menu building (`moduleKey` in the nav files) and services such as `MemberScopesHelper`; a module flagged Coming Soon is hidden from non Super Admins | Menu entry hidden. A central API block per tenant module is not confirmed from code |
| 3. Subscription level | Purchase or offline activation | `tenant_subscriptions` | `SubscriptionGateMiddleware` and the scope guard, only when `Subscriptions:Enforce=true` | 403 with a code (`subscription_required`, `club_subscription_required`, `executives_only`, `app_subscription_required`); the apps show a lock screen |
| 4. Trial | Super Admin, Settings > Tenants | `tenant_subscriptions.trial_ends` | `TrialLockMiddleware` | 403 with code `trial_expired` for every member of a district whose trial ended |
| 5. Menu switch | Super Admin, Settings > Menus | `menu_switches` | Admin only (`row/admin/src/lib/menuSwitches.ts`) | Entry leaves the side menu; the page still opens by address |

Subscription levels: a club is None, Reporting (its district subscribed) or Full (the club subscribed). Both kinds are rows of `tenant_subscriptions`; a district row has `fk_club_id = 0` (`row/api/Services/SubscriptionAccess.cs`). Grace period: `Subscriptions:GraceDays`, default 30. Nothing is deleted when a subscription lapses, so renewing restores everything. Flow detail: `qa/flows/subscriptions.md`.

Configuration level feature flags also exist under `Brand:Features:<flag>` (for example `member.bloodGroup`), applied by `row/api/Privacy/MemberDataGuard.cs` to every JSON response.

## 12 Localization

**In plain words.** The screens are written in English. ROW offers eight languages: English, French, German, Italian, Japanese, Korean, Portuguese, Spanish. When a person picks another language, the app asks the API for the translation. The API first looks in its own memory of past translations, where a Super Admin's corrections always win, and only then asks the translation service. If anything fails, English is shown.

- One service for web, app and server texts: `row/api/Services/Localization/LocalizationService.cs`.
- Order per text: skip what must not be sent (emails, links, numbers, placeholders, protected terms such as "Rotary" and "Paul Harris Fellow"), then `translation_memory`, then the provider, then English.
- Server-side texts (emails, push titles) go through `IStringLocalizer`, implemented by `row/api/Services/Localization/DbStringLocalizer.cs` over `server_strings`; a background service fills missing translations when a provider is set.
- Web: `row/admin/src/i18n` (`IntlProvider.tsx`, `LiveTranslate.tsx`, `config.ts`). A member's choice is saved with `PUT /api/members/me/language` so it follows them to the app.
- Time zones: timestamps are stored in UTC and sent with "Z" (`row/api/Services/UtcDateTimeConverter.cs`). The browser sends its zone in `X-Time-Zone`; the API uses it to read times typed without a zone (`row/api/Services/ViewerZone.cs`). Each district has its own zone for reminders and reports (`row/api/Services/ZoneTime.cs`).
- Money: brand currency and number locale through `Brand.Money` (`row/api/Services/Brand.cs`).

## 13 Deployment view

**In plain words.** Everything runs on one Windows server managed with Plesk. One web address serves the public site, the admin app under `/admin` and the API under `/api`. Club and district sites have their own addresses that all point to one shared folder. Passwords and keys exist only on the server, never in the code repository.

**Layout on the test host** (`row/deploy/iis/README.md`, current layout of 2026-11-02):

| Address | Folder in the site root | What | Process |
|---|---|---|---|
| `/` | Site root | Marketing site (`row/website`, Next.js standalone) | `node` through HttpPlatformHandler (`row/deploy/iis/root-site.web.config`) |
| `/admin/...` | `admin`, marked as an application | Admin app built with `NEXT_PUBLIC_BASE_PATH=/admin` | `node server.js` (`row/deploy/iis/admin-app.web.config`) |
| `/api/...` | `api`, marked as an application | ROW API | In-process ASP.NET Core Module (`row/api/web.config`) |
| `/uploads`, `/Documents`, `/tempdocument` | Rewritten by the root `web.config` to the API | Media | API static files |
| `<club>.<parent domain>` | Separate IIS site, wildcard binding | Club websites (contents of `row/club-website/dist`) | Static files, no process |
| `d<number>.<parent domain>` | `district` folder inside the club site | District websites | Static files; routed by host name |

Because IIS strips `/api` into the path base, the API puts it back in a small middleware at the top of `row/api/Program.cs`.

**Configuration and secrets.**

- Committed settings files (`appsettings*.json`, `web.config` templates, `.env.example`) hold no secret values (checked in `qa/security-static.md`).
- On the server, API settings are environment variables inside the `aspNetCore` element of `api\web.config`, which exists only on the server. Names use double underscores, for example `ConnectionStrings__DefaultConnection`, `JwtSettings__Secret`, `Payments__Stripe__SecretKey`. The full table is in `row/deploy/iis/README.md` section 2.
- Workers read `appsettings.json`, an optional git-ignored `appsettings.secrets.json` and environment variables (`row/workers/GreetingsWorker/Program.cs`).
- Browser builds (`NEXT_PUBLIC_*`, `VITE_*`) are compiled into public bundles and carry addresses and flags only.
- The effective server values (connection string options, app pool settings, IIS compression) are not readable from the repository: not confirmed from code.

**Build and release steps.**

1. Checks (CI, `.github/workflows/ci.yml`): build the API and workers, run `row/api.Tests`, type-check, test and lint the admin, type-check and lint the marketing site, analyze and test the Flutter app.
2. Build on the developer machine: `dotnet publish` (Release) for the API and workers; `npm ci` and `npm run build` for admin, marketing site and club site, with the host addresses set at build time; district themes are built per theme.
3. Copy the results into the one deploy folder (`deploy/` at the repository root, git-ignored; described in `row/HANDOFF.md`), then upload to the server. The upload must not overwrite the server's `web.config` or settings files.
4. Run any new dated SQL script from `row/database/maintenance` after a backup, or start the API once with `Database__SkipInit=false`.
5. Recycle the API application pool and restart workers; run the smoke test in `row/deploy/iis/README.md` section 6.

There is no automated deployment pipeline, no staging slot and no second instance in the repository (finding PERF-001).

## 14 Cross-cutting concerns

**In plain words.** These are the rules that apply to every part of the system: what the user sees when something goes wrong, what is written to logs, how changes are recorded, how abuse is slowed down, and how personal data is protected.

| Concern | How it works | Code |
|---|---|---|
| Error handling | One catch-all at the top of the pipeline. Business rule errors become 400, missing records 404, forbidden 403, a club admin limit 409, bad database input 400, oversized body 413, everything else 500 with a generic message outside Development. The body is always `{ "message": ... }`, sometimes with a `code` | `row/api/Program.cs`, `row/api/Services/DbInputErrors.cs`, `row/api/Services/SafeErrors.cs` |
| Logging | `ILogger` to stdout, captured by IIS into `logs\stdout` files. Email addresses are masked in log lines; chat hub query strings with a token are left out. No central log store or alerting in the repository | `row/api/Services/LogMask.cs`, `row/api/web.config` |
| Audit log | Every successful POST, PUT and DELETE writes one row to `audit_log` (who, role, action, entity type, id, address, IP). Sensitive actions also write explicit rows. Sign-ins go to a separate login audit. Audit failures never block the request | `row/api/Services/AuditMiddleware.cs`, `row/api/Services/AuditLogService.cs` |
| Rate limiting | Named fixed-window limits per IP on sign-in, public forms, translation, feeds, unsubscribe, public reads, payment status, pay link requests and Events webhooks. Most signed-in routes have none (finding PERF-015) | `row/api/Program.cs` |
| Security headers | API: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, a small CSP, HSTS on HTTPS, and a redirect from HTTP in Production. Admin: the same plus a fuller CSP. IIS adds `Permissions-Policy` | `row/api/Program.cs`, `row/admin/next.config.mjs`, `row/api/web.config` |
| CORS | Signed-in routes: only the brand's own hosts. `api/public` controllers: any origin, no credentials | `row/api/Program.cs`, `row/api/Services/PublicCorsControllerConvention.cs`, `row/api/Services/Brand.cs` |
| Uploads | 55 MB cap on the wire; a global filter refuses script and executable types and checks file signatures; photos are re-saved at 2560 px | `row/api/Services/UploadContentFilter.cs`, `row/api/Services/PhotoUploadOptimizeFilter.cs` |
| Privacy: consent | Members accept a policy version; broadcast email and push skip members without consent | `row/api/Privacy/PrivacyService.cs`, table `member_consents` |
| Privacy: export | An admin requests a member's data; a ZIP is built and offered through a signed link for 7 days | `row/api/Privacy/PrivacyController.cs` (`members/{memberId}/export`, `exports/{guid}`) |
| Privacy: erase | A member or admin requests erasure; a second admin approves; a hashed tombstone stops the Rotary.org sync from re-creating the person | `row/api/Privacy/PrivacyService.cs`, table `member_erasure_tombstone` |
| Privacy: retention | A background service applies retention rules; Super Admin can run it by hand | `PrivacyRetentionBackgroundService` registered in `row/api/Program.cs` |
| Privacy: field hiding | Blood group and family details are removed from every JSON response while their flags are off | `row/api/Privacy/MemberDataGuard.cs` |

The privacy internals (what the export contains, the retention periods) are described in `row/README.md` and `qa/flows/privacy-security.md`; they were not re-read line by line for this document.

## 15 Known limits and risks

**In plain words.** The system works for today's numbers but has known weak points. Two reviews list them with file and line. This section only points to them.

**Scale** (`qa/scale-review.md`, 31 findings):

| Theme | Finding ids |
|---|---|
| One server for everything; measured ceiling near 100 concurrent users | PERF-001 |
| Too many calls and queries per page; no caching | PERF-002, PERF-006, PERF-007, PERF-013, PERF-014 |
| Authorization cost and connection pool starvation | PERF-004, PERF-005, PERF-017 |
| Cannot run two API instances: jobs, memory state, disk files | PERF-003, PERF-011, PERF-012 |
| Unbounded lists and searches | PERF-008, PERF-009, PERF-018 |
| Heavy work on the request path | PERF-010, PERF-024, PERF-025, PERF-026, PERF-027 |
| Missing indexes | PERF-016 |
| Rate limiting gaps | PERF-015 |
| Payload, bundle and hosting details | PERF-019 to PERF-023, PERF-028 to PERF-031 |

**Security** (`qa/security-static.md`, 20 findings, none critical):

| Theme | Finding ids |
|---|---|
| Unscoped global member list | SEC-S-001 |
| Tokens that cannot be revoked; phone tokens that never expire in practice | SEC-S-002, SEC-S-004, SEC-S-013, SEC-S-014, SEC-S-020 |
| Uploaded or stored content that can run script | SEC-S-003, SEC-S-005, SEC-S-007, SEC-S-009 |
| Field level access | SEC-S-006, SEC-S-008 |
| Resource use | SEC-S-010, SEC-S-012 |
| Configuration and dependencies | SEC-S-011, SEC-S-015 to SEC-S-019 |

Other risks visible in the design: the public repository's history holds a demo Super Admin password (noted in `row/deploy/iis/README.md` section 5); a single deploy by hand with no rollback script; the documentation set still names the club website as Next.js in two places.

## 16 Design decisions and why

**In plain words.** These are the choices that shaped the system, with the reason recorded at the time. Source: `row/ROW-CHANGES.md` unless another file is named.

| Date | Decision | Why |
|---|---|---|
| 2026-10-15 | One stack: Next.js front end and ASP.NET Core back end; the NestJS port deleted | One edition to maintain (`kb/README.md`, `row/README.md`) |
| 2026-10-12 | Brand, domains, contacts and feature flags come from configuration (`Brand` section) | The code was ported from another product; nothing of that product's identity or data may remain |
| 2026-10-19 | No WhatsApp and no SMS. Messages are in-app, email and push only | Owner decision; database columns named after WhatsApp were kept to avoid a destructive migration |
| 2026-10-19, 2026-10-22 | A central scope guard for writes, then for reads, on club and district routes | Before it, any signed-in user could change or read another club's records by changing the id (comment in `row/api/Services/ScopeWriteGuardMiddleware.cs`) |
| 2026-10-21 | Tenants with editions; applying an edition switches module rows and never deletes data | Reversible packaging per district |
| 2026-10-28 | An ended trial locks the whole district out but keeps all data | Build spec 3.5 (comment in `row/api/Services/TrialLock.cs`) |
| Before 2026-10-28 | Store all times in UTC and send them with "Z"; each district has its own time zone | ROW users are outside India; the source product stored India time (section "Data and time") |
| 2026-11-04 | Payments behind a gateway seam with a simulator | Build and test every payment module before the real provider was chosen; adding Stripe later changed no payment module |
| 2026-11-04 | One translation service in the API, default provider none | Web and app had separate translators; saved English was being treated as translated |
| 2026-11-09 | Year-wise admin rights computed in one service | Copy-pasted year checks had drifted between screens and server (header of `row/api/Services/AdminYearService.cs`) |
| 2026-11-12 | Eight languages only | The web offered over 110 and the app 30 while the server translated only 8 |
| 2026-11-16 | Subscriptions behind `Subscriptions:Enforce`, default off; locking deletes nothing | Roll out the rules safely; renewing must restore everything |
| 2026-11-17 | Club website replaced by a static React and Vite app that calls the public API from the browser | Owner supplied the new themes; no server process per club site |
| 2026-11-27 | District websites served from the club site's wildcard host | One certificate and one IIS site for all public sites |
| 2026-12-01 | Events and QR stay one independent product; ROW runs its own instance behind a bridge with default-deny forwarding | Do not copy another product's back end; every page stays ROW's |
| 2026-12-03 | Stripe Checkout with Connect destination charges; settlement only in the signed webhook; payer pays the fee; no platform fee | The club or district is the seller of record and receives the full price; the browser return cannot be trusted |
| 2026-12-09 | Online or offline collection switch per club and district | Some tenants collect by bank transfer |
| 2026-12-10 | A Super Admin switch for every side menu entry | Show or hide entries without a code change (`row/api/Controllers/MenuSwitchesController.cs`) |
| 2026-10-30, 2026-11-02 | One host on IIS: site at `/`, admin at `/admin`, API at `/api` | Test go-live on a Plesk server without a separate API subdomain (`row/deploy/iis/README.md`) |
