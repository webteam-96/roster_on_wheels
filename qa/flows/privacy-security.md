# Privacy and security flows

Covers personal data requests (export and erasure), consent, the audit log, sign-in logs, cross-district access grants, year-wise admin rights, the Club Admin limit and Super Admin role management.

Main files: `row/api/Privacy/PrivacyController.cs`, `PrivacyService.cs`, `MemberDataGuard.cs`, `PersonalDataRegistry.cs`, `row/api/Controllers/AdminController.cs` (audit log), `AuthController.cs` (login logs), `DistrictAccessGrantsController.cs`, `YearRuleSettingsController.cs`, `ClubAdminLimitController.cs`, `SuperAdminController.cs`, `MobileLoginCheckController.cs`, `row/api/Services/AuditMiddleware.cs`, `ScopeWriteGuardMiddleware`, `AdminYearService.cs`, `CrossDistrictAccess.cs`.

Controls that apply across the product.

- Every write passes `ScopeWriteGuardMiddleware`: only managers of the club or district in the URL may write.
- Roles are read from `member_roles` on each call.
- `AuditMiddleware` records writes in `audit_log`.
- Private files such as payment proofs are served through signed links (`/api/private-files`).
- Sign-in is rate limited with lockout by account and by IP. See [auth-account.md](auth-account.md).

## privacy

- **Purpose:** Handle a member's personal data: export it, erase it with two-admin approval, and see former members.
- **Who uses it:** Club Admin (page "Privacy"), District Admin (page "Privacy Requests"). Members raise their own erase request in the app. Feature `privacy.enabled`, with `privacy.erase`, `privacy.create`, `privacy.requests`, `privacy.former`, `privacy.consent`.
- **Entry points:** Settings > Privacy; routes `/club-admin-dashboard/privacy`, `/district-admin-dashboard/privacy`.
- **Happy path (export):**
  1. Admin searches the member and presses download (`POST /api/privacy/members/{memberId}/export`).
  2. The API builds a ZIP of the member's data.
  3. A signed link valid for 7 days is produced (`GET /api/privacy/exports/{guid}`).
- **Happy path (erasure):**
  1. A member asks in the app (`POST /api/privacy/me/erase-request`), or an admin starts it (`POST /api/privacy/members/{memberId}/erase`).
  2. The admin can preview what will be erased (`GET /api/privacy/members/{memberId}/erase-preview`).
  3. A second admin approves or rejects (`POST /api/privacy/requests/{requestId}/approve` or `/reject`).
  4. On approval the personal data is removed and a tombstone is kept so sync does not bring the person back.
- **Data created or changed:** `privacy_requests`, `member_channel_consents`, the member's personal tables on erasure, a tombstone record.
- **Other modules affected:** `members`, Rotary.org sync (the sweep worker skips erased members), every broadcast (members without consent are skipped), `audit-log`.
- **Notifications sent:** export link and request outcome by email to the person concerned (the exact emails were not confirmed in code).

```mermaid
sequenceDiagram
  participant M as Member
  participant A1 as First admin
  participant A2 as Second admin
  participant API as ROW API
  participant D as MySQL
  M->>API: Erase request from the app
  API->>D: privacy_requests row, pending
  A1->>API: Open request, read erase preview
  A1->>API: Start erasure
  A2->>API: Approve
  API->>D: Remove personal data, keep tombstone
  API->>D: Write audit_log
  Note over API,D: Retention job later clears data past its keep period
```

## audit-log

- **Purpose:** The record of who changed what, across the platform.
- **Who uses it:** Super Admin.
- **Entry points:** menu System, route `/settings/audit-log`.
- **Happy path:** 1. Filter by date, user, area or action and press Apply. 2. Read the rows. 3. Export to CSV.
- **Data created or changed:** none. Reads `audit_log` (`GET /api/admin/audit-log`).
- **Other modules affected:** every write in the product is recorded here, except chat.
- **Notifications sent:** none.

## login-logs

- **Purpose:** The record of sign-in attempts.
- **Who uses it:** Super Admin.
- **Entry points:** `/admin/login-logs`.
- **Happy path:** filter by date, result or user, press Apply, read the list (`GET /api/auth/login-logs`).
- **Data created or changed:** none. Reads `login_audit_logs`.
- **Other modules affected:** `login`, `member-insights`.
- **Notifications sent:** none.

## cross-district-access

- **Purpose:** Give a person time-limited access to another district, read only or with write.
- **Who uses it:** Super Admin for any district. A Zonal Coordinator or RI Director only for districts in a zone they hold.
- **Entry points:** Settings > Cross-District Access, route `/settings/cross-district-access`.
- **Happy path:** 1. "New grant". 2. Pick the person, the district, the end date and whether write is allowed. 3. "Grant access" (`POST /api/district-access-grants`). 4. Revoke at any time (`POST /api/district-access-grants/{id}/revoke`).
- **Data created or changed:** `district_access_grants`, `audit_log`.
- **Other modules affected:** every district-scoped read and write. Each use of a grant is logged by the access checks.
- **Notifications sent:** none confirmed.

## year-wise-admin-rights

- **Purpose:** Switch the "year rule" on or off: whether an admin may change only the Rotary years they hold office in.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Year-wise Admin Rights, route `/settings/year-wise-admin-rights`.
- **Happy path:** 1. Set "Year rule for the whole platform" (`PUT /api/settings/year-rule/global`). 2. Override for one district or one club (`PUT /api/settings/year-rule/district/{districtId}`, `/club/{clubId}`), or remove the override. 3. Edit the messages shown to a blocked admin (`PUT /api/settings/year-rule/messages`).
- **Data created or changed:** `system_settings` (year rule values), `audit_log`.
- **Other modules affected:** every year-scoped write (board, projects, reports, rollover). With the rule off, an existing admin may change any year. It never makes someone an admin.
- **Notifications sent:** none.

## club-admin-limit

- **Purpose:** The maximum number of Club Admins a club may have.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Club Admin Limit, route `/settings/club-admin-limit`.
- **Happy path:** enter the limit and save (`PUT /api/admin/club-admin-limit`).
- **Data created or changed:** `system_settings`.
- **Other modules affected:** `membership` and `members` (assigning a Club Admin beyond the limit is refused).
- **Notifications sent:** none.

## super-admin-role-config

- **Purpose:** Add or remove a Super Admin, confirmed with a one-time code.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Super Admin Role Config, route `/settings/super-admin-role-config`.
- **Happy path:** 1. "Add SuperAdmin" and pick the member. 2. A code is sent by email (`POST /api/admin/super-admins/send-otp`). 3. Enter the code (`POST /api/admin/super-admins/verify-otp`). 4. Removal follows the same two steps.
- **Data created or changed:** `member_roles`, `superadmin_audit`.
- **Other modules affected:** `login` (landing), two-step verification can be required for Super Admins.
- **Notifications sent:** code email, then a welcome email to the new Super Admin or a revoked email to the removed one.

## mobile-login-check

- **Purpose:** A support tool to see why a person can or cannot sign in to the app.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Mobile Login Check, route `/settings/mobile-login-check`.
- **Happy path:** enter the person's email or number, press Check, read the result (`GET /api/admin/mobile-login-check`).
- **Data created or changed:** none.
- **Other modules affected:** `login`, the app sign-in.
- **Notifications sent:** none.
