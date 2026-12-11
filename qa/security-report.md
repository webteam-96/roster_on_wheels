# ROW security report

Two parts: what was proven against the running test site (live), then the code review (static). Fixing order is in docs/plans/2026-12-10-qa-audit-and-fixes.md.

## Live testing summary

10892 security checks run on https://test.rosteronwheels.com: 9384 passed, 50 failed, 1458 blocked.

| Severity | Failed checks |
|---|---|
| Critical | 12 |
| High | 13 |
| Medium | 5 |
| Low | 20 |

## Live findings

| Case | Severity | What | Where | Role | Actual | Fix direction |
|---|---|---|---|---|---|---|
| AUTHZ-1187-club_admin | Critical | Deletes a membership dues collection. Admin or Super Admin only; refused with a message if it cannot be deleted. | `DELETE /api/membership-dues/{id}` | club_admin | HTTP 200, 33 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1188-club_admin | Critical | Switches a membership dues collection between active and inactive. Admin or Super Admin only. | `PATCH /api/membership-dues/{id}/toggle-active` | club_admin | HTTP 200, 33 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1191-club_admin | Critical | Changes one member's fee in a membership dues collection, including category and annual or semi-annual amounts. Admin or | `PUT /api/membership-dues/{id}/members/{memberFeeId}` | club_admin | HTTP 200, 131 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1201-club_admin | Critical | Starts emailing a dues reminder to one member in the background. Admin or Super Admin only; refused if email is switched | `POST /api/membership-dues/{id}/members/{memberFeeId}/reminder-email` | club_admin | HTTP 200, 44 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1202-club_admin | Critical | Starts emailing dues reminders to all members who still owe, in the background, with an optional remark. Admin or Super  | `POST /api/membership-dues/{id}/bulk-reminder-email` | club_admin | HTTP 200, 65 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1203-club_admin | Critical | ── Settlements ─────────────────────────────────────────────── | `POST /api/membership-dues/{id}/settlement-refresh` | club_admin | HTTP 200, 37 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1257-club_admin | Critical | ── Receipts & Reminders ─────────────────────────────────────── | `POST /api/mobile/club-admin/membership-dues/payments/{paymentId}/receipt` | club_admin | HTTP 200, 43 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1258-club_admin | Critical | Mobile: sends a dues payment reminder email to one member in the background. Admin or Super Admin only; refused if email | `POST /api/mobile/club-admin/membership-dues/{id}/members/{memberFeeId}/reminder-email` | club_admin | HTTP 200, 44 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1259-club_admin | Critical | Bulk reminders skip fully-paid members inside BulkSendReminderEmailAsync — only unpaid members get notified. | `POST /api/mobile/club-admin/membership-dues/{id}/bulk-reminder-email` | club_admin | HTTP 200, 65 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| SEC-IDOR-001 | Critical | Member list | `GET /api/Members` | member | HTTP 200, totalCount 2095 (every member on the platform, all districts); 500 rows returned with 482 emails and 435 mobile numbers | row/api/Controllers/MembersController.cs:98; SQL in MemberService.cs:233 has no club/district filter. Fix: scope to the caller's clubs/district unless Super Admin; apply contact privacy; cap pageSize. |
| SEC-IDOR-002 | Critical | Member list | `GET /api/Members` | club_admin | HTTP 200, all 2095 members of all districts in one 690 KB answer: 2064 emails, 1860 mobile numbers. No pageSize cap. | Any Admin role skips contact privacy for every tenant (MembersController.cs:71-72). Also a scale risk: one call scans the whole member table. |
| SEC-IDOR-004 | Critical | Change or delete another club's dues | `PATCH /api/membership-dues/{id}/toggle-active` | club_admin | HTTP 200 "Club dues toggled." and IsActive changed in the database (/        1 /        2059 / -> /        0 /        2216 /); second call put it back | MembershipDuesController only checks "is some admin" (IsSuperAdminOrAdmin), and MembershipDuesService.DeleteAsync / ToggleActiveAsync / member-fee update / reminder emails take the id with no club check (MembershipDuesService.cs:642-662). Any club admin on the platform can switch off or delete any c |
| AUTHZ-1187-district_admin | High | Deletes a membership dues collection. Admin or Super Admin only; refused with a message if it cannot be deleted. | `DELETE /api/membership-dues/{id}` | district_admin | HTTP 200, 33 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1188-district_admin | High | Switches a membership dues collection between active and inactive. Admin or Super Admin only. | `PATCH /api/membership-dues/{id}/toggle-active` | district_admin | HTTP 200, 33 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1191-district_admin | High | Changes one member's fee in a membership dues collection, including category and annual or semi-annual amounts. Admin or | `PUT /api/membership-dues/{id}/members/{memberFeeId}` | district_admin | HTTP 200, 131 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1201-district_admin | High | Starts emailing a dues reminder to one member in the background. Admin or Super Admin only; refused if email is switched | `POST /api/membership-dues/{id}/members/{memberFeeId}/reminder-email` | district_admin | HTTP 200, 44 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1202-district_admin | High | Starts emailing dues reminders to all members who still owe, in the background, with an optional remark. Admin or Super  | `POST /api/membership-dues/{id}/bulk-reminder-email` | district_admin | HTTP 200, 65 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1203-district_admin | High | ── Settlements ─────────────────────────────────────────────── | `POST /api/membership-dues/{id}/settlement-refresh` | district_admin | HTTP 200, 37 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1257-district_admin | High | ── Receipts & Reminders ─────────────────────────────────────── | `POST /api/mobile/club-admin/membership-dues/payments/{paymentId}/receipt` | district_admin | HTTP 200, 43 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1258-district_admin | High | Mobile: sends a dues payment reminder email to one member in the background. Admin or Super Admin only; refused if email | `POST /api/mobile/club-admin/membership-dues/{id}/members/{memberFeeId}/reminder-email` | district_admin | HTTP 200, 44 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| AUTHZ-1259-district_admin | High | Bulk reminders skip fully-paid members inside BulkSendReminderEmailAsync — only unpaid members get notified. | `POST /api/mobile/club-admin/membership-dues/{id}/bulk-reminder-email` | district_admin | HTTP 200, 65 bytes | no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist. |
| SEC-API-002 | High | Club list | `GET /api/Clubs` | member | HTTP 200 with all 31,758 clubs in one 15.5 MB answer. No cap | ClubService.cs:409-410. A handful of these calls in parallel is enough to slow the single server for everyone. 50 of 67 paged actions have no cap (qa/scale-review.md PERF-009). |
| SEC-AUTHN-002 | High | App token lifetime | `POST /api/mobile/auth/login` | member | HS256 token valid 90 days, claims: aud, email, exp, iss, loginType, memberId, memberType, name, roles. No iat, so MobileJwtRefreshMiddleware cannot force re-login and re-issues with the old roles | MobileJwtRefreshMiddleware.cs:118; MobileAuthService.cs:398-424. Fix: add iat + a per-member token version checked on refresh. |
| SEC-FILE-001 | High | District document upload | `POST /api/districts/{districtId}/documents/upload` | district_admin | Upload 200. File served signed out with Content-Type application/xhtml+xml, no Content-Disposition, CSP only "frame-ancestors self; object-src self; base-uri none" (scripts allowed). The script runs on test.rosteronwheels.com, the same origin as the admin, where the sign-in token is in localStorage | DistrictModulesController.cs:476 has no allow list (the club upload has one); UploadContentFilter.cs does not block .xht/.xml/.svgz. A district admin can plant a page that steals any visitor's session. Fix: allow list + Content-Disposition: attachment + sandbox CSP for everything under /Documents. |
| SEC-XSS-001 | High | Upcoming event on the public club site | `POST /api/clubs/{clubId}/upcoming-events` | club_admin | public read 200; event returned; onerror attribute intact: True; script tag present: True | club-website/src/pages/EventDetail.jsx:36,192 injects the description as HTML; ClubWebsitePublicDataController.cs:1466 returns it uncleaned. A club admin can run script for every visitor of the club site. |
| API-SELF-001 | Medium | Own settings saved with missing fields | `PUT /api/mobile/member-settings/privacy` | member | HTTP 200: all four visibility flags and all four notification flags were set to off | An app version that sends only the changed flag would silently switch the others off. The test did this to tester@ and web@ by accident; their values were restored from the backup. Make the DTO fields nullable and update only what is sent (MobileMemberSettingsController.cs:66-120). |
| SEC-AUTHN-003 | Medium | Sign out | `POST /api/Auth/logout` | club_admin | session before 204, logout 200, session after 204, club read after 200: the token still works for the rest of its 8 hours | AuthController.cs:104-110: logout does nothing on the server; no token version. Same applies after a password or role change. |
| SEC-FILE-002 | Medium | District document upload | `POST /api/districts/{districtId}/documents/upload` | anon | All three paths (/Documents/..., /documents/..., /api/Documents/...) answer 200 to a signed-out caller. Protection is only the 8 random characters in the file name | Compare with payment proofs, which moved to signed /api/private-files URLs on 4 Dec. |
| SEC-HDR-003 | Medium | Content-Security-Policy | `https://test.rosteronwheels.com` | anon | script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'. With the sign-in token in localStorage, any injected inline script can read it | Known open item (CSP nonces). It is what turns SEC-FILE-001 and SEC-XSS-001 into session theft. |
| SEC-MASS-001 | Medium | Edit own member record | `PUT /api/Members/{id}` | club_admin | HTTP 204; both values saved and shown on the next GET (restored afterwards) | MembersController.cs:266-282 and 363-369: the lock is skipped for a web self edit. Rotary ID is the Rotary.org match key; donor level is shown as a verified fact. Plain members cannot reach this (no web sign-in, app path is locked), so it needs an admin-type login. |
| API-SELF-002 | Low | Delete-my-account request | `POST /api/privacy/me/erase-request` | member | HTTP 200: an erase request 'awaiting_approval' is filed at once. Erasure itself still needs a second admin's approval | Filed by the sweep for members 2058, 2059, 2218, 2219; all four were rejected again through POST /api/privacy/requests/{id}/reject. A stolen token is enough to file it. |
| AUTHZ-1643-super_admin | Low | Probe Rotary.org connectivity. Authenticates, fetches /clubs, returns count + timings. Does NOT write to our DB. | `GET /api/admin/rotary-org-sync/ping` | super_admin | HTTP 500 | Rotary.org ping answers 500 on test (external login not reachable from the test server or not configured). Shows as a server error instead of a clear message. |
| AUTHZ-1663-ag | Low | The club's access level (None / Reporting / Full) and both subscriptions' states. | `GET /api/subscriptions/club/{clubId:int}` | ag | HTTP 200, 253 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1663-club_admin | Low | The club's access level (None / Reporting / Full) and both subscriptions' states. | `GET /api/subscriptions/club/{clubId:int}` | club_admin | HTTP 200, 253 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1663-district_admin | Low | The club's access level (None / Reporting / Full) and both subscriptions' states. | `GET /api/subscriptions/club/{clubId:int}` | district_admin | HTTP 200, 253 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1663-member | Low | The club's access level (None / Reporting / Full) and both subscriptions' states. | `GET /api/subscriptions/club/{clubId:int}` | member | HTTP 200, 253 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1664-ag | Low | The District subscription's state. | `GET /api/subscriptions/district/{districtId:int}` | ag | HTTP 200, 162 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1664-club_admin | Low | The District subscription's state. | `GET /api/subscriptions/district/{districtId:int}` | club_admin | HTTP 200, 162 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1664-district_admin | Low | The District subscription's state. | `GET /api/subscriptions/district/{districtId:int}` | district_admin | HTTP 200, 162 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1664-member | Low | The District subscription's state. | `GET /api/subscriptions/district/{districtId:int}` | member | HTTP 200, 162 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1697-ag | Low | Planning state of a district (any signed-in user). No subscription means live. | `GET /api/tenants/{districtId:int}/state` | ag | HTTP 200, 36 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1697-club_admin | Low | Planning state of a district (any signed-in user). No subscription means live. | `GET /api/tenants/{districtId:int}/state` | club_admin | HTTP 200, 36 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1697-district_admin | Low | Planning state of a district (any signed-in user). No subscription means live. | `GET /api/tenants/{districtId:int}/state` | district_admin | HTTP 200, 36 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| AUTHZ-1697-member | Low | Planning state of a district (any signed-in user). No subscription means live. | `GET /api/tenants/{districtId:int}/state` | member | HTTP 200, 36 bytes | any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering. |
| SA-DIST-003 | Low | Create district | `/districts/new` | super_admin | "District Number is required", "Zone is required" and "Country is required" stay under the filled fields, even behind the success dialog | Suspected: row/admin/src/app/districts/new/page.tsx clears errors only on submit |
| SA-DIST-004 | Low | Create district | `/districts/new` | super_admin | Saved as typed; no format check in the form or in CreateDistrictDto (only Required + MaxLength 50) | row/api/DTOs/DistrictDtos.cs:50 |
| SEC-API-001 | Low | Translate text | `POST /api/i18n/translate` | anon | HTTP 200 for a signed-out caller with free text (the text came back untranslated this time). Limited to 120 a minute per IP | I18nController.cs:53. Risk: paid translation quota used by outsiders once a provider is on. |
| SEC-HDR-005 | Low | Server version headers | `https://test.rosteronwheels.com` | anon | Server: Microsoft-IIS/10.0, X-Powered-By: ASP.NET, X-Powered-By-Plesk: PleskWin | Remove in IIS (customHeaders remove + removeServerHeader). |
| SEC-HDR-006 | Low | Permissions-Policy | `https://test.rosteronwheels.com` | anon | not sent | Add Permissions-Policy (camera, microphone, geolocation limited to self). |
| SEC-INFO-001 | Low | Duplicate email / mobile check | `PUT /api/Members/{id}` | member | 409: 'This email is already used by QA_TEST_ Member Two in QA_TEST_ Club B.' Nothing saved | Lets any member turn an email or phone number into a name and club, platform-wide. MembersController.cs:299-343. |

## Live checks that passed

| Area | Checks passed |
|---|---|
| AUTHZ authz | 9315 |
| SA happy path | 1 |
| SA validation | 1 |
| SEC-API | 3 |
| SEC-AUTHN | 2 |
| SEC-CORS | 1 |
| SEC-FILE | 6 |
| SEC-HDR | 3 |
| SEC-IDOR | 2 |
| SEC-PUB | 1 |
| SEC-SQLI | 40 |
| SEC-TLS | 1 |
| SEC-WH | 8 |

## Blocked

1458 checks could not be run. Reasons:

- 992 x not sent
- 131 x HTTP 415, 0 bytes
- 36 x HTTP 400, 30 bytes
- 32 x HTTP 400, 260 bytes
- 24 x HTTP 400, 266 bytes
- 16 x HTTP 400, 262 bytes
- 16 x HTTP 400, 264 bytes
- 16 x HTTP 400, 48 bytes
- 13 x HTTP 400, 252 bytes
- 13 x HTTP 400, 36 bytes
- 12 x HTTP 400, 254 bytes
- 12 x HTTP 400, 46 bytes
- 12 x HTTP 400, 274 bytes
- 8 x HTTP 400, 256 bytes
- 8 x HTTP 400, 49 bytes

---

# Static code review


Date: 2026-12-10. Read-only review of the code in this repo. No request was sent to any live host and no database was touched. Every finding names the file and line and gives the request that confirms it live.

## Summary

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 3 |
| Medium | 4 |
| Low | 9 |
| Info | 4 |

Tenant isolation on the club and district routes is enforced centrally and held up in every action read. The open problems are one unscoped legacy list endpoint, token lifetime and revocation, and user content that can run script.

| Id | Severity | CVSS | Title |
|---|---|---|---|
| SEC-S-001 | High | 7.1 | Member list endpoint is global: any signed-in user can page through every member of every district |
| SEC-S-002 | High | 7.4 | Mobile tokens never expire in practice and cannot be revoked: the force re-login check is dead code and roles are copied forever |
| SEC-S-003 | High | 7.3 | Uploads use an extension deny list: XML, XHTML and SVGZ files can be stored and are served from the API origin (stored XSS) |
| SEC-S-004 | Medium | 5.9 | Web sessions cannot be ended: logout is a no-op and password or role changes do not invalidate tokens |
| SEC-S-005 | Medium | 5.4 | Stored XSS on club and district public websites through event and project descriptions |
| SEC-S-006 | Medium | 5.4 | Members can change their own locked identity fields through the web self-edit |
| SEC-S-007 | Medium | 5.3 | Admin sanitiser library has a known high severity bypass (dompurify below 3.5.0) |
| SEC-S-008 | Low | 4.3 | Member edit duplicate check names the holder of any mobile number or email |
| SEC-S-009 | Low | 3.7 | Admin keeps the bearer token in localStorage and its CSP allows inline script |
| SEC-S-010 | Low | 4.3 | Multipart bodies up to 55 MB are buffered in memory, including on anonymous upload routes |
| SEC-S-011 | Low | 3.1 | Exception messages of InvalidOperationException are returned to clients in Production |
| SEC-S-012 | Low | 3.7 | Translation endpoint is open to anonymous callers and spends the paid translation quota |
| SEC-S-013 | Low | 3.1 | Password reset links stay valid for 8 hours |
| SEC-S-014 | Low | 3.1 | Chat hub accepts the JWT in the query string |
| SEC-S-015 | Low | 3.4 | TLS certificate validation for Plesk API calls is off in the committed default |
| SEC-S-016 | Low | 3.0 | Moderate advisories in one worker and in admin transitive packages |
| SEC-S-017 | Info | 2.0 | CORS accepts http:// origins of own hosts and static files echo any Origin |
| SEC-S-018 | Info | 2.0 | Role checks use substring matching on the comma joined roles claim |
| SEC-S-019 | Info | 2.0 | Header gaps: HSTS without includeSubDomains, API CSP has no default-src, stdout logging on |
| SEC-S-020 | Info | 2.0 | JWT settings: placeholder issuer and audience shared by web and mobile, no key length check |

## Findings

### SEC-S-001 (High, CVSS about 7.1): Member list endpoint is global: any signed-in user can page through every member of every district

- OWASP: API1:2023 BOLA / API3:2023 BOPLA / A01:2021
- Endpoints: `GET /api/Members`
- Code: `row/api/Controllers/MembersController.cs` line 98
- Evidence: GetAll (lines 97-110) has no role or scope check and calls MemberService.GetAllAsync (row/api/Services/MemberService.cs:233-300), whose SQL filters only on isdeleted, search, bloodGroup and gender: no club or district constraint. pageSize is not capped. search matches EmailId and PrimaryMobileNumber with LIKE even when those fields are later hidden, so it works as a lookup oracle. ApplyContactPrivacyAsync (lines 78-95) returns early for any caller whose token has the Admin role (BypassesContactPrivacy, lines 71-72), so a club admin of one club gets the email and mobile of members of every other tenant. ScopeWriteGuardMiddleware does not cover this path (its regex is only /api/clubs|districts|district-modules/{id}). GET /api/Members/{id} is scoped correctly (CanReadMemberAsync, line 114); the list is not. If a platform-wide directory is intended, the Admin privacy bypass and the missing page cap are still wrong.
- Live test: 1) Token of the plain member test login (district 5656). GET /api/Members?page=1&pageSize=500 . Vulnerable if 200 and totalCount is the platform-wide member count and items include members whose clubs are outside 5656 (name, photo, bloodGroup, gender, rotaryId, businessName, city). 2) Token of the Club Admin of ROW Test Club. GET /api/Members?page=1&pageSize=50&search=<surname of a member in district id 2> . Vulnerable if emailId and primaryMobileNumber are filled for members of other districts. 3) As plain member GET /api/Members?search=<fragment of a known mobile number>: totalCount > 0 proves the phone / email oracle. Read-only test.
- Fix: Restrict GetAll to SuperAdmin, or add the caller's readable clubs to the SQL (join club_members on clubs where ReadAllowedAsync is true). Cap pageSize (for example 100). Do not search on EmailId / PrimaryMobileNumber unless the caller may see them. Make the privacy bypass per target: only for members of a club the caller manages (ScopeWriteGuardMiddleware.AllowedAsync), never for the Admin role in general.

### SEC-S-002 (High, CVSS about 7.4): Mobile tokens never expire in practice and cannot be revoked: the force re-login check is dead code and roles are copied forever

- OWASP: API2:2023 Broken Authentication / A07:2021
- Endpoints: `every endpoint, with a token from POST /api/mobile/auth/login`
- Code: `row/api/Services/MobileJwtRefreshMiddleware.cs` line 119
- Evidence: ShouldForceReloginAsync compares member_master_profile.mobile_force_relogin_at with the token's iat claim and returns false when iat is missing (lines 118-119). The mobile token is built with new JwtSecurityToken(issuer, audience, claims, expires, signingCredentials) and the claim list has no iat (row/api/Services/MobileAuthService.cs:398-424); the refresh path strips iat as well (line 82). So the check fails open for every mobile token, and MembersController.cs:349-356 (mobile number changed, force re-login) does nothing. The same middleware issues a fresh 90 day token on any request once the token is a day old (lines 23-24, 85-93) and copies the old claims, roles included, without reading the database. Many guards read the role from the claim (IsSuperAdmin appears in 354 actions). Result: a stolen or former-admin mobile token keeps its roles for as long as it is used once every 90 days; password change, role removal and logout do not end it. Mobile and web tokens share one issuer, audience and key, so a mobile token is accepted by all admin endpoints.
- Live test: 1) POST /api/mobile/auth/login with a test member; base64-decode the JWT payload: vulnerable if there is no iat claim. 2) As Club Admin change that test member's PrimaryMobileNumber (PUT /api/Members/{id}), which sets mobile_force_relogin_at; replay the old mobile token on GET /api/Auth/session: vulnerable if 204 instead of 401 with X-Force-Relogin: 1. Restore the number. 3) Call any endpoint with a mobile token older than 1 day and confirm the X-Refreshed-Token response header carries the same roles claim and a new 90 day expiry. 4) Optional: give a test member the club admin role, log in on mobile, remove the role, then decode a refreshed token: the Admin role is still in it.
- Fix: Add an iat claim when minting and when refreshing (keep the first sign-in time in its own claim), and treat a missing iat as force re-login. On refresh, rebuild roles from member_roles instead of copying claims, and refuse the refresh when the account is inactive. Set mobile_force_relogin_at (or a token version column that web tokens check too) on password change, password reset, role removal, deactivation and logout. Give mobile tokens their own audience.

### SEC-S-003 (High, CVSS about 7.3): Uploads use an extension deny list: XML, XHTML and SVGZ files can be stored and are served from the API origin (stored XSS)

- OWASP: A03:2021 Injection (XSS) / A04:2021 / API8:2023 Security Misconfiguration
- Endpoints: `POST /api/districts/{districtId}/documents/upload`; `POST /api/clubs/{clubId}/projects/upload`; `POST /api/clubs/{clubId}/website-data/banners/upload`; `POST /api/Clubs/{id}/upload-club-logo`; `POST /api/area-of-focus/upload`; `POST /api/themes/upload`
- Code: `row/api/Controllers/DistrictModulesController.cs` line 476
- Evidence: UploadDistrictDocumentFile (lines 475-486) checks only that the file is not empty and is under 20 MB, then DocumentService.UploadFileAsync (row/api/Services/DocumentService.cs:178-199) writes it under wwwroot/Documents/documentsafe/Group{districtId}/ and keeps the client's extension. The club twin (DocumentsController.cs:83) has an allow list; the district one does not. The only other control is the global UploadContentFilter (row/api/Services/UploadContentFilter.cs), a deny list of .html .htm .xhtml .js .aspx and similar. It does not list .xml, .xht, .xsl, .svgz or .mht, and FileSignature.Matches returns true for unknown extensions. UseStaticFiles (Program.cs:1070) serves these as text/xml, application/xhtml+xml or image/svg+xml; the sandbox CSP is added only when the name ends in .svg (line 1085) and the API-wide CSP (line 642) has no script-src. An XHTML or XML document with a script therefore runs in the API origin. Where the admin app and the API share a host (test go-live: one IIS site with the API under /api), that origin holds auth_token in localStorage (row/admin/src/contexts/AuthContext.tsx:426), so a district or club admin can take over any user, Super Admin included, who opens the file link. The image upload services ProjectService.cs:1004, ClubBannerService.cs:149 and ThemeService.cs:100 also name the file Guid + client extension, and a scan of their controller actions found no extension check; only the district documents path was read end to end.
- Live test: Token of District Admin 5656. POST /api/districts/{id of 5656}/documents/upload, multipart field file = poc.xht with body <html xmlns="http://www.w3.org/1999/xhtml"><body><script>document.title='row-xss-'+document.domain</script></body></html> . Expect 200 {path}. Then GET https://test.rosteronwheels.com/Documents/documentsafe/Group{id}/{path} (and the same under /api/ if the first is 404). Vulnerable if 200 with Content-Type application/xhtml+xml (text/xml for a .xml copy), no Content-Disposition: attachment and no sandbox CSP; in a browser the tab title changes. Repeat with poc.svgz holding plain SVG with a script, and once against POST /api/clubs/{clubId}/projects/upload as club admin. Remove the files afterwards. Harmless payload only.
- Fix: Replace the deny list with one allow list per upload kind (images: jpg jpeg png gif webp; documents: pdf doc docx xls xlsx ppt pptx) enforced in one shared helper, and reject unknown extensions in FileSignature.Matches. Add the allow list to UploadDistrictDocumentFile and the image upload services. For everything under /uploads, /Documents and /tempdocument send Content-Security-Policy: sandbox; default-src 'none' and, for types other than images and PDF, Content-Disposition: attachment. Best: serve user files from a separate host that holds no cookies or tokens.

### SEC-S-004 (Medium, CVSS about 5.9): Web sessions cannot be ended: logout is a no-op and password or role changes do not invalidate tokens

- OWASP: API2:2023 Broken Authentication / A07:2021
- Endpoints: `POST /api/Auth/logout`; `POST /api/Auth/change-password`; `POST /api/Auth/reset-password`
- Code: `row/api/Controllers/AuthController.cs` line 105
- Evidence: Logout (lines 104-110) returns 200 and does nothing (comment: JWT is stateless). Tokens are HS256, 480 minutes (AuthService.cs:498-524, JwtSettings:ExpiryMinutes), carry memberId and roles, and JwtBearer validation (Program.cs:204-217) checks only signature, issuer, audience and lifetime. No token version, jti or per-request account check exists for web tokens, so a token copied before logout, a password change, a password reset or a role removal stays valid, with its old roles claim, for up to 8 hours.
- Live test: Log in as the Club Admin test login, copy the token, POST /api/Auth/logout, then GET /api/Auth/session with the copied token: vulnerable if 204. Then POST /api/Auth/change-password (set and restore the test password) and repeat the GET with the pre-change token: vulnerable if 204.
- Fix: Add a token version (or sessions_valid_from) column, put it in the token and compare it in OnTokenValidated (cache per member for a minute); bump it on logout, password change, reset, deactivation and role change. Consider a shorter access token with a refresh token for the admin.

### SEC-S-005 (Medium, CVSS about 5.4): Stored XSS on club and district public websites through event and project descriptions

- OWASP: A03:2021 Injection (XSS)
- Endpoints: `POST /api/clubs/{clubId}/upcoming-events`; `PUT /api/clubs/{clubId}/upcoming-events/{id}`; `GET /api/public/club/{clubId}/upcoming-events`; `GET /api/public/club/{clubId}/projects/{projectId}`; `GET /api/public/district/{districtId}/clubs/{clubId}/projects/{projectId}`
- Code: `row/club-website/src/pages/EventDetail.jsx` line 36
- Evidence: buildDescription returns the description unchanged when it contains '<' (line 36, comment: trusted rich HTML from admin) and the page injects it with dangerouslySetInnerHTML (line 192; also gold/EventDetailGold.jsx:110, ProjectDetail.jsx:290, gold/ProjectDetailGold.jsx:110 and 263). The API cleans About, menu pages and dignitary bios with PublicHtml.Clean (ClubWebsitePublicDataController.cs:218, 1265, 1385, 1449) but not the upcoming-events feed (line 1466) or project detail (line 734), and no write path for events or projects calls PublicHtml.Clean (all call sites were listed by grep). A club admin, or anyone who can add a project or event, can run script for every visitor of the club site, and through the district project route on the district's site.
- Live test: Token of the Club Admin of ROW Test Club. POST /api/clubs/{clubId}/upcoming-events with a normal body and description = <p>qa</p><img src=x onerror="document.title='row-xss'"> . Then anonymous GET /api/public/club/{clubId}/upcoming-events . Vulnerable if the description comes back with the onerror attribute intact. Open the event on the club site: the tab title changes. Delete the event afterwards.
- Fix: Clean on write and on read: pass Description through PublicHtml.Clean in the upcoming event, project and district event services and in the public controllers that return them. In club-website, run every dangerouslySetInnerHTML value through DOMPurify as a second layer.

### SEC-S-006 (Medium, CVSS about 5.4): Members can change their own locked identity fields through the web self-edit

- OWASP: API3:2023 Broken Object Property Level Authorization (mass assignment)
- Endpoints: `PUT /api/Members/{id}`
- Code: `row/api/Controllers/MembersController.cs` line 266
- Evidence: The locked-field reset (lines 266-282) runs only when isAdminPartial && !isSA && !isSelf, and the self lock (lines 363-369) only when the token has loginType=mobile. A member signed in on the web and editing their own id therefore passes every UpdateMemberDto field to MemberService.UpdateAsync: RotaryId, EmailId, PrimaryMobileNumber, IsYouth, DonorRecognition, Designation, ClassificationProfession and JoinedDate (MemberService.cs:898-952). The mobile app and club admins are both refused these fields. RotaryId is the Rotary.org match key; DonorRecognition and Designation are shown as verified facts.
- Live test: Token of the plain member test login (web login, not mobile). GET /api/Members/{ownId}, then PUT /api/Members/{ownId} with the same body but donorRecognition = 'QA-TEST' and rotaryId = a free test number. Vulnerable if 204 and a following GET shows the new values. Restore the original values.
- Fix: Apply MobileSelfEditLockedFields plus IsYouth, JoinedDate, DonorRecognition, Designation and RotaryId to every self edit unless the caller is SuperAdmin; route email and mobile changes through a verified change flow.

### SEC-S-007 (Medium, CVSS about 5.3): Admin sanitiser library has a known high severity bypass (dompurify below 3.5.0)

- OWASP: A06:2021 Vulnerable and Outdated Components
- Endpoints: `admin app pages that render stored HTML`
- Code: `row/admin/package.json`
- Evidence: npm audit --omit=dev: 1 high (dompurify <3.5.0, direct dependency, SAFE_FOR_TEMPLATES bypass with a nested form) and 4 moderate (cheerio, cheerio-select, css-select, css-what). All admin dangerouslySetInnerHTML call sites go through a sanitiser (grep), so DOMPurify is the control that keeps stored HTML from running in the admin origin. Whether the admin uses the affected option was not checked.
- Live test: No request. Confirm the deployed admin bundle: search the built JS for the DOMPurify version string; below 3.5.0 confirms.
- Fix: npm install dompurify@^3.5.1 in row/admin; update cheerio or move it to devDependencies if only scripts use it.

### SEC-S-008 (Low, CVSS about 4.3): Member edit duplicate check names the holder of any mobile number or email

- OWASP: API3:2023 / A01:2021
- Endpoints: `PUT /api/Members/{id}`
- Code: `row/api/Controllers/MembersController.cs` line 309
- Evidence: When the submitted PrimaryMobileNumber or EmailId belongs to another active member, the 409 body says 'This mobile number is already used by {MemberName} in {ClubName}' (lines 299-316 and 326-343). The lookup is platform wide and the endpoint accepts a self edit, so any member can resolve a phone number or email to a name and club in any district.
- Live test: Plain member token. PUT /api/Members/{ownId} with own body but primaryMobileNumber set to a number known to belong to a member of another district. Vulnerable if 409 names that member and club. Nothing is saved on 409.
- Fix: Return a generic 'already in use' message unless the caller manages the other member's club.

### SEC-S-009 (Low, CVSS about 3.7): Admin keeps the bearer token in localStorage and its CSP allows inline script

- OWASP: A05:2021 Security Misconfiguration
- Endpoints: `admin app, all pages`
- Code: `row/admin/next.config.mjs` line 44
- Evidence: CSP is default-src 'self'; script-src 'self' 'unsafe-inline' (line 44) and the token is stored with localStorage.setItem('auth_token') (row/admin/src/contexts/AuthContext.tsx:426). Any HTML injection in the admin origin, or a script-capable file served from the same host (SEC-S-003), can read the token. HANDOFF lists CSP nonces as an owner item; it is still open in code.
- Live test: GET the admin login page and read the Content-Security-Policy header: 'unsafe-inline' in script-src confirms. In the browser console after login, localStorage.getItem('auth_token') returns the JWT.
- Fix: Move to a nonce based CSP, or keep the token in an httpOnly, Secure, SameSite=Strict cookie with CSRF protection. At least fix SEC-S-003 so no user file can run in this origin.

### SEC-S-010 (Low, CVSS about 4.3): Multipart bodies up to 55 MB are buffered in memory, including on anonymous upload routes

- OWASP: API4:2023 Unrestricted Resource Consumption
- Endpoints: `POST /api/public/club-dues/{id}/offline-payment`; `POST /api/public/membership-dues/{id}/offline-payment`; `all upload endpoints`
- Code: `row/api/Program.cs` line 149
- Evidence: FormOptions sets ValueLengthLimit = int.MaxValue and MemoryBufferThreshold = int.MaxValue (lines 148-150) with a 55 MB body limit (line 137). Every multipart request is held in RAM, and model binding plus UploadContentFilter read the form before the action checks the payer token. A few dozen parallel 55 MB posts can exhaust the app pool memory. The earlier load test already showed the server near its limit.
- Live test: Do not flood. One anonymous POST /api/public/club-dues/1/offline-payment with a 50 MB multipart file: confirm the server reads the whole body before answering 400 / 401 (time to response tracks upload time). Report only; no parallel run on the live site.
- Fix: Remove the two overrides (defaults: 64 KB memory threshold with files spooled to disk, 4 MB per form value), keep MultipartBodyLengthLimit, and add [RequestSizeLimit] of a few MB plus a rate limit on the anonymous upload routes.

### SEC-S-011 (Low, CVSS about 3.1): Exception messages of InvalidOperationException are returned to clients in Production

- OWASP: API8:2023 Security Misconfiguration / A05:2021
- Endpoints: `all endpoints`
- Code: `row/api/Program.cs` line 916
- Evidence: The global handler maps InvalidOperationException, KeyNotFoundException and UnauthorizedAccessException to 400 / 404 / 403 and writes ex.Message (lines 916-921) in every environment. The code uses these types for user messages, but the runtime, Dapper and MySqlConnector also throw InvalidOperationException (for example 'Sequence contains no elements', connection state and column mapping errors), which exposes internals. Many controllers also return ex.Message from their own catch blocks.
- Live test: Send requests that make framework code throw (nonexistent ids on endpoints whose service uses Single / First) and look for 400 bodies whose message is a .NET runtime sentence rather than product text.
- Fix: Introduce one application exception type for user-facing messages and map only that; answer other InvalidOperationExceptions with the generic 500 text and log them.

### SEC-S-012 (Low, CVSS about 3.7): Translation endpoint is open to anonymous callers and spends the paid translation quota

- OWASP: API4:2023 Unrestricted Resource Consumption / API6:2023
- Endpoints: `POST /api/i18n/translate`
- Code: `row/api/Controllers/I18nController.cs` line 53
- Evidence: [AllowAnonymous] with the 'translate' limiter of 120 requests per minute per IP (Program.cs:57-59); visitors get VisitorMaxBatch texts per call (line 59). The PR notes say the route is for signed-in users. Any site can script it to translate arbitrary text at ROW's cost and fill the translation memory.
- Live test: Anonymous POST /api/i18n/translate with {"target":"fr","source":"en","q":["quality assurance probe sentence"]} . Open to abuse if 200 returns a French translation without a token.
- Fix: For anonymous callers translate only strings already in the stored UI string table (no provider call), or require a signed site key; lower the anonymous limit.

### SEC-S-013 (Low, CVSS about 3.1): Password reset links stay valid for 8 hours

- OWASP: A07:2021 Identification and Authentication Failures
- Endpoints: `POST /api/Auth/forgot-password`; `POST /api/Auth/reset-password`
- Code: `row/api/Services/AuthService.cs` line 326
- Evidence: ResetLinkMinutes = 480. Tokens are 64 random bytes, stored as SHA-256 only and rate limited per member (verified), but an 8 hour window is long for a link that travels by email. Single use was not re-checked in this pass.
- Live test: Request a reset for a test account, wait more than 60 minutes, use the link: still accepted.
- Fix: Shorten to 30 to 60 minutes and delete all of the member's open reset tokens on a successful reset or password change.

### SEC-S-014 (Low, CVSS about 3.1): Chat hub accepts the JWT in the query string

- OWASP: A09:2021 Security Logging and Monitoring Failures / A02:2021
- Endpoints: `GET /api/chat/hub?access_token=`
- Code: `row/api/Program.cs` line 222
- Evidence: OnMessageReceived takes access_token from the query for /api/chat/hub (lines 220-227). The app's own error log leaves it out, but IIS request logs and any proxy log record full query strings, so 8 hour (web) or 90 day (mobile) tokens land in log files.
- Live test: Open the chat page and watch the negotiate / websocket request URL: the token is in the query string. Check the IIS log line for that request on the server.
- Fix: Issue a short lived, single purpose hub ticket (one minute) from an authenticated POST and accept only that in the query string; or exclude the query string from IIS logging for this path.

### SEC-S-015 (Low, CVSS about 3.4): TLS certificate validation for Plesk API calls is off in the committed default

- OWASP: A02:2021 Cryptographic Failures / A05:2021
- Endpoints: `server side: PleskService`
- Code: `row/api/appsettings.json`
- Evidence: Key PleskSettings:AcceptSelfSignedCert is true in the committed appsettings.json. Calls to the Plesk API carry the Plesk API key or password (values are not in the repo); with validation off, an attacker on the network path between the API and Plesk can read them. PleskService itself was not read.
- Live test: No request. Check the server's effective setting and whether PleskSettings:BaseUrl is set on the test host.
- Fix: Default the key to false; if the Plesk host has a private certificate, pin its thumbprint instead of accepting any certificate.

### SEC-S-016 (Low, CVSS about 3.0): Moderate advisories in one worker and in admin transitive packages

- OWASP: A06:2021 Vulnerable and Outdated Components
- Endpoints: `row/workers/AssistantIndexWorker`; `row/admin`
- Code: `row/workers/AssistantIndexWorker/AssistantIndexWorker.csproj`
- Evidence: dotnet list package --vulnerable: MySqlConnector 2.5.0 (GHSA-473q-m89c-ghf8, moderate) in AssistantIndexWorker; the API (2.6.2) and the other five workers are clean. npm audit: cheerio, cheerio-select, css-select, css-what moderate.
- Live test: No request.
- Fix: Bump MySqlConnector to 2.6.2 in AssistantIndexWorker; npm audit fix for the css-what chain.

### SEC-S-017 (Info, CVSS about 2.0): CORS accepts http:// origins of own hosts and static files echo any Origin

- OWASP: API8:2023 Security Misconfiguration
- Endpoints: `all API routes`; `GET /uploads/*, /Documents/*`
- Code: `row/api/Program.cs` line 174
- Evidence: The default policy allows scheme http as well as https for hosts matched by Brand.IsOwnHost (line 174; the suffix match itself is dot anchored and correct, Brand.cs:226-236). Static files set Access-Control-Allow-Origin to whatever Origin is sent (lines 1072-1079). Neither sends Allow-Credentials and auth is a bearer header, so the effect is small.
- Live test: OPTIONS /api/Auth/session with Origin: http://<any club subdomain> and Access-Control-Request-Method: GET . Confirmed if Access-Control-Allow-Origin echoes the http origin.
- Fix: Allow only https origins outside Development.

### SEC-S-018 (Info, CVSS about 2.0): Role checks use substring matching on the comma joined roles claim

- OWASP: A01:2021 Broken Access Control (hardening)
- Endpoints: `GET /api/ag/reports/*`; `POST /api/rotary-org-sync/reset`; `GET /api/Auth/login-logs`; `POST /api/district-admin/districts/{districtId}/members/{memberId}/assign-admin`
- Code: `row/api/Controllers/AgReportsController.cs` line 28
- Evidence: IsAG is roles.Contains("AG") and several SuperAdmin checks are roles.Contains("SuperAdmin") on the raw claim string (also AuthController.cs:122, RotaryOrgProjectSyncController.cs:94, DistrictModulesController.cs:1282). No current role name collides, but a future role whose name contains 'AG' or 'SuperAdmin' would pass. PrivacyController.cs:27 does it correctly (split and exact match).
- Live test: No request; code hardening.
- Fix: Use UserPermissionHelper.GetRoles(user) with exact comparison everywhere.

### SEC-S-019 (Info, CVSS about 2.0): Header gaps: HSTS without includeSubDomains, API CSP has no default-src, stdout logging on

- OWASP: A05:2021 Security Misconfiguration
- Endpoints: `all responses`
- Code: `row/api/Program.cs` line 642
- Evidence: API CSP is frame-ancestors 'self'; object-src 'self'; base-uri 'none' (line 642): no default-src or script-src, which is what lets SEC-S-003 run. HSTS is max-age=31536000 without includeSubDomains (line 649 and row/admin/next.config.mjs:39; owner item until the wildcard certificate). row/api/web.config:8 has stdoutLogEnabled=true writing to .\logs under the content root (not web served; keep it outside any static path and rotate it). X-Content-Type-Options, X-Frame-Options, Referrer-Policy and Permissions-Policy are present.
- Live test: HEAD / and HEAD /api/health: read the headers. GET /api/logs/ and /logs/ must be 404.
- Fix: API: add default-src 'none' to the CSP for JSON answers and the sandbox policy for user files. Add includeSubDomains once the wildcard certificate is live. Turn stdout logging off after go-live or point it outside the site.

### SEC-S-020 (Info, CVSS about 2.0): JWT settings: placeholder issuer and audience shared by web and mobile, no key length check

- OWASP: A02:2021 / API2:2023
- Endpoints: `all`
- Code: `row/api/Program.cs` line 196
- Evidence: JwtSettings:Issuer and JwtSettings:Audience are generic placeholders in the committed appsettings.json and are used for both web (8 hour) and mobile (90 day) tokens, so the two cannot be told apart by audience. The signing key comes from configuration (not in the repo, good) through Encoding.UTF8.GetBytes with no minimum length check at startup (line 196). The attendance QR key falls back to a key derived from the JWT secret when AttendanceQr:Secret is unset (startup warning in Program.cs).
- Live test: Decode a web token and a mobile token: same iss and aud. On the server confirm JwtSettings:Secret is at least 32 random bytes and AttendanceQr:Secret is set.
- Fix: Fail startup when the secret is shorter than 32 bytes; use separate audiences for web and mobile; set AttendanceQr:Secret.

## Dependency audit

- `row/admin` (`npm audit --omit=dev`): 0 critical, 1 high, 4 moderate, 0 low. High: dompurify below 3.5.0 (direct, fix 3.5.1). Moderate: cheerio (direct), cheerio-select, css-select, css-what.
- `row/api/RotaryApi.csproj` (`dotnet list package --vulnerable --include-transitive`): no vulnerable packages.
- Workers: AssistantIndexWorker has MySqlConnector 2.5.0 (moderate, GHSA-473q-m89c-ghf8). The other five workers are clean.

## OWASP Top 10 (2021)

| Item | Status | Evidence |
|---|---|---|
| A01 Broken Access Control | Issues found | SEC-S-001 global member list; SEC-S-006 self-edit fields. Central scope guard and sampled record checks are correct. |
| A02 Cryptographic Failures | Minor | bcrypt, HMAC signed links and hashed reset tokens are in place. SEC-S-015 Plesk TLS validation off by default; SEC-S-020 no key length check. |
| A03 Injection | Issues found | SQL: parameterised, sampled dynamic SQL is allow listed. XSS: SEC-S-003 (uploaded XML / XHTML) and SEC-S-005 (event and project descriptions). |
| A04 Insecure Design | Issues found | Upload deny list instead of allow list (SEC-S-003); stateless tokens with no revocation (SEC-S-002, SEC-S-004). |
| A05 Security Misconfiguration | Minor | SEC-S-009 CSP unsafe-inline, SEC-S-011 exception text, SEC-S-017 http origins, SEC-S-019 headers. Swagger and detailed errors are Development only. |
| A06 Vulnerable and Outdated Components | Issues found | SEC-S-007 dompurify high; SEC-S-016 moderates. API packages clean. |
| A07 Identification and Authentication Failures | Issues found | SEC-S-002 mobile tokens, SEC-S-004 logout no-op, SEC-S-013 8 hour reset link. Lockout, password policy and enumeration fixes hold. |
| A08 Software and Data Integrity Failures | Pass (sampled) | Webhooks are signature checked and fail closed; no unsafe deserialisation seen in the files read. |
| A09 Security Logging and Monitoring Failures | Minor | Audit middleware and masked log helpers present. SEC-S-014 tokens in query strings reach IIS logs. Alerting not reviewed. |
| A10 Server-Side Request Forgery | Not fully covered | Media loader uses a fixed base URL. Custom domain checker and bridge forwarding not read. |

## OWASP API Security Top 10 (2023)

| Item | Status | Evidence |
|---|---|---|
| API1 Broken Object Level Authorization | Issue found | SEC-S-001. Club and district routes and sampled record ids are checked against the caller. |
| API2 Broken Authentication | Issues found | SEC-S-002, SEC-S-004, SEC-S-013, SEC-S-020. |
| API3 Broken Object Property Level Authorization | Issues found | SEC-S-006 self-edit mass assignment; SEC-S-001 and SEC-S-008 expose contact fields. The role id in the assign-role DTO is ignored (good). |
| API4 Unrestricted Resource Consumption | Minor | SEC-S-010 in-memory multipart, SEC-S-012 anonymous translate, uncapped pageSize on /api/Members. Rate limits exist on auth and public routes. |
| API5 Broken Function Level Authorization | Pass (sampled) | SuperAdmin, district admin and club admin checks present on every admin action read; hardening note SEC-S-018. |
| API6 Unrestricted Access to Sensitive Business Flows | Minor | SEC-S-012. Payment flows use payer tokens and signed webhooks. |
| API7 Server Side Request Forgery | Not fully covered | See the not covered list. |
| API8 Security Misconfiguration | Minor | SEC-S-009, SEC-S-011, SEC-S-017, SEC-S-019. |
| API9 Improper Inventory Management | Pass | Swagger off outside Development; legacy gateway routes switched off; qa/inventory.json lists 1,842 routes. A legacy RIZones API host on the same server is out of scope. |
| API10 Unsafe Consumption of APIs | Minor | SEC-S-015 Plesk certificate validation; Stripe, Brevo and Razorpay callbacks are verified. |

## Checked and correct

- ScopeWriteGuardMiddleware (row/api/Services/ScopeWriteGuardMiddleware.cs) guards every authenticated request under /api/clubs/{id}, /api/districts/{id} and /api/district-modules/{id} (the regex is case-insensitive, so /api/Clubs/... is covered): writes need SuperAdmin, club admin of that club, district admin of that district or the club's AG; reads need membership or management. All {scope}/{ownerId} routes resolve to these prefixes.
- Read and found guarded in the action or its service (the inventory 'guards' list was empty only because the check lives in a service, a filter or a differently named helper): DishaAwards (action filter plus AdminYearGuard), Committees (CommitteeService.AccessAsync, files in App_Data), Privacy (service checks, signed export link), AgReports (district_ag scope), RotaryOrgProjectSync, Invoices and MyInvoices (ClubId / MemberId compared to the record), ClubAccounts, Clubs member export, ClubMassEmails, MemberFlex export, MobileExtras password-resets, PaymentAccounts verify (OwnedAsync), OfficerProgression, Engagement spotlight image, BoothSignup reject (SuperAdmin), Contacts (owner passed to the service), Wallet create-order (AuthorizeScopeAsync), Members GET by id / PUT / DELETE scope.
- Role assignment (AdminController.cs:195-300): the RoleId in AssignRoleRequestDto is ignored, role 2 is hard coded in RoleService.AssignAdminRoleAsync, the caller must manage the club and the target must be a member of it; year grants are limited to years the caller holds. No path to SuperAdmin by mass assignment.
- SQL: every interpolated SQL fragment sampled (ORDER BY in Assistant tools, CustomReportQuery, TrainingAppointmentService, ClubWebsitesController; designation and currency literals; year table names) comes from an allow list, a constant, a regex-validated config value or the year table resolver, never from request text. Values are Dapper parameters. No injectable statement found in the sample.
- Stripe webhook (StripeWebhookController.cs): signature verified with EventUtility.ConstructEvent against two secrets, refused when no secret is set, settled only when the session is paid and PaymentSettlementService confirms amount and currency against the stored order. Razorpay wallet and website-billing webhooks verify an HMAC and fail closed when the secret is not configured. The Brevo webhook needs a bearer secret (constant time compare) and answers 404 when unset.
- Earlier fixes still in code: login lockout and dummy verify (AuthService.cs:60-88), reset tokens stored as SHA-256 (AuthService.cs:345-372), 2 minute reset cooldown, banned password check, private payment proofs through HMAC signed 2 hour URLs with constant time compare (PrivateFiles.cs:59-73) and a static block for the private folders (Program.cs:1065-1069), IncludeErrorDetails=false on JwtBearer, Swagger only in Development (Program.cs:901-909), generic 500 body outside Development, masked emails in the log lines sampled.
- Password policy: 8+ characters with upper, lower, digit and symbol (AuthService.cs:528-540); bcrypt hashes; OTPs from RandomNumberGenerator.
- Rate limits exist for auth (10 per minute per IP), public forms, member search, pay link requests, payment status, unsubscribe and public reads (Program.cs:42-89). Forwarded headers are trusted only from loopback plus configured networks (Program.cs:36-41), so X-Forwarded-For cannot be spoofed by default.
- CORS origin check uses a dot anchored suffix match on configured brand hosts; any-origin is Development only; the open policy is limited to api/public controllers and sends no credentials.
- Admin XSS: every dangerouslySetInnerHTML in row/admin/src passes through a sanitiser or JSON.stringify (grep across 78 files with the attribute in admin and the sites); server side HtmlSanitizer (PublicHtml.Clean) is applied to About, menu pages, dignitary bios, mass email bodies, help articles, bulletins and website language bodies.
- CSV exports with their own writer neutralise a leading = + - @ (CustomReportService.cs:217, ClubAccountsExport.cs:42, ContactTools.cs:96-100, DuesInvoiceMath.cs:100).
- Secrets: committed appsettings*.json of the API, the web.config files and the .env.example / .env.production files hold no secret values (connection string, JWT secret, Stripe, Brevo, Razorpay, Cashfree, Zoom, Google, Plesk and Gemini keys are all empty). A pattern scan of tracked files for live keys, private keys and connection string passwords hit only the banned-password constant (BannedPasswords.cs:9) and a test script. NEXT_PUBLIC_* names carry URLs, feature flags and a reCAPTCHA site key only. row/db.txt and row/.env are not tracked.
- Uploads with explicit allow lists and server-made names: club documents, website media, committee files, member photos (jpg png gif webp, 5 MB); mass email attachments have size caps and a Guid name. Image, PDF and Office signatures are checked by FileSignature for known extensions; .svg is served with a sandbox CSP.
- Anonymous routes outside /api/public, /api/auth and webhooks were each read or matched to a purpose: health, countries, version check, i18n bundles, mass email sender address, planning invite accept (token), private-files (signed), privacy export (signed), Events bridge public forms (rate limited), club showcase projects. Only /api/i18n/translate is reported (SEC-S-012).

## Not covered

- Exhaustive per-action review: about 60 of 1,842 actions were read end to end. Of the 362 authenticated actions outside the guarded prefixes with no detected guard, these were not read: GoalFlow and GoalSetting writes (target split, comments, direct and group messages, district-set-goals locks), Planning (start, appoint, invite, revoke, cutover), ClubStories, ChatController and ChatModeration (conversation membership checks live in ChatService, not read), MassEmailCompose templates and attachments nested ids, WebsiteApiKeys, WebsiteLanguages, YearRollover apply, HelpCentre admin, RiCodes, Designations, Surveys mobile results, MobileMembershipDues receipt by paymentId, ClubFinder and FindRotarian member detail, WalletLinks reports, Modules bulk assign, ClubAdminLimit, LoginAnnouncement.
- Whether a plain club member should be able to read every GET under /api/clubs/{id}/** that has no manager check of its own (the middleware lets members read). Finance, invoices, exports and password-reset history have their own manager checks; the long tail of club GETs was not checked one by one.
- SQL injection: sampled by pattern (ORDER BY, quoted interpolation, concatenated WHERE), not a full data-flow review of all 218 controllers and their services.
- Client side CSV / Excel exports built in the admin app, and whether ClosedXML exports put user text into formula cells.
- Email header injection in mass email subject, sender name and reply-to (not read).
- SSRF: only CmrMediaLoader and HttpClient call sites with variable URLs were checked; the custom domain / DNS checker in ClubWebsitesController, PaymentAccounts return URLs and the Events bridge forwarding were not read. Path traversal and command injection (LibreOffice / worker launch) were not reviewed.
- MFA flows (AccountSecurityController), magic links, family login, temporary password guard internals, LoginLockout thresholds, reset token single use.
- Payments: refund creation, who can mark dues or orders paid offline, and server side price calculation in PaymentCheckoutService and the dues services were not read (only the webhooks and the legacy gateway switches).
- Source of the 6 workers, row/website, row/district-website, row/assistant-web, row/mobile, and the Assistant tool permission model (prompt injection, tool scope).
- Server-only configuration: the IIS site web.config with secrets, the effective environment, whether admin and API share one origin on the test host, log locations. The severity of SEC-S-003 and SEC-S-009 depends on the shared origin.
- Git history was not scanned for secrets (a memory note says history holds a demo SuperAdmin with a default password; Production refuses that password in code).
- Worker appsettings.json values were not inspected (a command that would have printed fragments was blocked; file names are tracked, contents unverified).