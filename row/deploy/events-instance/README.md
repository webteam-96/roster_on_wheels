# ROW's own Kaizen Events instance (plan 2026-12-01, decision E11)

ROW runs its own copy of the Kaizen Events API: same code, unmodified, its own database. ROW's data never goes to
Kaizen's live Events (qrdemo) or its database. ROW API reaches it only through the bridge (`/api/events/...`).
Nothing in this folder holds a secret; values live only on the server.

## Test server layout (owner, 2026-12-02: option A, Events stays its own program)

The Events program lives next to the sites, outside every web root, as its own IIS site:

```
D:\Inetpub\vhosts\rosteronwheels.com\row-events\
  api\     Kaizen.Api. IIS Manager: site "RowEvents", app pool "RowEvents" (No Managed Code),
           binding http 127.0.0.1 port 5180, no host name. web.config = Events settings + a rule that only
           the server itself gets in (second lock)
  cli\     Kaizen.Cli (run by hand: migrate, create-super-admin, first-start-check)
  media\   Media:Root; IIS AppPool\RowEvents needs Modify (Read & execute on api\)
```

ROW API reaches it at `Events__BaseUrl=http://127.0.0.1:5180`. Ready-made config files for this layout (with
secrets, never in git): `_local/deploy/events/server-config/`. Check: `https://test.rosteronwheels.com/api/health/events`
answers ok. Plesk does not list this site; it is managed in IIS Manager only.

## What runs where (general)

| Piece | Where | Reached by |
|---|---|---|
| Events API (`Kaizen.Api`, .NET 10) | IIS site or application, bound to `127.0.0.1` / an internal port only | ROW API (server to server). Not public. |
| Events database `row_events` | ROW's MySQL server, own database, own MySQL user with rights on `row_events` only | Events API |
| Events media folder | a folder on the server outside the web root (`Media:Root`) | Events API; files go to users through ROW's bridge |
| ROW API | as today | admin, app, public pages |

## First install (each step on the server; writes to the server need the owner's OK)

1. **Release.** Take a tagged release of `kaizen_events_merge` from the Events developer (never a local, edited copy).
   `dotnet publish backend/Kaizen.Api -c Release -o <out>` and `dotnet publish backend/Kaizen.Cli -c Release -o <cli-out>`.
2. **Database.** Create `row_events` (utf8mb4, utf8mb4_0900_ai_ci) and a MySQL user with rights on it only.
   Run the schema with the CLI: set `ConnectionStrings__Default`, then `Kaizen.Cli migrate`.
3. **First admin.** `KAIZEN_ADMIN_PASSWORD=<generated>` then `Kaizen.Cli create-super-admin <ops email> "ROW Events Admin"`.
   This account is for the operator only; ROW users never get `super_admin` (plan E5).
4. **IIS.** New site or application for `<out>`, binding on localhost/internal port only, app pool "No Managed Code".
   Settings as environment variables in that site's `web.config` (names below). Back up `web.config` before every change
   and never upload a bare publish `web.config` over it (see the ROW API incidents of 2026-11-02 and 2026-11-13).
5. **ROW API settings** (server `api\web.config`): `Events__Enabled=true`, `Events__BaseUrl=http://127.0.0.1:<port>`,
   `Events__ClientId`, `Events__ClientSecret` (from the Events service-client setup, ask A1).
6. **ROW links tables.** Run `row/database/maintenance/2026-12-01-events-links.sql` on ROW's database (or let the API
   create them at startup). Undo: `2026-12-01-events-links-down.sql`.
7. **Check.** `GET /api/health/events` on ROW API answers ok; `/api/events/public/events/<slug>` returns a test event.

## Events settings (names only; values on the server)

| Setting | ROW value |
|---|---|
| `ConnectionStrings__Default` | the `row_events` connection string |
| `Jwt__SigningKey` | new random, 64+ chars |
| `Badges__TokenKey` | new Fernet key (base64url, 32 bytes). Never change it after badges are issued: printed QR codes stop working |
| `Finance__BankDataKey` | new base64, 32 bytes |
| `Finance__ActionCodeKey` | new base64, 32+ bytes |
| `Media__Root` | the server media folder |
| `Public__BaseUrl` | ROW's public host (the admin host that serves `/e/{slug}`, `/register/{slug}`), so every link and QR is ROW's |
| `Media__PublicBaseUrl` | ROW's host path that serves Events files through the bridge |
| `Payments__Mode` | `Fake` until ROW's Stripe phase (plan E8). No Razorpay, Cashfree, Instamojo keys |
| `Notifications__*`, `Brevo__*`, `Fcm__*` | email and push in ROW's name. No WhatsApp keys (`GlobeWa__*`, `Interakt__*` empty) |
| `Jobs__Enabled` | `true` on the server (reminders, badge delivery, exports) |
| `ASPNETCORE_ENVIRONMENT` | `Production` |

## Updating

New Events release from the Events developer: back up `row_events` and the site `web.config`, publish the new
release, run `Kaizen.Cli migrate`, restart the site, run the check in step 7. No ROW code change is needed unless the
release adds a feature that needs a new ROW screen.

## Local development

See plan §9 "Local ROW Events instance": database `row_events_dev` on local MySQL 3317, keys in
`_local/events-instance/local.env` (gitignored), API on `http://127.0.0.1:5180`.
