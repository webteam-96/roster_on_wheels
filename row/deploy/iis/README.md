# ROW test go-live on IIS (test.rosteronwheels.com)

Decided 2026-10-30 (docs/claude/FACTS.md): ONE host, `https://test.rosteronwheels.com`, serves the admin web app;
the API is reached through the same host under `/api` (plus its media folders), proxied by IIS to a local-only API
site. Club websites need their own host names (one IIS site serves every club host). Database: `row_production`.

Ready-to-copy folders (made on the developer machine, not in git): `E:\websites\row\_local\deploy\`
- `web\root\` = the ROW public website, copied into the site root (its `web.config` is `root-site.web.config`);
  `web\admin\` = the admin panel, copied into the `admin` folder of the site root (its `web.config` is
  `admin-app.web.config`); `web\club-websites\` = the club sites (static React build of `row/club-website` with its
  `web.config`, own IIS site).
- `api\` = the API (dotnet publish, Release); `api\sql\` holds the MySQL Workbench scripts (`sql\README.txt`).
  ASP.NET Core serves no file from it.
The browser-side code in `web\admin\` and `web\club-websites\` is built for `https://test.rosteronwheels.com`; a different
host means rebuilding them.

> **CURRENT LAYOUT (2026-11-02, Plesk): website at `/`, admin at `/admin`, API at `/api`.** One host,
> `https://test.rosteronwheels.com`, site root `D:\Inetpub\vhosts\rosteronwheels.com\test.rosteronwheels.com\`:
>
> | Path | Folder in the site root | What it is | web.config (from this folder) |
> |---|---|---|---|
> | `/` (everything not below) | the root itself | ROW public website (`row/website`, Next.js standalone) | `root-site.web.config` |
> | `/admin/...` | `admin` (Plesk: Virtual Directories > admin > **Mark as application**, No Managed Code) | admin panel, built with `NEXT_PUBLIC_BASE_PATH=/admin` | `admin-app.web.config` |
> | `/api/...` | `api` (marked as application, as before) | .NET API | the API's own |
>
> The root web.config also rewrites `/uploads`, `/Documents`, `/tempdocument` to the API and redirects `/login` to
> `/admin/login` (old links). Its `inheritInChildApplications="false"` keeps the website's Node handler out of
> `admin` and `api`. API environment variables to change for this layout: `FrontendUrl` and
> `Brand__Domains__AdminOrigin` = `https://test.rosteronwheels.com/admin` (links in emails, pay and report links).
> Builds: admin `NEXT_PUBLIC_BASE_PATH=/admin NEXT_PUBLIC_API_URL=https://test.rosteronwheels.com`; website
> `NEXT_PUBLIC_ADMIN_LOGIN_URL=https://test.rosteronwheels.com/admin/login`, no `SITE_BASE_PATH`. In Git Bash set
> `MSYS_NO_PATHCONV=1`, or "/admin" is turned into a Windows path.
>
> **PREVIOUS LAYOUT (2026-10-30, Plesk, replaced 2026-11-02):** site root `D:\Inetpub\vhosts\rosteronwheels.com\test.rosteronwheels.com\`
> holds the admin frontend files (contents of `web\admin`, with its `web.config`); the API is the `api` folder in that
> root, marked as an application in Plesk (Websites & Domains > Virtual Directories > api > Mark as application, .NET:
> No Managed Code). `/api/...` goes straight to it; `/uploads`, `/Documents`, `/tempdocument` are rewritten to it by the
> root web.config. No ARR, no API subdomain. The API's environment variables go in `api\web.config` on the server.
> Sections below that mention 127.0.0.1:5080 or an api.test subdomain describe the earlier plan.

## 1. Server prerequisites (once)

- IIS with: ASP.NET Core Hosting Bundle for .NET 10, Node.js 22 (`C:\Program Files\nodejs\node.exe`),
  HttpPlatformHandler v1.2, URL Rewrite 2.1, Application Request Routing 3, WebSocket Protocol (chat hub).
- ARR: IIS Manager > server > Application Request Routing Cache > Server Proxy Settings > tick **Enable proxy**.
  Leave "preserve host header" OFF (the proxy targets the API's own Plesk subdomain by name).
- The server is managed by **Plesk** (2026-10-30): each site is a Plesk domain or subdomain whose files go
  directly into its `httpdocs` (delete Plesk's default page files there). SSL: Plesk > SSL/TLS Certificates >
  Let's Encrypt, per domain.
- DNS: `test.rosteronwheels.com` and `api.test.rosteronwheels.com` -> the server (and the club hosts, see 4).

## 2. API: Plesk subdomain `api.test.rosteronwheels.com`

- Upload the contents of `row-deploy\api` into the subdomain's `httpdocs`. Plesk > ASP.NET settings / app pool:
  **No Managed Code**; the app pool identity needs write access to `logs\` and `wwwroot\`.
- The admin site proxies `/api`, `/uploads`, `/Documents`, `/tempdocument` to this subdomain, so visitors only
  see test.rosteronwheels.com; the API's own self-links (calendar feeds, email media) use api.test.
- Environment: the `<environmentVariables>` block of the `aspNetCore` element in its web.config ON THE SERVER ONLY
  (never in git), or IIS Manager > site > Configuration Editor > system.webServer/aspNetCore:

| Name | Value |
|---|---|
| `ConnectionStrings__DefaultConnection` | `Server=<db host>;Port=3306;Database=row_production;User Id=<user>;Password=<password>;` |
| `JwtSettings__Secret` | a long random string (64+ chars); changing it signs everyone out |
| `VisitCounter__Secret` | another long random string (visitor counter; keep it stable) |
| `Database__SkipInit` | `true` (the schema was already brought up to date on 2026-10-30; set `false` for one start after a code update that adds tables) |
| `PathBase` | *(empty)* — the API is not under `/API` in this layout |
| `Brand__Domains__AdminOrigin` / `Brand__Domains__ApiBase` | `https://test.rosteronwheels.com` |
| `FrontendUrl`, `BackendUrl`, `PublicFrontend__BaseUrl`, `Api__BaseUrl` | `https://test.rosteronwheels.com` |
| `BackgroundJobs__Enabled` | `false` for the test (see 5) |
| `Translation__Provider`, `Translation__ApiKey` | translation provider and key; unset = English only, nothing sent. Self-hosted, no key: run `install-libretranslate.ps1`, then `libretranslate` and `Translation__ApiUrl=http://127.0.0.1:5100` |
| `Payments__TaxPercent` | tax added to wallet and default website prices; unset = 0 |
| `ASPNETCORE_ENVIRONMENT` | `Staging` on this test host, `Production` on a live one. Staging allows the simulator; API docs and detailed errors stay off in both |
| `Payments__Provider` | unset = off. `stripe` = real payments. `simulated` works with `ASPNETCORE_ENVIRONMENT=Staging` or `Development`; Production ignores it |
| `Payments__Stripe__SecretKey` | Stripe secret key (`sk_live_...`, or `sk_test_...` for a test host) |
| `Payments__Stripe__WebhookSecret` | `whsec_...` of the Dashboard endpoint `https://<api>/api/public/payments/stripe/webhook` (events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`) |
| `Payments__Stripe__Fees__<CUR>__Percent`, `Payments__Stripe__Fees__<CUR>__Fixed` | card fee passed on to the payer per currency, e.g. `USD` `2.9` and `0.30` (from your Stripe pricing page); a currency with no rate gets no fee. Leave out currencies where surcharges are not allowed |
| `Wallet__Email__PlatformCharge`, `Wallet__Email__ProviderCost`, `Wallet__Email__MinAmount` | email credit price per email = ROW's charge + the email provider's cost (instance currency, decimals allowed); minimum top-up |
| `Payments__Stripe__ConnectWebhookSecret` | `whsec_...` of a second endpoint, same URL, "Connected accounts" scope, event `account.updated` |
| `Payments__SimulatedDistricts` | district numbers the simulator may be used for, e.g. `5656`; on Staging an empty list means none |
| `Meetings__ReminderJob`, `DailyStatsReport__Enabled` | `false` for the test |
| `ClubSite__PurgeSecret` | same random value as the club site's `PURGE_CACHE_SECRET` |

Email (Brevo), push (Firebase) and payment keys: leave empty for the test unless you want real messages sent.

## 3. Site "row-web" (test.rosteronwheels.com)

- Upload the contents of `row-deploy\web\admin` into the domain's `httpdocs` (its `web.config` proxies `/api`,
  `/uploads`, `/Documents`, `/tempdocument` to `https://api.test.rosteronwheels.com` and runs `node server.js` for
  everything else). App pool: **No Managed Code**. SSL via Plesk; turn on "redirect HTTP to HTTPS".
- Nothing secret is needed here.

## 4. Site "row-club-websites"

- Since 2026-11-17 the club website is a static React (Vite) app: `row/club-website`, `npm ci` then `npm run build`
  -> `dist\`. Copy the CONTENTS of `dist\` (it includes its own `web.config`: SPA fallback + caching) into the
  site folder. No Node, no server process. App pool: **No Managed Code**; needs the IIS URL Rewrite module.
- Build settings are in `row/club-website/.env.production` (API URL, admin login URL, renewal URL, visitor counter).
  They are compiled into the browser bundle: a different host means editing that file and rebuilding.
- Club addresses: `<clubname>.test.rosteronwheels.com`. Binding: `https`, host `*.test.rosteronwheels.com`
  (IIS 10 wildcard binding), port 443, a wildcard certificate for `*.test.rosteronwheels.com`; DNS: a wildcard
  record `*.test.rosteronwheels.com` -> the server. A club appears when its `club_websites` row has
  `Subdomain` = `<clubname>` (or the full host).
- On the API site also set `Brand__Domains__ClubSiteParent` = `test.rosteronwheels.com`.
- Leave the API's `ClubSite__PurgeSecret` UNSET: the static site has no cache to purge, and with the secret set the
  API would POST to every club host on each save and log the failure.
- Its browser code calls the API at `https://test.rosteronwheels.com/api/...` (public club endpoints are CORS-open).
- Theme: the club admin picks it in Website > Change Theme (theme_master). Handloom is held back in the code
  (`UNRELEASED_THEMES`) and Madras Legacy is not offered to any club (`MADRAS_CLUBS` is empty).
- Link previews (WhatsApp, Facebook) show no club title or image yet: crawlers run no JavaScript and the site has no
  server-side page. Needs a small API endpoint + an IIS rule for crawler user agents (not built).

## 5. Before opening it to anyone

- This test runs on the PRODUCTION database with real member data. With background jobs on, real members would get
  reminder, leadership and report emails from a test site. Keep `BackgroundJobs__Enabled=false` and no email key
  until you decide otherwise.
- The public repo's history contains a demo SuperAdmin with the password `Admin@123`: check that no production
  account uses it (change it if one does).
- Backup taken before the schema update: `E:\websites\row\_local\backups\row_production-2026-10-30-before-golive.sql`
  on the developer machine. Restore = `mysql row_production < that file` (it recreates the tables it contains).

## 6. Smoke test after copying

1. `https://test.rosteronwheels.com/api/public/brand` returns JSON (API reached through the proxy).
2. `https://test.rosteronwheels.com/login` shows the admin login; sign in with a real account.
3. Upload a small image anywhere (e.g. a banner) and open it: `/uploads/...` must load.
4. `logs\` in each site folder holds the stdout logs if a site does not start.
