# Low level design: shared building blocks

Roster On Wheels (ROW). Written 10 Dec 2026 from the code. This page describes the pieces that every module uses. The per-module pages point here by heading, so the `##` headings on this page are stable names: do not rename them.

Each block has the same parts: what it is for, the files, the contract, what happens during a request, the data it reads and writes, and how it fails. Where a detail was not read from the code, the text says "not confirmed from code".

The big picture is in [hld.md](hld.md).

## API request pipeline

**Purpose.** Every call to the API passes through the same chain of steps before it reaches a controller. The chain is built in `row/api/Program.cs`. The order matters: a step that refuses a request stops everything after it.

**Order, one line each.**

| # | Step | What it does | Refusal |
|---|---|---|---|
| 1 | `UseForwardedHeaders` | Takes the real client IP and scheme from the proxy headers | none |
| 2 | Path base restore (inline) | IIS strips `/api`; this puts it back, except for media paths `/uploads`, `/Documents`, `/tempdocument`, `/images` | none |
| 3 | Security headers (inline) | Adds `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, a small CSP, HSTS on HTTPS; in Production redirects HTTP to HTTPS | 308 redirect |
| 4 | `UsePathBase` | Only when the `PathBase` setting is set | none |
| 5 | Swagger | Development only | none |
| 6 | Exception handler (inline) | Catches every exception thrown later and turns it into the error envelope | 400, 403, 404, 409, 413, 500 |
| 7 | `UseRouting` | Matches the address to an endpoint | none |
| 8 | `UseCors` | Own hosts for signed-in routes; any origin for `api/public` | browser blocks |
| 9 | `FeatureGateMiddleware` | Module switched off platform wide | 404 |
| 10 | `UseRateLimiter` | Named per-IP limits on the routes that carry one | 429 |
| 11 | `UseAuthentication` | Validates the bearer token | none here |
| 12 | `UseAuthorization` | Applies `[Authorize]` | 401, 403 |
| 13 | `TemporaryPasswordGuard` | A person with a temporary password may only change it | 403, code `PASSWORD_CHANGE_REQUIRED` |
| 14 | `SubscriptionGateMiddleware` | Subscription level, only when enforcement is on | 403 with a code |
| 15 | `ScopeWriteGuardMiddleware` | The caller manages, or belongs to, the club or district in the address | 403 |
| 16 | `TrialLockMiddleware` | District trial ended | 403, code `trial_expired` |
| 17 | `PlanningWriteGuardMiddleware` | A district in planning cannot change its current year | 409, 404 |
| 18 | `MobileJwtRefreshMiddleware` | Renews phone tokens, handles forced re-login | 401 with `X-Force-Relogin: 1` |
| 19 | `AuditMiddleware` | After the response, records successful writes | never |
| 20 | `UseResponseCaching` | Serves `[ResponseCache]` answers | none |
| 21 | Legacy file name rescue (inline) | Old uploads with a plus sign in the name | none |
| 22 | Gallery `.png` to `.jpg` rescue (inline) | Old gallery links after photos were re-saved as JPEG | none |
| 23 | Media redirect (inline, optional) | When `Media:RedirectBaseUrl` is set and the file is not on this disk | 302 |
| 24 | Private file block (inline) | Stops static serving of private upload folders | 404 |
| 25 | `UseStaticFiles` | Serves uploads; sandbox CSP for `.svg` | 404 |
| 26 | `MapControllers`, `MapHub` | Controllers and the chat hub at `/api/chat/hub` | per action |

**MVC level steps** (inside step 26, registered in `AddControllers`): `UploadContentFilter`, then `PhotoUploadOptimizeFilter`, then model validation, then action filters such as `[OwnedBy]`, then the action.

**Start-up work** (runs once before the first request, not per request): `DatabaseInitializer` unless `Database:SkipInit` is true, server text load, privacy tables, several `Ensure...Async` schema helpers, upload folder creation.

```mermaid
flowchart TD
  A["Request"] --> B["Forwarded headers, path base, security headers"]
  B --> C["Exception handler wraps the rest"]
  C --> D["Routing and CORS"]
  D --> E["Feature gate"]
  E --> F["Rate limiter"]
  F --> G["Authentication and authorization"]
  G --> H["Temporary password guard"]
  H --> I["Subscription gate"]
  I --> J["Scope guard"]
  J --> K["Trial lock"]
  K --> L["Planning guard"]
  L --> M["Mobile token refresh"]
  M --> N["Audit (acts after the response)"]
  N --> O["Response cache and static files"]
  O --> P["MVC filters: upload check, photo resize, validation, OwnedBy"]
  P --> Q["Controller action"]
```

## Authentication and JWT

**Purpose.** Prove who is calling. Issue a signed token at sign-in and check it on every call.

**Files.**

| File | Role |
|---|---|
| `row/api/Controllers/AuthController.cs` | Web routes: `login`, `forgot-password`, `reset-password`, `change-password`, `session`, `logout`, `login-logs` under `api/Auth` |
| `row/api/Controllers/MobileAuthController.cs` | App routes `api/mobile/auth/login`, `forgot-password`, `logout`, and `GET api/auth/my-context` |
| `row/api/Services/AuthService.cs` | `LoginAsync`, password reset, `GenerateJwtToken` |
| `row/api/Services/MobileAuthService.cs` | `LoginWithPasswordAsync`, `IssueSessionForVerifiedMemberAsync`, `LogoutAsync`, `GetMyContextAsync` |
| `row/api/Services/LoginLockout.cs` | Failed attempt counter, in memory |
| `row/api/Services/MemberScopesHelper.cs` | `BuildScopesAsync`: roles with scope, zones, districts, clubs, all-clubs access |
| `row/api/Services/MobileJwtRefreshMiddleware.cs` | Rolling renewal of app tokens |
| `row/api/Services/TemporaryPasswordGuard.cs` | Forces a password change first |
| `row/api/Program.cs` | `AddJwtBearer` validation settings |

**Issue (web), in order inside `AuthService.LoginAsync`.**

1. Optional sign-in allow list check.
2. Find the member by email (`sp_auth_get_member_by_email`), read credentials (`sp_auth_get_credentials`).
3. Lockout check: 5 failures lock that email from that IP for 15 minutes. An unknown email still runs a dummy hash so timing does not reveal it.
4. Banned password list, then BCrypt verify against `member_credentials.PasswordHash`.
5. Read active roles from `member_roles` joined to `roles`. No Admin, SuperAdmin or AG role: allowed only if `PlanningAccess.IsElectAsync` says the person is an elect officer (role "Elect").
6. Kill switch: the person's club, district and zone must be active.
7. Trial lock: `TrialLock.RefuseIfLockedAsync`.
8. Record the successful login (`sp_auth_update_success_login`) and a login audit row.
9. MFA gate (`AccountSecurityService.LoginGateAsync`): may answer with a challenge instead of a token.
10. `GenerateJwtToken`: claims `memberId`, `name`, `email`, `roles`, optional `mustChangePassword`; HS256; lifetime `JwtSettings:ExpiryMinutes` (default 480).
11. Scope data from `MemberScopesHelper.BuildScopesAsync` is returned beside the token.

**Validate.** `AddJwtBearer` checks issuer, audience, lifetime and signing key. `MapInboundClaims` is false, so claim names stay as issued. Error details are not sent to the client. For the chat hub only, the token may arrive in the `access_token` query value.

**Refresh.** Web tokens are not refreshed: the admin app keeps an idle timer and signs the person out (see "AuthContext and scope selection"). App tokens (`loginType=mobile`) last 90 days; once a token is older than a day the middleware answers with `X-Refreshed-Token` and `X-Refreshed-Token-Expires-At`, and the app stores the new one (`row/mobile/lib/core/network/api_client.dart`). An admin can force re-login by setting `mobile_force_relogin_at`; the check compares it with the token's `iat` and fails open when `iat` is missing (finding SEC-S-002).

**Logout.** Does not revoke the token on the server (finding SEC-S-004). The client drops it.

**Data.** Reads `member_master_profile`, `member_credentials`, `member_roles`, `roles`, `club_members`, hierarchy tables. Writes last login fields and the login audit.

**Errors.** Wrong email or password: one generic message. Locked: a message with the wait. All sign-in routes share the `auth` rate limit (10 a minute per IP), answer 429.

```mermaid
sequenceDiagram
  participant U as Browser or app
  participant C as AuthController
  participant S as AuthService
  participant L as LoginLockout
  participant D as MySQL
  U->>C: POST login (email, password)
  C->>S: LoginAsync
  S->>D: sp_auth_get_member_by_email, sp_auth_get_credentials
  S->>L: Locked?
  S->>S: BCrypt verify
  S->>D: Roles, active chain, trial
  S->>D: sp_auth_update_success_login, login audit
  S->>S: GenerateJwtToken
  S-->>C: Token, expiry, scopes
  C-->>U: 200 JSON
```

## Tenant guard and scope helpers

**Purpose.** Make sure a person only reads or changes records of a club or district they belong to or manage. This is the main defence against one club seeing another club's data.

### ScopeWriteGuardMiddleware

File: `row/api/Services/ScopeWriteGuardMiddleware.cs`.

- Matches addresses `^/api/(clubs|districts|district-modules)/(\d+)` (case-insensitive).
- Writes (every method except GET, HEAD and OPTIONS) need `AllowedAsync`, or `PlanningAccess.ElectMayWriteAsync` for an elect officer.
- Reads need `ReadAllowedCoreAsync`: a manager, or an active member of that club, or of a club in that district.
- A short list of club reads is open to any member of the same district (`IsPublicClubRead`: members, board of directors and its years, upcoming events).
- A time-limited cross-district grant can open a read (`CrossDistrictAccess.TryUseAsync`).
- A second list of address prefixes needs a role only, not a scope (for example tenants, editions, features and i18n writes need SuperAdmin).

| Method | Signature | What it checks |
|---|---|---|
| `IsPublicClubRead` | `public static bool IsPublicClubRead(string rest)` | The rest of the address is one of the district-wide readable club lists |
| `AllowedAsync` | `internal static Task<bool> AllowedAsync(cs, memberId, isClub, scopeId)` | Club: SuperAdmin, or Admin of that club, or district Admin with `AllClubsAccess = 1` for the club's district, or an active `district_ag` row whose year has started. District: SuperAdmin or district-level Admin. Club id 0 is always false. A club closed by subscription is false unless SuperAdmin |
| `ReadAllowedAsync` | `internal static Task<bool> ReadAllowedAsync(cs, memberId, isClub, scopeId, members = true)` | Manager as above, or (when `members` is true) active membership of the club or of a club in the district |

Refusal: 403 with `{ message }` such as "You do not manage this club."

### Record ownership

Files: `row/api/Services/OwnedByAttribute.cs`, `row/api/Services/Owns.cs`.

`[OwnedBy(Owns.ClubAnnouncement, "id", "clubId")]` on an action looks up the record named by route value `id` and answers 404 unless it belongs to the club in route value `clubId`. This stops a record id of another club being used under one's own club address. `Owns` holds one ownership query per record type (`@Id` is the record, `@Scope` its club, district or parent). `SuperAdminOnlyAttribute`, defined in `Owns.cs`, restricts an action to SuperAdmin.

### AdminYearGuard

File: `row/api/Services/AdminYearGuard.cs` (scoped service), rules in `row/api/Services/AdminYearService.cs`.

Every method returns `null` when allowed, or a ready 403 result. Controllers write `if (await _guard.X(...) is { } no) return no;`.

| Method group | Methods | Checks |
|---|---|---|
| Year given | `ClubYearAsync`, `DistrictYearAsync`, `ClubYearByLabelAsync`, `DistrictYearByLabelAsync` | The caller may edit that Rotary year for that club or district |
| Year from a date | `ClubYearForDateAsync`, `DistrictYearForDateAsync`, `ClubRecordDateYearAsync`, `DistrictRecordDateYearAsync` | The year that contains the date |
| Year from an existing record | `ClubRecordYearAsync`, `DistrictRecordYearAsync`, `DistrictRecordYearByTableAsync`, `LoadClubRecordScopeAsync` | The record's own year |
| Moving a record between years | `ClubYearMoveAsync`, `DistrictYearMoveAsync`, `ClubRecordMoveByDateAsync`, `DistrictRecordMoveByDateAsync` | Rights in both the old and the new year |
| Reorder | `ClubReorderYearsAsync`, `DistrictReorderYearsAsync` | Rights in every year touched |
| Money and special | `DuesCampaignYearAsync`, `DuesPaymentYearAsync`, `MembershipDuesYearAsync`, `EventPaymentLinkAsync`, `OcvCategoryCodeAsync` | The year of the campaign, payment or link |
| No year on the record | `ClubYearlessAsync`, `DistrictYearlessAsync`, `ClubAnyYearAsync` | Uses the current Rotary year; answers 500 "No current Rotary year is configured." when none is flagged |

Where year rights come from (header of `AdminYearService.cs`): SuperAdmin has every year; manual grants in `member_admin_years`; club President and Secretary get the year they hold the post (from `board_of_directors`); a sitting Executive Secretary gets all years; a District Governor gets their year.

### Other scope helpers

| File | Public surface | Use |
|---|---|---|
| `row/api/Services/UserPermissionHelper.cs` | `GetRoles`, `HasRole`, `IsSuperAdmin`, `IsAdmin`, `IsAG`, `CanCrudZone`, `CanCrudDistrict`, `CanCrudClub`, `CanCrudDirectoryMember`, `CanCrudModules`, `IsOrgStructureReadOnly`, `CanPartialEditDirectoryMember`, `DirectoryMemberLockedFields`, `IsMobileLogin`, `MobileSelfEditLockedFields` | Reads the role claim of the token. Fast, but it is the token's view, not the database's |
| `row/api/Services/ClubAdminAccessHelper.cs` | `IsSuperAdminAsync`, `CanOverrideClubAdminAsync`, `IsDistrictAdminWithClubAccessAsync`, `EnsureClubAdminAsync`, `EnsureActiveDistrictAdminRoleAsync`, `EnsureActiveClubAdminRoleAsync` | Database checks for controllers outside the guarded prefixes |
| `row/api/Services/HierarchyScopeSql.cs` | `ZoneLive`, `DistrictLive`, `DistrictIdLive`, `ClubLive`, `ClubIdLive`, `LoadHiddenAsync` | SQL fragments that hide switched-off zones, districts and clubs |
| `row/api/Services/ClubScopeSql.cs` | `NotRotaract` | SQL fragment that leaves Rotaract clubs out |
| `row/api/Services/CrossDistrictAccess.cs` | `FindLiveAsync`, `TryUseAsync`, `AuditAsync` | Time-limited read grants across districts (purposes PETS, RLI, ZONE, OTHER; at most 366 days) |
| `row/api/Services/PlanningAccess.cs` | `IsElectAsync`, `ResolveTargetAsync`, `ElectMayWriteAsync`, `ReadOnlyYearAsync` | Elect officers planning next year |
| `row/api/Services/KillSwitchHelper.cs` | `IsClubDrillReachableAsync` | Whether a higher admin may still open a switched-off club |

```mermaid
flowchart TD
  A["Request to /api/clubs/{id}/..."] --> B{"Write or read?"}
  B -- "write" --> C["AllowedAsync: SuperAdmin, club Admin, district Admin with all clubs, AG"]
  B -- "read" --> D{"IsPublicClubRead?"}
  D -- "yes" --> E["Member of the club's district"]
  D -- "no" --> F["ReadAllowedAsync: manager or active member"]
  C -- "no" --> G["Elect may write next year?"]
  G -- "no" --> X["403"]
  F -- "no" --> H["Cross-district grant?"]
  H -- "no" --> X
  C -- "yes" --> Y["Next middleware"]
  E --> Y
  F -- "yes" --> Y
  G -- "yes" --> Y
  H -- "yes" --> Y
```

## Controller, service and Dapper pattern

**Purpose.** Every module is built the same way: a thin controller that checks access and shapes the answer, a service that holds the rules and the SQL, and Dapper to run the SQL on a MySQL connection. There is no repository layer and no ORM.

**Files for the worked example (create an announcement).**

- `row/api/Controllers/AnnouncementsController.cs`
- `row/api/DTOs/AnnouncementDtos.cs`
- `row/api/Services/AnnouncementService.cs`
- `row/api/Services/RowDb.cs`

**The create path, step by step.**

1. The admin app posts JSON to `POST /api/clubs/{clubId}/announcements`.
2. The pipeline runs (see "API request pipeline"). The scope guard confirms the caller manages club `{clubId}`.
3. Model binding fills `CreateAnnouncementDto` (`AnnouncementDtos.cs`, near line 47). Its attributes are checked: `Title` is required with at most 50 characters, `Description` at most 1,000. Its `Validate` method calls `PublishWindow.Check` on the publish and expiry times. A failure answers 400 before the action runs.
4. `AnnouncementsController.Create(int clubId, [FromBody] CreateAnnouncementDto dto)` (near lines 45 to 54) runs:
   1. `_guard.ClubYearlessAsync(User, clubId)`: the caller must hold rights in the current Rotary year. A non-null result is returned as is (403).
   2. `_service.CreateAsync(clubId, dto, GetUserId())`.
   3. `_purger.PurgeByClub(clubId)`: clears the club website's cached pages.
   4. `return Ok(new { id })`.
5. `AnnouncementService.CreateAsync(clubId, dto, createdBy, districtId = null)` (near lines 123 to 190) runs:
   1. `CommsLimits.Require(...)`: length and count limits for communications.
   2. `RowDb.Connect(connectionString)` and `OpenAsync`: a pooled connection, session time zone UTC.
   3. If the announcement is to be emailed, `ICreditManagementService.HasSufficientCreditsAsync` checks email credits. Too few throws `InvalidOperationException`, which the pipeline turns into 400 with the message.
   4. `INSERT INTO announcements (...) VALUES (...); SELECT LAST_INSERT_ID();` with named parameters through Dapper `ExecuteScalarAsync<int>`.
   5. For each reminder time, stored procedure `sp_announcement_reminder_add`.
   6. Returns the new id. Credits are deducted later, when the email is actually sent.
6. After the response, `AuditMiddleware` writes one `audit_log` row (action create, entity announcement).
7. Later, the push and scheduled email services pick the row up (see "Push pipeline" and "Email pipeline and email_log").

**Rules the pattern follows.**

- SQL is always parameterised. Table names that vary (year tables) come from a resolver, never from user input.
- One connection per service call, opened with `RowDb.Connect` and disposed with `await using`.
- Reads return DTOs shaped for the screen. File names are stored bare and turned into full addresses in SQL on read.
- Deletes are soft: `sp_announcement_delete` sets the deleted flag.
- Business rule failures throw `InvalidOperationException` (400), missing records `KeyNotFoundException` (404).

```mermaid
sequenceDiagram
  participant A as Admin app
  participant C as AnnouncementsController
  participant G as AdminYearGuard
  participant S as AnnouncementService
  participant D as MySQL
  participant P as Club site cache purger
  A->>C: POST /api/clubs/12/announcements
  C->>G: ClubYearlessAsync(User, 12)
  G-->>C: null (allowed)
  C->>S: CreateAsync(12, dto, userId)
  S->>D: Credit check when email is requested
  S->>D: INSERT announcements, LAST_INSERT_ID
  S->>D: sp_announcement_reminder_add per reminder
  S-->>C: id
  C->>P: PurgeByClub(12)
  C-->>A: 200 with id
```

## Validation and error envelope

**Purpose.** Bad input is refused with a clear message, and every error has the same shape so the apps can show it.

**Where input is checked.**

| Layer | How | File |
|---|---|---|
| DTO attributes | `[Required]`, `[MaxLength]`, `[Range]`, and `IValidatableObject.Validate` for cross-field rules | `row/api/DTOs/*.cs` |
| Model state | `[ApiController]` answers 400 automatically. Outside Development, messages that reveal internals are replaced by "The value is not valid." | `row/api/Program.cs`, `row/api/Services/SafeErrors.cs` |
| Service rules | Throw `InvalidOperationException` with a user message | each service |
| Database | A MySQL error caused by input (too long, bad date, duplicate) becomes a plain 400 message | `row/api/Services/DbInputErrors.cs` |
| Uploads | Global filter (see "File upload and serving") | `row/api/Services/UploadContentFilter.cs` |
| Client | Forms check the same limits first, for speed only | admin pages, `row/admin/src/lib/uploadValidate.ts` |

**Envelope.** Every error body is JSON with a `message`. Some carry more:

| Status | Body | Source |
|---|---|---|
| 400 | `{ message }` or the standard validation problem object with `errors` | validation, `InvalidOperationException`, database input |
| 401 | empty, or `X-Force-Relogin: 1` header for the app | authentication |
| 403 | `{ message }` plus `code` for locks: `PASSWORD_CHANGE_REQUIRED`, `trial_expired`, `subscription_required`, `club_subscription_required`, `executives_only`, `app_subscription_required` | guards |
| 404 | `{ message }`; a switched-off feature adds `feature` | `KeyNotFoundException`, feature gate, `[OwnedBy]` |
| 409 | `{ message }` | club admin limit, planning read-only year |
| 413 | `{ message: "The request is too large." }` | body over 55 MB |
| 429 | empty | rate limiter |
| 500 | `{ message: "Something went wrong. Please try again.", type: "ServerError" }`; details only in Development | everything else, logged |

**Success bodies** are not wrapped: a create returns `{ id }`, a list returns `{ items, totalCount }` or a bare array, depending on the controller.

**Client side.** `row/admin/src/lib/apiError.ts` (`ensureErrorMessage`) makes sure every rejected axios call carries a readable `message`, so pages can show `error.message` without checking shapes.

## Pagination

**Purpose.** Lists that can grow are returned a page at a time.

**Contract.** Query values `page` (from 1) and `pageSize`, often with `search` and a sort. The answer is `{ items, totalCount }`. Example: `AnnouncementsController.GetAll` defaults to page 1 and page size 10 (`row/api/Controllers/AnnouncementsController.cs`). SQL uses `LIMIT @PageSize OFFSET @Offset` and a second `COUNT(*)` query.

**Client.** Server-paged pages keep `page` in state and re-fetch. Small lists are fetched whole and sorted in the browser by `DataTable` (see "Shared table and form components").

**Limits.** There is no shared pagination helper and no global cap. The good form is `Math.Clamp(pageSize, 1, 100)` as in `row/api/Controllers/I18nController.cs`; many controllers accept any `pageSize`, and some lists are not paged at all (findings PERF-008, PERF-009).

## File upload and serving

**Purpose.** Accept photos and documents safely and serve them back fast.

**Files.**

| File | Role |
|---|---|
| `row/api/Services/UploadContentFilter.cs` | Global filter: refuses script and executable extensions; `FileSignature.Matches` checks that the first bytes fit the extension for images, PDF and Office files |
| `row/api/Services/PhotoUploadOptimizeFilter.cs` | Global filter: re-saves large photos at up to 2560 px, JPEG quality 88 |
| `row/api/Services/PrivateFiles.cs` | Private uploads and signed links |
| `row/api/Program.cs` | 55 MB limits, static file serving, private folder block |
| `row/admin/src/lib/uploadValidate.ts` | Browser side: 50 MB hard cap, compress images toward 5 MB |

**Upload lifecycle.**

1. The browser checks size and type, compresses images, and posts `multipart/form-data` (120 second timeout in the admin client).
2. Kestrel and IIS accept up to 55 MB.
3. `UploadContentFilter.Check(IFormFile)` runs for every file of every form post. A blocked type or a content mismatch answers 400 with a message.
4. `PhotoUploadOptimizeFilter` shrinks photos.
5. The action applies its own allow list and size cap (for announcement images: jpg, jpeg, png, gif, webp, 5 MB).
6. The service writes the file under the web root, for example `wwwroot/Documents/announcement/Group{clubId}/`, with a cleaned name plus a GUID and timestamp, and stores only the file name in the table.
7. On read, SQL builds the full address from the configured media base.

**Serving.** `UseStaticFiles` serves `/uploads`, `/Documents`, `/tempdocument`. Reads are allowed from any origin. `.svg` files get a sandbox CSP header. There is no `Cache-Control` header on media (finding PERF-020).

**Private files.** `PrivateFiles.SaveAsync(file, folder)` writes under `App_Data/private-uploads` and returns a stored value starting `/private/`. `PrivateFiles.IsPrivate(path)` recognises these and four legacy `/Documents` folders. Clients receive a link to `/api/private-files` signed with an HMAC key derived from the JWT secret, valid for 2 hours (`PrivateFiles.Lifetime`). A pipeline step answers 404 for any direct static request to a private folder.

**Errors and limits.** The upload check is a deny list, so a type it does not know passes to the action's own check (finding SEC-S-003). Files are buffered in memory during upload (finding PERF-024). Files live on one server's disk (finding PERF-012).

## Export to Excel, CSV and PDF

**Purpose.** Let admins download lists and reports.

**Files.**

| File | Role |
|---|---|
| `row/api/Services/ReportExcelWriter.cs` | `ReportExcelWriter.Write(Stream output, IReadOnlyList<Column> columns, rows, ...)`: one shared Excel writer over ClosedXML |
| `row/api/Services/ClubAccountsExport.cs` | `Render(Table t, string format)` returns bytes, content type and extension for xlsx, csv or pdf |
| `row/api/Services/CustomReportService.cs` | Report builder output and `FileName` cleaning |
| `row/api/Services/OfficeToPdfConverter.cs` | Office to PDF through LibreOffice, one conversion at a time |
| `row/api/Controllers/CustomReportsController.cs` | Example action: `return File(bytes, type, name)` |

**Contract.** An export is a normal GET (or POST with filters) on the module's controller that answers with a file: `File(bytes, contentType, fileName)`. The format is chosen by a query value or by the route. Excel uses ClosedXML (`XLWorkbook`). CSV is written as UTF-8 with a byte order mark so Excel opens it correctly. PDF is produced either by a dedicated builder class for the report or by converting an Office file.

**Lifecycle.** The same guards as any read apply. The service runs the query, builds the whole file in memory and returns the bytes. The admin client downloads it as a blob and shows progress.

**Safety.** Cells that start with `=`, `+`, `-` or `@` are neutralised before writing CSV or Excel so a spreadsheet cannot run them as formulas (noted as correct in `qa/security-static.md`).

**Limits.** All 77 export endpoints run inside the request with no row cap and no queue; PDF conversion is serialised by a semaphore (finding PERF-025). The PDF builder used by each report differs per module; the per-module pages name it.

## Email pipeline and email_log

**Purpose.** Send every email through one place and keep a record of each send.

**Files.**

| File | Role |
|---|---|
| `row/api/Services/EmailService.cs` | `IEmailService` with one method per kind of email; private `SendEmailAsync`; `SendViaBrevoAsync`; helper class `BrevoEmailLog` |
| `row/api/Services/EmailScheduledSendBackgroundService.cs` | Sends emails for announcements, events and newsletters whose time has come |
| `row/api/Services/ClubMassEmailService.cs` | Mass email to a club's or district's members |
| `row/api/Controllers/CommsController.cs` | `POST api/webhooks/brevo` delivery webhook |
| `row/api/Services/Localization/MessageCulture.cs` | Picks the recipient's language |
| `row/api/Services/LogMask.cs` | Masks addresses in log lines |

**Send lifecycle.**

1. A feature calls a typed method on `IEmailService` (for example a credentials email) with the recipient and values.
2. The method sets the language with `MessageCulture.Use(...)`, builds subject and body from localized strings, and wraps the body in the shared header and footer.
3. `SendEmailAsync` calls `BrevoEmailLog.InsertPendingAsync`: a row in `email_log` with status pending, the type (from `BrevoEmailLog.ClassifyType(subject)`), the club and district. Passwords and reset links are wrapped with `EmailSecret` so they are redacted in the stored body.
4. `SendViaBrevoAsync` posts to Brevo (`Brevo:ApiUrl`, header `api-key`), 30 second timeout, 180 with an attachment.
5. Success: `MarkSentAsync` stores Brevo's message id. Failure: `MarkFailedAsync` stores the error.
6. Later, Brevo's webhook reports delivered, opened, bounced and so on; `ProcessBrevoEventAsync` updates the row and ignores duplicates.

**Data.** Writes `email_log`. Bulk sends also read and deduct email credits (`club_credits` family) and honour unsubscribes and privacy consent.

**Errors.** A missing `Brevo:ApiKey` throws. Other failures are logged and swallowed unless the caller passed `throwOnFailure`, so a failed email never breaks the action that triggered it. There is no automatic retry. Mass email runs as fire and forget work in the web process (finding PERF-010), and the scheduled sender does not claim rows before sending (finding PERF-003).

```mermaid
sequenceDiagram
  participant F as Feature code
  participant E as EmailService
  participant L as email_log
  participant B as Brevo
  participant W as Brevo webhook
  F->>E: Send typed email
  E->>E: Language, template, header and footer
  E->>L: Insert pending row
  E->>B: POST send
  B-->>E: Message id or error
  E->>L: Mark sent or failed
  B->>W: Delivery event (bearer secret)
  W->>L: Update status
```

## Push pipeline

**Purpose.** Send phone notifications for announcements, events, documents, newsletters, projects and reminders.

**Files.**

| File | Role |
|---|---|
| `row/api/Services/Push/FirebasePushService.cs` | Talks to Firebase; `IsAvailable`; `SendMulticastAsync` in batches of 500 tokens |
| `row/api/Services/Push/PushDispatcher.cs` | `ResolveClubDistrictTokensAsync` (who gets it) and `SendLogCleanupAsync` (send, log, clear dead tokens) |
| `row/api/Services/Push/AnnouncementPushBackgroundService.cs` | The loop for announcements; the other push services in the same folder follow the same shape |

**Lifecycle (announcement).**

1. Every 60 seconds the service selects up to 5 announcements whose publish time has passed and that are not yet pushed. With subscriptions enforced, owners whose subscription no longer works are left out.
2. It claims each row with `UPDATE ... SET PushNotificationSent = 1 WHERE ... IFNULL(PushNotificationSent, 0) = 0`. Zero rows changed means another pass already took it.
3. `ResolveClubDistrictTokensAsync` reads `member_master_profile.LastDeviceToken` for active members of the club or district whose hierarchy is active and who accepted the privacy policy.
4. The title and body are built in the tenant's language.
5. `SendLogCleanupAsync` sends, writes rows to the push log table (here `announcement_push_log`) and sets invalid tokens to NULL.
6. The data payload carries `type`, `clubId` and `announcementId` so the app opens the right screen.

**Errors.** No Firebase service account file: `IsAvailable` is false and due items wait. Each loop pass is wrapped in try and catch and logged. A push log cleanup service trims old log rows daily.

## Audit logging

**Purpose.** Keep a record of who changed what.

**Files.** `row/api/Services/AuditMiddleware.cs`, `row/api/Services/AuditLogService.cs`.

**Automatic rows.** After a POST, PUT or DELETE that answered 2xx, the middleware inserts one row into `audit_log`: member id, member name, role name, action, entity type, entity id, entity name, details, IP address, user agent, time. The entity type comes from the address through a fixed map of address segments. The action is refined from the address (reorder, upload, approve, reject, assign, remove, convert, import). Skipped prefixes: `/api/auth`, `/api/mobile-auth`, `/api/public/`, `/api/district-directory`, `/swagger`, `/api/countries`, `/api/chat/`, `/api/events/`.

**Explicit rows.** `AuditLogService.LogAsync(memberId, action, entityType, entityId, entityName, details, HttpContext)` for actions that need more detail, for example menu switch changes and translation corrections.

**Other trails.** Sign-ins have their own login audit (read through `api/Auth/login-logs`). Cross-district access and privacy requests keep their own tables.

**Errors.** An audit failure is swallowed so it never blocks the user's action. PATCH requests are not recorded by the middleware. Rows are not editable through the API.

## Feature flags and menu switches

**Purpose.** Turn modules on and off without a code change.

| Switch | Files | Contract |
|---|---|---|
| Platform feature | `row/api/Services/FeatureGate.cs`, `row/api/Controllers/FeaturesController.cs`, `row/admin/src/components/FeatureGate.tsx` | A fixed list of `Feature(Key, Label, Kind, Api[], Admin[])`. Kind `Skipped` can never be turned on; `Flagged` is on when `platform_features.enabled = 1`. `FeatureGate.Match(path, method)` finds the feature for an address; `OnAsync` caches the enabled keys for 30 seconds; `Invalidate()` clears it; `IsOnAsync(key, cs)` for code. API answer when off: 404 `{ message: "This feature is not available.", feature }`. `GET api/features` lists them, `PUT api/features/{key}` (SuperAdmin) changes one |
| Module per tenant | `row/api/Controllers/ModulesController.cs`, tables `module_master`, `district_modules`, `club_modules` | Assign and unassign per district or club. The admin menu hides entries whose `moduleKey` is not assigned (`row/admin/src/hooks/useComingSoonModules.ts` hides Coming Soon modules) |
| Menu switch | `row/api/Controllers/MenuSwitchesController.cs`, `row/admin/src/lib/menuSwitches.ts` | Table `menu_switches(menu, path, visible)`. `GET api/menu-switches` returns only the rows that differ from the default. `PUT` is SuperAdmin only, the path must start with `/{menu}-admin-dashboard`, and each change is audited. In the admin: `isMenuEntryOn`, `applyMenuSwitches`, `useMenuSwitches`; a browser event `row:menu-switches-changed` refreshes open menus |
| Config flag | `row/api/Services/Brand.cs`, `row/api/Privacy/MemberDataGuard.cs` | `Brand:Features:<flag>` values from settings; `MemberDataGuard.Apply` removes guarded fields from JSON while a flag is off |

**Request lifecycle in the admin.** On load the app fetches `getFeatures()` and the menu switches. `FeatureGate.tsx` computes the blocked address patterns (`offPatterns`, `isBlocked`), hides links, and sends a person who opens a blocked page to a safe home (`blockedHome`). Menu switches only remove entries from the side menu; the page still opens by address.

## Subscription gate

**Purpose.** Lock what a club or district has not paid for, without deleting anything.

**Files.** `row/api/Services/SubscriptionGateMiddleware.cs`, `row/api/Services/SubscriptionAccess.cs`, `row/api/Services/TrialLock.cs`, `row/api/Controllers/SubscriptionsController.cs`, `row/admin/src/components/subscriptions/SubscriptionLock.tsx`.

**Contract.**

- Runs only when `Subscriptions:Enforce` is true. SuperAdmin always passes.
- Always open: `/api/subscriptions`, `/api/auth`, `/api/payments`, and the app's version, login check, login announcement and device token routes.
- `ClubAccessLevel`: `None`, `Reporting` (district subscribed), `Full` (club subscribed).
- `SubscriptionAccess.OwnerWorksAsync` and the SQL fragment `OwnerWorksSql(clubColumn, districtColumn)`: a subscription works when `state = 'live'` and `term_end` is not older than today minus `GraceDays`.
- `OpenUnderReporting(path, write)` decides which club routes a Reporting-level club may use. `RequiredLevel(moduleKey)` maps modules to a level. `ReportingExecutiveTitles` lists the club officers who may use the reporting screens.
- Refusal: 403 `{ message, code }`.

**Trial lock.** `TrialLock.IsLockedAsync(cs, memberId)` is true when the member's district has `tenant_subscriptions.trial_ends` in the past. `IsLockedCachedAsync` caches the answer for 2 minutes; `Forget()` clears it when a trial is changed. `RefuseIfLockedAsync` is used at sign-in.

**Lifecycle.** Request arrives, the gate works out the club or district from the address or query, looks up the level (cached per process), and either passes or answers 403. The admin client's response interceptor sends the person to the subscription page; the app shows its lock screen.

**Data.** Reads `tenant_subscriptions`, `ri_club_officers`, `board_of_directors`. Purchases write `subscription_orders` and then `tenant_subscriptions` when paid.

## Localization service

**Purpose.** Show the product in eight languages (en, fr, de, it, ja, ko, pt, es) from English source text.

**Files.**

| File | Role |
|---|---|
| `row/api/Services/Localization/LocalizationService.cs` | `TranslateAsync(target, texts, signedIn)`, `Mask` and `Unmask`, `SearchAsync`, `SaveCorrectionAsync`, `DeleteAsync`, `MemoryVersionAsync`, `MonthCharsAsync` |
| `row/api/Services/Localization/ServerStrings.cs` | Server texts (emails, push) in table `server_strings`; `LoadAsync` at start, `RegisterAsync`, `StoreAsync` |
| `row/api/Services/Localization/DbStringLocalizer.cs` | `IStringLocalizer` over `ServerStrings` |
| `row/api/Services/Localization/MessageCulture.cs` | `Use(language)`, `ForMemberAsync`, `ForEmailAsync` |
| `row/api/Controllers/I18nController.cs` | `POST api/i18n/translate`, `GET api/i18n/memory/version`, memory search and correction, per-locale bundles |
| `row/admin/src/i18n/IntlProvider.tsx`, `row/admin/src/i18n/LiveTranslate.tsx`, `row/admin/src/i18n/postTranslate.ts`, `row/admin/src/i18n/config.ts` | Web side: language choice, page translation, batching |

**Lifecycle of one translate call.**

1. The web or app client posts a batch of English texts and the target language. Limits: 2,000 texts for signed-in callers, 300 for visitors; 120 calls a minute per IP.
2. A target outside the eight languages returns English at once.
3. Per text: skip if it is only an email, link, number or protected term; look in the in-memory copy of `translation_memory` (a SuperAdmin correction, `is_override = 1`, always wins).
4. Texts still missing are masked (placeholders, emails, links, tags and protected terms become tokens like `XQ0X`) and sent to the provider in one request with an 8 second timeout.
5. Results are unmasked. A lost token means the English is kept. New translations are saved to `translation_memory`; `translation_usage` counts characters for the month.
6. Past the monthly limit (450,000 characters by default) or the visitor daily limit (200,000), new text stays English; memory still answers.

**Errors.** A provider failure pauses provider calls for 30 seconds and returns English. Nothing is thrown to the caller.

**Corrections.** Settings > Translations lets a SuperAdmin search the memory and save a correction; this bumps `translation_memory_version`, which clients poll through `GET api/i18n/memory/version` to drop their saved copies.

## Admin API client

**Purpose.** One place in the admin app that knows how to call the API.

**File.** `row/admin/src/services/api.ts` (about 9,500 lines: the client plus one function per endpoint). Helpers: `row/admin/src/lib/apiError.ts`, `row/admin/src/lib/basePath.ts`, `row/admin/src/lib/uploadValidate.ts`.

**Contract.**

- Base address: `NEXT_PUBLIC_API_URL`, compiled into the bundle at build time.
- Two axios instances: `api` (signed-in, exported as `apiClient`) and `publicApi` (no token, exported as `publicApiClient`). Default timeout 30 seconds.
- Token storage: `localStorage` key `auth_token` (not a cookie; see finding SEC-S-014).

**Request interceptors.**

1. Add `X-Time-Zone` with the browser's zone.
2. Add `Authorization: Bearer <token>` when a token exists.
3. For `FormData` bodies raise the timeout to 120 seconds.
4. For blob downloads report progress.

**Response interceptor.**

| Case | Action |
|---|---|
| Any error | `ensureErrorMessage` so `error.message` is readable |
| No response (network) | A toast, at most one every 6 seconds |
| 401 on a non sign-in call | Remove the token and go to `/login`; report links keep a `returnUrl` |
| 403 with code `subscription_required` or `executives_only` | Go to the club or district subscription page with `?locked=<code>` when outside it |
| 403 with code `PASSWORD_CHANGE_REQUIRED` | Remove the token and go to login |
| Anything else | Reject; the page shows the message |

**Uploads.** `processImageBeforeUpload` and `processDocumentBeforeUpload` validate and compress before posting.

**Caching.** None in the client. Every page mount re-fetches (finding PERF-014).

## AuthContext and scope selection

**Purpose.** Hold the signed-in person, their roles, and which club or district they are working in.

**File.** `row/admin/src/contexts/AuthContext.tsx`. Related: `row/admin/src/components/dashboard/DashboardSwitcher.tsx`, `row/admin/src/components/dashboard/ScopePicker.tsx`, `row/admin/src/components/dashboard/ClubScope.tsx`, `row/admin/src/components/dashboard/DistrictScope.tsx`, `row/admin/src/app/settings/global-search/page.tsx`.

**Contract (`AuthContextType`).** `user`, `token`, `isAuthenticated`, `isSuperAdmin`, `isAdmin`, `isAG`, `loading`, `lastLoginTime`, `sessionRemaining`, `selectedClubId`, `selectedDistrictId`, `selectedZoneId`, `selectScope`, `login`, `logout`, `resetSessionTimer`.

Hooks: `useAuth`, `useSelectedClub`, `useHasClubAdminAnywhere`, `useClubAdminClubs`, `useSelectedDistrict`, `useHasDistrictAdminAnywhere`, `useDistrictAdminDistricts`, `useAgDistricts`.

**Browser storage keys.** `auth_token`, `session_expiry`, `session_duration_ms`, `last_login_time`, `must_change_password`, `auth_scope_data`, `auth_selectedClubId`, `auth_selectedDistrictId`, `auth_selectedZoneId`, and the two borrowed scope keys `da_active_club` and `sa_active_district`.

**Lifecycle.**

1. `login` stores the token and scope data, decodes the token (`decodeJwt`) for name and roles, and starts the session timer (480 minutes by default, reset by activity).
2. On every page mount `refreshScopeFromMyContext` calls `GET /api/auth/my-context` and replaces the stored scope rows, so a role added or removed since sign-in shows without signing in again.
3. `selectScope` sets the working club, district or zone and saves it.
4. `logout` clears the keys and returns to the sign-in page.

**How a Super Admin opens a club or district dashboard.** A Super Admin has no club or district role rows. The opener (Global Search, or the dashboard switcher for a District Admin with all-clubs access) writes a small object `{ id, name, districtId }` to `da_active_club` or `sa_active_district` and then does a full page load of `/club-admin-dashboard` or `/district-admin-dashboard`. `AuthContext` reads that key, sets the selected club or district from it, and `withAllClubsAdminRow` adds a synthetic Admin row for the open club so the dashboard's checks pass. For these two kinds of user the context refresh never overwrites the selection. The API still decides: the scope guard lets a Super Admin, or a District Admin with `AllClubsAccess`, manage that club, so the browser key grants nothing by itself.

```mermaid
sequenceDiagram
  participant S as Super Admin
  participant G as Global Search page
  participant L as localStorage
  participant A as AuthContext
  participant D as Club dashboard
  participant API as ROW API
  S->>G: Pick a club
  G->>L: Write da_active_club (id, name, districtId)
  G->>D: Full page load of /club-admin-dashboard
  D->>A: Mount
  A->>L: Read token and da_active_club
  A->>A: selectedClubId = id, add synthetic Admin row
  A->>API: GET /api/auth/my-context
  D->>API: GET /api/clubs/{id}/...
  API-->>D: Allowed by the scope guard (SuperAdmin)
```

## ProtectedRoute and page guards

**Purpose.** Keep signed-out people off admin pages and send each role to pages it can use. These are convenience checks in the browser; the API enforces the real rules.

| Component | File | Contract |
|---|---|---|
| `ProtectedRoute` | `row/admin/src/components/ProtectedRoute.tsx` | Props `children`, `requireSuperAdmin`. While auth is loading shows a placeholder. Not signed in: go to `/login`. `requireSuperAdmin` and not Super Admin: go to `/admin` |
| `DashboardGuard` | `row/admin/src/components/dashboard/DashboardGuard.tsx` | Prop `kind`: `ag`, `club-admin` or `district-admin`. Allows the page when the scope rows contain a matching role for the selected club or district, or all-clubs access |
| `FeatureGate` | `row/admin/src/components/FeatureGate.tsx` | Blocks pages of switched-off features (see "Feature flags and menu switches") |
| `ConsentGate` | `row/admin/src/components/privacy/ConsentGate.tsx` | Asks for privacy policy acceptance before use |
| `SubscriptionLock` | `row/admin/src/components/subscriptions/SubscriptionLock.tsx` | Lock screen for a subscription refusal |

Provider order, outermost first (`row/admin/src/components/ClientProviders.tsx`): theme, link provider, icon context, `BrandProvider`, `IntlProvider`, `LiveTranslate`, `AuthProvider`, then the page with the login announcement pop-up and `ConsentGate`.

## Shared table and form components

**Purpose.** Give every admin page the same tables, inputs and dialogs.

| Component | File | Notes |
|---|---|---|
| `DataTable<T>`, `DataColumn<T>`, `sortRows`, `MatrixTable` | `row/admin/src/components/ui/data-table.tsx` | Column definitions with a header, a cell renderer and an optional sort value. Sorting happens in the browser on the rows given. `MatrixTable` is for grids with row and column headers |
| Table primitives | `row/admin/src/components/ui/table.tsx` | Styled table, header, row and cell elements |
| Inputs | `row/admin/src/components/ui/input.tsx`, `textarea.tsx`, `select.tsx`, `native-select.tsx`, `checkbox.tsx`, `switch.tsx` (same folder) | House-styled controls |
| Dialog, tabs, button, toast | `row/admin/src/components/ui/dialog.tsx`, `tabs.tsx`, `button.tsx`, `toast.tsx` (same folder) | Shared look and behaviour |
| `DateField` | `row/admin/src/components/DateField.tsx` | Date input used by forms |
| `DeleteDialog` | `row/admin/src/components/DeleteDialog.tsx` | Confirm before a delete |
| `confirmDialog` | `row/admin/src/lib/confirm.ts` | Promise-based confirm, rendered by a host in the root layout |
| `ImageCropDialog` | `row/admin/src/components/ImageCropDialog.tsx` | Crop before upload |
| `ErrorAlert` | `row/admin/src/components/ErrorAlert.tsx` | Shows an API error message |
| `DashboardShell`, `Sidebar` | `row/admin/src/components/dashboard/DashboardShell.tsx`, `row/admin/src/components/dashboard/Sidebar.tsx` | Fixed layout: side menu from `NavItem[]`, header, content area |
| `DashboardSkeleton`, `KpiCard` | `row/admin/src/components/dashboard/DashboardSkeleton.tsx`, `row/admin/src/components/dashboard/KpiCard.tsx` | Loading placeholder and figure card |
| Domain forms and tables | `row/admin/src/components/MemberForm.tsx`, `row/admin/src/components/MemberTable.tsx`, `row/admin/src/components/ClubTable.tsx`, `row/admin/src/components/DistrictTable.tsx` | Reused by several pages |

**Form pattern.** There is no form library wrapper. A page keeps field values in React state, validates on submit, calls a function from `api.ts`, shows a toast on success and the error message on failure. Whether a form library is used on some pages is not confirmed from code.

**Menus.** Each dashboard has a nav file (`row/admin/src/app/club-admin-dashboard/nav.ts`, `row/admin/src/app/district-admin-dashboard/nav.ts`, `row/admin/src/app/ag-dashboard/nav.ts`) exporting `NavItem[]` with `section`, `to`, `label`, optional `moduleKey` and `defaultOff`.

## Background service base pattern

**Purpose.** Run timed work inside the API process.

**Files.** Registrations in `row/api/Program.cs`. Examples: `row/api/Services/Push/AnnouncementPushBackgroundService.cs`, `row/api/Services/RotaryYearRolloverBackgroundService.cs`, `row/api/Services/BackgroundWork.cs`.

**Shape of every hosted service.**

```mermaid
flowchart TD
  A["ExecuteAsync(stoppingToken)"] --> B{"Stop requested?"}
  B -- "no" --> C["try: open RowDb connection"]
  C --> D["Select a small batch of due rows"]
  D --> E["Claim each row with a guarded UPDATE"]
  E --> F["Do the work: send, compute, write"]
  F --> G["catch: log the error"]
  G --> H["Task.Delay(interval, stoppingToken)"]
  H --> B
  B -- "yes" --> Z["Return"]
```

**Contract.**

- A class deriving from `BackgroundService`, registered with `AddHostedService` behind `BackgroundJobs:Enabled` (default true) or its own setting.
- Constructor takes `IConfiguration` and a logger; a scope is created when scoped services are needed.
- One pass is wrapped in try and catch so an error never ends the loop.
- Interval by `Task.Delay`: 60 seconds for push, 6 hours for year rollover, daily for reports. Daily jobs compute the next run in the brand or district time zone.
- Idempotency is the job's own duty: push services claim rows; the year rollover only adds what is missing.

**Fire and forget.** `BackgroundWork.Run(what, work)` starts work after a request returns and logs a failure. It is not durable: a restart loses it.

**Limits.** All services share the web process, its connection pool and its restarts. A second API instance would run every job twice (finding PERF-003).

## Worker program pattern

**Purpose.** Run heavier or riskier timed work outside the web process.

**Files.** `row/workers/GreetingsWorker/Program.cs`, `row/workers/RotaryOrgSyncWorker/Program.cs`, and the other four workers under `row/workers`. Task Scheduler files sit beside each program, for example `row/workers/GreetingsWorker/TaskScheduler-Greetings-Morning.xml`.

**Shape.**

1. A console program with command line modes. Greetings: `--send`, `--dry-run`, `--diagnose`, with filters such as `--club-name` and `--date`. Rotary.org sync: one mode per kind of sync, plus `--dry-run` and `--ping`.
2. Configuration from `appsettings.json`, then an optional git-ignored secrets file, then environment variables.
3. `Brand.Init` and a small dependency container. Shared code is linked from the API project rather than copied (`Brand.cs`, `RowDb.cs`, `ZoneTime.cs`, `ServerStrings.cs`, `LogMask.cs` and others), so the worker and the API read the database the same way.
4. One job class does the work and returns a summary. Exit code 0 for success, 1 for failure.
5. Windows Task Scheduler starts the program on a timer under the SYSTEM account.

**Idempotency.** Greetings writes `greeting_send_log` with a unique key per member, occasion, channel, source and day, so a second run on the same day sends nothing twice. The Rotary.org worker refuses any database whose name does not start with "row".

**Errors.** Logged to the console; the greetings worker also emails a run summary to the configured recipients. Retry rules inside each worker and which tasks are installed on the server are not confirmed from code.

## Database conventions

**Purpose.** Keep 200 plus tables readable and safe to change.

| Topic | Convention | Example |
|---|---|---|
| Table names | Lower case with underscores; master data ends in `_master` | `club_master`, `member_roles` |
| Primary key | `pk_<entity>_id`, auto increment; newer tables use `pk_id` | `pk_club_id` |
| Foreign key columns | `fk_<entity>_id` | `fk_district_id` |
| Other columns | Mixed: older tables use PascalCase (`IsActive`, `StartDate`), newer tables use snake case (`term_end`) | both exist |
| Audit columns | `created_by`, `created_date`, `modified_by`, `modified_date` | most tables |
| Soft delete | `isdeleted` with `deleted_by`, `deleted_date`; queries filter `isdeleted = 0` | `member_roles` |
| Kill switch | `IsActive` on zone, district and club; inactive hides everything below | `HierarchyScopeSql` |
| Tenant columns | `fk_club_id` and `fk_district_id`; a district-level row has no club id | `announcements` |
| Rotary year | `fk_year_id` to `rotary_year_master`; one row has `IsCurrent = 1` | `club_attendance` |
| Year tables | Projects are split per year: `rotary_projects_<year>` and a photos table, resolved by `IYearTableResolver` | `row/api/Services/YearTableResolver.cs` |
| Time | UTC in `DATETIME`; every connection sets `time_zone = '+00:00'` | `row/api/Services/RowDb.cs` |
| Text | `utf8mb4`, collation `utf8mb4_unicode_ci` | all new tables |
| Stored procedures | Prefix `sp_`, used mainly by ported modules; new code prefers inline parameterised SQL | `sp_announcement_delete` |
| Money | `DECIMAL` with a currency code column | `payment_checkout_sessions` |

**How schema changes ship.**

1. Base schema: `row/database/schema.sql`. Master seed data: `row/database/seed-master.sql`. Drift helper: `row/database/schema-drift.sql`.
2. Start-up initializer: `row/api/Services/DatabaseInitializer.cs` and its partial files create missing tables and columns with `CREATE TABLE IF NOT EXISTS` and guarded `ALTER TABLE`. It runs at every start unless `Database:SkipInit` is true (the live server sets it to true; finding PERF-026).
3. Dated scripts: `row/database/maintenance/YYYY-MM-DD-<name>.sql`, written to be safe to run twice, most with a matching `-down.sql` to undo. Example: `row/database/maintenance/2026-12-03-payment-accounts-stripe.sql`.
4. Some services create their own tables on first use (`row/api/Privacy/PrivacyService.cs`, `row/api/Services/Localization/ServerStrings.cs`, `row/api/Controllers/MenuSwitchesController.cs`).
5. There is no table that records which scripts have been applied. The person deploying decides which dated scripts to run, after a backup.

**Year rollover.** `RotaryYearRolloverBackgroundService` checks every 6 hours that the calendar's Rotary year (1 July to 30 June) exists in `rotary_year_master` and is flagged current.

**Risks.** `schema.sql` is behind the live schema, so index facts must be checked on the server (finding PERF-016). No migration ledger means a missed script is found only when a feature fails.
