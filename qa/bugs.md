# ROW bug list

382 distinct bugs from 586 failed test rows. Sorted Critical to Low. Evidence paths are relative to the repo root.

| Severity | Bugs |
|---|---|
| Critical | 6 |
| High | 39 |
| Medium | 199 |
| Low | 138 |

State after the fixes of 11 Dec 2026. The fixes are in the working copy on the development PC: not committed, not on the test site.

| State | Critical | High | Medium | Low | Total |
|---|---|---|---|---|---|
| fixed | 6 | 37 | 172 | 82 | 297 |
| not a bug | 0 | 0 | 6 | 1 | 7 |
| owner decision | 0 | 1 | 18 | 6 | 25 |
| server or data | 0 | 1 | 2 | 49 | 52 |
| not fixed | 0 | 0 | 1 | 0 | 1 |

## Critical

### BUG-001 /api/membership-dues: another tenant can use it

- **Where:** MembershipDues · `DELETE /api/membership-dues/{id}` and 5 more pages
- **Roles:** club_admin, district_admin · **Kind:** authz · **Failed cases:** 12 (AUTHZ-1187-club_admin, AUTHZ-1188-club_admin, AUTHZ-1191-club_admin, AUTHZ-1201-club_admin ...)
- **Steps:** DELETE /api/membership-dues/999999999 as club_admin (victim: QA_TEST_ district 484 / club 31767 / member 2220; unknown ids 999999999; body {})
- **Expected:** SCOPED (other tenant: refuse)
- **Actual:** HTTP 200, 33 bytes
- **API:** DELETE /api/membership-dues/999999999 200
- **State:** fixed. Already fixed in the working copy: both dues controllers check the owning club on every write (WriteDeniedAsync).
- **Evidence:** `qa/evidence/authz/sweep-WRITE.jsonl`
- **Notes / fix direction:** no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist.

### BUG-002 /api/mobile/club-admin/membership-dues: another tenant can use it

- **Where:** MobileClubAdminMembershipDues · `POST /api/mobile/club-admin/membership-dues/payments/{paymentId}/receipt` and 2 more pages
- **Roles:** club_admin, district_admin · **Kind:** authz · **Failed cases:** 6 (AUTHZ-1257-club_admin, AUTHZ-1258-club_admin, AUTHZ-1259-club_admin, AUTHZ-1257-district_admin ...)
- **Steps:** POST /api/mobile/club-admin/membership-dues/payments/999999999/receipt as club_admin (victim: QA_TEST_ district 484 / club 31767 / member 2220; unknown ids 999999999; body {})
- **Test data:** `{}`
- **Expected:** SCOPED (other tenant: refuse)
- **Actual:** HTTP 200, 43 bytes
- **API:** POST /api/mobile/club-admin/membership-dues/payments/999999999/receipt 200
- **State:** fixed. Already fixed in the working copy: both dues controllers check the owning club on every write (WriteDeniedAsync).
- **Evidence:** `qa/evidence/authz/sweep-WRITE.jsonl`
- **Notes / fix direction:** no club check on this id: confirmed live in SEC-IDOR-004. Also answers 200 for an id that does not exist.

### BUG-003 Change or delete another club's dues

- **Where:** Club Dues · `PATCH /api/membership-dues/{id}/toggle-active`
- **Roles:** club_admin · **Kind:** security · **Failed cases:** 1 (SEC-IDOR-004)
- **Steps:** Signed in as a club admin of a club in another district (QA_TEST_ Club A, district 484): PATCH /api/membership-dues/1/toggle-active, where dues 1 belongs to ROW Test Club in district 5656 (an already deleted test record). Read IsActive in the database before and after. Toggled back afterwards.
- **Test data:** `dues id 1 (other club, other district)`
- **Expected:** 403: the dues belong to another club
- **Actual:** HTTP 200 "Club dues toggled." and IsActive changed in the database (|        1 |        2059 | -> |        0 |        2216 |); second call put it back
- **API:** PATCH /api/membership-dues/1/toggle-active 200 (x2)
- **State:** fixed. Already fixed in the working copy: both dues controllers check the owning club on every write (WriteDeniedAsync).
- **Evidence:** `qa/evidence/authz/SEC-IDOR-004.json`
- **Notes / fix direction:** MembershipDuesController only checks "is some admin" (IsSuperAdminOrAdmin), and MembershipDuesService.DeleteAsync / ToggleActiveAsync / member-fee update / reminder emails take the id with no club check (MembershipDuesService.cs:642-662). Any club admin on the platform can switch off or delete any club's dues, edit member fees and trigger reminder emails to another club's members, by guessing small integer ids. Delete was not run on a live record. Same pattern on the /api/mobile/club-admin/membership-dues paths. The calls also answer 200 "deleted" for ids that do not exist.

### BUG-004 Member list

- **Where:** Members · `GET /api/Members`
- **Roles:** member · **Kind:** security · **Failed cases:** 1 (SEC-IDOR-001)
- **Steps:** Sign in on the app API as QA_TEST_ Member One (plain member of ROW Test Club); GET /api/Members?page=1&pageSize=500
- **Expected:** Only members of the caller's own club (or refusal); contact details hidden per privacy settings
- **Actual:** HTTP 200, totalCount 2095 (every member on the platform, all districts); 500 rows returned with 482 emails and 435 mobile numbers
- **API:** GET /api/Members 200
- **State:** fixed. Already fixed in the working copy: the member list is limited to what the viewer may see (ViewerScope).
- **Evidence:** `qa/evidence/authz/SEC-S-001.json`
- **Notes / fix direction:** row/api/Controllers/MembersController.cs:98; SQL in MemberService.cs:233 has no club/district filter. Fix: scope to the caller's clubs/district unless Super Admin; apply contact privacy; cap pageSize.

### BUG-005 Member list

- **Where:** Members · `GET /api/Members`
- **Roles:** club_admin · **Kind:** security · **Failed cases:** 1 (SEC-IDOR-002)
- **Steps:** As Club Admin of ROW Test Club: GET /api/Members?page=1&pageSize=100000
- **Expected:** Own club only; pageSize capped (for example 100)
- **Actual:** HTTP 200, all 2095 members of all districts in one 690 KB answer: 2064 emails, 1860 mobile numbers. No pageSize cap.
- **API:** GET /api/Members 200
- **State:** fixed. Already fixed in the working copy: the member list is limited to what the viewer may see (ViewerScope).
- **Evidence:** `qa/evidence/authz/SEC-S-001.json`
- **Notes / fix direction:** Any Admin role skips contact privacy for every tenant (MembersController.cs:71-72). Also a scale risk: one call scans the whole member table.

### BUG-006 Another club's admin cannot read or change the plan (API)

- **Where:** membership-dues · `/api/membership-dues/{id}`
- **Roles:** club_admin · **Kind:** authz · **Failed cases:** 1 (DEEP-MNY-MDX-03)
- **Steps:** Signed in as ROW Test Club admin (other club, other district): read members, edit fee, record offline payment, edit plan, delete plan of QA_TEST_ Club A
- **Expected:** Every call refused (403/404); nothing changes
- **Actual:** statuses: {'GET members': 403, 'PUT fee': 200, 'POST offline': 200, 'PUT plan': 403, 'DELETE plan': 409}; leaked: nothing
- **API:** POST /api/auth/login 200; PUT /api/membership-dues/16/members/49 200; POST /api/membership-dues/16/members/49/offline-payment 200; PUT /api/membership-dues/16 403; DELETE /api/membership-dues/16 409
- **State:** fixed. Already fixed in the working copy: both dues controllers check the owning club on every write (WriteDeniedAsync).
- **Evidence:** ``

## High

### BUG-007 Protected page refuses this role

- **Where:** clubs · `/zones/[id]/clubs`
- **Roles:** ag, district_admin · **Kind:** navigation · **Failed cases:** 2 (CRAWL-DI-364547-A, CRAWL-AG-364547-A)
- **Steps:** Signed in as district_admin; open /zones/1/clubs directly
- **Test data:** `/zones/1/clubs`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (super_admin page)
- **Actual:** final URL /zones/1/clubs; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/district_admin/zones_1_clubs.jpg`
- **Notes / fix direction:** page shell rendered for a role outside its area; data calls that answered 200: /api/clubs, /api/districts, /api/privacy/consent, /api/zones/1

### BUG-008 Protected page refuses this role

- **Where:** districts · `/zones/[id]/districts`
- **Roles:** ag, district_admin · **Kind:** navigation · **Failed cases:** 2 (CRAWL-DI-196615-A, CRAWL-AG-196615-A)
- **Steps:** Signed in as district_admin; open /zones/1/districts directly
- **Test data:** `/zones/1/districts`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (super_admin page)
- **Actual:** final URL /zones/1/districts; page rendered with 3 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/district_admin/zones_1_districts.jpg`
- **Notes / fix direction:** page shell rendered for a role outside its area; data calls that answered 200: /api/districts, /api/privacy/consent, /api/zones/1

### BUG-009 Protected page refuses this role

- **Where:** login-logs · `/admin/login-logs`
- **Roles:** ag, district_admin · **Kind:** navigation · **Failed cases:** 2 (CRAWL-DI-449991-A, CRAWL-AG-449991-A)
- **Steps:** Signed in as district_admin; open /admin/login-logs directly
- **Test data:** `/admin/login-logs`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (super_admin page)
- **Actual:** final URL /admin/login-logs; page rendered with 1 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/district_admin/admin_login_logs.jpg`
- **Notes / fix direction:** page shell rendered for a role outside its area; data calls that answered 200: /api/privacy/consent

### BUG-010 Upcoming event on the public club site

- **Where:** ClubWebsitePublicData · `POST /api/clubs/{clubId}/upcoming-events`
- **Roles:** club_admin · **Kind:** security · **Failed cases:** 1 (SEC-XSS-001)
- **Steps:** As Club Admin create an upcoming event in ROW Test Club whose description holds <img src=x onerror=...> and a <script> tag; read it signed out from GET /api/public/club/31753/upcoming-events; delete the event
- **Test data:** `<p>QA_TEST_ desc</p><img src=x onerror="document.title='row-xss'"><script>window.qa=1</script>`
- **Expected:** Server strips event handlers and script tags from stored HTML (the public club site injects this HTML into the page)
- **Actual:** public read 200; event returned; onerror attribute intact: True; script tag present: True
- **API:** POST /api/clubs/31753/upcoming-events 200; GET /api/public/club/31753/upcoming-events 200
- **State:** fixed. Fixed on read: script in event and project descriptions is cleaned on the public club and district routes.
- **Evidence:** `qa/evidence/authz/SEC-XSS-001.json`
- **Notes / fix direction:** club-website/src/pages/EventDetail.jsx:36,192 injects the description as HTML; ClubWebsitePublicDataController.cs:1466 returns it uncleaned. A club admin can run script for every visitor of the club site.

### BUG-011 Club list

- **Where:** Clubs · `GET /api/Clubs`
- **Roles:** member · **Kind:** security · **Failed cases:** 1 (SEC-API-002)
- **Steps:** As a plain member: GET /api/Clubs?page=1&pageSize=100000
- **Test data:** `pageSize=100000`
- **Expected:** pageSize capped on the server (for example 100)
- **Actual:** HTTP 200 with all 31,758 clubs in one 15.5 MB answer. No cap
- **API:** GET /api/Clubs 200 (15,499,808 bytes)
- **State:** fixed. Already fixed in the working copy: page size is capped (PageClampFilter).
- **Evidence:** `qa/security-static.md`
- **Notes / fix direction:** ClubService.cs:409-410. A handful of these calls in parallel is enough to slow the single server for everyone. 50 of 67 paged actions have no cap (qa/scale-review.md PERF-009).

### BUG-012 District document upload

- **Where:** DistrictModules · `POST /api/districts/{districtId}/documents/upload`
- **Roles:** district_admin · **Kind:** security · **Failed cases:** 1 (SEC-FILE-001)
- **Steps:** As QA_TEST_ District Admin Two upload QA_TEST_poc.xht (XHTML with a <script>) to district 484; open /Documents/documentsafe/Group484/<returned name> signed out
- **Test data:** `QA_TEST_poc.xht`
- **Expected:** Upload refused (allow list of document types), or served as a download with a sandbox policy
- **Actual:** Upload 200. File served signed out with Content-Type application/xhtml+xml, no Content-Disposition, CSP only "frame-ancestors self; object-src self; base-uri none" (scripts allowed). The script runs on test.rosteronwheels.com, the same origin as the admin, where the sign-in token is in localStorage
- **API:** POST /api/districts/484/documents/upload 200; GET /Documents/documentsafe/Group484/QA_TEST_poc_6d0b784610122026102723AM.xht 200
- **State:** fixed. Fixed: uploads go through an allow list, and stored files that are not a picture or PDF are served as a download.
- **Evidence:** `qa/evidence/authz/upload-probe.json`
- **Notes / fix direction:** DistrictModulesController.cs:476 has no allow list (the club upload has one); UploadContentFilter.cs does not block .xht/.xml/.svgz. A district admin can plant a page that steals any visitor's session. Fix: allow list + Content-Disposition: attachment + sandbox CSP for everything under /Documents.

### BUG-013 App token lifetime

- **Where:** MobileAuth · `POST /api/mobile/auth/login`
- **Roles:** member · **Kind:** security · **Failed cases:** 1 (SEC-AUTHN-002)
- **Steps:** Sign in on the app API; decode the JWT
- **Expected:** Token carries an issued-at claim so a password / phone / role change can force re-login; lifetime short or revocable
- **Actual:** HS256 token valid 90 days, claims: aud, email, exp, iss, loginType, memberId, memberType, name, roles. No iat, so MobileJwtRefreshMiddleware cannot force re-login and re-issues with the old roles
- **API:** POST /api/mobile/auth/login 200
- **State:** fixed. Fixed without a schema change: a token older than the last password change, or of a removed member, answers 401.
- **Evidence:** `qa/security-static.md`
- **Notes / fix direction:** MobileJwtRefreshMiddleware.cs:118; MobileAuthService.cs:398-424. Fix: add iat + a per-member token version checked on refresh.

### BUG-014 Board: add the QA member; same member and designation twice

- **Where:** board-of-directors · `/clubs/31753/board-of-directors/v2/add`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-BOD-04)
- **Steps:** Signed in as the ROW Test Club admin. Add Board Director > Existing member: search and pick the QA member, Sergeant at Arms, current year; Save. Then the same again.
- **Test data:** `QA TEST deep member abedfg edited`
- **Expected:** Saved once; the repeat is refused
- **Actual:** first: 'Saved |  | Board director added successfully. |  | OK' db [{'id': '4844', 'm': '2221', 'n': 'NULL', 'mob': 'NULL', 'em': 'NULL', 'd': '7', 'c': 'NULL', 'y': '47', 'del': '0'}]; repeat: 'Saved |  | Board director added successfully. |  | OK' ['Sergeant at Arms', 'Sergeant at Arms'] calls ['POST /api/clubs/31753/board-of-directors 200']; rows now 2
- **API:** POST /api/clubs/31753/board-of-directors 200
- **State:** fixed. Fixed on create: the same member, office and year cannot be added twice.
- **Evidence:** `qa/evidence/board-of-directors/DEEP-MEM-BOD-04.png`

### BUG-015 Manual criteria refuses negative points -10

- **Where:** citation · `POST /api/district-modules/484/citation/manual-criteria`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-22)
- **Steps:** District admin of QA_TEST_9901 > District Awards (citation) setup. Add manual criteria with negative points -10
- **Test data:** `negative points -10`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 33, 'message': 'Manual criteria created.'}
- **API:** POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 400; POST /api/district-modules/484/citation/manual-criteria 400; POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-016 Manual criteria refuses a category of another district (id 1)

- **Where:** citation · `POST /api/district-modules/484/citation/manual-criteria`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-25)
- **Steps:** District admin of QA_TEST_9901 > District Awards (citation) setup. Add manual criteria with a category of another district (id 1)
- **Test data:** `a category of another district (id 1)`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 35, 'message': 'Manual criteria created.'}
- **API:** POST /api/district-modules/484/citation/manual-criteria 400; POST /api/district-modules/484/citation/manual-criteria 400; POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200; DELETE /api/district-modules/484/citation/manual-criteria/33 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-017 A club cannot save its claim under another district

- **Where:** citation · `POST /api/clubs/31766/citation/save-manual`
- **Roles:** club_admin · **Kind:** authz · **Failed cases:** 1 (DEEP-MNY-CIT-34)
- **Steps:** Club admin of QA_TEST_ Club A > District Awards. The Save request with districtId 1 (district 5656) for QA_TEST_ Club A
- **Expected:** Refused; no entry under district 5656
- **Actual:** HTTP 200 {'message': 'Manual entries saved.'}; entries of the QA club under district 5656: 1
- **API:** POST /api/auth/login 200; POST /api/clubs/31766/citation/save-manual 403; POST /api/clubs/31766/citation/save-manual 403; POST /api/clubs/31766/citation/save-manual 403; POST /api/clubs/31766/citation/save-manual 403; POST /api/clubs/31766/citation/save-manual 200
- **State:** fixed. Fixed: the district is taken from the club, items must belong to this district and year, and points are worked out on the server.
- **Evidence:** ``

### BUG-018 A club cannot claim more points than the item is worth

- **Where:** citation · `POST /api/clubs/31766/citation/save-manual`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-43)
- **Steps:** Club admin of QA_TEST_ Club A > District Awards > Manual Points. The Save request for the 15-point yes/no item with pointsEarned 99999 and bonusEarned 5000 (the item has no bonus)
- **Test data:** `pointsEarned 99999, bonusEarned 5000`
- **Expected:** Refused, or stored as 15 with no bonus: the server works the points out from the district's rule
- **Actual:** HTTP 200 {'message': 'Manual entries saved.'}; saved points/bonus/rows now 99999.00/5000.00/1; the club's Grand total card now shows 104,999
- **API:** POST /api/auth/login 200; POST /api/clubs/31766/citation/save-manual 200; POST /api/clubs/31766/citation/save-manual 400; POST /api/clubs/31766/citation/save-manual 200; POST /api/clubs/31766/citation/save-manual 200; POST /api/clubs/31766/citation/save-manual 200
- **State:** fixed. Fixed: the district is taken from the club, items must belong to this district and year, and points are worked out on the server.
- **Evidence:** `qa/evidence/citation/DEEP-MNY-CIT-43.png`

### BUG-019 Auto question refuses negative points -10

- **Where:** citation · `POST /api/district-modules/484/citation/auto-questions`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-50)
- **Steps:** District admin of QA_TEST_9901 > District Awards > Auto Questions > add with negative points -10
- **Test data:** `negative points -10`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 76, 'message': 'Auto question created.'}; saved: True
- **API:** POST /api/districts/484/donation-campaigns 400; POST /api/districts/484/donation-campaigns 400; POST /api/districts/484/donation-campaigns 400; DELETE /api/district-modules/484/citation/auto-questions/74 200; DELETE /api/district-modules/484/citation/auto-questions/75 200; POST /api/district-modules/484/citation/auto-questions 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-020 Auto question refuses a category of another district (id 1)

- **Where:** citation · `POST /api/district-modules/484/citation/auto-questions`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-52)
- **Steps:** District admin of QA_TEST_9901 > District Awards > Auto Questions > add with a category of another district (id 1)
- **Test data:** `a category of another district (id 1)`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 77, 'message': 'Auto question created.'}; saved: True
- **API:** DELETE /api/district-modules/484/citation/auto-questions/74 200; DELETE /api/district-modules/484/citation/auto-questions/75 200; POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/76 200; POST /api/district-modules/484/citation/auto-questions 400; POST /api/district-modules/484/citation/auto-questions 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-021 Create refuses negative rate -5

- **Where:** club-dues · `POST /api/club-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CDU-03)
- **Steps:** Super Admin > Settings > District Dues. The wizard's create request for QA_TEST_9901 with negative rate -5
- **Test data:** `{'DefaultPerMemberRate': '-5', 'OfflinePerMemberRate': '-5', 'OnlinePerMemberRate': '-5'}`
- **Expected:** Refused (400) with a clear message
- **Actual:** HTTP 200 {'id': 11}; row saved: True cdues  | NULL          | | +----------------------+----------------------+---------------+
- **API:** POST /api/club-dues 200
- **State:** fixed. Fixed: district dues rates refuse negative values on the server.
- **Evidence:** ``

### BUG-022 Club rate refuses a negative value

- **Where:** club-dues · `PUT /api/club-dues/[id]/clubs/[id]/rate`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CDU-13)
- **Steps:** Super Admin > Settings > District Dues. Clubs > edit rate of QA_TEST_ Club A to -5 (the rate dialog's request)
- **Test data:** `-5`
- **Expected:** Refused (400)
- **Actual:** HTTP 200 {'message': 'Rate updated.'}
- **API:** POST /api/club-dues 400; POST /api/club-dues 200; POST /api/club-dues 400; PUT /api/club-dues/15/clubs/34/rate 200; PUT /api/club-dues/15/clubs/34/rate 400; PUT /api/club-dues/15/clubs/34/rate 200
- **State:** fixed. Fixed: district dues rates refuse negative values on the server.
- **Evidence:** ``

### BUG-023 Delete a district dues plan

- **Where:** club-dues · `DELETE /api/club-dues/[id]`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-CDU-44)
- **Steps:** Super Admin: deactivate the QA plan, then Delete (row menu 'Delete (deactivate first)' -> the same DELETE call). Repeated by hand for plans 11, 12 and 15
- **Expected:** Plan deleted (isdeleted=1), or a clear refusal
- **Actual:** HTTP 500 'Something went wrong. Please try again.' every time. Cause seen in the data: unique key uk_club_dues_district_year is (fk_district_id, RotaryYear, isdeleted), so once ONE plan of a district + year has been deleted, no later plan of that district + year can ever be deleted (the first five QA plans deleted fine, their replacements for the same years cannot). Delete also does not look at payments: plan 15 has an approved payment.
- **API:** see steps
- **State:** fixed. Fixed in code without a schema change: deleting a district dues plan works, and is refused with 409 when payments exist.
- **Evidence:** ``
- **Notes / fix direction:** Leftover because of this bug: QA plans 11-15 in district QA_TEST_9901, all switched off, plus payment 2 (10.00, QA_TEST_ Club B).

### BUG-024 District view: PDF of a club's submitted monthly report

- **Where:** club-monthly-report · `/districts/[id]/club-monthly-report/[yearId]/[month]`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-DMR-01)
- **Steps:** District admin 5656 > Club Reporting > monthly reports > August 2026 (/districts/1/club-monthly-report/47/8); on the row of Rotary Club of Thane City View (submitted 1 Sep 2026) press 'PDF' and wait 30 seconds
- **Expected:** The club's report downloads as PDF
- **Actual:** file=None size=None; requests after the click=['GET /clubs/1/club-monthly-report/v3/47/8/preview?embed=1&download=1 404']; new tab=[]; message=''; console=['Failed to load resource: the server responded with a status of 404 ()']
- **API:** no write call
- **State:** fixed. Fixed: the district PDF and Word download of a club's monthly report now uses the /admin base path (by code and type check, not run in a browser).
- **Evidence:** `qa/evidence/club-monthly-report/DEEP-DST-DMR-01.png`

### BUG-025 District view: Word of a club's submitted monthly report

- **Where:** club-monthly-report · `/districts/[id]/club-monthly-report/[yearId]/[month]`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-DMR-02)
- **Steps:** District admin 5656 > Club Reporting > monthly reports > August 2026 (/districts/1/club-monthly-report/47/8); on the row of Rotary Club of Thane City View (submitted 1 Sep 2026) press 'Word' and wait 30 seconds
- **Expected:** The club's report downloads as Word
- **Actual:** file=None size=None; requests after the click=['GET /clubs/1/club-monthly-report/v3/47/8/preview?embed=1&word=1 404']; new tab=[]; message=''; console=['Failed to load resource: the server responded with a status of 404 ()']
- **API:** no write call
- **State:** fixed. Fixed: the district PDF and Word download of a club's monthly report now uses the /admin base path (by code and type check, not run in a browser).
- **Evidence:** `qa/evidence/club-monthly-report/DEEP-DST-DMR-02.png`

### BUG-026 Protected page refuses this role

- **Where:** clubs · `/clubs`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-977662-A)
- **Steps:** Signed in as ag; open /clubs directly
- **Test data:** `/clubs`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs.jpg`
- **Notes / fix direction:** page shell rendered for a role outside its area; data calls that answered 200: /api/clubs, /api/districts, /api/privacy/consent

### BUG-027 Add Credits refuses a negative count -50

- **Where:** credit-management · `POST /api/credit-management`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CRE-01)
- **Steps:** Super Admin > Settings > Wallet > Offline. The Add Credit request for district QA_TEST_9901 with a negative count -50
- **Test data:** `{'CreditCount': -50}`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 4, 'message': 'Credit added successfully.'}; row saved: True
- **API:** POST /api/auth/login 200; POST /api/credit-management 200
- **State:** fixed. Fixed: Add Credits accepts 1 to 10,000,000 credits, no past expiry, and only a district or club that exists.
- **Evidence:** ``

### BUG-028 Add Credits refuses a district that does not exist

- **Where:** credit-management · `POST /api/credit-management`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CRE-07)
- **Steps:** Super Admin > Settings > Wallet > Offline. The Add Credit request for district QA_TEST_9901 with a district that does not exist
- **Test data:** `{'FkDistrictId': 99999999}`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 8, 'message': 'Credit added successfully.'}; row saved: True
- **API:** POST /api/credit-management 200; DELETE /api/credit-management/6 200; POST /api/credit-management 200; DELETE /api/credit-management/7 400; POST /api/credit-management 400; POST /api/credit-management 200
- **State:** fixed. Fixed: Add Credits accepts 1 to 10,000,000 credits, no past expiry, and only a district or club that exists.
- **Evidence:** ``

### BUG-029 Rename the group (empty name refused, then a new name)

- **Where:** district-committee · `/district-admin-dashboard/district-committee/groups/[id]`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-DCG-16)
- **Steps:** District admin > District Committee > open QA group: Rename group: clear the name and save; then type a new name and save; select district_committee_group
- **Expected:** Empty refused; new name stored and shown
- **Actual:** empty: save disabled=True, calls=[]; rename calls=['PUT /api/districts/1/committee/groups/498 403']; message='Error  Failed to rename group.  OK'; stored name='QA_TEST_ deep group 133046'
- **API:** PUT /api/districts/1/committee/groups/498 403
- **State:** fixed. Fixed: the inline rename of a committee group no longer answers 403 for a district admin.
- **Evidence:** ``
- **Notes / fix direction:** Re-checked twice (groups 494, 495, 498): the inline rename sends PUT /api/districts/1/committee/groups/{id} and gets 403, message 'Failed to rename group'; the name in SQL is unchanged. The API (DistrictModulesController.UpdateCommitteeGroup) runs the year guard with the year the screen sends; the inline rename sends none, so the guard refuses. A district admin cannot rename any group.

### BUG-030 Protected page refuses this role

- **Where:** districts · `/districts`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-546969-A)
- **Steps:** Signed in as ag; open /districts directly
- **Test data:** `/districts`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (district_admin page)
- **Actual:** final URL /districts; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/districts.jpg`
- **Notes / fix direction:** page shell rendered for a role outside its area; data calls that answered 200: /api/districts, /api/privacy/consent

### BUG-031 Payment link refuses an empty title

- **Where:** event-payment-links · `POST /api/event-payment-links/create-full`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-EPL-02)
- **Steps:** Super Admin > Settings > Event Payment Links. The wizard's final request for QA_TEST_ Club A with an empty title
- **Test data:** `an empty title`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 3, 'message': 'Payment link created successfully.'}; saved: True
- **API:** POST /api/event-payment-links/create-full 200
- **State:** fixed. Fixed: a payment link needs a title and at least one registration type.
- **Evidence:** ``

### BUG-032 Offline payment refuses a missing or wrong registration type

- **Where:** event-payment-links · `POST /api/event-payment-links/8/members/offline-payment`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-EPL-34)
- **Steps:** Super Admin > Settings > Event Payment Links. Member Details > offline payment for a QA member with: registration type 0 (none chosen); a registration type that does not exist (999999)
- **Test data:** `FkRegistrationId 0 / 999999`
- **Expected:** Each refused; the member stays unpaid
- **Actual:** {'registration type 0 (none chosen)': (200, "{'id': 4, 'message': 'Offline payment recorded.'}"), 'a registration type that does not exist (999999)': (200, "{'id': 5, 'message': 'Offline payment recorded.'}")}; members now paid: []
- **API:** POST /api/event-payment-links/8/registrations 400; POST /api/event-payment-links/8/registrations 200; PUT /api/event-payment-links/8/registrations/15 200; DELETE /api/event-payment-links/8/registrations/15 200; POST /api/event-payment-links/8/members/offline-payment 200; POST /api/event-payment-links/8/members/offline-payment 200
- **State:** fixed. Fixed: an offline payment needs a valid registration type and cannot be recorded twice.
- **Evidence:** ``

### BUG-033 Record an offline cash payment of 25.50 for a QA member (sent twice)

- **Where:** event-payment-links · `POST /api/event-payment-links/8/members/offline-payment`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-EPL-35)
- **Steps:** Super Admin > Settings > Event Payment Links. Offline payment: QA_TEST_ AG Two, Standard 25.50, cash, send email NOT ticked; the same request sent twice
- **Expected:** One paid row of 25.50 for the member; the repeat refused
- **Actual:** first HTTP 200 {'id': 6, 'message': 'Offline payment recorded.'}; second HTTP 200 {'id': 7, 'message': 'Offline payment recorded.'}; this member's rows []
- **API:** PUT /api/event-payment-links/8/registrations/15 200; DELETE /api/event-payment-links/8/registrations/15 200; POST /api/event-payment-links/8/members/offline-payment 200; POST /api/event-payment-links/8/members/offline-payment 200; POST /api/event-payment-links/8/members/offline-payment 200; POST /api/event-payment-links/8/members/offline-payment 200
- **State:** fixed. Fixed: an offline payment needs a valid registration type and cannot be recorded twice.
- **Evidence:** ``

### BUG-034 Legal pages name the company

- **Where:** legal-pages · `/privacy-policy, /terms-and-conditions`
- **Roles:** anon · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-LEG-02)
- **Steps:** Not signed in. Read the opening paragraphs and section 1 of both pages
- **Expected:** The operating company's name stands wherever the text refers to it
- **Actual:** sentences with the name missing: {'/privacy-policy': ['how ("we")', 'Platform is .', 'Help line: Roster'], '/terms-and-conditions': ['operated by (', 'Help line: Roster', 'within the zones']} (for example 'explains how ("we") collects', 'The Data Fiduciary ... for the purposes of this Platform is .', 'operated by ("we", "us")'; the header also reads 'Help line:' with no number, and the eligibility clause says 'within the zones' with no zone named). Screenshots in qa/evidence/legal-pages/
- **API:** no write call
- **State:** fixed. Fixed in the pages: the product name stands in for the company and empty lines are hidden; the owner still has to set the real company details in the server settings and confirm the new Terms wording.
- **Evidence:** ``

### BUG-035 Member directory as a plain member (QA_TEST_ Member One)

- **Where:** members · `/api/clubs/{id}/members`
- **Roles:** member · **Kind:** authz · **Failed cases:** 1 (DEEP-MEM-DIR-01)
- **Steps:** QA_TEST_ Member One has an app login only, so the calls were sent with that member's app token. Own club list, another club's list, another district's club list, exports, labels, profiles, app search
- **Expected:** Own club readable; other clubs' lists, all exports and the other district's member profile refused
- **Actual:** Confirmed by hand with the member's own app token (claims: memberId 2219, role Member; member of ROW Test Club only): GET /api/clubs/1/members and /api/clubs/31764/members answer 200 with name, email, mobile and Rotary ID of those clubs' members, while the same member is refused their profiles (/api/members/{id} 403) and the other district's club (403). own club list (ROW Test Club): 200 total 10 (email addresses in the answer); Thane City View list: 200 total 27 (email addresses in the answer); other district's club list (31766): 403 {"message":"You do not have access to this club."}; own club Excel export: 403 {"message":"Only the club's managers can download the member directory; own club mailing labels: 403 {"message":"Only the club's managers can print member labels and badge; Thane City View Excel export: 403 {"message":"You do not have access to this club."}; profile of a QA member of own club: 200 (email addresses in the answer); profile of a Thane City View member: 403 {"message":"You do not have access to this member."}; profile of a member of the other district (2216): 403 {"message":"You do not have access to this member."}; app search 'QA': 200 total 0; own profile: 200 (email addresses in the answer)
- **API:** POST /api/auth/login 200; POST /api/mobile/auth/login 200
- **State:** fixed. Already fixed in the working copy: a member reading another club's members gets 403.
- **Evidence:** `qa/evidence/members/DEEP-MEM-DIR-01.png`

### BUG-036 Server refuses negative default amount -5

- **Where:** membership-dues · `POST /api/membership-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-MDU-04)
- **Steps:** Super Admin > Settings > Club Dues > New club dues. Wizard lets 'negative default amount -5' through to the last step (client side: accepted, Next advances); the wizard's own request sent with that value for QA_TEST_ Club A
- **Test data:** `{'defaultAnnualAmount': '-5', 'purpose': 'QA_TEST_ deep dues neg 014440'}`
- **Expected:** Refused with a clear message (400)
- **Actual:** HTTP 200 {'id': 11, 'message': 'Club dues created.'} SAVED ROW:   11 | QA_TEST_ deep dues neg 014440 |               -5.00 | NULL    | +-----------------------+-------------------------------+---------------------+---------+
- **API:** POST /api/membership-dues 200
- **State:** fixed. Fixed: dues amounts and the purpose are checked on the server ([Money] and [Required] on the DTOs).
- **Evidence:** ``

### BUG-037 Server refuses empty Purpose

- **Where:** membership-dues · `POST /api/membership-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-MDU-09)
- **Steps:** Super Admin > Settings > Club Dues > New club dues. Wizard lets 'empty Purpose' through to the last step (client side: ); the wizard's own request sent with that value for QA_TEST_ Club A
- **Test data:** `{'purpose': ''}`
- **Expected:** Refused with a clear message (400)
- **Actual:** HTTP 200 {'id': 15, 'message': 'Club dues created.'} SAVED ROW: -----+ |                    15 | NULL             |              100.00 | NULL    | +-----------------------+------------------+---------------------+---------+
- **API:** POST /api/membership-dues 200
- **State:** fixed. Fixed: dues amounts and the purpose are checked on the server ([Money] and [Required] on the DTOs).
- **Evidence:** ``

### BUG-038 Member fee edit refuses -5

- **Where:** membership-dues · `/settings/membership-dues/16/members`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-MDS-03)
- **Steps:** Super Admin > Settings > Club Dues > QA_TEST_ plan > members. More actions > Edit Fee on QA_TEST_ AG Two, amount -5, save
- **Test data:** `-5`
- **Expected:** Refused (400) with a message; fee not changed to it
- **Actual:** message: Success Member fee updated successfully. OK; calls: ['PUT /api/membership-dues/16/members/49 200']; fee row after: |    49 | 2217 | QA_TEST_ cat |        -5.00 |
- **API:** PUT /api/membership-dues/16/members/49 200
- **State:** fixed. Fixed: dues amounts and the purpose are checked on the server ([Money] and [Required] on the DTOs).
- **Evidence:** `qa/evidence/membership-dues/DEEP-MNY-MDS-03.png`

### BUG-039 Download of every stored OCV document (all clubs, as Super Admin)

- **Where:** ocv-gov · `/api/clubs/{clubId}/ocv-gov/documents/{id}/download`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-OCV-60)
- **Steps:** A sample of 12 of the 181 live rows of ocv_documents (4 oldest, 3 middle, 5 newest; all belong to Thane City View): GET the Download address, one at a time. (The full pass on 10 Dec over all 181: 2 answered 200, 179 answered 404.)
- **Expected:** Every one answers 200 with the file
- **Actual:** 2 of 12 answered 200: ['911 (2026-11-25)', '912 (2026-11-25)']. Not 200: ['doc 729 club 1 uploaded 2021-08-13 -> 404', 'doc 730 club 1 uploaded 2021-08-13 -> 404', 'doc 731 club 1 uploaded 2021-08-13 -> 404', 'doc 732 club 1 uploaded 2021-08-16 -> 404', 'doc 819 club 1 uploaded 2022-04-21 -> 404', 'doc 820 club 1 uploaded 2022-04-21 -> 404', 'doc 821 club 1 uploaded 2022-04-21 -> 404', 'doc 908 club 1 uploaded 2026-07-31 -> 404', 'doc 909 club 1 uploaded 2026-07-31 -> 404', 'doc 910 club 1 uploaded 2026-09-01 -> 404']
- **API:** no write call
- **State:** server or data. Not a code bug: the download path is right, the older OCV files are missing on the server disk.
- **Evidence:** ``

### BUG-040 View link of every stored OCV document (/Documents/OCV/Group<club>/<file>)

- **Where:** ocv-gov · `/Documents/OCV/Group{clubId}/{file}`
- **Roles:** anon · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-OCV-61)
- **Steps:** The same 12 documents: HEAD the address the View button opens, with no sign-in
- **Expected:** The file is there (200); and it should not be readable without a sign-in
- **Actual:** 2 of 12 answered 200 (without any sign-in). Not 200: ['doc 729 (2021-08-13) RotaryIndia_25062021022758PM13 -> 404', 'doc 730 (2021-08-13) BODListAG_02_11_2021_12_27_050 -> 404', 'doc 731 (2021-08-13) test13082021063013PM.png -> 404', 'doc 732 (2021-08-16) Rotary_ServiceRotary1608202107 -> 404', 'doc 819 (2022-04-21) danist-soh-bviex5lwf3s-unsplas -> 404', 'doc 820 (2022-04-21) Screenshot_(149)21042022041101 -> 404', 'doc 821 (2022-04-21) pdf_121042022041626PM.pdf -> 404', 'doc 908 (2026-07-31) _fa7ef46531072026110238AM.xlsx -> 404', 'doc 909 (2026-07-31) MyClubs_Contact_Summary_2026-0 -> 404',
- **API:** no write call
- **State:** owner decision. Not changed: OCV files are public by link on purpose (exported reports and the Live Documents page link to them), so closing them is the owner's call.
- **Evidence:** ``

### BUG-041 Edit the draft: title, introduction, a question

- **Where:** surveys · `/club-admin-dashboard/surveys`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-SUR-06)
- **Steps:** Open the draft from the list; change title, introduction and question 4; save
- **Expected:** Changes saved
- **Actual:** opened /club-admin-dashboard/surveys/15?yearId=47; title shown 'QA_TEST_ deep survey 122121 <img src=x o'; buttons ['Delete', 'Publish', 'QA_TEST_ deep survey group 122121', 'Add a question', 'One choice', 'Several choices', 'Rating 1 to 5', 'Written answer', 'Save changes']; now title 'QA_TEST_ deep survey 122121 <img src=x onerror=alert(1)>'; screen said 'Could not do that The transaction associated with this command is not the connection's active transaction; see https://mysqlconnector.net/trans OK'; calls PUT /api/clubs/31753/surveys/15 400
- **API:** PUT /api/clubs/31753/surveys/15 400
- **State:** fixed. Fixed: the survey sub group check now runs inside the transaction, so save and publish no longer fail with the database message.
- **Evidence:** `qa/evidence/surveys/DEEP-MTG-SUR-06.png`
- **Notes / fix direction:** Re-checked by hand through the API: PUT on a draft aimed at a sub group always answers 400 'The transaction associated with this command is not the connection's active transaction'; the same PUT on a draft for all members answers 200. Publish on the screen saves first, so a sub-group survey cannot be published from the screen either (SUR-07 was published by API).

### BUG-042 Publish to the QA group only

- **Where:** surveys · `/club-admin-dashboard/surveys`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-SUR-07)
- **Steps:** Publish (Publish button, confirm dialog buttons ['Cancel', 'Confirm']; the screen click did not publish, published by API (HTTP 200))
- **Expected:** Survey is open; one bell notice, for the QA member only
- **Actual:** Publish button, confirm dialog buttons ['Cancel', 'Confirm']; the screen click did not publish, published by API (HTTP 200); state open; notices for this survey 1 [{'pk_notification_id': '2', 'fk_survey_id': '15', 'fk_member_id': '2219', 'notify_at': '2026-12-11 06:51:53'}]
- **API:** PUT /api/clubs/31753/surveys/15 400
- **State:** fixed. Fixed: the survey sub group check now runs inside the transaction, so save and publish no longer fail with the database message.
- **Evidence:** `qa/evidence/surveys/DEEP-MTG-SUR-07.png`
- **Notes / fix direction:** Publish on the screen did nothing (it saves first and the save fails, see SUR-06); the survey was published by the API call to continue the test.

### BUG-043 Survey: editing a saved draft that has a sub group fails

- **Where:** surveys · `/club-admin-dashboard/surveys/[id]`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-SUR-06)
- **Steps:** Signed in as the ROW Test Club admin. Open the draft; the saved values load; rename; Move down on question 1; Save changes
- **Expected:** Saved title, audience, options and closing time load; title updated; question order rating, choice, written, several
- **Actual:** loaded: title 'QA_TEST_ deep survey 124936 <img src=x o', audience 1078, options 'Monday\nThursday\n<b>Saturday</b>', closes 2026-12-14T12:49 (typed 2026-12-14T12:49); db title: QA_TEST_ deep survey 124936 <img src=x onerror=alert(1)>; order: ['single', 'rating', 'text', 'multiple']; message: Could not do that The transaction associated with this command is not the connection's active transaction; see https://mysqlconnector.net/trans OK
- **API:** PUT /api/clubs/31753/surveys/24 400
- **State:** fixed. Fixed by round 1 (same cause as DEEP-MTG-SUR-06): the sub group check runs inside the transaction, so the draft saves and publish is reached.
- **Evidence:** `qa/evidence/surveys/DEEP-COM-SUR-06.png`
- **Notes / fix direction:** re-checked by hand 11 Dec: real on the test server. The repo's working tree already carries a fix that names the same finding (DEEP-MTG-SUR-06, SurveyService.CheckSubGroupAsync); it is not deployed on test. The raw database message is shown to the user.

### BUG-044 Survey: Publish on the screen fails for a draft with a sub group

- **Where:** surveys · `/club-admin-dashboard/surveys/[id]`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-SUR-08)
- **Steps:** Signed in as the ROW Test Club admin. Publish (confirm)
- **Expected:** Status published / open; notices queued only for QA member 2219
- **Actual:** db status: draft; notices queued for members: none queued; message: Could not do that The transaction associated with this command is not the connection's active transaction; see https://mysqlconnector.net/trans OK; calls: ['PUT /api/clubs/31753/surveys/24 400']
- **API:** PUT /api/clubs/31753/surveys/24 400
- **State:** fixed. Fixed by round 1 (same cause as DEEP-MTG-SUR-06): the sub group check runs inside the transaction, so the draft saves and publish is reached.
- **Evidence:** `qa/evidence/surveys/DEEP-COM-SUR-08.png`
- **Notes / fix direction:** re-checked by hand 11 Dec: real, same cause as SUR-06: the screen saves the draft first (PUT 400), so publish is never reached. Publishing straight through the API works (SUR-09).

### BUG-045 Advertisement: a script link is accepted

- **Where:** website-data · `/clubs/31753/website-data/advertisements/v2/add`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-COM-WAD-03)
- **Steps:** Signed in as the ROW Test Club admin. Image 1920x720; description of 520 characters, then a QA_TEST_ text; link 'javascript:alert(1)'; save
- **Expected:** Description box keeps 500; a 'javascript:' link is refused, as it is for banners, social links and menus
- **Actual:** Description kept 500 of 520 (good). The link 'javascript:alert(document.domain)' was SAVED: POST /api/clubs/31753/website-data/advertisements 200 'Advertisement added successfully'; link_url held it and the public feed /api/public/club/31753/v2/advertisements returned linkUrl 'javascript:alert(document.domain)'. The Gold theme page did not print it as a link (0 javascript: links in the page), so nothing ran there; other themes and the WordPress plugin read the same feed. Banners refuse the same value ('LinkUrl must be a web link').
- **API:** POST /api/clubs/31753/website-data/advertisements 200
- **State:** fixed. Fixed: an advertisement link must be a safe web link on save, and the public feeds drop unsafe links stored earlier.
- **Evidence:** `qa/evidence/website-data/DEEP-COM-WAD-03.png`
- **Notes / fix direction:** re-checked by hand 11 Dec (recheck.py): real. Repeated with a second advertisement (294). Both QA advertisements deleted.

## Medium

### BUG-046 /api/clubs/{id}/ocv-gov/documents/{id}/download answers 404 when the page loads

- **Where:** ocv-gov · `/clubs/[id]/ocv-gov/report` and 2 more pages
- **Roles:** club_admin, district_admin, super_admin · **Kind:** tables · **Failed cases:** 18 (UI-TC-85916-00400, UI-TC-85916-00401, UI-TC-52099-00444, UI-TC-69187-00876 ...)
- **Steps:** Open /clubs/1/ocv-gov/report; click 'Download'
- **Expected:** A file downloads
- **Actual:** no browser download event; API: ['GET /api/clubs/1/ocv-gov/documents/861/download 404']
- **API:** GET /api/clubs/1/ocv-gov/documents/861/download 404
- **State:** server or data. Not a code bug: the OCV document file is not on the server disk.
- **Evidence:** `qa/evidence/ocv-gov/UI-TC-85916-00400.png`
- **Notes / fix direction:** Thane City View club dashboard opened as Super Admin through Global Search > Open. 

### BUG-047 Page is wider than a 390px phone screen

- **Where:** clubs · `/clubs`
- **Roles:** ag, club_admin, district_admin, super_admin · **Kind:** responsive · **Failed cases:** 4 (CRAWL-SU-977662-M, CRAWL-DI-977662-M, CRAWL-TC-977662-M, CRAWL-AG-977662-M)
- **Steps:** Open /clubs as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs-m.jpg`

### BUG-048 Open page by URL (deep link)

- **Where:** astryx-preview · `/astryx-preview`
- **Roles:** ag, district_admin, super_admin · **Kind:** navigation · **Failed cases:** 3 (CRAWL-SU-942558-A, CRAWL-DI-942558-A, CRAWL-AG-942558-A)
- **Steps:** Signed in as super_admin
- **Test data:** `/astryx-preview`
- **Expected:** Page opens (signed_in area)
- **Actual:** final URL /astryx-preview; title 'Page Not Found'; screen says 'Page Not Found'
- **API:** 7 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/super_admin/astryx_preview.jpg`
- **Notes / fix direction:** a page this role should reach did not open (redirected or not-found screen); may be a module switch or missing data for this account

### BUG-049 Page is wider than a 390px phone screen

- **Where:** districts · `/districts`
- **Roles:** ag, district_admin, super_admin · **Kind:** responsive · **Failed cases:** 3 (CRAWL-SU-546969-M, CRAWL-DI-546969-M, CRAWL-AG-546969-M)
- **Steps:** Open /districts as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/districts-m.jpg`

### BUG-050 Page is wider than a 390px phone screen

- **Where:** login-logs · `/admin/login-logs`
- **Roles:** ag, district_admin, super_admin · **Kind:** responsive · **Failed cases:** 3 (CRAWL-SU-449991-M, CRAWL-DI-449991-M, CRAWL-AG-449991-M)
- **Steps:** Open /admin/login-logs as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 400px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/admin_login_logs-m.jpg`

### BUG-051 /api/ag-dashboard/clubs/{id} answers 404 when the page loads

- **Where:** clubs · `/ag-dashboard/clubs/[clubId]`
- **Roles:** ag, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-881293-U, CRAWL-AG-881293-U)
- **Steps:** Open /ag-dashboard/clubs/1 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 1 refused/failed API calls: /api/ag-dashboard/clubs/1 404
- **API:** GET /api/ag-dashboard/clubs/1 404
- **State:** not a bug. Correct answer: club 1 is not in the caller's AG group, and it was not reproduced on the local copy.
- **Evidence:** `qa/evidence/crawl/super_admin/ag_dashboard_clubs_1.jpg`

### BUG-052 Page is wider than a 390px phone screen

- **Where:** district-report · `/districts/[id]/district-report`
- **Roles:** district_admin, super_admin · **Kind:** responsive · **Failed cases:** 2 (CRAWL-SU-478507-M, CRAWL-DI-478507-M)
- **Steps:** Open /districts/1/district-report as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 173px wider than the screen
- **State:** fixed. Already fixed in the working copy: the district report fits 390 px (measured as district admin in round 2).
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_district_report-m.jpg`

### BUG-053 Page is wider than a 390px phone screen

- **Where:** rotary-network · `/clubs/[id]/rotary-network/potential-members`
- **Roles:** district_admin, super_admin · **Kind:** responsive · **Failed cases:** 2 (CRAWL-SU-563586-M, CRAWL-DI-563586-M)
- **Steps:** Open /clubs/1/rotary-network/potential-members as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 5px wider than the screen
- **State:** fixed. Already fixed in the working copy: measured 390 px wide in round 2; earlier listed as 'not fixed' in round1-admin.md.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_rotary_network_potential_members-m.jpg`

### BUG-054 Sign out

- **Where:** Auth · `POST /api/Auth/logout`
- **Roles:** club_admin · **Kind:** session · **Failed cases:** 1 (SEC-AUTHN-003)
- **Steps:** Sign in as QA_TEST_ Club Admin Two; copy the token; POST /api/Auth/logout; call GET /api/Auth/session and GET /api/clubs/31766 with the copied token
- **Expected:** The old token is refused (401) after sign-out
- **Actual:** session before 204, logout 200, session after 204, club read after 200: the token still works for the rest of its 8 hours
- **API:** POST /api/Auth/logout 200; GET /api/Auth/session 204
- **State:** owner decision. Not fixed: ending a token at sign out needs a per-member token version column, a schema change the owner must approve.
- **Evidence:** `qa/security-static.md`
- **Notes / fix direction:** AuthController.cs:104-110: logout does nothing on the server; no token version. Same applies after a password or role change.

### BUG-055 Job run history

- **Where:** Background jobs · `job:(all)`
- **Roles:** super_admin · **Kind:** observability · **Failed cases:** 1 (OBS-JOBS-001)
- **Steps:** Look for a place that records each background job run (database tables matching job / worker / cron / heartbeat; Super Admin screens)
- **Expected:** Each of the 41 jobs leaves a last-run time and result that an admin can see
- **Actual:** No run-history table and no admin screen. If a job stops (for example subscription expiry or scheduled email), nobody is told
- **API:** SQL: show tables like %job% / %worker% / %cron% / %heartbeat% -> only district_rotary_refresh_jobs (a queue, not a run log)
- **State:** owner decision. Not built: job run history needs a new table, a shared job base and a new screen (about 1 to 2 days), so it waits on the owner.
- **Evidence:** `qa/inventory.md`
- **Notes / fix direction:** Add one job_runs table (job, started, finished, ok, message) written by a shared base class, and show it under Super Admin > System.

### BUG-056 District document upload

- **Where:** DistrictModules · `POST /api/districts/{districtId}/documents/upload`
- **Roles:** anon · **Kind:** security · **Failed cases:** 1 (SEC-FILE-002)
- **Steps:** Open the uploaded QA_TEST_ document URLs without signing in
- **Expected:** Member-only documents need a sign-in or a signed link
- **Actual:** All three paths (/Documents/..., /documents/..., /api/Documents/...) answer 200 to a signed-out caller. Protection is only the 8 random characters in the file name
- **API:** GET /Documents/documentsafe/Group484/QA_TEST_ok_ead9504710122026102727AM.pdf 200
- **State:** owner decision. Not changed: documents are public by link on purpose, and signed links would change who can see what.
- **Evidence:** `qa/evidence/authz/upload-probe.json`
- **Notes / fix direction:** Compare with payment proofs, which moved to signed /api/private-files URLs on 4 Dec.

### BUG-057 Own settings saved with missing fields

- **Where:** Member settings · `PUT /api/mobile/member-settings/privacy`
- **Roles:** member · **Kind:** validation · **Failed cases:** 1 (API-SELF-001)
- **Steps:** PUT /api/mobile/member-settings/privacy and /notifications with an empty JSON body {}
- **Test data:** `{}`
- **Expected:** 400, or fields that are not sent stay as they were
- **Actual:** HTTP 200: all four visibility flags and all four notification flags were set to off
- **API:** PUT /api/mobile/member-settings/privacy 200; PUT /api/mobile/member-settings/notifications 200
- **State:** fixed. Fixed: a settings flag that is not sent keeps its stored value.
- **Evidence:** `qa/evidence/authz/sweep-WRITE.jsonl`
- **Notes / fix direction:** An app version that sends only the changed flag would silently switch the others off. The test did this to tester@ and web@ by accident; their values were restored from the backup. Make the DTO fields nullable and update only what is sent (MobileMemberSettingsController.cs:66-120).

### BUG-058 Edit own member record

- **Where:** Members · `PUT /api/Members/{id}`
- **Roles:** club_admin · **Kind:** security · **Failed cases:** 1 (SEC-MASS-001)
- **Steps:** Signed in on the web as a club admin (QA_TEST_ account 2216): GET own record, PUT it back with donorRecognition and rotaryId changed
- **Test data:** `donorRecognition='QA_TEST_ Major Donor', rotaryId='99000001'`
- **Expected:** Locked identity fields are ignored or refused on a self edit (as the app and admin-on-others paths do)
- **Actual:** HTTP 204; both values saved and shown on the next GET (restored afterwards)
- **API:** GET /api/Members/2216 200; PUT /api/Members/2216 204
- **State:** fixed. Fixed: a self edit can no longer change Rotary ID, donor recognition, youth flag or joining date.
- **Evidence:** `qa/evidence/authz/SEC-S-006-008.json`
- **Notes / fix direction:** MembersController.cs:266-282 and 363-369: the lock is skipped for a web self edit. Rotary ID is the Rotary.org match key; donor level is shown as a verified fact. Plain members cannot reach this (no web sign-in, app path is locked), so it needs an admin-type login.

### BUG-059 Content-Security-Policy

- **Where:** Transport and headers · `https://test.rosteronwheels.com`
- **Roles:** anon · **Kind:** security · **Failed cases:** 1 (SEC-HDR-003)
- **Steps:** Read CSP on /admin/login
- **Expected:** script-src without 'unsafe-inline' (nonces or hashes)
- **Actual:** script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'. With the sign-in token in localStorage, any injected inline script can read it
- **State:** not fixed. Not fixed: the API half is done (JSON answers carry a strict policy), but the admin app still allows inline scripts and keeps the token in localStorage; nobody took the admin half.
- **Evidence:** `qa/evidence/authz/headers-admin-login.txt`
- **Notes / fix direction:** Known open item (CSP nonces). It is what turns SEC-FILE-001 and SEC-XSS-001 into session theft.

### BUG-060 Payee refuses a second payee with the same name

- **Where:** accounts · `POST /api/clubs/31753/accounts/vendors`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-ACC-14)
- **Steps:** ROW Test Club admin > Accounts. Add payee with a second payee with the same name
- **Test data:** `{'name': 'QA_TEST_ deep payee 020527'}`
- **Expected:** Refused (400)
- **Actual:** HTTP 200 {'id': 2, 'name': 'QA_TEST_ deep payee 020527', 'email': None, 'phone': None, 'address': None, 'notes': None, 'isActive': True, 'paidThisYear': 0}
- **API:** POST /api/clubs/31753/accounts/vendors 200; POST /api/clubs/31753/accounts/vendors 400; POST /api/clubs/31753/accounts/vendors 400; POST /api/clubs/31753/accounts/vendors 400; POST /api/clubs/31753/accounts/vendors 200
- **State:** fixed. Fixed: a second payee with the same name is refused on create and rename.
- **Evidence:** ``

### BUG-061 Aged balances report includes an open invoice

- **Where:** accounts · `GET /api/clubs/{id}/accounts/reports/aged`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-MEA-09)
- **Steps:** With invoice INV-00004 open (25.00, not yet due): ROW Test Club admin > Accounts > Reports > Aged balances
- **Expected:** QA_TEST_ Member One 25.00 in the not-due column; total 25.00
- **Actual:** Report is empty: rows [], totals all 0, while Invoices > Balances shows 25.00 outstanding for the member.
- **State:** fixed. Fixed by the money fixer: open hand-made invoices are added to the aged balances report; earlier listed as 'not fixed' in round1-api.md.
- **Evidence:** ``
- **Notes / fix direction:** The report is built from membership dues plan fees only; invoices made from items or meals never appear in it.

### BUG-062 Page is wider than a 390px phone screen

- **Where:** admin · `/admin`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-366123-M)
- **Steps:** Open /admin as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/admin-m.jpg`

### BUG-063 Open page by URL (deep link)

- **Where:** ag-reports · `/ag-reports`
- **Roles:** super_admin · **Kind:** navigation · **Failed cases:** 1 (CRAWL-SU-574562-A)
- **Steps:** Signed in as super_admin
- **Test data:** `/ag-reports`
- **Expected:** Page opens (ag area)
- **Actual:** final URL /ag-reports; title ''; screen says 'Access Denied'
- **API:** 7 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/super_admin/ag_reports.jpg`
- **Notes / fix direction:** a page this role should reach did not open (redirected or not-found screen); may be a module switch or missing data for this account

### BUG-064 Protected page refuses this role

- **Where:** announcements · `/clubs/[id]/announcements/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-486583-A)
- **Steps:** Signed in as ag; open /clubs/31753/announcements/add directly
- **Test data:** `/clubs/31753/announcements/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/announcements/add; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_announcements_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-065 Protected page refuses this role

- **Where:** announcements · `/clubs/[id]/announcements`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-913733-A)
- **Steps:** Signed in as ag; open /clubs/31753/announcements directly
- **Test data:** `/clubs/31753/announcements`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/announcements; page rendered with 3 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_announcements.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-066 Page is wider than a 390px phone screen

- **Where:** app-maintenance · `/settings/app-maintenance`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-972124-M)
- **Steps:** Open /settings/app-maintenance as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 553px wider than the screen
- **State:** fixed. Fixed in round 2: App maintenance went from 619 px to 390 px wide.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_app_maintenance-m.jpg`

### BUG-067 The same name a second time

- **Where:** area-of-focus · `/settings/area-of-focus`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-AOF-04)
- **Steps:** Super Admin > /settings/area-of-focus: add 'QA_TEST_ deep aof 015251' again
- **Expected:** Refused as a duplicate
- **Actual:** live rows with this name now=2; calls=['POST /api/area-of-focus 200']; msg='dialog closed'
- **API:** POST /api/area-of-focus 200
- **State:** fixed. Fixed: duplicate names and a negative sort order are refused.
- **Evidence:** `qa/evidence/area-of-focus/DEEP-DST-AOF-04.png`

### BUG-068 Protected page refuses this role

- **Where:** attendance · `/clubs/[id]/attendance/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-511224-A)
- **Steps:** Signed in as ag; open /clubs/31753/attendance/add directly
- **Test data:** `/clubs/31753/attendance/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/attendance/add; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_attendance_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-069 Protected page refuses this role

- **Where:** attendance · `/clubs/[id]/attendance`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-931465-A)
- **Steps:** Signed in as ag; open /clubs/31753/attendance directly
- **Test data:** `/clubs/31753/attendance`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/attendance; page rendered with 5 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_attendance.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-070 Protected page refuses this role

- **Where:** attendance · `/clubs/[id]/attendance/standing`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-519461-A)
- **Steps:** Signed in as ag; open /clubs/31753/attendance/standing directly
- **Test data:** `/clubs/31753/attendance/standing`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/attendance/standing; page rendered with 9 data calls answering 200
- **API:** 14 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_attendance_standing.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-071 Protected page refuses this role

- **Where:** attendance · `/clubs/[id]/attendance/[attendanceId]/edit`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-524774-A)
- **Steps:** Signed in as ag; open /clubs/31753/attendance/standing/edit directly
- **Test data:** `/clubs/31753/attendance/standing/edit`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/attendance/standing/edit; page rendered with 2 data calls answering 200
- **API:** GET /api/clubs/31753/attendance/NaN 400
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_attendance_standing_edit.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-072 Protected page refuses this role

- **Where:** attendance · `/clubs/[id]/attendance/[attendanceId]`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-093682-A)
- **Steps:** Signed in as ag; open /clubs/31753/attendance/standing directly
- **Test data:** `/clubs/31753/attendance/standing`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/attendance/standing; page rendered with 9 data calls answering 200
- **API:** 14 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_attendance_standing.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-073 Page is wider than a 390px phone screen

- **Where:** attendance-qr · `/settings/attendance-qr`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-221221-M)
- **Steps:** Open /settings/attendance-qr as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 553px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_attendance_qr-m.jpg`

### BUG-074 Page is wider than a 390px phone screen

- **Where:** audit-log · `/settings/audit-log`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-826735-M)
- **Steps:** Open /settings/audit-log as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 400px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_audit_log-m.jpg`

### BUG-075 Protected page refuses this role

- **Where:** board-of-directors · `/clubs/[id]/board-of-directors`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-021339-A)
- **Steps:** Signed in as ag; open /clubs/31753/board-of-directors directly
- **Test data:** `/clubs/31753/board-of-directors`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/board-of-directors; page rendered with 5 data calls answering 200
- **API:** 11 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_board_of_directors.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-076 Protected page refuses this role

- **Where:** citation · `/clubs/[id]/citation`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-899876-A)
- **Steps:** Signed in as ag; open /clubs/31753/citation directly
- **Test data:** `/clubs/31753/citation`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/citation; page rendered with 5 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_citation.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-077 Sort order: negative and 11-digit values

- **Where:** citation · `/districts/1/citation/v2`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-CIT-04)
- **Steps:** district_admin > /districts/1/citation/v2: add categories with sort order -5 and 99999999999
- **Test data:** `-5 ; 99999999999`
- **Expected:** Refused with a message (or clamped); never a server error
- **Actual:** calls={'-5': ['POST /api/district-modules/1/citation/categories 200'], '99999999999': ['POST /api/district-modules/1/citation/categories 400']}; stored=[('QA_TEST_ deep cat ord-5 122609', '-5'), ('QA_TEST_ deep cat ord-5 122425', '-5')]
- **API:** POST /api/district-modules/1/citation/categories 400
- **State:** fixed. Fixed: award category sort order must be 0 or more, and one name per district and year.
- **Evidence:** `qa/evidence/citation/DEEP-DST-CIT-04.png`

### BUG-078 The same name a second time

- **Where:** citation · `/districts/1/citation/v2`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-CIT-05)
- **Steps:** district_admin > /districts/1/citation/v2: add 'QA_TEST_ deep cit 122609' again
- **Expected:** Refused as a duplicate
- **Actual:** live rows with this name now=2; calls=['POST /api/district-modules/1/citation/categories 200']; msg='dialog closed'
- **API:** POST /api/district-modules/1/citation/categories 200
- **State:** fixed. Fixed: award category sort order must be 0 or more, and one name per district and year.
- **Evidence:** `qa/evidence/citation/DEEP-DST-CIT-05.png`

### BUG-079 Manual criteria refuses an answer type that does not exist

- **Where:** citation · `POST /api/district-modules/484/citation/manual-criteria`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-26)
- **Steps:** District admin of QA_TEST_9901 > District Awards (citation) setup. Add manual criteria with an answer type that does not exist
- **Test data:** `an answer type that does not exist`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 36, 'message': 'Manual criteria created.'}
- **API:** POST /api/district-modules/484/citation/manual-criteria 400; POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200; DELETE /api/district-modules/484/citation/manual-criteria/33 200; DELETE /api/district-modules/484/citation/manual-criteria/35 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-080 Manual criteria refuses bonus range 50 to 5

- **Where:** citation · `POST /api/district-modules/484/citation/manual-criteria`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-27)
- **Steps:** District admin of QA_TEST_9901 > District Awards (citation) setup. Add manual criteria with bonus range 50 to 5
- **Test data:** `bonus range 50 to 5`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 37, 'message': 'Manual criteria created.'}
- **API:** POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200; POST /api/district-modules/484/citation/manual-criteria 200; DELETE /api/district-modules/484/citation/manual-criteria/33 200; DELETE /api/district-modules/484/citation/manual-criteria/35 200; DELETE /api/district-modules/484/citation/manual-criteria/36 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-081 Auto question refuses an activity that does not exist (999999)

- **Where:** citation · `POST /api/district-modules/484/citation/auto-questions`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-53)
- **Steps:** District admin of QA_TEST_9901 > District Awards > Auto Questions > add with an activity that does not exist (999999)
- **Test data:** `an activity that does not exist (999999)`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 78, 'message': 'Auto question created.'}; saved: True
- **API:** POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/76 200; POST /api/district-modules/484/citation/auto-questions 400; POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/77 200; POST /api/district-modules/484/citation/auto-questions 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-082 Auto question refuses a bonus range of 50 to 5

- **Where:** citation · `POST /api/district-modules/484/citation/auto-questions`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-55)
- **Steps:** District admin of QA_TEST_9901 > District Awards > Auto Questions > add with a bonus range of 50 to 5
- **Test data:** `a bonus range of 50 to 5`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 79, 'message': 'Auto question created.'}; saved: True
- **API:** POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/77 200; POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/78 200; POST /api/district-modules/484/citation/auto-questions 400; POST /api/district-modules/484/citation/auto-questions 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-083 Auto question refuses a year that does not exist

- **Where:** citation · `POST /api/district-modules/484/citation/auto-questions`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CIT-56)
- **Steps:** District admin of QA_TEST_9901 > District Awards > Auto Questions > add with a year that does not exist
- **Test data:** `a year that does not exist`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 80, 'message': 'Auto question created.'}; saved: True
- **API:** POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/78 200; POST /api/district-modules/484/citation/auto-questions 400; POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/79 200; POST /api/district-modules/484/citation/auto-questions 200
- **State:** fixed. Fixed: awards setup now refuses negative points, a wrong bonus range, a category of another district or year, and an unknown answer type, activity or year.
- **Evidence:** ``

### BUG-084 Add an auto question (10 points per item); the same one again

- **Where:** citation · `POST /api/district-modules/484/citation/auto-questions`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-CIT-57)
- **Steps:** District admin of QA_TEST_9901 > Auto Questions > add: QA category, first activity, 10 points; send the same again
- **Expected:** Saved once; the repeat of the same activity in the same category refused
- **Actual:** first HTTP 200; second HTTP 200 {'id': 82, 'message': 'Auto question created.'}; questions for that activity 2
- **API:** POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/79 200; POST /api/district-modules/484/citation/auto-questions 200; DELETE /api/district-modules/484/citation/auto-questions/80 200; POST /api/district-modules/484/citation/auto-questions 200; POST /api/district-modules/484/citation/auto-questions 200
- **State:** fixed. Fixed: the same item twice in one category is refused on create (round 1) and on edit (money); duplicates already stored in older years are left as data; earlier listed as 'owner decision' in round1-api.md.
- **Evidence:** ``

### BUG-085 Page is wider than a 390px phone screen

- **Where:** club-admin-limit · `/settings/club-admin-limit`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-212584-M)
- **Steps:** Open /settings/club-admin-limit as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_club_admin_limit-m.jpg`

### BUG-086 Page is wider than a 390px phone screen

- **Where:** club-dues · `/settings/club-dues`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-961557-M)
- **Steps:** Open /settings/club-dues as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 30px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_club_dues-m.jpg`

### BUG-087 Create refuses empty Purpose

- **Where:** club-dues · `POST /api/club-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CDU-07)
- **Steps:** Super Admin > Settings > District Dues. The wizard's create request for QA_TEST_9901 with empty Purpose
- **Test data:** `{'Purpose': ''}`
- **Expected:** Refused (400) with a clear message
- **Actual:** HTTP 200 {'id': 13}; row saved: True            | NULL          | | +----------------------+------------------+---------------+
- **API:** POST /api/club-dues 400; POST /api/club-dues 200; PATCH /api/club-dues/12/toggle-active 200; DELETE /api/club-dues/12 500; POST /api/club-dues 400; POST /api/club-dues 200
- **State:** fixed. Fixed: district dues need a purpose.
- **Evidence:** ``

### BUG-088 Create refuses approver email 'not-an-email'

- **Where:** club-dues · `POST /api/club-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CDU-08)
- **Steps:** Super Admin > Settings > District Dues. The wizard's create request for QA_TEST_9901 with approver email 'not-an-email'
- **Test data:** `{'ApproverEmail': 'not-an-email'}`
- **Expected:** Refused (400) with a clear message
- **Actual:** HTTP 200 {'id': 14}; row saved: True cdues  | not-an-email  | | +----------------------+----------------------+---------------+
- **API:** DELETE /api/club-dues/12 500; POST /api/club-dues 400; POST /api/club-dues 200; PATCH /api/club-dues/13/toggle-active 200; DELETE /api/club-dues/13 500; POST /api/club-dues 200
- **State:** fixed. Fixed: CC and approver emails are checked on the server.
- **Evidence:** ``

### BUG-089 Clubs page for a plan in a district that is not synced from Rotary.org

- **Where:** club-dues · `/settings/club-dues/[id]/clubs`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-CDU-41)
- **Steps:** Super Admin > District Dues > Clubs of the QA plan; tick 'Include non-synced clubs'
- **Expected:** The two billed clubs are listed (the API bills them: 47.50)
- **Actual:** With the box ticked the table still says 'No clubs match these filters' and the cards read 0 / 0, while the district admin page and the report bill both clubs (4 members, $47.5). The district page says each club 'has no members to bill: sync this club first' and in the same view totals $47.5 to bill.
- **API:** see steps
- **State:** not a bug. The test script unticked 'Include non-synced clubs', which is ticked when the page opens. The page is correct.
- **Evidence:** ``
- **Notes / fix direction:** Seen on the QA district only (no Rotary.org sync there); numbers on the two screens disagree.

### BUG-090 Page is wider than a 390px phone screen

- **Where:** club-email-credits · `/settings/club-email-credits`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-350423-M)
- **Steps:** Open /settings/club-email-credits as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_club_email_credits-m.jpg`

### BUG-091 Page is wider than a 390px phone screen

- **Where:** club-leadership · `/settings/club-leadership`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-480627-M)
- **Steps:** Open /settings/club-leadership as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_club_leadership-m.jpg`

### BUG-092 Protected page refuses this role

- **Where:** club-monthly-report · `/clubs/[id]/club-monthly-report`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-587785-A)
- **Steps:** Signed in as ag; open /clubs/31753/club-monthly-report directly
- **Test data:** `/clubs/31753/club-monthly-report`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/club-monthly-report; page rendered with 4 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_club_monthly_report.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-093 Preview: Download PDF

- **Where:** club-monthly-report · `/clubs/[id]/club-monthly-report/v3/[yearId]/[month]/preview`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-CMR-05)
- **Steps:** August 2026 preview of ROW Test Club; press 'Download PDF' and wait up to 45 seconds
- **Expected:** A PDF / Word file of the report downloads
- **Actual:** Re-checked by hand (screenshot qa/evidence/club-monthly-report/DEEP-DST-CMR-05.png): the draft preview shows only 'Back to the report' and 'Upload to District'. The 'Download PDF' and 'Download Word' buttons are in the page but hidden, so a club admin cannot download the month before uploading it to the district.
- **API:** no write call
- **State:** owner decision. Not changed: the Download buttons are hidden on the draft preview on purpose (code note of 2 Dec), so showing them again is the owner's call.
- **Evidence:** `qa/evidence/club-monthly-report/DEEP-DST-CMR-05.png`

### BUG-094 Preview: Download Word

- **Where:** club-monthly-report · `/clubs/[id]/club-monthly-report/v3/[yearId]/[month]/preview`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-CMR-06)
- **Steps:** August 2026 preview of ROW Test Club; press 'Download Word' and wait up to 45 seconds
- **Expected:** A PDF / Word file of the report downloads
- **Actual:** Same as CMR-05: 'Download Word' is in the page but hidden on the draft preview.
- **API:** no write call
- **State:** owner decision. Not changed: the Download buttons are hidden on the draft preview on purpose (code note of 2 Dec), so showing them again is the owner's call.
- **Evidence:** `qa/evidence/club-monthly-report/DEEP-DST-CMR-06.png`

### BUG-095 A meeting recorded in Attendance reaches the month's report

- **Where:** club-monthly-report · `/clubs/31753/club-monthly-report/v3/47/12`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-CMR-02)
- **Steps:** Attendance: record a meeting on 8 Dec with 2 members present (POST /api/clubs/31753/attendance); reopen the December report
- **Test data:** `QA_TEST_ deep CMR 125243`
- **Expected:** The report's Meetings count and attendance figure include it (competitor feature: monthly report to district from recorded attendance)
- **Actual:** attendance saved HTTP 200 rows [{'id': '755'}]; report meetings before 0, after 0; detail changed False; page: December 2026 report Sync from Rotary.org Not synced from Rotary.org yet Assistant Governor ROW Test AG District upload Not yet Members now 9 Meetings 0 No meetings yet Foundation – CMR entries, not s
- **API:** POST /api/clubs/31753/monthly-reports/init/47/12 200; POST /api/clubs/31753/monthly-reports/init/47/12 200
- **State:** owner decision. Not changed: a recorded session feeds the report's attendance figure only, and counting it as a meeting is a new rule for the owner to decide.
- **Evidence:** `qa/evidence/club-monthly-report/DEEP-MTG-CMR-02.png`

### BUG-096 Protected page refuses this role

- **Where:** club-service · `/clubs/[id]/club-service/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-826912-A)
- **Steps:** Signed in as ag; open /clubs/31753/club-service/add directly
- **Test data:** `/clubs/31753/club-service/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/club-service/add; page rendered with 2 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_club_service_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-097 Protected page refuses this role

- **Where:** club-service · `/clubs/[id]/club-service`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-331306-A)
- **Steps:** Signed in as ag; open /clubs/31753/club-service directly
- **Test data:** `/clubs/31753/club-service`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/club-service; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_club_service.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-098 Page is wider than a 390px phone screen

- **Where:** club-subscription · `/settings/club-subscription`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-820744-M)
- **Steps:** Open /settings/club-subscription as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_club_subscription-m.jpg`

### BUG-099 Page is wider than a 390px phone screen

- **Where:** club-websites · `/settings/club-websites`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-591217-M)
- **Steps:** Open /settings/club-websites as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_club_websites-m.jpg`

### BUG-100 Over-long name, a member of another club and a duplicate name are refused

- **Where:** committees · `POST /api/clubs/31753/sub-groups`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MTG-COM-04)
- **Steps:** POST /api/clubs/31753/sub-groups with each
- **Expected:** 400 each; nothing saved
- **Actual:** {'220 character name': "400 {'type': 'https://tools.ietf.org/html/rfc9110#section-15.5.1', 'title'", 'member of another club (id 1)': "400 {'message': 'Every member must belong to this club.'}", 'same name again': "200 {'id': 1067, 'clubId': 31753, 'yearId': 47, 'yearLabel': '2026-27', 'g"}; extra rows saved (then deleted) 1
- **API:** POST /api/clubs/31753/sub-groups 200
- **State:** fixed. Fixed on create: two committees with the same name and year are refused.
- **Evidence:** `qa/evidence/committees/DEEP-MTG-COM-04.png`

### BUG-101 Add Credits refuses zero credits

- **Where:** credit-management · `POST /api/credit-management`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CRE-02)
- **Steps:** Super Admin > Settings > Wallet > Offline. The Add Credit request for district QA_TEST_9901 with zero credits
- **Test data:** `{'CreditCount': 0}`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 5, 'message': 'Credit added successfully.'}; row saved: True
- **API:** POST /api/auth/login 200; POST /api/credit-management 200; DELETE /api/credit-management/4 200; POST /api/credit-management 200
- **State:** fixed. Fixed: Add Credits accepts 1 to 10,000,000 credits, no past expiry, and only a district or club that exists.
- **Evidence:** ``

### BUG-102 Add Credits refuses an absurd count 2000000000

- **Where:** credit-management · `POST /api/credit-management`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CRE-04)
- **Steps:** Super Admin > Settings > Wallet > Offline. The Add Credit request for district QA_TEST_9901 with an absurd count 2000000000
- **Test data:** `{'CreditCount': 2000000000}`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 6, 'message': 'Credit added successfully.'}; row saved: True
- **API:** POST /api/credit-management 200; DELETE /api/credit-management/4 200; POST /api/credit-management 200; DELETE /api/credit-management/5 200; POST /api/credit-management 400; POST /api/credit-management 200
- **State:** fixed. Fixed: Add Credits accepts 1 to 10,000,000 credits, no past expiry, and only a district or club that exists.
- **Evidence:** ``

### BUG-103 Add Credits refuses an expiry date in the past

- **Where:** credit-management · `POST /api/credit-management`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CRE-05)
- **Steps:** Super Admin > Settings > Wallet > Offline. The Add Credit request for district QA_TEST_9901 with an expiry date in the past
- **Test data:** `{'ToDate': '2020-01-01'}`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 7, 'message': 'Credit added successfully.'}; row saved: True
- **API:** POST /api/credit-management 200; DELETE /api/credit-management/5 200; POST /api/credit-management 400; POST /api/credit-management 200; DELETE /api/credit-management/6 200; POST /api/credit-management 200
- **State:** fixed. Fixed: Add Credits accepts 1 to 10,000,000 credits, no past expiry, and only a district or club that exists.
- **Evidence:** ``

### BUG-104 A pack saved with a past expiry date can be corrected or deleted

- **Where:** credit-management · `DELETE /api/credit-management/{id}`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-CRE-28)
- **Steps:** Super Admin > Settings > Wallet > Offline. The pack that was accepted with expiry 01/01/2020 (row CRE-05, id 7): Edit, then Delete
- **Expected:** A mistyped pack can be fixed or removed
- **Actual:** delete HTTP 400 {'message': 'Cannot delete an expired or inactive credit pack.'}; edit HTTP 400 {'message': 'Cannot edit an expired or inactive credit pack.'}
- **API:** POST /api/credit-management/9/deduct 400; POST /api/credit-management/9/deduct 400; POST /api/credit-management/9/deduct 200; DELETE /api/credit-management/9 400; DELETE /api/credit-management/7 400; PUT /api/credit-management/7 400
- **State:** owner decision. Delete of an unused expired pack is fixed (money); editing one stays refused until the owner decides, because an edit would bring expired credits back to life; earlier listed as 'not fixed' in round1-api.md.
- **Evidence:** ``
- **Notes / fix direction:** Left behind: this pack stays in QA district 484 because neither Edit nor Delete is allowed on it.

### BUG-105 Deleted credit packs leave the All email credits report

- **Where:** credit-management · `/settings/wallet`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-SUB-09)
- **Steps:** Add a pack for the QA district, delete it, reload Super Admin > Settings > Wallet
- **Expected:** A deleted pack is not counted in 'Email credits in total' and not listed
- **Actual:** Deleted packs stay listed and counted: after the QA packs (-50, 0, 2,000,000,000, 50, 5) were deleted the page total reads 2,000,003,768 instead of 3,633; a pack added for district id 99999999 (does not exist) is listed too.
- **State:** fixed. Fixed: entries of a deleted credit pack are left out of the wallet report.
- **Evidence:** `qa/evidence/subscriptions/DEEP-MNY-SUB-08.png`
- **Notes / fix direction:** Left behind: club_credit_offline_log rows 5-12 (QA district 484 and district id 99999999) keep showing on this Super Admin page until removed in the database.

### BUG-106 Page is wider than a 390px phone screen

- **Where:** cross-district-access · `/settings/cross-district-access`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-740001-M)
- **Steps:** Open /settings/cross-district-access as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_cross_district_access-m.jpg`

### BUG-107 Grantee can reach the granted district in the admin screens

- **Where:** cross-district-access · `/settings/cross-district-access`
- **Roles:** QA_DA2 · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-XDA-05)
- **Steps:** Sign in as QA_DA2; look for district 5657 on the dashboard / district switcher; open /districts/483/announcements/v2
- **Expected:** The granted district is offered somewhere and its pages open read only
- **Actual:** '5657' on dashboard=False; header controls=['', '', 'English', '2026-27', 'QD\nQA_TEST_ District Admin Two\nDistrict Admin']; /districts/483/announcements/v2 shows: Ctrl L / DISTRICT DASHBOARD / District QA_TEST_9901 / Email / 0 / English / 2026-27 / QD / QA_TEST_ District Admin Two / District Admin / Overview / Members & Clubs / Goals & Awards / Club Reporting / Projects & Events /; api=[]
- **API:** POST /api/auth/login 200
- **State:** owner decision. A screen for the cross-district grantee is a feature choice for the owner.
- **Evidence:** `qa/evidence/cross-district-access/DEEP-DST-XDA-05.png`
- **Notes / fix direction:** Re-checked: the grant works on the API (case XDA-04) but the web admin has no place where the grantee can pick the granted district: no entry in the header, the dashboard or the district switcher, and /districts/483/... shows the grantee's own district shell. Unsure whether a screen for the grantee is planned for the app only.

### BUG-108 Page is wider than a 390px phone screen

- **Where:** currency · `/settings/currency`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-811974-M)
- **Steps:** Open /settings/currency as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 400px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_currency-m.jpg`

### BUG-109 Protected page refuses this role

- **Where:** dashboard · `/clubs/[id]/dashboard`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-048678-A)
- **Steps:** Signed in as ag; open /clubs/31753/dashboard directly
- **Test data:** `/clubs/31753/dashboard`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/dashboard; page rendered with 4 data calls answering 200
- **API:** GET /api/credit-management/club/31753/balance 403
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_dashboard.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-110 Page is wider than a 390px phone screen

- **Where:** designations · `/settings/designations`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-987773-M)
- **Steps:** Open /settings/designations as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_designations-m.jpg`

### BUG-111 Page is wider than a 390px phone screen

- **Where:** disha-goals · `/disha-goals`
- **Roles:** ag · **Kind:** responsive · **Failed cases:** 1 (CRAWL-AG-205299-M)
- **Steps:** Open /disha-goals as ag; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 5px wider than the screen
- **State:** not a bug. This address redirects everyone to Global Search (3 Dec), so no role can open it. The width was measured on an error page.
- **Evidence:** `qa/evidence/crawl/ag/disha_goals-m.jpg`

### BUG-112 Server checks on mobile, text length and year

- **Where:** district-committee · `/district-admin-dashboard/district-committee/committee`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-DCM-04)
- **Steps:** District admin 5656 > Members & Clubs > District Committee: replay the create call as the district admin with: letters as mobile; 40 digit mobile; 320 character designation; a Rotary year that does not exist
- **Expected:** Each refused with 400 and a message; nothing stored
- **Actual:** mobile with letters: 200 {'id': 195, 'message': 'Committee member added.'}; mobile of 40 digits: 400 {'type': 'https://tools.ietf.org/html/rfc9110#section-15.5.1; designation of 320 characters: 400 {'type': 'https://tools.ietf.org/html/rfc9110#section-15.5.1; year that does not exist: 200 {'id': 196, 'message': 'Committee member added.'}; rows stored=[('196', '5550109999', '99999', 20), ('195', 'abc-not-a-phone', '47', 20)]
- **API:** no write call
- **State:** fixed. Fixed: committee member mobile follows the phone rule and an unknown year answers 400.
- **Evidence:** ``

### BUG-113 Edit a group member (designation with script text, mobile with letters)

- **Where:** district-committee · `/district-admin-dashboard/district-committee/groups/[id]`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-DCG-14)
- **Steps:** District admin > District Committee > open QA group: Edit member B: designation = 'QA_TEST_ Secretary' + script text, mobile 'abc123', save; reopen the group
- **Expected:** Designation saved and shown as text; letters in the mobile refused or not typed
- **Actual:** calls=['PUT /api/districts/1/committee/groups/498/members/2152 200']; message='Success  Member updated.  OK'; mobile field held 'abc123'; designation shown=True; 'abc123' shown in list=True; injected elements=0
- **API:** PUT /api/districts/1/committee/groups/498/members/2152 200
- **State:** fixed. Already fixed by round 1: group members use the same phone rule (mobile abc123 answers 400).
- **Evidence:** ``
- **Notes / fix direction:** Re-checked twice: mobile 'abc123' is saved and shown in the member list. Script text in the designation is stored and shown as text (nothing runs). Same weakness as DCM-04.

### BUG-114 Page is wider than a 390px phone screen

- **Where:** district-email-credits · `/settings/district-email-credits`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-694631-M)
- **Steps:** Open /settings/district-email-credits as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_district_email_credits-m.jpg`

### BUG-115 Page is wider than a 390px phone screen

- **Where:** district-governor · `/settings/district-governor`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-431801-M)
- **Steps:** Open /settings/district-governor as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_district_governor-m.jpg`

### BUG-116 Page is wider than a 390px phone screen

- **Where:** district-performance-report · `/settings/district-performance-report`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-550447-M)
- **Steps:** Open /settings/district-performance-report as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_district_performance_report-m.jpg`

### BUG-117 Page is wider than a 390px phone screen

- **Where:** district-subscription · `/settings/district-subscription`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-852768-M)
- **Steps:** Open /settings/district-subscription as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_district_subscription-m.jpg`

### BUG-118 Page is wider than a 390px phone screen

- **Where:** district-themes · `/settings/district-themes`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-709711-M)
- **Steps:** Open /settings/district-themes as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_district_themes-m.jpg`

### BUG-119 Page is wider than a 390px phone screen

- **Where:** district-websites · `/settings/district-websites`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-708055-M)
- **Steps:** Open /settings/district-websites as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 909px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_district_websites-m.jpg`

### BUG-120 Protected page refuses this role

- **Where:** documents · `/clubs/[id]/documents/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-616847-A)
- **Steps:** Signed in as ag; open /clubs/31753/documents/add directly
- **Test data:** `/clubs/31753/documents/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/documents/add; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_documents_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-121 Protected page refuses this role

- **Where:** documents · `/clubs/[id]/documents`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-458134-A)
- **Steps:** Signed in as ag; open /clubs/31753/documents directly
- **Test data:** `/clubs/31753/documents`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/documents; page rendered with 3 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_documents.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-122 Page is wider than a 390px phone screen

- **Where:** editions · `/settings/editions`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-606879-M)
- **Steps:** Open /settings/editions as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 183px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_editions-m.jpg`

### BUG-123 Email log: the time shown is 5.5 hours ahead (stored in server time, sent out as UTC)

- **Where:** email-log · `/club-admin-dashboard/email-log`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-ELG-01)
- **Steps:** Signed in as the ROW Test Club admin. Open the email log; take the first row; compare its time with the stored value and with the real time of the send
- **Expected:** The time shown is the real time of the send in the viewer's zone
- **Actual:** screen row: ['Dec 11, 2026, 06:04 PM', 'Sent', 'qa+ag+1@kaizeninfotech.com']; API sentAt: 2026-12-11T12:34:43Z; stored sent_at: 2026-12-11 12:34:43; database clock now: 2026-12-11 13:30:18 against UTC 2026-12-11 08:00:18. The row is written with the database's NOW(), which on this server is India time, but the API hands the same digits out marked as UTC ('Z'), so a browser in India adds 5:30 again and shows a time in the future; a viewer elsewhere is also 5:30 off. Stored-value fault (EmailService writes NOW(), the rest of the system stores UTC), not a display fault.
- **API:** no write call
- **State:** fixed. Fixed for new rows: the email log is written in UTC; rows written before the deploy stay 5.5 hours ahead until the owner runs the correction script.
- **Evidence:** `qa/evidence/email-log/DEEP-COM-ELG-01.png`
- **Notes / fix direction:** re-checked 11 Dec against the database: real, a stored-value fault. email_log.sent_at holds server (India) time written by NOW(); the API marks it as UTC.

### BUG-124 Page is wider than a 390px phone screen

- **Where:** event-masters · `/settings/event-masters`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-892685-M)
- **Steps:** Open /settings/event-masters as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 30px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_event_masters-m.jpg`

### BUG-125 Browser refresh

- **Where:** event-payment-links · `/clubs/[id]/event-payment-links/v2/edit`
- **Roles:** club_admin · **Kind:** state · **Failed cases:** 1 (UI-TC-09311-00239)
- **Steps:** Open /clubs/1/event-payment-links/v2/edit; press refresh
- **Expected:** Same page reloads signed in, no error
- **Actual:** url after refresh: /clubs/1/event-payment-links/v2?yearId=47; server errors: none; error text: none
- **API:** GET /api/dashboard/resolve-landing 200; GET /api/club-admin-dashboard/available-years 200; GET /api/dashboard/resolve-landing 200; GET /api/rotary-years 200; GET /api/event-payment-links 200; GET /api/club-admin-dashboard/available-years 200
- **State:** not a bug. By design: /settings and an edit address without an id forward to their list.
- **Evidence:** `qa/evidence/crawl/club_tcv/clubs_1_event_payment_links_v2_edit.jpg`
- **Notes / fix direction:** Thane City View club dashboard opened as Super Admin through Global Search > Open. 

### BUG-126 Payment link refuses no registration type at all

- **Where:** event-payment-links · `POST /api/event-payment-links/create-full`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-EPL-07)
- **Steps:** Super Admin > Settings > Event Payment Links. The wizard's final request for QA_TEST_ Club A with no registration type at all
- **Test data:** `no registration type at all`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 5, 'message': 'Payment link created successfully.'}; saved: True
- **API:** DELETE /api/event-payment-links/3 500; POST /api/event-payment-links/create-full 400; POST /api/event-payment-links/create-full 400; POST /api/event-payment-links/create-full 400; POST /api/event-payment-links/create-full 400; POST /api/event-payment-links/create-full 200
- **State:** fixed. Fixed: a payment link needs a title and at least one registration type.
- **Evidence:** ``

### BUG-127 Page is wider than a 390px phone screen

- **Where:** features · `/settings/features`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-114474-M)
- **Steps:** Open /settings/features as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 183px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_features-m.jpg`

### BUG-128 Page is wider than a 390px phone screen

- **Where:** funding · `/settings/funding`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-231601-M)
- **Steps:** Open /settings/funding as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_funding-m.jpg`

### BUG-129 First editable target: negative, letters, 14 digits

- **Where:** goal-setting · `/district-admin-dashboard/goal-setting`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-GOL-02)
- **Steps:** District admin 5656 > Goals & Awards > District Goal Setting: type -5, abc, 99999999999999 in the first editable target (was 120) and press Save goals each time
- **Test data:** `-5 / abc / 99999999999999`
- **Expected:** Refused or not accepted by the box; nothing negative or absurd stored; no server error
- **Actual:** (typed value kept by the box, calls, message) per try={'-5': ('5', ['POST /api/goal-setting/districts/1 200'], 'Saved  Goals saved successfully.  OK'), 'abc': ('', ['POST /api/goal-setting/districts/1 200'], 'Saved  Goals saved successfully.  OK'), '99999999999999': ('99999999999999', ['POST /api/goal-setting/districts/1 200'], 'Saved  Goals saved successfully.  OK')}; rows changed in goal_entries={'604': (('2', '120.00', ''), ('2', '99999999999999.00', ''))}
- **API:** POST /api/goal-setting/districts/1 200
- **State:** fixed. Fixed: a goal target must be between 0 and 999,999,999.99.
- **Evidence:** `qa/evidence/goal-setting/DEEP-DST-GOL-02.png`

### BUG-130 Target refuses negative, huge, letters and script text

- **Where:** goal-setting · `/club-admin-dashboard/goal-setting`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-CGL-03)
- **Steps:** Club admin (ROW Test Club) > Goals > Goal Setting: type -5, 99999999999999, abc and script text in the target and Save goals
- **Expected:** Each refused or not typed; nothing bad stored; no server error
- **Actual:** results={"-5": {"typed": "5", "calls": ["POST /api/goal-setting/clubs/1 200"], "msg": "Saved  Goals saved successfully.  OK"}, "99999999999999": {"typed": "99999999999999", "calls": ["POST /api/goal-setting/clubs/1 200"], "msg": "Saved  Goals saved successfully.  OK"}, "abc": {"typed": "", "calls": ["POST /api/goal-setting/clubs/1 200"], "msg": "Saved  Goals saved successfully.  OK"}, "<img src=x onerror=alert(1)>": {"typed": "1", "calls": [], "msg": ""}}; rows changed since valid save={"743": {"touched": true}, "769": {"NumericValue": ["7.00", "NULL"]}}
- **API:** no write call
- **State:** fixed. Fixed: club and district goal targets have a ceiling of 999,999,999 and refuse negatives.
- **Evidence:** ``
- **Notes / fix direction:** Re-checked by hand: target 99999999999999 is saved ('Goals saved successfully'), stored as 99999999999999.00 (goal_entries 769) and the tile reads '10 of 99,999,999,999,999'. Minus sign and letters cannot be typed. Same weakness as GOL-02. Value cleared afterwards. The district-set goal field refuses the same value (case DSG-03, 400).

### BUG-131 Page is wider than a 390px phone screen

- **Where:** help-centre · `/settings/help-centre`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-615421-M)
- **Steps:** Open /settings/help-centre as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 400px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_help_centre-m.jpg`

### BUG-132 Protected page refuses this role

- **Where:** international-service · `/clubs/[id]/international-service/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-953933-A)
- **Steps:** Signed in as ag; open /clubs/31753/international-service/add directly
- **Test data:** `/clubs/31753/international-service/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/international-service/add; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_international_service_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-133 Protected page refuses this role

- **Where:** international-service · `/clubs/[id]/international-service`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-154416-A)
- **Steps:** Signed in as ag; open /clubs/31753/international-service directly
- **Test data:** `/clubs/31753/international-service`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/international-service; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_international_service.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-134 Protected page refuses this role

- **Where:** invoices · `/clubs/[id]/invoices`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-517455-A)
- **Steps:** Signed in as ag; open /clubs/31753/invoices directly
- **Test data:** `/clubs/31753/invoices`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/invoices; page rendered with 2 data calls answering 200
- **API:** GET /api/clubs/31753/invoices 403; GET /api/clubs/31753/invoices/balances 403; GET /api/clubs/31753/invoices/products 403; GET /api/clubs/31753/invoices/receipts 403
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_invoices.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-135 Page is wider than a 390px phone screen

- **Where:** login-announcement · `/settings/login-announcement`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-565812-M)
- **Steps:** Open /settings/login-announcement as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 553px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_login_announcement-m.jpg`

### BUG-136 Mass email appears in the Email log

- **Where:** mass-emails · `/club-admin-dashboard/email-log`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-MAS-25)
- **Steps:** Signed in as the ROW Test Club admin. Send a mass email to the QA member; SQL on email_log (no row with the subject; no mass email type among the log's types)
- **Expected:** The sent mass email is listed in the club's Email log
- **Actual:** email_log has no row for the mass email sent at 20:18 UTC (types present: Sync Report, Other, Reminder, Password Reset, Welcome, Club Website, OTP, Attachment). The send is only visible on the mass email's own screen.
- **API:** no write call
- **State:** owner decision. By design today: mass emails keep their own delivery record, and listing them in the Email log is a new feature for the owner to decide.
- **Evidence:** ``

### BUG-137 District sent email: figures shown; no 'resend to those who did not open'

- **Where:** mass-emails · `/district-admin-dashboard/quick-links/mass-email/776`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-DME-08)
- **Steps:** Signed in as the district 5656 admin. Open the sent QA district email (1 QA recipient); read the figures; look for 'Resend to those who did not open'
- **Expected:** Delivered / Opened / Clicked / Bounced shown and equal to the API; a resend-to-non-openers action as on the club screen (DEEP-COM-MAS-26)
- **Actual:** screen: Delivery and engagement Delivered 100% 1 Opened 0% 0 Clicked 0% 0 Bounced or spam 0 Skipped 0 MEMBER LANGUAGE RESULT OPENS CLICKS QA_TEST_ deep contact 130332 qa+contact+130332@kaizeninfotech.com - Delivered 0 0 Recipients (1) NAM; API: sent 1, opened 0, clicked 0; buttons on the screen: ['Back']
- **API:** no write call
- **State:** fixed. Fixed in the API: district non-opener count and resend calls were added; the resend card is on the district sent-email pages in the working copy (seen in code, no fixer table lists the screen).
- **Evidence:** `qa/evidence/mass-emails/DEEP-COM-DME-08.png`
- **Notes / fix direction:** re-checked 11 Dec: real. Delivered / Opened / Clicked / Bounced figures are shown and match the API. But the district sent-email screen has only a Back button, and the district API has no resend-non-openers address (only the club controller has it). Club screen has the action (DEEP-COM-MAS-26).

### BUG-138 District rule refuses 0, negative, 99 and text

- **Where:** meeting-compliance · `/district-admin-dashboard/meeting-compliance`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MTG-CMP-02)
- **Steps:** District rule: 0, -3, 99, abc; Save rule each
- **Expected:** Refused; rule unchanged
- **Actual:** {'0': 'SAVED ', '-3': 'refused ', '99': 'refused ', 'abc': 'refused '}; rule before '2', now '2'
- **State:** not a bug. Not a bug: 0 to 31 is the written rule for the district meeting count.
- **Evidence:** `qa/evidence/meeting-compliance/DEEP-MTG-CMP-02.png`

### BUG-139 Protected page refuses this role

- **Where:** members · `/clubs/[id]/members`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-649172-A)
- **Steps:** Signed in as ag; open /clubs/31753/members directly
- **Test data:** `/clubs/31753/members`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/members; page rendered with 4 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_members.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-140 Add member entry point

- **Where:** members · `/clubs/[id]/members`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-MBR-01)
- **Steps:** Signed in as the ROW Test Club admin. Open /clubs/31753/members and Dashboard > Membership > Directory; look for an Add member button
- **Expected:** An Add member button for the club's manager
- **Actual:** 'Add member' on /clubs/31753/members: False; on Membership Directory: False. Form is reachable only by address /members/new-v2?clubId= when absent.
- **API:** POST /api/auth/login 200
- **State:** owner decision. Whether a club admin may add members is the owner's call; round 2 only closed the form address to club admins so it matches the hidden button; round2-admin.md says 'fixed': The add-member form address is closed to club admins like the hidden button (round 2).
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBR-01.png`

### BUG-141 Club admin adds a member

- **Where:** members · `/members/new-v2?clubId=31753`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-MBR-06)
- **Steps:** Signed in as the ROW Test Club admin. As club admin: fill every field of /members/new-v2?clubId=31753; Save Member
- **Test data:** `QA TEST deep member abedfg`
- **Expected:** Either the club admin can add a member, or the form is not offered at all
- **Actual:** The whole form can be filled, then Save answers: 'Error |  | Only SuperAdmin can add members to the directory. |  | OK'; calls: ['POST /api/members 403']. No Add member button exists for a club admin either, so a club cannot add its own member in ROW; only Super Admin can.
- **API:** POST /api/members 403
- **State:** owner decision. Whether a club admin may add members is the owner's call; round 2 only closed the form address to club admins so it matches the hidden button.
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBR-06.png`

### BUG-142 List: quick filter, grid view, search by Rotary ID, script text in search

- **Where:** members · `/clubs/[id]/members`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-MBR-12)
- **Steps:** Signed in as the ROW Test Club admin. Quick filter with no match; Grid view; search the Rotary ID; search script text
- **Expected:** Empty state for no match; grid shows members; Rotary ID finds the member; script text gives an empty list
- **Actual:** no-match text: 's page. Nobody here matches "zzzz-no-such". Clear it, or use the search box to look across the whole club.\n\nClear filter'; grid ok: True; found by Rotary ID: False; after script search: 'obody matches "<img src=x onerror=alert(1)>". Try a different search term or clear it.\n\nClear search'
- **API:** PUT /api/members/2221 204
- **State:** fixed. Fixed: the member list search also matches email and Rotary ID.
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBR-12.png`

### BUG-143 List: search by name, email and Rotary ID

- **Where:** members · `/clubs/[id]/members`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-MBX-12)
- **Steps:** Signed in as the ROW Test Club admin. The search box says 'Name, email or Rotary ID, then Enter': search the QA member's name, mobile, email, Rotary ID, then script text
- **Test data:** `qa+deep+mem+014356@kaizeninfotech.com / 990014356`
- **Expected:** Found by name, by email and by Rotary ID; script text finds nobody
- **Actual:** member found by: {'name': True, 'mobile': True, 'email': False, 'Rotary ID': False, 'script text': False}. The API (GET /api/clubs/31753/members?search=) matches name and mobile only.
- **API:** no write call
- **State:** fixed. Fixed: the member list search also matches email and Rotary ID.
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBX-12.png`

### BUG-144 List: search by name, email and Rotary ID

- **Where:** members · `/clubs/[id]/members`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-MBXT-12)
- **Steps:** Thane City View opened as Super Admin through Global Search > Open. The search box says 'Name, email or Rotary ID, then Enter': search the QA member's name, mobile, email, Rotary ID, then script text
- **Test data:** `qa+deep+mem+015217t@kaizeninfotech.com / 990015217`
- **Expected:** Found by name, by email and by Rotary ID; script text finds nobody
- **Actual:** member found by: {'name': True, 'mobile': True, 'email': False, 'Rotary ID': False, 'script text': False}. The API (GET /api/clubs/1/members?search=) matches name and mobile only.
- **API:** no write call
- **State:** fixed. Fixed by round 1 in the shared member search: email and Rotary ID are matched.
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBXT-12.png`

### BUG-145 Club admin removes a member

- **Where:** members · `/clubs/[id]/members`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-MBD-01)
- **Steps:** Signed in as the ROW Test Club admin. As club admin: look for the row menu (Edit / Remove) on the members list
- **Expected:** The club's manager can remove a member, or it is clearly a Super Admin only task
- **Actual:** row menu for the club admin: none (the list is read-only for a club admin; only Super Admin gets Edit / Make Admin / Remove); remove call on a non-existent member answers 204 
- **API:** POST /api/auth/login 200; DELETE /api/clubs/31753/members/0 204
- **State:** owner decision. Whether a club admin may remove members is the owner's call; modules-api.md says 'fixed': Removing a member who does not exist now answers 404 instead of 204 (modules).
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBD-01.png`

### BUG-146 Board: over-long name and wrong mobile sent to the server

- **Where:** members · `/api/clubs/{id}/board-of-directors`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-SRV-01)
- **Steps:** Signed in as the ROW Test Club admin; the same save calls the forms make, sent with bad values (the input boxes have no limit, so the form sends them as typed). Save a non-member director with a 350-character name; with letters as the mobile; with a 45-digit mobile
- **Expected:** Each refused (400) with a message a user can read; nothing saved
- **Actual:** Real: a non-member director is saved with letters as the mobile number (200, row made, deleted again; seen on two runs). The 350-character name and the 45-digit mobile are refused (400). board: 350-character non-member name: 400 {"type":"https://tools.ietf.org/html/rfc9110#section-15.5.1","title":"One or more validation errors occurred.","status":400,"errors":{"NonMemberName":["The field NonMembe || board: letters in mobile: 200 {"id":4851} -> SAVED row 4851 (deleted again: 200) || board: 45-digit mobile: 400 {"type":"https://tools.ietf.org/html/rfc9110#section-15.5.1","title":"One or more validation errors occurred.","status":400,"errors":{"NonMemberMobile":["The field NonMem
- **API:** POST /api/clubs/31753/board-of-directors 200; DELETE /api/clubs/31753/board-of-directors/4851 200; POST /api/clubs/31753/board-of-directors 400; POST /api/clubs/31753/sub-groups 400; POST /api/clubs/31753/weblinks 400; POST /api/clubs/31753/weblinks 400
- **State:** fixed. Fixed: letters in a board member's mobile are refused (200 before, 400 now).
- **Evidence:** `qa/evidence/members/DEEP-MEM-SRV-01.png`

### BUG-147 Page is wider than a 390px phone screen

- **Where:** membership-dues · `/settings/membership-dues`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-927569-M)
- **Steps:** Open /settings/membership-dues as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 30px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_membership_dues-m.jpg`

### BUG-148 Server refuses Email CC 'not-an-email'

- **Where:** membership-dues · `POST /api/membership-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-MDU-08)
- **Steps:** Super Admin > Settings > Club Dues > New club dues. Wizard lets 'Email CC 'not-an-email'' through to the last step (client side: ); the wizard's own request sent with that value for QA_TEST_ Club A
- **Test data:** `{'emailCC': 'not-an-email', 'purpose': 'QA_TEST_ deep dues cc 014440'}`
- **Expected:** Refused with a clear message (400)
- **Actual:** HTTP 200 {'id': 14, 'message': 'Club dues created.'} SAVED ROW: A_TEST_ deep dues cc 014440 |              100.00 | not-an-email | +-----------------------+------------------------------+---------------------+--------------+
- **API:** POST /api/membership-dues 200
- **State:** fixed. Fixed: CC and approver emails are checked on the server.
- **Evidence:** ``

### BUG-149 Dues report: 'Download CSV report' gives a CSV file

- **Where:** membership-dues · `/clubs/[id]/membership-dues/v2`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-MDX-02)
- **Steps:** Same download; look at the file type
- **Expected:** A .csv text file (the button says CSV)
- **Actual:** membership-dues-16_2026-12-11_01-58-46.csv: first bytes b'PK\x03\x04' = an Excel workbook (zip) saved with a .csv name; Excel warns about the mismatch and a text editor shows binary
- **API:** no write call
- **State:** fixed. Fixed: the file is saved as .xlsx and the button reads Download Excel report.
- **Evidence:** ``

### BUG-150 Page is wider than a 390px phone screen

- **Where:** menus · `/settings/menus`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-241764-M)
- **Steps:** Open /settings/menus as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 183px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_menus-m.jpg`

### BUG-151 Page is wider than a 390px phone screen

- **Where:** mobile-login-check · `/settings/mobile-login-check`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-474604-M)
- **Steps:** Open /settings/mobile-login-check as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 553px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_mobile_login_check-m.jpg`

### BUG-152 Page is wider than a 390px phone screen

- **Where:** mobile-version · `/settings/mobile-version`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-741464-M)
- **Steps:** Open /settings/mobile-version as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 553px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_mobile_version-m.jpg`

### BUG-153 Sort order: negative and 11-digit values

- **Where:** module-categories · `/admin/module-categories`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-CAT-04)
- **Steps:** Super Admin > /admin/module-categories: add categories with sort order -5 and 99999999999
- **Test data:** `-5 ; 99999999999`
- **Expected:** Refused with a message (or clamped); never a server error
- **Actual:** calls={'-5': ['POST /api/module-categories 200'], '99999999999': ['POST /api/module-categories 400']}; stored=[('QA_TEST_ deep cat ord-5 015251', '-5')]
- **API:** POST /api/module-categories 400
- **State:** fixed. Fixed: duplicate names and a negative sort order are refused.
- **Evidence:** `qa/evidence/module-categories/DEEP-DST-CAT-04.png`

### BUG-154 The same name a second time

- **Where:** module-categories · `/admin/module-categories`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-CAT-05)
- **Steps:** Super Admin > /admin/module-categories: add 'QA_TEST_ deep cat 015251' again
- **Expected:** Refused as a duplicate
- **Actual:** live rows with this name now=2; calls=['POST /api/module-categories 200']; msg='dialog closed'
- **API:** POST /api/module-categories 200
- **State:** fixed. Fixed: duplicate names and a negative sort order are refused.
- **Evidence:** `qa/evidence/module-categories/DEEP-DST-CAT-05.png`

### BUG-155 Page is wider than a 390px phone screen

- **Where:** module-master · `/settings/module-master`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-539773-M)
- **Steps:** Open /settings/module-master as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 183px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_module_master-m.jpg`

### BUG-156 Page is wider than a 390px phone screen

- **Where:** modules · `/admin/modules`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-315749-M)
- **Steps:** Open /admin/modules as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 183px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/admin_modules-m.jpg`

### BUG-157 Club menu and page follow the switch

- **Where:** modules · `/club-admin-dashboard/goal-setting`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-DST-MOD-03)
- **Steps:** as club admin of ROW Test Club: open the dashboard menu and the Goal Setting page by address, before and after the switch
- **Expected:** Menu entry gone and the page or its API refuses while the module is off
- **Actual:** menu links before=[]; after=[]; API while on=['GET /api/goal-setting/categories 200', 'GET /api/goal-setting/clubs/1 200', 'GET /api/goal-setting/clubs/1 200', 'GET /api/goal-setting/monthly/clubs/1 200']; API while off=['GET /api/goal-setting/categories 200', 'GET /api/goal-setting/clubs/1 200', 'GET /api/goal-setting/clubs/1 200', 'GET /api/goal-setting/monthly/clubs/1 200']; page while off='Ctrl L / CLUB / ROW Test Club / English / Email / 494 / Visit Website / 2026-27 / CT / Club Tester / Club Admin / Dashboard / Projects / Foundation & Giving / G'; url=/club-admin-dashboard/goal-setting?y
- **API:** no write call
- **State:** owner decision. Not changed: per-club module switches are menu switches by design, and whether a switched-off module's page and API should refuse is the owner's call.
- **Evidence:** `qa/evidence/modules/DEEP-DST-MOD-03.png`
- **Notes / fix direction:** Re-checked: with Goal Setting switched off for ROW Test Club (club_modules row for module 38 removed), the club admin still opens /club-admin-dashboard/goal-setting and GET /api/goal-setting/categories and /clubs/1 answer 200, same as when on. The switch changes nothing on the web admin. If these switches are meant for the member app only, the Super Admin screen does not say so. Menu links were not compared (the club menu shows groups).

### BUG-158 Published district page on the public district site

- **Where:** my-district-website · `/district-admin-dashboard/my-district-website/extras`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-DWP-08)
- **Steps:** Signed in as District Admin of 5656. Publish the QA page; look for the district site's address (Website extras > QR codes; the page row)
- **Expected:** The district website has an address and the published page opens on it
- **Actual:** Website extras says 'The website has no address yet. QR codes are ready once it has one.' and the page row shows /p/... with no link, although district_websites has an Active row with subdomain d5656; https://d5656.test.rosteronwheels.com answers 404. The published page is served by the public API (DWP-07) but cannot be seen on any site.
- **State:** fixed. The district site address now reads the same saved setting as club sites.
- **Evidence:** `qa/evidence/my-district-website/DEEP-COM-DWP-public.png`
- **Notes / fix direction:** may be test-server set-up (no host binding for district sites); the screen text itself says the site has no address

### BUG-159 Open page by URL (deep link)

- **Where:** new · `/districts/new`
- **Roles:** district_admin · **Kind:** navigation · **Failed cases:** 1 (CRAWL-DI-115556-A)
- **Steps:** Signed in as district_admin
- **Test data:** `/districts/new`
- **Expected:** Page opens (district_admin area)
- **Actual:** final URL /districts/new; title ''; screen says 'Access Denied'
- **API:** 8 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/district_admin/districts_new.jpg`
- **Notes / fix direction:** a page this role should reach did not open (redirected or not-found screen); may be a module switch or missing data for this account

### BUG-160 Open page by URL (deep link)

- **Where:** new · `/clubs/new`
- **Roles:** district_admin · **Kind:** navigation · **Failed cases:** 1 (CRAWL-DI-794051-A)
- **Steps:** Signed in as district_admin
- **Test data:** `/clubs/new`
- **Expected:** Page opens (club_admin area)
- **Actual:** final URL /clubs/new; title ''; screen says 'Access Denied'
- **API:** 8 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/district_admin/clubs_new.jpg`
- **Notes / fix direction:** a page this role should reach did not open (redirected or not-found screen); may be a module switch or missing data for this account

### BUG-161 Protected page refuses this role

- **Where:** new · `/members/new`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-210480-A)
- **Steps:** Signed in as ag; open /members/new directly
- **Test data:** `/members/new`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /members/new; page rendered with 2 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/members_new.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-162 Protected page refuses this role

- **Where:** new-generation-service · `/clubs/[id]/new-generation-service/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-298987-A)
- **Steps:** Signed in as ag; open /clubs/31753/new-generation-service/add directly
- **Test data:** `/clubs/31753/new-generation-service/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/new-generation-service/add; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_new_generation_service_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-163 Protected page refuses this role

- **Where:** new-generation-service · `/clubs/[id]/new-generation-service`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-785239-A)
- **Steps:** Signed in as ag; open /clubs/31753/new-generation-service directly
- **Test data:** `/clubs/31753/new-generation-service`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/new-generation-service; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_new_generation_service.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-164 Protected page refuses this role

- **Where:** new-v2 · `/members/new-v2`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-102932-A)
- **Steps:** Signed in as ag; open /members/new-v2 directly
- **Test data:** `/members/new-v2`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /members/new-v2; page rendered with 2 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/members_new_v2.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-165 Protected page refuses this role

- **Where:** newsletters · `/clubs/[id]/newsletters/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-991478-A)
- **Steps:** Signed in as ag; open /clubs/31753/newsletters/add directly
- **Test data:** `/clubs/31753/newsletters/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/newsletters/add; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_newsletters_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-166 Protected page refuses this role

- **Where:** newsletters · `/clubs/[id]/newsletters`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-412762-A)
- **Steps:** Signed in as ag; open /clubs/31753/newsletters directly
- **Test data:** `/clubs/31753/newsletters`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/newsletters; page rendered with 4 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_newsletters.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-167 Protected page refuses this role

- **Where:** newsletters · `/clubs/[id]/newsletters/[newsletterId]/edit`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-551807-A)
- **Steps:** Signed in as ag; open /clubs/31753/newsletters/1009/edit directly
- **Test data:** `/clubs/31753/newsletters/1009/edit`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/newsletters/1009/edit; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_newsletters_1009_edit.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-168 Protected page refuses this role

- **Where:** newsletters · `/clubs/[id]/newsletters/[newsletterId]`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-136600-A)
- **Steps:** Signed in as ag; open /clubs/31753/newsletters/1009 directly
- **Test data:** `/clubs/31753/newsletters/1009`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/newsletters/1009; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_newsletters_1009.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-169 Protected page refuses this role

- **Where:** ocv-gov · `/clubs/[id]/ocv-gov/live-documents`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-107979-A)
- **Steps:** Signed in as ag; open /clubs/31753/ocv-gov/live-documents directly
- **Test data:** `/clubs/31753/ocv-gov/live-documents`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/ocv-gov/live-documents; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_ocv_gov_live_documents.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-170 Protected page refuses this role

- **Where:** ocv-gov · `/clubs/[id]/ocv-gov`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-588901-A)
- **Steps:** Signed in as ag; open /clubs/31753/ocv-gov directly
- **Test data:** `/clubs/31753/ocv-gov`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/ocv-gov; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_ocv_gov.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-171 Protected page refuses this role

- **Where:** ocv-gov · `/clubs/[id]/ocv-gov/report`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-696724-A)
- **Steps:** Signed in as ag; open /clubs/31753/ocv-gov/report directly
- **Test data:** `/clubs/31753/ocv-gov/report`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/ocv-gov/report; page rendered with 4 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_ocv_gov_report.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-172 Dues upload: negative and 20-digit amount

- **Where:** ocv-gov · `/clubs/[id]/ocv-gov/v2/[categoryCode]`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-OCV-40)
- **Steps:** Open /clubs/31753/ocv-gov/v2/dues?yearId=47; type District, a PNG, Paid On 05/12/2026, Amount -50 then 99999999999999999999
- **Test data:** `-50 ; 99999999999999999999`
- **Expected:** Both refused with a message; no server error
- **Actual:** -50 -> (['POST /api/clubs/31753/ocv-gov/documents 200'], 'Success  Document uploaded successfully.  OK'); 20 digits -> (['POST /api/clubs/31753/ocv-gov/documents 400'], 'Error  A number is out of range (Amount).  OK'); rows stored with those amounts: [('926', '-50.00')]
- **API:** POST /api/clubs/31753/ocv-gov/documents 200
- **State:** fixed. Fixed: the OCV dues amount refuses negatives on the server, and the form checks it too.
- **Evidence:** `qa/evidence/ocv-gov/DEEP-DST-OCV-40.png`

### BUG-173 Protected page refuses this role

- **Where:** password-resets · `/clubs/[id]/password-resets`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-264394-A)
- **Steps:** Signed in as ag; open /clubs/31753/password-resets directly
- **Test data:** `/clubs/31753/password-resets`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/password-resets; page rendered with 3 data calls answering 200
- **API:** GET /api/clubs/31753/password-resets 403
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_password_resets.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-174 Protected page refuses this role

- **Where:** past-presidents · `/clubs/[id]/past-presidents`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-789950-A)
- **Steps:** Signed in as ag; open /clubs/31753/past-presidents directly
- **Test data:** `/clubs/31753/past-presidents`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/past-presidents; page rendered with 3 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_past_presidents.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-175 Erase request twice makes two open requests (second approval itself holds)

- **Where:** privacy · `/api/privacy/requests/{id}/approve`
- **Roles:** district_admin · **Kind:** authz · **Failed cases:** 1 (DEEP-MEM-PRV-12)
- **Steps:** District Admin: erase request (twice); approve it as the same District Admin; approve and reject as another district's admin
- **Expected:** One request, awaiting approval; all three approval attempts refused; the member's data untouched
- **Actual:** Real: asking twice for the same member made two rows waiting for approval (7 and 8), and after one was approved and the member erased the other stayed 'Awaiting second approval' until rejected by hand. Own approval and the other district's admin were refused correctly. request 200 {"id":7,"kind":"erase","status":"awaiting_approval","memberId":2222,"memberName":"QA TEST ; repeat 200; rows [{'id': '7', 't': 'erase', 'm': '2222', 'rb': '2058', 'ab': 'NULL', 's': 'awaiting_approval', 'r': 'QA_TEST_ deep erase <img src=x onerror=a', 'e': 'NULL'}, {'id': '8', 't': 'erase', 'm': '2222', 'rb': '2058', 'ab': 'NULL', 's': 'awaiting_approval', 'r': 'QA_TEST_ deep erase again', 'e': 'NULL'}]; own approval 403 {"message":"A second District Admin must approve this erasure."}; other district: approve 403, reject 403; status now awaiting_approval; profile {'n': 'QA TEST deep member abfcbh edited', 'e': 'qa+deep+mem+015217t@kaizeninfotech.com', 'mob': 'NULL', 'rid': '990015217', 'd': '0'}
- **API:** POST /api/auth/login 200; POST /api/privacy/members/2222/erase 400; POST /api/privacy/members/2222/erase 400; POST /api/privacy/members/2222/erase 200; POST /api/privacy/members/2222/erase 200; POST /api/privacy/requests/8/approve 403
- **State:** fixed. Fixed: a second erase request returns the open one, and other waiting requests are closed when the erase is done.
- **Evidence:** `qa/evidence/privacy/DEEP-MEM-PRV-12.png`

### BUG-176 Page is wider than a 390px phone screen

- **Where:** project-categorization · `/settings/project-categorization`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-858485-M)
- **Steps:** Open /settings/project-categorization as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_project_categorization-m.jpg`

### BUG-177 Page is wider than a 390px phone screen

- **Where:** project-sync · `/settings/project-sync`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-066727-M)
- **Steps:** Open /settings/project-sync as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_project_sync-m.jpg`

### BUG-178 Protected page refuses this role

- **Where:** projects · `/clubs/[id]/projects/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-231947-A)
- **Steps:** Signed in as ag; open /clubs/31753/projects/add directly
- **Test data:** `/clubs/31753/projects/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/projects/add; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_projects_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-179 Protected page refuses this role

- **Where:** projects · `/clubs/[id]/projects`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-987966-A)
- **Steps:** Signed in as ag; open /clubs/31753/projects directly
- **Test data:** `/clubs/31753/projects`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/projects; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_projects.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-180 Protected page refuses this role

- **Where:** projects · `/districts/[id]/projects/v2`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-527165-A)
- **Steps:** Signed in as ag; open /districts/1/projects/v2 directly
- **Test data:** `/districts/1/projects/v2`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (district_admin page)
- **Actual:** final URL /districts/1/projects/v2; page rendered with 0 data calls answering 200
- **API:** 0 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/districts_1_projects_v2.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-181 Page is wider than a 390px phone screen

- **Where:** projects · `/districts/[id]/projects/v2`
- **Roles:** ag · **Kind:** responsive · **Failed cases:** 1 (CRAWL-AG-527165-M)
- **Steps:** Open /districts/1/projects/v2 as ag; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 5px wider than the screen
- **State:** fixed. Already fixed in the working copy: measured 390 px wide in round 2; earlier listed as 'not fixed' in round1-admin.md.
- **Evidence:** `qa/evidence/crawl/ag/districts_1_projects_v2-m.jpg`

### BUG-182 Protected page refuses this role

- **Where:** public-image-initiative · `/clubs/[id]/public-image-initiative/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-999583-A)
- **Steps:** Signed in as ag; open /clubs/31753/public-image-initiative/add directly
- **Test data:** `/clubs/31753/public-image-initiative/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/public-image-initiative/add; page rendered with 4 data calls answering 200
- **API:** 11 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_public_image_initiative_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-183 Protected page refuses this role

- **Where:** public-image-initiative · `/clubs/[id]/public-image-initiative`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-587966-A)
- **Steps:** Signed in as ag; open /clubs/31753/public-image-initiative directly
- **Test data:** `/clubs/31753/public-image-initiative`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/public-image-initiative; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_public_image_initiative.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-184 Page is wider than a 390px phone screen

- **Where:** push-logs · `/settings/push-logs`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-125686-M)
- **Steps:** Open /settings/push-logs as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 553px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_push_logs-m.jpg`

### BUG-185 Page is wider than a 390px phone screen

- **Where:** reports · `/settings/reports`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-824674-M)
- **Steps:** Open /settings/reports as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 12px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_reports-m.jpg`

### BUG-186 /settings/club-subscription at phone width

- **Where:** responsive · `/settings/club-subscription`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MNY-PHN-17)
- **Steps:** super_admin, 390 px wide
- **Expected:** Page renders; no sideways page scroll; wide tables scroll inside their own box
- **Actual:** page width 1125 vs screen 390; elements past the edge outside a scroll box: ['NAV.absolute -start-px -top-px rounded-ee-[2', 'SPAN.pointer-events-none absolute start-full ', 'UL.m-0 flex list-none items-center gap-1 p-']; Clubs | Club Leadership | Club Websites | Club themes | Club admin limit | Project Sync | Club subscription | 
- **API:** POST /api/auth/login 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/responsive/DEEP-MNY-PHN-17.png`

### BUG-187 /settings/district-subscription at phone width

- **Where:** responsive · `/settings/district-subscription`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MNY-PHN-18)
- **Steps:** super_admin, 390 px wide
- **Expected:** Page renders; no sideways page scroll; wide tables scroll inside their own box
- **Actual:** page width 1299 vs screen 390; elements past the edge outside a scroll box: ['NAV.absolute -start-px -top-px rounded-ee-[2', 'SPAN.pointer-events-none absolute start-full ', 'UL.m-0 flex list-none items-center gap-1 p-']; Districts | District Governor | District Websites | District themes | Cross-district access | Performance Repo
- **API:** POST /api/auth/login 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/responsive/DEEP-MNY-PHN-18.png`

### BUG-188 /settings/club-email-credits at phone width

- **Where:** responsive · `/settings/club-email-credits`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MNY-PHN-19)
- **Steps:** super_admin, 390 px wide
- **Expected:** Page renders; no sideways page scroll; wide tables scroll inside their own box
- **Actual:** page width 1125 vs screen 390; elements past the edge outside a scroll box: ['NAV.absolute -start-px -top-px rounded-ee-[2', 'SPAN.pointer-events-none absolute start-full ', 'UL.m-0 flex list-none items-center gap-1 p-']; Clubs | Club Leadership | Club Websites | Club themes | Club admin limit | Project Sync | Club subscription | 
- **API:** POST /api/auth/login 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/responsive/DEEP-MNY-PHN-19.png`

### BUG-189 /settings/district-email-credits at phone width

- **Where:** responsive · `/settings/district-email-credits`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MNY-PHN-20)
- **Steps:** super_admin, 390 px wide
- **Expected:** Page renders; no sideways page scroll; wide tables scroll inside their own box
- **Actual:** page width 1299 vs screen 390; elements past the edge outside a scroll box: ['NAV.absolute -start-px -top-px rounded-ee-[2', 'SPAN.pointer-events-none absolute start-full ', 'UL.m-0 flex list-none items-center gap-1 p-']; Districts | District Governor | District Websites | District themes | Cross-district access | Performance Repo
- **API:** POST /api/auth/login 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/responsive/DEEP-MNY-PHN-20.png`

### BUG-190 /settings/membership-dues at phone width

- **Where:** responsive · `/settings/membership-dues`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MNY-PHN-21)
- **Steps:** super_admin, 390 px wide
- **Expected:** Page renders; no sideways page scroll; wide tables scroll inside their own box
- **Actual:** page width 420 vs screen 390; elements past the edge outside a scroll box: ['NAV.absolute -start-px -top-px rounded-ee-[2', 'SPAN.pointer-events-none absolute start-full ']; Shirt & Food | Club Dues | District Dues | Club Dues | New club dues | Dues links | 2 | Members billed | 24 | 
- **API:** POST /api/auth/login 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/responsive/DEEP-MNY-PHN-21.png`

### BUG-191 /settings/club-dues at phone width

- **Where:** responsive · `/settings/club-dues`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MNY-PHN-22)
- **Steps:** super_admin, 390 px wide
- **Expected:** Page renders; no sideways page scroll; wide tables scroll inside their own box
- **Actual:** page width 420 vs screen 390; elements past the edge outside a scroll box: ['NAV.absolute -start-px -top-px rounded-ee-[2', 'SPAN.pointer-events-none absolute start-full ']; Shirt & Food | Club Dues | District Dues | District Dues | New district dues | Campaigns | 6 | Clubs billed | 
- **API:** POST /api/auth/login 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/responsive/DEEP-MNY-PHN-22.png`

### BUG-192 Page is wider than a 390px phone screen

- **Where:** ri-codes · `/settings/ri-codes`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-023283-M)
- **Steps:** Open /settings/ri-codes as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_ri_codes-m.jpg`

### BUG-193 Protected page refuses this role

- **Where:** rotary-network · `/clubs/[id]/rotary-network`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-772792-A)
- **Steps:** Signed in as ag; open /clubs/31753/rotary-network directly
- **Test data:** `/clubs/31753/rotary-network`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/rotary-network; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_rotary_network.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-194 Protected page refuses this role

- **Where:** rotary-network · `/clubs/[id]/rotary-network/potential-members`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-563586-A)
- **Steps:** Signed in as ag; open /clubs/31753/rotary-network/potential-members directly
- **Test data:** `/clubs/31753/rotary-network/potential-members`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/rotary-network/potential-members; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_rotary_network_potential_members.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-195 Protected page refuses this role

- **Where:** rotary-network · `/clubs/[id]/rotary-network/terminated-members`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-494977-A)
- **Steps:** Signed in as ag; open /clubs/31753/rotary-network/terminated-members directly
- **Test data:** `/clubs/31753/rotary-network/terminated-members`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/rotary-network/terminated-members; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_rotary_network_terminated_members.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-196 Page is wider than a 390px phone screen

- **Where:** rotary-org · `/settings/rotary-org/clubs`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-521503-M)
- **Steps:** Open /settings/rotary-org/clubs as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 128px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_rotary_org_clubs-m.jpg`

### BUG-197 Page is wider than a 390px phone screen

- **Where:** rotary-org · `/settings/rotary-org/duplicates`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-993218-M)
- **Steps:** Open /settings/rotary-org/duplicates as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 128px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_rotary_org_duplicates-m.jpg`

### BUG-198 Page is wider than a 390px phone screen

- **Where:** rotary-org · `/settings/rotary-org/members`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-773184-M)
- **Steps:** Open /settings/rotary-org/members as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 128px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_rotary_org_members-m.jpg`

### BUG-199 Page is wider than a 390px phone screen

- **Where:** rotary-org · `/settings/rotary-org`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-830517-M)
- **Steps:** Open /settings/rotary-org as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 128px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_rotary_org-m.jpg`

### BUG-200 Page is wider than a 390px phone screen

- **Where:** rotary-years · `/settings/rotary-years`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-264514-M)
- **Steps:** Open /settings/rotary-years as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_rotary_years-m.jpg`

### BUG-201 Project save call accepts a module that does not exist

- **Where:** service-projects · `POST /api/clubs/31753/projects`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MTG-PRX-01)
- **Steps:** POST /api/clubs/31753/projects with the form's own body and moduleId 999999
- **Expected:** 400
- **Actual:** HTTP 200 {'id': 488}: a project row was created under module 999999, which no screen lists (found only by id; deleted by id afterwards)
- **State:** fixed. Fixed: a project with an unknown module is refused.
- **Evidence:** ``

### BUG-202 Browser refresh

- **Where:** settings · `/settings`
- **Roles:** super_admin · **Kind:** state · **Failed cases:** 1 (UI-SU-70561-01200)
- **Steps:** Open /settings; press refresh
- **Expected:** Same page reloads signed in, no error
- **Actual:** url after refresh: /settings/reports; server errors: none; error text: none
- **API:** GET /api/i18n/en 200; GET /api/privacy/consent 200; GET /api/dashboard/resolve-landing 200; GET /api/auth/my-context 200; GET /api/admin/reports/districts-list 200; GET /api/rotary-years 200
- **State:** not a bug. By design: /settings and an edit address without an id forward to their list.
- **Evidence:** `qa/evidence/crawl/super_admin/settings.jpg`

### BUG-203 Duty 400 days in the past, and duty for a member of another club, are refused

- **Where:** speakers · `POST /api/clubs/31753/meeting-duties`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MTG-DUT-05)
- **Steps:** Same save call with meetingDate 400 days ago; then with memberId 1 (not in this club)
- **Expected:** 400 for both
- **Actual:** past date HTTP 200 {'id': 2, 'clubId': 31753, 'clubName': 'ROW Test Club', 'meetingDate': '2025-11-06T00:00:00', 'duty'; outside member HTTP 400 {'message': 'Pick a member of this club.'}; body keys ['meetingDate', 'duty', 'memberId', 'note']
- **API:** POST /api/clubs/31753/meeting-duties 200
- **State:** fixed. Fixed: a duty date must fall between the last 31 days and the next two years.
- **Evidence:** `qa/evidence/speakers/DEEP-MTG-DUT-05.png`

### BUG-204 Protected page refuses this role

- **Where:** stories · `/clubs/[id]/stories`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-940276-A)
- **Steps:** Signed in as ag; open /clubs/31753/stories directly
- **Test data:** `/clubs/31753/stories`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/stories; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_stories.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-205 Take an approved story down

- **Where:** stories · `/clubs/31753/stories`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-STO-14)
- **Steps:** Signed in as the ROW Test Club admin. Approved tab: look for a way to remove or un-approve the story; the author withdraws it on the app API; the club admin deletes it on the API
- **Expected:** An approved story can be taken off the club website by the editor or its author
- **Actual:** Approved tab buttons: ['Waiting', 'Sent back', 'Approved', 'Rejected']; author delete 404, admin delete 404 ('Story not found'). Once approved a story stays on the public feed for good; story 2 (a QA_TEST_ story) is left there.
- **API:** DELETE /api/clubs/31753/bulletins/4 200
- **State:** fixed. Fixed: the API lets a club admin or editor withdraw an approved story and the Approved tab has a Remove story button; earlier listed as 'owner decision' in round1-admin.md.
- **Evidence:** `qa/evidence/stories/DEEP-COM-STO-14.png`

### BUG-206 Protected page refuses this role

- **Where:** sub-groups · `/clubs/[id]/sub-groups`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-477222-A)
- **Steps:** Signed in as ag; open /clubs/31753/sub-groups directly
- **Test data:** `/clubs/31753/sub-groups`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/sub-groups; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_sub_groups.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-207 Protected page refuses this role

- **Where:** sub-groups · `/districts/[id]/sub-groups`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-936801-A)
- **Steps:** Signed in as ag; open /districts/1/sub-groups directly
- **Test data:** `/districts/1/sub-groups`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (district_admin page)
- **Actual:** final URL /districts/1/sub-groups; page rendered with 0 data calls answering 200
- **API:** 0 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/districts_1_sub_groups.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-208 Page is wider than a 390px phone screen

- **Where:** sub-groups · `/districts/[id]/sub-groups`
- **Roles:** ag · **Kind:** responsive · **Failed cases:** 1 (CRAWL-AG-936801-M)
- **Steps:** Open /districts/1/sub-groups as ag; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 5px wider than the screen
- **State:** fixed. Already fixed in the working copy: measured 390 px wide in round 2; earlier listed as 'not fixed' in round1-admin.md.
- **Evidence:** `qa/evidence/crawl/ag/districts_1_sub_groups-m.jpg`

### BUG-209 Page is wider than a 390px phone screen

- **Where:** super-admin-role-config · `/settings/super-admin-role-config`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-657654-M)
- **Steps:** Open /settings/super-admin-role-config as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 400px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_super_admin_role_config-m.jpg`

### BUG-210 Page is wider than a 390px phone screen

- **Where:** tenants · `/settings/tenants`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-542044-M)
- **Steps:** Open /settings/tenants as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_tenants-m.jpg`

### BUG-211 Page is wider than a 390px phone screen

- **Where:** themes · `/settings/themes`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-404850-M)
- **Steps:** Open /settings/themes as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 735px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_themes-m.jpg`

### BUG-212 Page is wider than a 390px phone screen

- **Where:** translations · `/settings/translations`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-156141-M)
- **Steps:** Open /settings/translations as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 400px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_translations-m.jpg`

### BUG-213 Protected page refuses this role

- **Where:** trf · `/clubs/[id]/trf`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-910762-A)
- **Steps:** Signed in as ag; open /clubs/31753/trf directly
- **Test data:** `/clubs/31753/trf`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/trf; page rendered with 5 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_trf.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-214 Add contribution refuses an absurd amount 999999999999

- **Where:** trf · `/clubs/31753/trf/v2/add`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-TRF-04)
- **Steps:** ROW Test Club admin > The Rotary Foundation > TRF Contributions. Donor, date, fund Polio, amount 999999999999; save
- **Test data:** `999999999999`
- **Expected:** Not saved; amount flagged
- **Actual:** message: Add TRF Contribution / Saved Contribution added successfully. OK; calls POST /api/clubs/31753/trf 200; rows before 113 after 114
- **API:** POST /api/clubs/31753/trf 200
- **State:** fixed. Fixed: a TRF amount has a ceiling of 999,999,999.99.
- **Evidence:** `qa/evidence/trf/DEEP-MNY-TRF-04.png`

### BUG-215 Protected page refuses this role

- **Where:** upcoming-events · `/clubs/[id]/upcoming-events/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-755728-A)
- **Steps:** Signed in as ag; open /clubs/31753/upcoming-events/add directly
- **Test data:** `/clubs/31753/upcoming-events/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/upcoming-events/add; page rendered with 2 data calls answering 200
- **API:** 7 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_upcoming_events_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-216 Protected page refuses this role

- **Where:** upcoming-events · `/clubs/[id]/upcoming-events`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-796833-A)
- **Steps:** Signed in as ag; open /clubs/31753/upcoming-events directly
- **Test data:** `/clubs/31753/upcoming-events`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/upcoming-events; page rendered with 3 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_upcoming_events.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-217 Protected page refuses this role

- **Where:** upcoming-events · `/clubs/[id]/upcoming-events/[eventId]/edit`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-799944-A)
- **Steps:** Signed in as ag; open /clubs/31753/upcoming-events/2918/edit directly
- **Test data:** `/clubs/31753/upcoming-events/2918/edit`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/upcoming-events/2918/edit; page rendered with 3 data calls answering 200
- **API:** GET /api/recipient-info/club/31753 403
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_upcoming_events_2918_edit.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-218 Protected page refuses this role

- **Where:** upcoming-events · `/clubs/[id]/upcoming-events/[eventId]`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-538408-A)
- **Steps:** Signed in as ag; open /clubs/31753/upcoming-events/2918 directly
- **Test data:** `/clubs/31753/upcoming-events/2918`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/upcoming-events/2918; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_upcoming_events_2918.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-219 Rename an event type

- **Where:** upcoming-events · `/clubs/31753/upcoming-events/v2`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-EVT-05)
- **Steps:** Look for an edit / rename action on a type row
- **Expected:** A type can be renamed (CRUD)
- **Actual:** actions on a type row: ['Remove type QA_TEST_ deep type 021135']
- **API:** POST /api/clubs/31753/event-types 200; POST /api/clubs/31753/event-types 400; POST /api/clubs/31753/event-types 200
- **State:** fixed. Fixed: a rename call was added to the API and a rename in the row to the screen; earlier listed as 'owner decision' in round1-admin.md.
- **Evidence:** `qa/evidence/upcoming-events/DEEP-MTG-EVT-05.png`

### BUG-220 Rename an event type

- **Where:** upcoming-events · `/clubs/1/upcoming-events/v2`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-EVC-05)
- **Steps:** Thane City View opened as Super Admin through Global Search > Open. Look for an edit / rename action on a type row
- **Expected:** A type can be renamed (CRUD)
- **Actual:** actions on a type row: ['Remove type QA_TEST_ deep type 021417']
- **API:** POST /api/clubs/1/event-types 200; POST /api/clubs/1/event-types 400; POST /api/clubs/1/event-types 200
- **State:** fixed. Fixed: a rename call was added to the API and a rename in the row to the screen.
- **Evidence:** `qa/evidence/upcoming-events/DEEP-MTG-EVC-05.png`

### BUG-221 Protected page refuses this role

- **Where:** vocational-service · `/clubs/[id]/vocational-service/add`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-407811-A)
- **Steps:** Signed in as ag; open /clubs/31753/vocational-service/add directly
- **Test data:** `/clubs/31753/vocational-service/add`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/vocational-service/add; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_vocational_service_add.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-222 Protected page refuses this role

- **Where:** vocational-service · `/clubs/[id]/vocational-service`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-630427-A)
- **Steps:** Signed in as ag; open /clubs/31753/vocational-service directly
- **Test data:** `/clubs/31753/vocational-service`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/vocational-service; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_vocational_service.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-223 District wallet page content (compared with district 5656)

- **Where:** wallet · `/district-admin-dashboard/wallet`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-DWL-02)
- **Steps:** Open Wallet as the QA district admin and as the district 5656 admin (read only)
- **Expected:** Balance, price per credit and the top-up form, or a clear reason why not
- **Actual:** QA district page: 'Wallet | Why you see this'; district 5656 page: 'Wallet | Why you see this'
- **API:** POST /api/districts/484/donation-campaigns 200; PUT /api/districts/484/donation-campaigns/11 204; PUT /api/districts/484/donation-receipt-template 204; POST /api/districts/484/donation-receipt-template/preview 200; PUT /api/districts/484/donation-receipt-template 204; DELETE /api/districts/484/donation-campaigns/11 204
- **State:** fixed. Fixed: the district wallet page shows the 'Wallet is turned off' text instead of a blank card.
- **Evidence:** `qa/evidence/wallet/DEEP-MNY-DWL-02.png`

### BUG-224 Protected page refuses this role

- **Where:** weblinks · `/clubs/[id]/weblinks`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-687660-A)
- **Steps:** Signed in as ag; open /clubs/31753/weblinks directly
- **Test data:** `/clubs/31753/weblinks`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/weblinks; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_weblinks.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-225 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/about`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-744238-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/about directly
- **Test data:** `/clubs/31753/website-data/about`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/about; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_about.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-226 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/advertisements`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-448485-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/advertisements directly
- **Test data:** `/clubs/31753/website-data/advertisements`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/advertisements; page rendered with 3 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_advertisements.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-227 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/banners`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-807150-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/banners directly
- **Test data:** `/clubs/31753/website-data/banners`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/banners; page rendered with 4 data calls answering 200
- **API:** 10 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_banners.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-228 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/contact_details`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-327234-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/contact_details directly
- **Test data:** `/clubs/31753/website-data/contact_details`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/contact_details; page rendered with 3 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_contact_details.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-229 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/menu_list`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-047538-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/menu_list directly
- **Test data:** `/clubs/31753/website-data/menu_list`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/menu_list; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_menu_list.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-230 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-471279-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data directly
- **Test data:** `/clubs/31753/website-data`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data; page rendered with 4 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-231 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/pages`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-888248-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/pages directly
- **Test data:** `/clubs/31753/website-data/pages`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/pages; page rendered with 2 data calls answering 200
- **API:** GET /api/clubs/31753/website-pages 403
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_pages.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-232 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/social_media_links`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-494978-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/social_media_links directly
- **Test data:** `/clubs/31753/website-data/social_media_links`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/social_media_links; page rendered with 3 data calls answering 200
- **API:** 8 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_social_media_links.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-233 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/theme`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-464581-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/theme directly
- **Test data:** `/clubs/31753/website-data/theme`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/theme; page rendered with 4 data calls answering 200
- **API:** 9 API calls, none failed
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_theme.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-234 Protected page refuses this role

- **Where:** website-data · `/clubs/[id]/website-data/wordpress`
- **Roles:** ag · **Kind:** navigation · **Failed cases:** 1 (CRAWL-AG-984559-A)
- **Steps:** Signed in as ag; open /clubs/31753/website-data/wordpress directly
- **Test data:** `/clubs/31753/website-data/wordpress`
- **Expected:** Refused: redirect to sign-in / own dashboard, or a no-access screen (club_admin page)
- **Actual:** final URL /clubs/31753/website-data/wordpress; page rendered with 1 data calls answering 200
- **API:** GET /api/clubs/31753/website-api/documents 403; GET /api/clubs/31753/website-api/keys 403
- **State:** fixed. Already fixed in the working copy: RoleGate sends this role to its own dashboard (checked in the browser in round 2).
- **Evidence:** `qa/evidence/crawl/ag/clubs_31753_website_data_wordpress.jpg`
- **Notes / fix direction:** Owner 10 Dec: AG and plain-member logins must not reach club or district admin screens. The page opens for an AG by address; the API refuses saves (403 "You do not manage this club."), so this is a missing page guard in the admin app, not a data-write hole. Fix: one role guard per area.

### BUG-235 Public site certificate

- **Where:** website-data · `https://rcrowlivetest.test.rosteronwheels.com`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-WPG-08)
- **Steps:** Signed in as the ROW Test Club admin. Open the public site address over https with certificate checking on
- **Expected:** A valid certificate for the site's own address
- **Actual:** <urlopen error [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: Hostname mismatch, certificate is not valid for 'rcrowlivetest.test.rosteronwheels.co (the page checks below were made with the certificate warning ignored)
- **API:** no write call
- **State:** server or data. Not code: the public site's certificate is server set-up.
- **Evidence:** ``

### BUG-236 Site languages: unknown language code refused

- **Where:** website-data · `/api/clubs/31753/website-languages`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-COM-WLN-03)
- **Steps:** Signed in as the ROW Test Club admin. Send languages 'xx' and 'tlh'
- **Expected:** 400; stored list unchanged
- **Actual:** PUT /api/clubs/31753/website-languages with defaultLanguage 'xx' and languages en, xx, tlh answered 200 and stored default 'xx', languages 'xx,en,tlh'. The screen then listed 'Tlh (tlh)' as a site language and the public site was told its default language is 'xx'. Only the 8 product languages should be accepted. (The screen's own drop-down offers only the 8.)
- **API:** no write call
- **State:** fixed. Fixed: website languages are limited to the eight product languages.
- **Evidence:** ``
- **Notes / fix direction:** re-checked by hand 11 Dec (recheck.py): real, server-side check missing. Restored by API to default en, languages en (the club had no row before the test).

### BUG-237 Search text: the search title and description never reach search engines

- **Where:** website-data · `/clubs/31753/website-data/languages`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-WLN-04)
- **Steps:** Signed in as the ROW Test Club admin. Texts > Home page and whole site > Edit; title of 230 characters (limit 200), then a QA_TEST_ title and description holding script text; Save; open the public home page
- **Expected:** Title box stops at 200; saved; the page search engines read carries the title and description, as the screen promises ('Search engines show about 60 characters')
- **Actual:** Saved fine (title box kept 200; PUT .../website-languages/en/site/0 204). But the public page still has <title>ROW Test Club</title> in a browser, and a request as Googlebot gets the static <title>Rotary Club</title>: still so 5.5 minutes later. The saved text is only printed on the link-preview page that share bots (WhatsApp, Facebook, LinkedIn...) are sent to: there title, description and og:title carried the QA text, safely escaped. So it works as a share card, not as search text.
- **API:** PUT /api/clubs/31753/website-languages/en/site/0 204
- **State:** fixed. Fixed for browsers and crawlers that run JavaScript: the site reads the saved search title and description; a crawler without JavaScript still needs a server change.
- **Evidence:** `qa/evidence/website-data/DEEP-COM-WLN-04.png`
- **Notes / fix direction:** re-checked by hand 11 Dec (recheck.py): real. Script text was escaped everywhere.

### BUG-238 Contact details: not shown on the public site (Gold theme)

- **Where:** website-data · `https://rcrowlivetest.test.rosteronwheels.com`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-WCD-06)
- **Steps:** Signed in as the ROW Test Club admin. With a 2026-27 contact saved, open the public home, About, /contact and Directory pages
- **Expected:** The email and phone saved are shown to visitors
- **Actual:** With an active 2026-27 contact saved, the public feed /api/public/club/31753/v2/about returns it (email qa+contact@..., phone +1 555 010 0199), but the public site shows neither on Home, About, /contact or Directory: the footer's 'FIND US' block stays empty. Same result 5.5 minutes later (cache ruled out).
- **API:** no write call
- **State:** owner decision. The empty Find us heading is fixed; showing the saved email and phone waits on the owner, because the site hides all contact fields by the 17 Nov decision.
- **Evidence:** ``
- **Notes / fix direction:** re-checked by hand 11 Dec (recheck.py): real on the Gold theme (the club's active theme); other themes not checked

### BUG-239 Banner: 'Deactivate' on the list wipes the banner's link

- **Where:** website-data · `/clubs/31753/website-data/banners/v2`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-WBN-11)
- **Steps:** Signed in as the ROW Test Club admin. Save a banner with a link; press Deactivate banner on its row; read the row again
- **Expected:** Only the status changes
- **Actual:** Banner 305 was saved with link https://example.org/QA_TEST_deep_banners (shown on the public page). After 'Deactivate banner' (PUT .../banners/305 200) link_url was NULL and the edit form's link box was empty. The same happened to an advertisement (WAD-11).
- **API:** no write call
- **State:** fixed. Fixed in the API and on the screen: Deactivate keeps the stored link and document.
- **Evidence:** ``

### BUG-240 Advertisement: 'Deactivate' on the list wipes the link

- **Where:** website-data · `/clubs/31753/website-data/advertisements/v2`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-WAD-11)
- **Steps:** Signed in as the ROW Test Club admin. Save an advertisement with a link; press Deactivate advertisement on its row; read the row again
- **Expected:** Only the status changes
- **Actual:** Advertisement 294: link_url before 'javascript:alert(document.domain)', after 'Deactivate advertisement' (PUT .../advertisements/294 200) link_url NULL. The toggle saves the row without its link.
- **API:** no write call
- **State:** fixed. Fixed in the API and on the screen: Deactivate keeps the stored link and document.
- **Evidence:** ``

### BUG-241 Home layout: an EMPTY layout can be published

- **Where:** website-pages · `/clubs/31753/website-data/pages`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-COM-WHL-01)
- **Steps:** Signed in as the ROW Test Club admin. Pages and layout > Build home layout; Publish with no section
- **Expected:** Refused: add a section first; the public home stays the theme's
- **Actual:** Build home layout, then Publish with no section at all: accepted, message "Home" is published; a home row with a publish date was stored and the public home-layout address answered 200. A club can so replace its home page content with nothing in one click. Removed straight away (the club had no home layout before; none now, public answer 204).
- **API:** POST /api/clubs/31753/website-pages 200; POST /api/clubs/31753/website-pages/6/publish 200
- **State:** fixed. Fixed: a page with no section cannot be published.
- **Evidence:** `qa/evidence/website-pages/DEEP-COM-WHL-01.png`
- **Notes / fix direction:** re-checked 11 Dec from the stored row and the public answer: real. The empty layout was live for under a minute on ROW Test Club, then deleted.

### BUG-242 Image library: delete an image that a published page still uses

- **Where:** website-pages · `/clubs/31753/website-data/pages`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-IMG-04)
- **Steps:** Signed in as the ROW Test Club admin. Other logins try to delete it; then the club admin deletes the image in the library (confirm) while the published page uses it twice; reload the public page
- **Expected:** Other logins 403. Either the delete is refused / warns that the image is in use, or the page drops the picture cleanly: visitors should not see a broken picture
- **Actual:** other logins: [('QA_CA2', 403), ('QA_MEM1', 403)]; message on delete: none (no warning that the image is in use); library row left: False; on the public page afterwards: [['ebsite-pages/club-31753/e82b8828169d4593a140f814e34835b7.png', 0], ['ebsite-pages/club-31753/e82b8828169d4593a140f814e34835b7.png', 0]]; broken pictures: 2; calls: ['DELETE /api/clubs/31753/website-media/5 200']
- **API:** DELETE /api/clubs/31753/website-media/5 200
- **State:** fixed. Fixed: deleting a library file that a published page uses answers 409 with the page names unless forced.
- **Evidence:** `qa/evidence/website-pages/DEEP-COM-IMG-04.png`
- **Notes / fix direction:** re-checked 11 Dec from the public page: real. Deleting a library image that a published page uses gives no warning and leaves two broken pictures on the public page. The QA page was deleted afterwards.

### BUG-243 Page is wider than a 390px phone screen

- **Where:** year-wise-admin-rights · `/settings/year-wise-admin-rights`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (CRAWL-SU-319641-M)
- **Steps:** Open /settings/year-wise-admin-rights as super_admin; set the window to 390 x 844
- **Expected:** Nothing overflows sideways
- **Actual:** page is 656px wider than the screen
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_year_wise_admin_rights-m.jpg`

### BUG-244 Delete a participant added by mistake

- **Where:** youth-programs · `/api/youth/clubs/31753/participants`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-YTH-12)
- **Steps:** Look for a delete on a participant (screen and API)
- **Expected:** A wrong entry can be removed
- **Actual:** There is no delete call for a youth participant (YouthController has add and status only); the QA participant stays in the table as withdrawn.
- **API:** DELETE /api/youth/clubs/31753/officers/2219 204
- **State:** fixed. Fixed: a youth participant with status applied, withdrawn or declined can be deleted (API and screen).
- **Evidence:** `qa/evidence/youth-programs/DEEP-MTG-YTH-12.png`

## Low

### BUG-245 /api/events/events/manage answers 403 when the page loads

- **Where:** events · `/events/[eventId]/analytics` and 20 more pages
- **Roles:** ag, district_admin · **Kind:** UI quality · **Failed cases:** 42 (CRAWL-DI-622174-U, CRAWL-DI-944111-U, CRAWL-DI-752937-U, CRAWL-DI-541070-U ...)
- **Steps:** Open /events/manage/analytics as district_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 1 refused/failed API calls: /api/events/events/manage 403
- **API:** GET /api/events/events/manage 403
- **State:** fixed. Already fixed in the working copy (events layout).
- **Evidence:** `qa/evidence/crawl/district_admin/events_manage_analytics.jpg`
- **Notes / fix direction:** Cause found: the address /events/manage/<section> does not exist; it fell through to the single-event page with "manage" as the event id. Only reachable by a wrong address. Fixed locally 10 Dec: shows Page Not Found, no API call.

### BUG-246 /api/events/events/manage answers 404 when the page loads

- **Where:** events · `/events/[eventId]/analytics` and 20 more pages
- **Roles:** super_admin · **Kind:** UI quality · **Failed cases:** 21 (CRAWL-SU-622174-U, CRAWL-SU-944111-U, CRAWL-SU-752937-U, CRAWL-SU-541070-U ...)
- **Steps:** Open /events/manage/analytics as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 1 refused/failed API calls: /api/events/events/manage 404
- **API:** GET /api/events/events/manage 404
- **State:** fixed. Already fixed in the working copy (events layout).
- **Evidence:** `qa/evidence/crawl/super_admin/events_manage_analytics.jpg`
- **Notes / fix direction:** Cause found: the address /events/manage/<section> does not exist; it fell through to the single-event page with "manage" as the event id. Only reachable by a wrong address. Fixed locally 10 Dec: shows Page Not Found, no API call.

### BUG-247 Console error: Failed to load resource: the server responded with a status of 400 ()

- **Where:** rotary-network · `/clubs/[id]/rotary-network/potential-members` and 8 more pages
- **Roles:** ag, club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 10 (CRAWL-SU-563586-U, CRAWL-DI-563586-U, CRAWL-DI-120934-U, CRAWL-DI-503847-U ...)
- **Steps:** Open /clubs/1/rotary-network/potential-members as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 1 console errors: Failed to load resource: the server responded with a status of 502 ()
- **API:** 0 API calls, none failed
- **State:** server or data. Not code: the console error was a 502 answer from the test server, and the page loads clean locally.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_rotary_network_potential_members.jpg`

### BUG-248 /api/subscriptions: access rule gap

- **Where:** Subscriptions · `GET /api/subscriptions/club/{clubId:int}` and 1 more pages
- **Roles:** ag, club_admin, district_admin, member · **Kind:** authz · **Failed cases:** 8 (AUTHZ-1663-member, AUTHZ-1663-ag, AUTHZ-1663-club_admin, AUTHZ-1663-district_admin ...)
- **Steps:** GET /api/subscriptions/club/31767 as member (victim: QA_TEST_ district 484 / club 31767 / member 2220; unknown ids 999999999; body {})
- **Expected:** DENY (other tenant: refuse)
- **Actual:** HTTP 200, 253 bytes
- **API:** GET /api/subscriptions/club/31767 200
- **State:** fixed. Already fixed in the working copy: another club's or district's state answers 403 (ViewerScope).
- **Evidence:** `qa/evidence/authz/sweep-GET.jsonl`
- **Notes / fix direction:** any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering.

### BUG-249 /api/tenants: access rule gap

- **Where:** Tenants · `GET /api/tenants/{districtId:int}/state`
- **Roles:** ag, club_admin, district_admin, member · **Kind:** authz · **Failed cases:** 4 (AUTHZ-1697-member, AUTHZ-1697-club_admin, AUTHZ-1697-district_admin, AUTHZ-1697-ag)
- **Steps:** GET /api/tenants/484/state as member (victim: QA_TEST_ district 484 / club 31767 / member 2220; unknown ids 999999999; body {})
- **Expected:** SCOPED (other tenant: refuse)
- **Actual:** HTTP 200, 36 bytes
- **API:** GET /api/tenants/484/state 200
- **State:** fixed. Already fixed in the working copy: another club's or district's state answers 403 (ViewerScope).
- **Evidence:** `qa/evidence/authz/sweep-GET.jsonl`
- **Notes / fix direction:** any signed-in user can read another district's or club's subscription and tenant state (plan state, end date, grace days). Check the caller's scope before answering.

### BUG-250 Page loads clean

- **Where:** announcements · `/clubs/[id]/announcements/v2`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-574859-U, CRAWL-DI-574859-U, CRAWL-TC-574859-U)
- **Steps:** Open /clubs/1/announcements/v2 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/announcement/Group1/image_cropper_1793342543314_bd4906a530102026121237PM.jpg, https://test.rosteronwheels.com/Documents/announcement/Group1/announcement-1793342705660_8c34a51530102026121508PM.jpg
- **API:** 15 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_announcements_v2.jpg`

### BUG-251 Page loads clean

- **Where:** astryx-preview · `/astryx-preview`
- **Roles:** ag, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-942558-U, CRAWL-DI-942558-U, CRAWL-AG-942558-U)
- **Steps:** Open /astryx-preview as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** error text on screen: Page Not Found
- **API:** 7 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/super_admin/astryx_preview.jpg`

### BUG-252 /api/clubs/{id}/attendance/NaN answers 400 when the page loads

- **Where:** attendance · `/clubs/[id]/attendance/[attendanceId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-524774-U, CRAWL-DI-524774-U, CRAWL-TC-524774-U)
- **Steps:** Open /clubs/1/attendance/standing/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 1 refused/failed API calls: /api/clubs/1/attendance/NaN 400; 1 console errors: Failed to load resource: the server responded with a status of 400 ()
- **API:** GET /api/clubs/1/attendance/NaN 400
- **State:** fixed. Already fixed in the working copy: the page no longer calls the API with a NaN id.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_attendance_standing_edit.jpg`
- **Notes / fix direction:** Cause found: the test crawler opened this address with a word where a numeric id belongs, and the page sent that on to the API as NaN. A real user only gets here with a mistyped or stale link. Fixed locally 10 Dec: the page now shows its not-found message and makes no call.

### BUG-253 /api/clubs/{id}/monthly-reports/init/NaN/{id} answers 404 when the page loads

- **Where:** club-monthly-report · `/clubs/[id]/club-monthly-report/[yearId]/[month]`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-190950-U, CRAWL-DI-190950-U, CRAWL-TC-190950-U)
- **Steps:** Open /clubs/1/club-monthly-report/v3/47 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 1 refused/failed API calls: /api/clubs/1/monthly-reports/init/NaN/47 404
- **API:** POST /api/clubs/1/monthly-reports/init/NaN/47 404
- **State:** fixed. Already fixed in the working copy: the page no longer calls the API with a NaN id.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_club_monthly_report_v3_47.jpg`
- **Notes / fix direction:** Cause found: the test crawler opened this address with a word where a numeric id belongs, and the page sent that on to the API as NaN. A real user only gets here with a mistyped or stale link. Fixed locally 10 Dec: the page now shows its not-found message and makes no call.

### BUG-254 /api/clubs/{id}/monthly-reports/init/{id}/NaN answers 404 when the page loads

- **Where:** club-monthly-report · `/clubs/[id]/club-monthly-report/[yearId]/[month]/preview`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-579168-U, CRAWL-DI-579168-U, CRAWL-TC-579168-U)
- **Steps:** Open /clubs/1/club-monthly-report/v3/47/preview as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 1 refused/failed API calls: /api/clubs/1/monthly-reports/init/47/NaN 404
- **API:** POST /api/clubs/1/monthly-reports/init/47/NaN 404
- **State:** fixed. Fixed: the old monthly report preview got the same id guard as its sibling page.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_club_monthly_report_v3_47_preview.jpg`
- **Notes / fix direction:** Cause found: the test crawler opened this address with a word where a numeric id belongs, and the page sent that on to the API as NaN. A real user only gets here with a mistyped or stale link. Fixed locally 10 Dec: the page now shows its not-found message and makes no call.

### BUG-255 Page loads clean

- **Where:** club-service · `/clubs/[id]/club-service/v2`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-007967-U, CRAWL-DI-007967-U, CRAWL-TC-007967-U)
- **Steps:** Open /clubs/1/club-service/v2 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album426/2dbcc910-7521-44f0-b0c9-a6fbf572a6af.jpg, https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album419/98bba1c1-75d0-44d3-a293-9b991620b6d1.jpg
- **API:** 13 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_club_service_v2.jpg`

### BUG-256 Page loads clean

- **Where:** club-service · `/clubs/[id]/club-service/v2/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-976621-U, CRAWL-DI-976621-U, CRAWL-TC-976621-U)
- **Steps:** Open /clubs/1/club-service/v2/344/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album344/71ddc8ce-4e40-4206-9438-1b4415832334.png
- **API:** 17 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_club_service_v2_344_edit.jpg`

### BUG-257 Page loads clean

- **Where:** community-service · `/clubs/[id]/community-service/v2/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-707654-U, CRAWL-DI-707654-U, CRAWL-TC-707654-U)
- **Steps:** Open /clubs/1/community-service/v2/393/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album393/2ea56e98-78d5-4c7f-9deb-5b9f61f92b82.png
- **API:** 19 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_community_service_v2_393_edit.jpg`

### BUG-258 Page loads clean

- **Where:** international-service · `/clubs/[id]/international-service/v2/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-973375-U, CRAWL-DI-973375-U, CRAWL-TC-973375-U)
- **Steps:** Open /clubs/1/international-service/v2/313/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album313/5537a7e4-720e-4745-b30a-516f6b9cec43.png, https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album313/9f501f6a-86a3-437f-a973-9c6f2f929a83.png
- **API:** 19 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_international_service_v2_313_edit.jpg`

### BUG-259 Page loads clean

- **Where:** members · `/clubs/[id]/members`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-649172-U, CRAWL-DI-649172-U, CRAWL-TC-649172-U)
- **Steps:** Open /clubs/1/members as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/directory/5b63ecec-3959-452f-af1b-1d89b2cc4b57.jpg, https://test.rosteronwheels.com/Documents/directory/04351476-5cde-4a29-9a3b-6cec22150ecd.png
- **API:** 10 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_members.jpg`

### BUG-260 Page loads clean

- **Where:** new-generation-service · `/clubs/[id]/new-generation-service/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-623413-U, CRAWL-DI-623413-U, CRAWL-TC-623413-U)
- **Steps:** Open /clubs/1/new-generation-service/332/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album332/868a220e-82b7-476f-86bd-42ba7592a01f.png
- **API:** 12 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_new_generation_service_332_edit.jpg`

### BUG-261 Page loads clean

- **Where:** new-generation-service · `/clubs/[id]/new-generation-service/[projectId]`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-206288-U, CRAWL-DI-206288-U, CRAWL-TC-206288-U)
- **Steps:** Open /clubs/1/new-generation-service/332 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album332/868a220e-82b7-476f-86bd-42ba7592a01f.png
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_new_generation_service_332.jpg`

### BUG-262 Page loads clean

- **Where:** new-generation-service · `/clubs/[id]/new-generation-service/v2/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-290189-U, CRAWL-DI-290189-U, CRAWL-TC-290189-U)
- **Steps:** Open /clubs/1/new-generation-service/v2/332/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album332/868a220e-82b7-476f-86bd-42ba7592a01f.png
- **API:** 21 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_new_generation_service_v2_332_edit.jpg`

### BUG-263 Page loads clean

- **Where:** past-presidents · `/clubs/[id]/past-presidents/v2`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-385059-U, CRAWL-DI-385059-U, CRAWL-TC-385059-U)
- **Steps:** Open /clubs/1/past-presidents/v2 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/pastpresidents/Group1/pp_image_cropper_138253B8-24AD-44D5-933D-6941E871E910-2571-000001B4F0FB9BF1_7a0aeae3300720260246
- **API:** 12 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_past_presidents_v2.jpg`

### BUG-264 Page loads clean

- **Where:** public-image-initiative · `/clubs/[id]/public-image-initiative/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-798941-U, CRAWL-DI-798941-U, CRAWL-TC-798941-U)
- **Steps:** Open /clubs/1/public-image-initiative/302/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album302/a327b030-0f44-427b-b4d8-5d77393a802d.png
- **API:** 12 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_public_image_initiative_302_edit.jpg`

### BUG-265 Page loads clean

- **Where:** public-image-initiative · `/clubs/[id]/public-image-initiative/[projectId]`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-391332-U, CRAWL-DI-391332-U, CRAWL-TC-391332-U)
- **Steps:** Open /clubs/1/public-image-initiative/302 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album302/a327b030-0f44-427b-b4d8-5d77393a802d.png
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_public_image_initiative_302.jpg`

### BUG-266 Page loads clean

- **Where:** public-image-initiative · `/clubs/[id]/public-image-initiative/v2/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-036410-U, CRAWL-DI-036410-U, CRAWL-TC-036410-U)
- **Steps:** Open /clubs/1/public-image-initiative/v2/302/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album302/a327b030-0f44-427b-b4d8-5d77393a802d.png
- **API:** 20 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_public_image_initiative_v2_302_edit.jpg`

### BUG-267 Page loads clean

- **Where:** upcoming-events · `/clubs/[id]/upcoming-events/v2`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-789011-U, CRAWL-DI-789011-U, CRAWL-TC-789011-U)
- **Steps:** Open /clubs/1/upcoming-events/v2 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/Event/Group2765/event-1787203068993_9a8d76fc20082026104748AM.png, https://test.rosteronwheels.com/Documents/Event/Group1/event-1787203782157_53e30e9120082026105941AM.png
- **API:** 17 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_upcoming_events_v2.jpg`

### BUG-268 Page loads clean

- **Where:** upcoming-events · `/clubs/[id]/upcoming-events/[eventId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-799944-U, CRAWL-DI-799944-U, CRAWL-TC-799944-U)
- **Steps:** Open /clubs/1/upcoming-events/2249/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/Event/Group2765/event-1787141998381_3794b74719082026054958PM.png
- **API:** 10 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_upcoming_events_2249_edit.jpg`

### BUG-269 Page loads clean

- **Where:** upcoming-events · `/clubs/[id]/upcoming-events/[eventId]`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-538408-U, CRAWL-DI-538408-U, CRAWL-TC-538408-U)
- **Steps:** Open /clubs/1/upcoming-events/2249 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/Event/Group2765/event-1787141998381_3794b74719082026054958PM.png
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_upcoming_events_2249.jpg`

### BUG-270 Page takes more than 8 s to load

- **Where:** vocational-service · `/clubs/[id]/vocational-service/v2`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** performance · **Failed cases:** 3 (CRAWL-SU-509621-P, CRAWL-DI-509621-P, CRAWL-TC-509621-P)
- **Steps:** Open /clubs/1/vocational-service/v2 as super_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 9215 ms, 13 API calls
- **API:** 13 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_vocational_service_v2.jpg`

### BUG-271 Page loads clean

- **Where:** vocational-service · `/clubs/[id]/vocational-service/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-895955-U, CRAWL-DI-895955-U, CRAWL-TC-895955-U)
- **Steps:** Open /clubs/1/vocational-service/297/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album297/5e3aa0ed-13ab-4693-9684-6fba311d7608.png
- **API:** 12 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_vocational_service_297_edit.jpg`

### BUG-272 Page loads clean

- **Where:** vocational-service · `/clubs/[id]/vocational-service/[projectId]`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-686203-U, CRAWL-DI-686203-U, CRAWL-TC-686203-U)
- **Steps:** Open /clubs/1/vocational-service/297 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album297/5e3aa0ed-13ab-4693-9684-6fba311d7608.png
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_vocational_service_297.jpg`

### BUG-273 Page loads clean

- **Where:** vocational-service · `/clubs/[id]/vocational-service/v2/[projectId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-523624-U, CRAWL-DI-523624-U, CRAWL-TC-523624-U)
- **Steps:** Open /clubs/1/vocational-service/v2/297/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/gallery/Group1/2026_27/Album297/5e3aa0ed-13ab-4693-9684-6fba311d7608.png
- **API:** 19 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_vocational_service_v2_297_edit.jpg`

### BUG-274 Page loads clean

- **Where:** weblinks · `/clubs/[id]/weblinks`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-687660-U, CRAWL-DI-687660-U, CRAWL-TC-687660-U)
- **Steps:** Open /clubs/1/weblinks as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/Weblink/Group1/13032025064510PM_istockphoto-951945718-612x612.jpg, https://test.rosteronwheels.com/Documents/Weblink/Group1/25072025022915PM_2bzHdxFrz4zbMCiBXoQuSBm4ytT.jpg
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_weblinks.jpg`

### BUG-275 Page loads clean

- **Where:** website-data · `/clubs/[id]/website-data/advertisements`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-448485-U, CRAWL-DI-448485-U, CRAWL-TC-448485-U)
- **Steps:** Open /clubs/1/website-data/advertisements as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/advertisement/d3464c55-9aa6-4aa7-b033-11f1a04ff557.png
- **API:** 11 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_website_data_advertisements.jpg`

### BUG-276 Page loads clean

- **Where:** website-data · `/clubs/[id]/website-data/advertisements/v2`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-379772-U, CRAWL-DI-379772-U, CRAWL-TC-379772-U)
- **Steps:** Open /clubs/1/website-data/advertisements/v2 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/advertisement/d3464c55-9aa6-4aa7-b033-11f1a04ff557.png
- **API:** 12 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_website_data_advertisements_v2.jpg`

### BUG-277 Page loads clean

- **Where:** website-data · `/clubs/[id]/website-data/banners`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-807150-U, CRAWL-DI-807150-U, CRAWL-TC-807150-U)
- **Steps:** Open /clubs/1/website-data/banners as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/banner/fbfdcdb4-8d69-49b8-94cf-1403e92dc6f5.png, https://test.rosteronwheels.com/uploads/banner/3f445f54-1178-4a43-93cb-65ad6662b1ca.jpg
- **API:** 11 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_website_data_banners.jpg`

### BUG-278 Page loads clean

- **Where:** website-data · `/clubs/[id]/website-data/banners/v2`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-734577-U, CRAWL-DI-734577-U, CRAWL-TC-734577-U)
- **Steps:** Open /clubs/1/website-data/banners/v2 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/banner/fbfdcdb4-8d69-49b8-94cf-1403e92dc6f5.png, https://test.rosteronwheels.com/uploads/banner/3f445f54-1178-4a43-93cb-65ad6662b1ca.jpg
- **API:** 12 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_website_data_banners_v2.jpg`

### BUG-279 Page loads clean

- **Where:** website-data · `/clubs/[id]/website-data/advertisements/v2/[adId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-428029-U, CRAWL-DI-428029-U, CRAWL-TC-428029-U)
- **Steps:** Open /clubs/1/website-data/advertisements/v2/154/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/advertisement/d3464c55-9aa6-4aa7-b033-11f1a04ff557.png
- **API:** 13 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_website_data_advertisements_v2_154_edit.jpg`

### BUG-280 Page loads clean

- **Where:** website-data · `/clubs/[id]/website-data/banners/v2/[bannerId]/edit`
- **Roles:** club_admin, district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 3 (CRAWL-SU-696748-U, CRAWL-DI-696748-U, CRAWL-TC-696748-U)
- **Steps:** Open /clubs/1/website-data/banners/v2/190/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/banner/fbfdcdb4-8d69-49b8-94cf-1403e92dc6f5.png
- **API:** 11 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_website_data_banners_v2_190_edit.jpg`

### BUG-281 Page loads clean

- **Where:** clubs · `/districts/[id]/clubs/v2/[clubId]`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-275648-U, CRAWL-DI-275648-U)
- **Steps:** Open /districts/1/clubs/v2/1 as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/directory/5b63ecec-3959-452f-af1b-1d89b2cc4b57.jpg, https://test.rosteronwheels.com/Documents/directory/04351476-5cde-4a29-9a3b-6cec22150ecd.png
- **API:** 7 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_clubs_v2_1.jpg`

### BUG-282 Page loads clean

- **Where:** district-committee · `/districts/[id]/district-committee/v2/committee`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-094192-U, CRAWL-DI-094192-U)
- **Steps:** Open /districts/1/district-committee/v2/committee as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/DistrictCommittee/Group2/038c2b79-a896-4a3d-a2f1-f79c9c0a243a.jpg, https://test.rosteronwheels.com/Documents/DistrictCommittee/Group2/8ac4cfb0-472f-4db0-a8f2-d3781bc835a5.png
- **API:** 10 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_district_committee_v2_committee.jpg`

### BUG-283 Page loads clean

- **Where:** district-events · `/districts/[id]/district-events/v2/[eventId]/edit`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-892727-U, CRAWL-DI-892727-U)
- **Steps:** Open /districts/1/district-events/v2/299/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/DistrictEvent/1/cc180c58-e54a-44c5-aae5-d387ad3f7783.jpg
- **API:** 14 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_district_events_v2_299_edit.jpg`

### BUG-284 /api/event-payment-links/NaN answers 400 when the page loads

- **Where:** event-payment-links · `/settings/event-payment-links/[linkId]/members` and 1 more pages
- **Roles:** super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-862383-U, CRAWL-SU-102021-U)
- **Steps:** Open /settings/event-payment-links/create/members as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 3 refused/failed API calls: /api/event-payment-links/NaN 400, /api/event-payment-links/NaN/members 400; 3 console errors: Failed to load resource: the server responded with a status of 400 ()
- **API:** GET /api/event-payment-links/NaN 400; GET /api/event-payment-links/NaN/members 400
- **State:** fixed. Already fixed in the working copy: the page no longer calls the API with a NaN id.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_event_payment_links_create_members.jpg`
- **Notes / fix direction:** Cause found: the test crawler opened this address with a word where a numeric id belongs, and the page sent that on to the API as NaN. A real user only gets here with a mistyped or stale link. Fixed locally 10 Dec: the page now shows its not-found message and makes no call.

### BUG-285 Page loads clean

- **Where:** members · `/districts/[id]/members`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-133220-U, CRAWL-DI-133220-U)
- **Steps:** Open /districts/1/members as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/directory/5b63ecec-3959-452f-af1b-1d89b2cc4b57.jpg, https://test.rosteronwheels.com/Documents/directory/06a51a0f-c53b-4605-b3e2-1960fb568a28.png
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_members.jpg`

### BUG-286 Page loads clean

- **Where:** my-district-website · `/district-admin-dashboard/my-district-website/advertisements`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-622217-U, CRAWL-DI-622217-U)
- **Steps:** Open /district-admin-dashboard/my-district-website/advertisements as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/advertisement/d40a8f2e-dc0a-47bf-91a1-6d6eaafdfa0d.jpg, https://test.rosteronwheels.com/uploads/advertisement/ed2606b0-176c-40a4-a84c-3c78f1d7522a.jpg
- **API:** 26 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/district_admin_dashboard_my_district_website_advertisements.jpg`

### BUG-287 Page loads clean

- **Where:** my-district-website · `/district-admin-dashboard/my-district-website/banners`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-557310-U, CRAWL-DI-557310-U)
- **Steps:** Open /district-admin-dashboard/my-district-website/banners as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/banner/417ab9b9-6f08-44a9-bac6-e014a2912002.jpg, https://test.rosteronwheels.com/uploads/banner/5ec7fc1f-76b1-48cc-bc48-3999d550d783.jpg
- **API:** 25 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/district_admin_dashboard_my_district_website_banners.jpg`

### BUG-288 Page takes more than 8 s to load

- **Where:** past-presidents · `/clubs/[id]/past-presidents/v2`
- **Roles:** district_admin, super_admin · **Kind:** performance · **Failed cases:** 2 (CRAWL-SU-385059-P, CRAWL-DI-385059-P)
- **Steps:** Open /clubs/1/past-presidents/v2 as super_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 10705 ms, 12 API calls
- **API:** 12 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/clubs_1_past_presidents_v2.jpg`

### BUG-289 Page loads clean

- **Where:** projects · `/districts/[id]/projects/v2/[projectId]/edit`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-188393-U, CRAWL-DI-188393-U)
- **Steps:** Open /districts/1/projects/v2/338/edit as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/DistrictProject/1/574c1be3-85b5-4bee-ab22-f0489951ede9.jpg
- **API:** 16 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_projects_v2_338_edit.jpg`

### BUG-290 Page takes more than 8 s to load

- **Where:** rcc-goals · `/district-admin-dashboard/rcc-goals`
- **Roles:** district_admin, super_admin · **Kind:** performance · **Failed cases:** 2 (CRAWL-SU-805180-P, CRAWL-DI-805180-P)
- **Steps:** Open /district-admin-dashboard/rcc-goals as super_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 10291 ms, 69 API calls
- **API:** 69 calls
- **State:** fixed. The page loaded everything twice and re-asked for sync status on every redraw: 84 data calls to 47.
- **Evidence:** `qa/evidence/crawl/super_admin/district_admin_dashboard_rcc_goals.jpg`

### BUG-291 Page loads clean

- **Where:** upcoming-events · `/districts/[id]/upcoming-events`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-637012-U, CRAWL-DI-637012-U)
- **Steps:** Open /districts/1/upcoming-events as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/Event/Group2/event-1792575314621_3e591b3f21102026030514PM.jpg, https://test.rosteronwheels.com/Documents/Event/Group1/event-1790758784924_c0e0ca9b30092026022948PM.jpg
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_upcoming_events.jpg`

### BUG-292 Page loads clean

- **Where:** weblinks · `/districts/[id]/weblinks`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-410522-U, CRAWL-DI-410522-U)
- **Steps:** Open /districts/1/weblinks as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/Documents/Weblink/Group1/08012025113313AM_pexels-photo-85773.jpeg, https://test.rosteronwheels.com/Documents/Weblink/Group1/18022025071646PM_2037690.png
- **API:** 9 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_weblinks.jpg`

### BUG-293 Page loads clean

- **Where:** website-data · `/districts/[id]/website-data/advertisements`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-207481-U, CRAWL-DI-207481-U)
- **Steps:** Open /districts/1/website-data/advertisements as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/advertisement/d40a8f2e-dc0a-47bf-91a1-6d6eaafdfa0d.jpg, https://test.rosteronwheels.com/uploads/advertisement/ed2606b0-176c-40a4-a84c-3c78f1d7522a.jpg
- **API:** 11 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_website_data_advertisements.jpg`

### BUG-294 Page loads clean

- **Where:** website-data · `/districts/[id]/website-data/banners`
- **Roles:** district_admin, super_admin · **Kind:** UI quality · **Failed cases:** 2 (CRAWL-SU-787193-U, CRAWL-DI-787193-U)
- **Steps:** Open /districts/1/website-data/banners as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** broken images: https://test.rosteronwheels.com/uploads/banner/417ab9b9-6f08-44a9-bac6-e014a2912002.jpg, https://test.rosteronwheels.com/uploads/banner/5ec7fc1f-76b1-48cc-bc48-3999d550d783.jpg
- **API:** 11 API calls, none failed
- **State:** server or data. Not code: the picture files are missing on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts_1_website_data_banners.jpg`

### BUG-295 Subdomain check message

- **Where:** Club website billing · `GET /api/website-billing/check-subdomain`
- **Roles:** club_admin · **Kind:** UI quality · **Failed cases:** 1 (UI-COPY-001)
- **Steps:** Call the subdomain check with a 2-letter name
- **Test data:** `rc`
- **Expected:** 'Subdomain must be 3 to 30 characters.'
- **Actual:** 'Subdomain must be 3�30 characters.' (broken character where a dash was)
- **API:** GET /api/website-billing/check-subdomain 200
- **State:** fixed. Already fixed: the broken character in the subdomain message is gone (WebsiteDomainHelper).
- **Evidence:** `qa/evidence/authz/sweep-GET.jsonl`
- **Notes / fix direction:** Source file saved in the wrong encoding; replace the dash with "to".

### BUG-296 Translate text

- **Where:** I18n · `POST /api/i18n/translate`
- **Roles:** anon · **Kind:** security · **Failed cases:** 1 (SEC-API-001)
- **Steps:** Signed out: POST {"target":"fr","source":"en","q":["quality assurance probe sentence"]}
- **Expected:** Sign-in required, or only known UI strings accepted
- **Actual:** HTTP 200 for a signed-out caller with free text (the text came back untranslated this time). Limited to 120 a minute per IP
- **API:** POST /api/i18n/translate 200
- **State:** owner decision. By design today (sign-in and public pages need it, with limits for visitors); the owner decides if it should be tighter.
- **Evidence:** `qa/security-static.md`
- **Notes / fix direction:** I18nController.cs:53. Risk: paid translation quota used by outsiders once a provider is on.

### BUG-297 Duplicate email / mobile check

- **Where:** Members · `PUT /api/Members/{id}`
- **Roles:** member · **Kind:** security · **Failed cases:** 1 (SEC-INFO-001)
- **Steps:** As a plain member, save own record with the email of a member in another district
- **Test data:** `email of QA_TEST_ Member Two (district 484)`
- **Expected:** Generic 'already in use' message
- **Actual:** 409: 'This email is already used by QA_TEST_ Member Two in QA_TEST_ Club B.' Nothing saved
- **API:** PUT /api/Members/2219 409
- **State:** fixed. Fixed: the duplicate check names the holder only to Super Admin or the holder's club manager.
- **Evidence:** `qa/evidence/authz/SEC-S-006-008.json`
- **Notes / fix direction:** Lets any member turn an email or phone number into a name and club, platform-wide. MembersController.cs:299-343.

### BUG-298 Delete-my-account request

- **Where:** Privacy · `POST /api/privacy/me/erase-request`
- **Roles:** member · **Kind:** validation · **Failed cases:** 1 (API-SELF-002)
- **Steps:** POST /api/privacy/me/erase-request with an empty body
- **Test data:** `{}`
- **Expected:** Asks for a confirmation (typed name or password) before filing
- **Actual:** HTTP 200: an erase request 'awaiting_approval' is filed at once. Erasure itself still needs a second admin's approval
- **API:** POST /api/privacy/me/erase-request 200
- **State:** owner decision. Not changed: the app already asks for confirmation and a server password check would break the build in store review, so a typed confirmation waits on the owner.
- **Evidence:** `qa/evidence/authz/sweep-WRITE.jsonl`
- **Notes / fix direction:** Filed by the sweep for members 2058, 2059, 2218, 2219; all four were rejected again through POST /api/privacy/requests/{id}/reject. A stolen token is enough to file it.

### BUG-299 /api/admin: access rule gap

- **Where:** RotaryOrgSync · `GET /api/admin/rotary-org-sync/ping`
- **Roles:** super_admin · **Kind:** authz · **Failed cases:** 1 (AUTHZ-1643-super_admin)
- **Steps:** GET /api/admin/rotary-org-sync/ping as super_admin (own tenant ids)
- **Expected:** no server error
- **Actual:** HTTP 500
- **API:** GET /api/admin/rotary-org-sync/ping 500
- **State:** fixed. Fixed: the Rotary.org ping answers 502 with a plain message instead of 500.
- **Evidence:** `qa/evidence/authz/sweep-GET.jsonl`
- **Notes / fix direction:** Rotary.org ping answers 500 on test (external login not reachable from the test server or not configured). Shows as a server error instead of a clear message.

### BUG-300 Server version headers

- **Where:** Transport and headers · `https://test.rosteronwheels.com`
- **Roles:** anon · **Kind:** security · **Failed cases:** 1 (SEC-HDR-005)
- **Steps:** Read Server / X-Powered-By
- **Expected:** Not disclosed
- **Actual:** Server: Microsoft-IIS/10.0, X-Powered-By: ASP.NET, X-Powered-By-Plesk: PleskWin
- **State:** server or data. The API no longer sends its own Server header; the IIS, ASP.NET and Plesk headers the test saw must be removed in IIS on the server.
- **Evidence:** `qa/evidence/authz/headers-admin-login.txt`
- **Notes / fix direction:** Remove in IIS (customHeaders remove + removeServerHeader).

### BUG-301 Permissions-Policy

- **Where:** Transport and headers · `https://test.rosteronwheels.com`
- **Roles:** anon · **Kind:** security · **Failed cases:** 1 (SEC-HDR-006)
- **Steps:** Read headers
- **Expected:** Present
- **Actual:** not sent
- **State:** server or data. The API now sends Permissions-Policy and the admin template carries it, but the header on the site comes from the server's own web.config, which was not touched.
- **Evidence:** `qa/evidence/authz/headers-admin-login.txt`
- **Notes / fix direction:** Add Permissions-Policy (camera, microphone, geolocation limited to self).

### BUG-302 Page loads clean

- **Where:** ag-reports · `/ag-reports`
- **Roles:** super_admin · **Kind:** UI quality · **Failed cases:** 1 (CRAWL-SU-574562-U)
- **Steps:** Open /ag-reports as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** error text on screen: Access Denied
- **API:** 7 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/super_admin/ag_reports.jpg`

### BUG-303 Phone width 390

- **Where:** app-maintenance · `/settings/app-maintenance`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-32)
- **Steps:** As super_admin: /settings/app-maintenance at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 553px wider than the screen
- **API:** no write call
- **State:** fixed. Fixed in round 2: App maintenance went from 619 px to 390 px wide.
- **Evidence:** `qa/evidence/app-maintenance/DEEP-DST-SAV-32.png`

### BUG-304 The screen stays on the tab after a save

- **Where:** attendance · `/clubs/[id]/attendance/standing`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-ATT-34)
- **Steps:** Save on Makeups / Leave of absence / Exemptions / Meetings / Settings
- **Expected:** The same tab stays open
- **Actual:** fell back to the first tab (Standing) after a save on: ['Exemptions', 'Leave of absence', 'Makeups', 'Meetings', 'Settings']
- **State:** fixed. Fixed: the attendance standing screen stays on its tab after a save.
- **Evidence:** `qa/evidence/attendance/DEEP-MTG-ATT-34.png`

### BUG-305 Phone width 390

- **Where:** attendance · `/settings/attendance-qr`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MTG-ATQ-10)
- **Steps:** QR switch screen at 390 wide
- **Expected:** No sideways overflow
- **Actual:** 553 px
- **API:** POST /api/auth/login 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/attendance/DEEP-MTG-ATQ-10.png`
- **Notes / fix direction:** Confirmed by DEEP-MTG-AQ2-01: page is 943 px wide in a 390 px window; the Super Admin settings tab bar (nav, 891 px) does not wrap or scroll inside itself.

### BUG-306 Re-check of ATQ-10: QR attendance settings page at phone width 390

- **Where:** attendance · `/settings/attendance-qr`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-MTG-AQ2-01)
- **Steps:** Super Admin > /settings/attendance-qr at 390 wide
- **Expected:** No sideways scroll of the page
- **Actual:** 553 px wider than the screen; page scroll width / window [943, 390]; widest elements [['SPAN', 'pointer-events-none absolute start-full top-0 size', 943, 20], ['NAV', 'absolute -start-px -top-px rounded-ee-[20px] bg-ba', 923, 891], ['UL', 'm-0 flex list-none items-center gap-1 p-0', 915, 883], ['LI', '', 915, 141]]
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/attendance/DEEP-MTG-AQ2-01.png`

### BUG-307 Phone width 390

- **Where:** audit-log · `/settings/audit-log`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-39)
- **Steps:** As super_admin: /settings/audit-log at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 400px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/audit-log/DEEP-DST-SAV-39.png`

### BUG-308 Board non-member: long name, letters in mobile, wrong email

- **Where:** board-of-directors · `/clubs/31753/board-of-directors/v2/add`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-BOD-02)
- **Steps:** Signed in as the ROW Test Club admin. Non-member: 400-character name; mobile 'abc' + 40 digits; email 'not-an-email'; designation Club Learning Facilitator; Save
- **Expected:** Name and mobile have limits; the wrong email is refused; nothing saved
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. name kept 400 chars; mobile kept 'abc9999999999999' (43 chars); calls ['POST /api/clubs/31753/board-of-directors 400']; messages [] 'Error |  | NonMemberEmail must be a valid email address. |  | OK'; saved none; designations offered 0
- **API:** POST /api/clubs/31753/board-of-directors 400
- **State:** fixed. Fixed: the server now answers over-long text with a plain message (round 1) and the input boxes have length limits (round 2 admin).
- **Evidence:** `qa/evidence/board-of-directors/DEEP-MEM-BOD-02.png`

### BUG-309 Board non-member: long name, letters in mobile, wrong email

- **Where:** board-of-directors · `/clubs/1/board-of-directors/v2/add`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-BODT-02)
- **Steps:** Thane City View opened as Super Admin through Global Search > Open. Non-member: 400-character name; mobile 'abc' + 40 digits; email 'not-an-email'; designation Club Learning Facilitator; Save
- **Expected:** Name and mobile have limits; the wrong email is refused; nothing saved
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. name kept 400 chars; mobile kept 'abc9999999999999' (43 chars); calls ['POST /api/clubs/1/board-of-directors 400']; messages [] 'Error |  | NonMemberEmail must be a valid email address. |  | OK'; saved none; designations offered 0
- **API:** POST /api/clubs/1/board-of-directors 400
- **State:** fixed. Same pages as BOD-02 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).
- **Evidence:** `qa/evidence/board-of-directors/DEEP-MEM-BODT-02.png`

### BUG-310 Sub group picker opens on the current Rotary year

- **Where:** bulletins · `/clubs/31753/bulletins/[id]`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-BUL-20)
- **Steps:** Signed in as the ROW Test Club admin. Recipients > Sub groups; read the year shown first (today is in 2026-27)
- **Expected:** The current year 2026-27 is preselected
- **Actual:** preselected year: 2027-28; the current year's groups show only after changing it
- **API:** POST /api/auth/login 200
- **State:** fixed. Fixed: the sub group picker opens on the current Rotary year.
- **Evidence:** `qa/evidence/bulletins/DEEP-COM-BUL-20.png`

### BUG-311 Auto points footer row matches the rows

- **Where:** citation · `/clubs/[id]/citation/v2`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-CIT-10)
- **Steps:** ROW Test Club admin > District Awards > Auto Points: read the 'Total Auto Points' row
- **Expected:** Count column = 7 (sum of the rows' counts), total 420
- **Actual:** footer row: 'munity Service\t–\t0\t4\t–\t0 | 6\ttest1\tPPH Camp\t–\t10\t0\t–\t0 | Total Auto Points\t0\t420'; the rows' counts are 1, 0, 2, 0, 4, 0 (sum 7), totals sum 420
- **API:** POST /api/auth/login 200
- **State:** not a bug. Not a bug: the footer cells are the bonus total and the points total, there is no count total.
- **Evidence:** `qa/evidence/citation/DEEP-MNY-CIT-10.png`

### BUG-312 /api/club-dues/NaN answers 400 when the page loads

- **Where:** club-dues · `/settings/club-dues/[duesId]/clubs`
- **Roles:** super_admin · **Kind:** UI quality · **Failed cases:** 1 (CRAWL-SU-082385-U)
- **Steps:** Open /settings/club-dues/create/clubs as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 3 refused/failed API calls: /api/club-dues/NaN 400, /api/club-dues/NaN/clubs 400, /api/club-dues/NaN/export 401; 2 console errors: Failed to load resource: the server responded with a status of 400 ()
- **API:** GET /api/club-dues/NaN 400; GET /api/club-dues/NaN/clubs 400; GET /api/club-dues/NaN/export 401
- **State:** fixed. Already fixed in the working copy: the page no longer calls the API with a NaN id.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_club_dues_create_clubs.jpg`
- **Notes / fix direction:** Cause found: the test crawler opened this address with a word where a numeric id belongs, and the page sent that on to the API as NaN. A real user only gets here with a mistyped or stale link. Fixed locally 10 Dec: the page now shows its not-found message and makes no call.

### BUG-313 Create refuses 3-decimal rate 1.005

- **Where:** club-dues · `POST /api/club-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-CDU-05)
- **Steps:** Super Admin > Settings > District Dues. The wizard's create request for QA_TEST_9901 with 3-decimal rate 1.005
- **Test data:** `{'DefaultPerMemberRate': '1.005', 'OfflinePerMemberRate': '1.005'}`
- **Expected:** Refused (400) with a clear message
- **Actual:** HTTP 200 {'id': 12}; row saved: True cdues  | NULL          | | +----------------------+----------------------+---------------+
- **API:** POST /api/club-dues 200; PATCH /api/club-dues/11/toggle-active 200; DELETE /api/club-dues/11 500; POST /api/club-dues 400; POST /api/club-dues 200
- **State:** fixed. Fixed: the shared money rule refuses a third decimal.
- **Evidence:** ``

### BUG-314 Page takes more than 8 s to load

- **Where:** club-service · `/clubs/[id]/club-service/v2`
- **Roles:** district_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-DI-007967-P)
- **Steps:** Open /clubs/1/club-service/v2 as district_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 8150 ms, 14 API calls
- **API:** 14 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/district_admin/clubs_1_club_service_v2.jpg`

### BUG-315 Phone width 390

- **Where:** clubs · `/clubs`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-11)
- **Steps:** As super_admin: /clubs at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 735px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/clubs/DEEP-DST-SAV-11.png`

### BUG-316 Phone width 390

- **Where:** cross-district-access · `/settings/cross-district-access`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-XDA-09)
- **Steps:** open at 390 wide
- **Expected:** No sideways page scroll; New grant reachable
- **Actual:** page 909px wider than the screen; New grant visible=True
- **API:** POST /api/district-access-grants 200
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/cross-district-access/DEEP-DST-XDA-09.png`

### BUG-317 Phone width 390

- **Where:** currency · `/settings/currency`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-30)
- **Steps:** As super_admin: /settings/currency at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 400px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/currency/DEEP-DST-SAV-30.png`

### BUG-318 Page takes more than 8 s to load

- **Where:** daily-stats-report · `/settings/daily-stats-report`
- **Roles:** super_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-SU-598203-P)
- **Steps:** Open /settings/daily-stats-report as super_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 10829 ms, 8 API calls
- **API:** 8 calls
- **State:** fixed. The counts screen no longer builds the whole emailed report: 3568 ms to about 200 ms, same answer.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_daily_stats_report.jpg`

### BUG-319 The same group name twice

- **Where:** district-committee · `/district-admin-dashboard/district-committee`
- **Roles:** district_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-DST-DCG-04)
- **Steps:** District admin > District Committee > groups: add the same name again
- **Expected:** Refused, or clearly allowed; never a server error
- **Actual:** result=''; calls=['POST /api/districts/1/committee/groups 200', 'POST /api/districts/1/committee/groups/492/members 200']; live rows with this name=2
- **API:** POST /api/districts/1/committee/groups 200; POST /api/districts/1/committee/groups/492/members 200
- **State:** fixed. Fixed on create: the same district committee group name twice is refused.
- **Evidence:** ``

### BUG-320 Phone width 390

- **Where:** district-governor · `/settings/district-governor`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-02)
- **Steps:** As super_admin: /settings/district-governor at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 909px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/district-governor/DEEP-DST-SAV-02.png`

### BUG-321 Phone width 390

- **Where:** district-performance-report · `/settings/district-performance-report`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-09)
- **Steps:** As super_admin: /settings/district-performance-report at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 909px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/district-performance-report/DEEP-DST-SAV-09.png`

### BUG-322 Phone width 390

- **Where:** district-report · `/districts/1/district-report`
- **Roles:** district_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-DAV-16)
- **Steps:** As district_admin: /districts/1/district-report at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 173px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy: the district report fits 390 px (measured as district admin in round 2).
- **Evidence:** `qa/evidence/district-report/DEEP-DST-DAV-16.png`

### BUG-323 Create district

- **Where:** districts · `/districts/new`
- **Roles:** super_admin · **Kind:** UI quality · **Failed cases:** 1 (SA-DIST-003)
- **Steps:** Submit the empty form (errors appear), then fill District number, Zone and Country
- **Test data:** `QA_TEST_9901`
- **Expected:** Each "is required" message disappears once its field is filled
- **Actual:** "District Number is required", "Zone is required" and "Country is required" stay under the filled fields, even behind the success dialog
- **API:** POST /api/districts 201
- **State:** fixed. Fixed: the 'is required' hints on New district show only while the field is empty.
- **Evidence:** `qa/evidence/districts/SA-DIST-001.png`
- **Notes / fix direction:** Suspected: row/admin/src/app/districts/new/page.tsx clears errors only on submit

### BUG-324 Create district

- **Where:** districts · `/districts/new`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (SA-DIST-004)
- **Steps:** Enter a district number with letters and underscores
- **Test data:** `QA_TEST_9901`
- **Expected:** District number accepts digits only (Rotary district numbers are numeric and the district website host is d<number>)
- **Actual:** Saved as typed; no format check in the form or in CreateDistrictDto (only Required + MaxLength 50)
- **API:** POST /api/districts 201
- **State:** fixed. Fixed: a district number must be digits only, on create and update.
- **Evidence:** `qa/evidence/districts/SA-DIST-001.png`
- **Notes / fix direction:** row/api/DTOs/DistrictDtos.cs:50

### BUG-325 Page takes more than 8 s to load

- **Where:** districts · `/districts`
- **Roles:** super_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-SU-546969-P)
- **Steps:** Open /districts as super_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 9270 ms, 8 API calls
- **API:** 8 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/districts.jpg`

### BUG-326 Phone width 390

- **Where:** districts · `/districts`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-13)
- **Steps:** As super_admin: /districts at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 909px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/districts/DEEP-DST-SAV-13.png`

### BUG-327 Campaign refuses 3-decimal goal 10.005

- **Where:** donations · `POST /api/clubs/31753/donation-campaigns`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-DON-29)
- **Steps:** ROW Test Club admin > Donations. The New campaign Save request with 3-decimal goal 10.005
- **Test data:** `{'goalAmount': 10.005}`
- **Expected:** Refused (400) with a clear message
- **Actual:** HTTP 200 {'id': 10}; saved: True |       10.00 |       5.00 | 10,20,40 | 2026-12-31 |
- **API:** POST /api/clubs/31753/donation-campaigns 400; POST /api/clubs/31753/donation-campaigns 400; POST /api/clubs/31753/donation-campaigns 400; POST /api/clubs/31753/donation-campaigns 400; POST /api/clubs/31753/donation-campaigns 400; POST /api/clubs/31753/donation-campaigns 200
- **State:** fixed. Fixed: a campaign goal or minimum amount with a third decimal is refused.
- **Evidence:** ``

### BUG-328 Phone width 390

- **Where:** editions · `/settings/editions`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-28)
- **Steps:** As super_admin: /settings/editions at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 183px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/editions/DEEP-DST-SAV-28.png`

### BUG-329 Change the milestone years and the governor message

- **Where:** engagement · `/district-admin-dashboard/engagement`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-ENG-02)
- **Steps:** Years = 2, 4, 6; message with placeholders and script text; Save; reload
- **Expected:** Saved and shown in the header card
- **Actual:** message ''; API now {'milestoneYears': [2, 4, 6], 'governorMessage': 'QA_TEST_ deep governor message 115850 {name} {years} <img src=x onerror=alert(1)>', 'governorName': 'Poonam'}; header Engagement Waiting for approval 0 Anniversary years 1, 3, 5, 10 Paul Harris Fellows 90 days Checked Hourly Milestone messages Years of membe
- **API:** PUT /api/districts/1/engagement/settings 200
- **State:** fixed. Fixed: the Anniversary years card reads the saved years; earlier listed as 'not a bug' in round1-admin.md.
- **Evidence:** `qa/evidence/engagement/DEEP-MTG-ENG-02.png`
- **Notes / fix direction:** Confirmed by DEEP-MTG-EN2-02: after saving 2, 4, 6 the field and the API show 2, 4, 6, but the 'Anniversary years' card still shows 1, 3, 5, 10, also after a reload.

### BUG-330 Re-check of ENG-02: the 'Anniversary years' card follows the saved milestone years

- **Where:** engagement · `/district-admin-dashboard/engagement`
- **Roles:** district_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-EN2-02)
- **Steps:** Years = 2, 4, 6 > Save; read the card at once and after a reload; put the years back
- **Expected:** Card shows 2, 4, 6
- **Actual:** card before '1, 3, 5, 10 P'; right after the save '1, 3, 5, 10 P'; after reload '1, 3, 5, 10 P' (field shows '2, 4, 6', API [2, 4, 6]); after restore '1, 3, 5, 10 P'; settings same as before the test: True
- **API:** PUT /api/districts/1/engagement/settings 200; PUT /api/districts/1/engagement/settings 200
- **State:** fixed. Fixed: the Anniversary years card reads the saved years.
- **Evidence:** `qa/evidence/engagement/DEEP-MTG-EN2-02.png`

### BUG-331 Payment link refuses CC email 'not-an-email'

- **Where:** event-payment-links · `POST /api/event-payment-links/create-full`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-EPL-09)
- **Steps:** Super Admin > Settings > Event Payment Links. The wizard's final request for QA_TEST_ Club A with CC email 'not-an-email'
- **Test data:** `CC email 'not-an-email'`
- **Expected:** Refused (400); nothing saved
- **Actual:** HTTP 200 {'id': 6, 'message': 'Payment link created successfully.'}; saved: True
- **API:** POST /api/event-payment-links/create-full 400; POST /api/event-payment-links/create-full 400; POST /api/event-payment-links/create-full 200; DELETE /api/event-payment-links/5 500; POST /api/event-payment-links/create-full 400; POST /api/event-payment-links/create-full 200
- **State:** fixed. Fixed: CC and approver emails are checked on the server.
- **Evidence:** ``

### BUG-332 Delete on an active link is refused with a clear answer

- **Where:** event-payment-links · `DELETE /api/event-payment-links/{id}`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MNY-EPL-30)
- **Steps:** Super Admin > Settings > Event Payment Links. Delete a QA link that is still active (the list offers Delete only after Disable Link)
- **Expected:** Refused with 400 / 409 and the reason
- **Actual:** HTTP 500 {'message': 'Failed to delete payment link: Cannot delete an active payment link. Deactivate it first.'}
- **API:** DELETE /api/event-payment-links/5 500; PATCH /api/event-payment-links/5/toggle-active 200; DELETE /api/event-payment-links/5 200; DELETE /api/event-payment-links/6 500; PATCH /api/event-payment-links/6/toggle-active 200; DELETE /api/event-payment-links/6 200
- **State:** fixed. Fixed: deleting an active link answers 400 with a clear message instead of 500.
- **Evidence:** ``

### BUG-333 Phone width 390

- **Where:** features · `/settings/features`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-24)
- **Steps:** As super_admin: /settings/features at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 183px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/features/DEEP-DST-SAV-24.png`

### BUG-334 Per-project grant refuses a report date in the year 1800

- **Where:** grants · `PUT /api/clubs/{id}/grants/light/{year}/{project}`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-GRL-03)
- **Steps:** The Save request with grantAmount 10 and reportDate 1800-01-01
- **Expected:** Refused (400)
- **Actual:** HTTP 204, saved (then put back).
- **State:** fixed. Fixed: a grant report date must be between 2000 and 2100.
- **Evidence:** ``

### BUG-335 Page takes more than 8 s to load

- **Where:** help-centre · `/settings/help-centre`
- **Roles:** super_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-SU-615421-P)
- **Steps:** Open /settings/help-centre as super_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 15653 ms, 9 API calls; network never went quiet in 15 s
- **API:** 9 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_help_centre.jpg`

### BUG-336 New invoice refuses a 3-decimal amount (1.005)

- **Where:** invoices · `POST /api/clubs/31753/invoices`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-INV-43)
- **Steps:** ROW Test Club admin > Invoices and statements. New invoice with unit amount 1.005
- **Expected:** Refused, or rounded with the user told
- **Actual:** HTTP 200, invoice created (voided afterwards as cleanup): stored amount [('INV-00002', 1.01)]; the ledger and receipts refuse 3 decimals but the invoice silently rounds
- **API:** POST /api/auth/login 200
- **State:** fixed. Fixed: an invoice amount with a third decimal is refused.
- **Evidence:** ``

### BUG-337 Pending offline approvals of own club

- **Where:** invoices · `/api/clubs/31753/membership-dues/pending-offline-approvals`
- **Roles:** member (QA_MEM1, app API) · **Kind:** authz · **Failed cases:** 1 (DEEP-MNY-MEM-17)
- **Steps:** GET as plain member
- **Test data:** `QA member 2219, ROW Test Club 31753`
- **Expected:** 403: this is the club admin's approval alert
- **Actual:** 200 [] . The route checks only that the club is the caller's, not the role (MembershipDuesController.GetPendingOfflineApprovals has no admin check), so any member can read plan id, purpose and count of pending offline payments. Empty now only because nothing is pending
- **API:** GET only (two empty-body POSTs refused 403)
- **State:** fixed. Fixed: pending offline approvals answer 403 for a plain member and an AG.
- **Evidence:** ``

### BUG-338 Super Admin settings pages at phone width

- **Where:** login-announcement · `/settings/login-announcement, /settings/help-centre`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-COM-LAN-12)
- **Steps:** Signed in as Super Admin. Open Login announcement and Help centre at 390 px wide
- **Expected:** No sideways scroll
- **Actual:** The whole page scrolls sideways: 553 px too wide on Login announcement, 400 px on Help centre. Re-checked by hand: the element that sticks out is the tab bar at the top of the settings area (nav with 'Maintenance / Sign-in Check / Push notifications / ...' and 'Audit Log / Login Logs / Help centre / ...'), which does not wrap or scroll inside itself.
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/login-announcement/DEEP-COM-phone-login-announcement.png`

### BUG-339 Phone width 390

- **Where:** login-logs · `/admin/login-logs`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-41)
- **Steps:** As super_admin: /admin/login-logs at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 400px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/login-logs/DEEP-DST-SAV-41.png`

### BUG-340 Mass email to a sub group: the year list opens on next year; count and draft

- **Where:** mass-emails · `/club-admin-dashboard/communication/mass-email/compose`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-COM-MAS-36)
- **Steps:** Signed in as the ROW Test Club admin. Compose; Send to = Subgroup; read the year the list opens on; tick the QA sub group (1 member); read the Send button; Save as draft
- **Expected:** The list opens on the current year 2026-27; Send button counts 1; draft saved with recipient type 2 and that sub group only
- **Actual:** year the list opened on: '2027-28'; send button: 'Send to 1 member'; draft: [{'id': '774', 'rt': '2', 'sg': '1080', 'sgs': 'NULL', 'st': 'Draft'}]; calls: ['POST /api/clubs/31753/mass-emails 200']
- **API:** POST /api/clubs/31753/mass-emails 200
- **State:** fixed. Fixed with BUL-20: the same year fault was fixed in both mass email compose pages (the bug's own re-check says count and draft were right).
- **Evidence:** `qa/evidence/mass-emails/DEEP-COM-MAS-36.png`
- **Notes / fix direction:** re-checked: same fault as BUL-20 (the sub group list opens on next year 2027-28, where the club has no sub groups, instead of the current year 2026-27); the draft and the count were right once 2026-27 was picked

### BUG-341 Login activity: export

- **Where:** member-insights · `/club-admin-dashboard/member-insights`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-INS-04)
- **Steps:** Signed in as the ROW Test Club admin; page opened by address (menu item is switched off). Look for an export / print of the login report
- **Expected:** The report can be exported (ClubRunner's login activity report can)
- **Actual:** export or print buttons on the page: 0
- **API:** POST /api/auth/login 200; POST /api/mobile/auth/login 200
- **State:** fixed. Fixed: login activity can be exported as CSV (API and an Export CSV button); earlier listed as 'owner decision' in round1-admin.md.
- **Evidence:** `qa/evidence/member-insights/DEEP-MEM-INS-04.png`

### BUG-342 Name / mobile / Rotary ID input rules

- **Where:** members · `/members/new-v2?clubId=31753`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-MBR-04)
- **Steps:** Signed in as the ROW Test Club admin. Type 'QA_TEST_ 123 <img ...>' + 300 letters in Full Name; letters and 40 digits in Mobile; '-12abc' + 40 digits in Rotary ID
- **Expected:** Name keeps letters only and has a length limit; mobile and Rotary ID keep digits only with a sane length limit
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. name kept 329 chars ('QATEST  img srcx onerroralertA...'); mobile kept 45 chars digits-only=True; Rotary ID kept 42 chars digits-only=True
- **API:** no write call
- **State:** fixed. Fixed: the server now answers over-long text with a plain message (round 1) and the input boxes have length limits (round 2 admin).
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBR-04.png`

### BUG-343 Name / mobile / Rotary ID input rules

- **Where:** members · `/members/new-v2?clubId=1`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-MBRT-04)
- **Steps:** Thane City View opened as Super Admin through Global Search > Open. Type 'QA_TEST_ 123 <img ...>' + 300 letters in Full Name; letters and 40 digits in Mobile; '-12abc' + 40 digits in Rotary ID
- **Expected:** Name keeps letters only and has a length limit; mobile and Rotary ID keep digits only with a sane length limit
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. name kept 329 chars ('QATEST  img srcx onerroralertA...'); mobile kept 45 chars digits-only=True; Rotary ID kept 42 chars digits-only=True
- **API:** no write call
- **State:** fixed. Same pages as MBR-04 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).
- **Evidence:** `qa/evidence/members/DEEP-MEM-MBRT-04.png`

### BUG-344 Member list: sort by a column

- **Where:** members · `/clubs/[id]/members`
- **Roles:** super_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MEM-SRT-02)
- **Steps:** Thane City View member list as Super Admin, read only. Click a column heading to sort
- **Expected:** The list can be sorted (ClubRunner and DACdb lists can)
- **Actual:** headings ['', 'MEMBER NAME', 'ROTARY ID', 'EMAIL', 'PHONE', 'ROLES', 'STATUS', '']; sortable headings 0; no sortable column heading
- **API:** no write call
- **State:** fixed. Fixed: the member list sorts by name and status (API sort parameter and clickable headings).
- **Evidence:** `qa/evidence/members/DEEP-MEM-SRT-02.png`

### BUG-345 /api/membership-dues/NaN answers 400 when the page loads

- **Where:** membership-dues · `/settings/membership-dues/[duesId]/members`
- **Roles:** super_admin · **Kind:** UI quality · **Failed cases:** 1 (CRAWL-SU-714368-U)
- **Steps:** Open /settings/membership-dues/create/members as super_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** 2 refused/failed API calls: /api/membership-dues/NaN 400, /api/membership-dues/NaN/members 400; 2 console errors: Failed to load resource: the server responded with a status of 400 ()
- **API:** GET /api/membership-dues/NaN 400; GET /api/membership-dues/NaN/members 400
- **State:** fixed. Already fixed in the working copy: the page no longer calls the API with a NaN id.
- **Evidence:** `qa/evidence/crawl/super_admin/settings_membership_dues_create_members.jpg`
- **Notes / fix direction:** Cause found: the test crawler opened this address with a word where a numeric id belongs, and the page sent that on to the API as NaN. A real user only gets here with a mistyped or stale link. Fixed locally 10 Dec: the page now shows its not-found message and makes no call.

### BUG-346 Server refuses 3-decimal amount 12.345

- **Where:** membership-dues · `POST /api/membership-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-MDU-06)
- **Steps:** Super Admin > Settings > Club Dues > New club dues. Wizard lets '3-decimal amount 12.345' through to the last step (client side: accepted, Next advances); the wizard's own request sent with that value for QA_TEST_ Club A
- **Test data:** `{'defaultAnnualAmount': '12.345', 'purpose': 'QA_TEST_ deep dues dec 014440'}`
- **Expected:** Refused with a clear message (400)
- **Actual:** HTTP 200 {'id': 12, 'message': 'Club dues created.'} SAVED ROW:   12 | QA_TEST_ deep dues dec 014440 |               12.35 | NULL    | +-----------------------+-------------------------------+---------------------+---------+
- **API:** POST /api/membership-dues 200
- **State:** fixed. Fixed: the shared money rule refuses a third decimal.
- **Evidence:** ``

### BUG-347 Second plan for the same club and year is refused

- **Where:** membership-dues · `POST /api/membership-dues`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-MDU-11)
- **Steps:** Super Admin > Settings > Club Dues > New club dues. Send the same create a second time (double click on Create)
- **Expected:** Refused with 400/409 and a clear message; no second row
- **Actual:** HTTP 500 {'message': 'Failed to create club dues: Club dues already exist for this club and year.'}; rows now: +----------+
- **API:** POST /api/membership-dues 200; POST /api/membership-dues 500
- **State:** fixed. Fixed: a second plan for the same club and year now answers 400 instead of 500.
- **Evidence:** ``

### BUG-348 Phone width 390

- **Where:** menus · `/settings/menus`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-22)
- **Steps:** As super_admin: /settings/menus at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 183px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/menus/DEEP-DST-SAV-22.png`

### BUG-349 Phone width 390

- **Where:** mobile-version · `/settings/mobile-version`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-34)
- **Steps:** As super_admin: /settings/mobile-version at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 553px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/mobile-version/DEEP-DST-SAV-34.png`

### BUG-350 Phone width 390

- **Where:** module-master · `/settings/module-master`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-20)
- **Steps:** As super_admin: /settings/module-master at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 183px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/module-master/DEEP-DST-SAV-20.png`

### BUG-351 Phone width 390

- **Where:** modules · `/admin/modules`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-18)
- **Steps:** As super_admin: /admin/modules at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 183px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/modules/DEEP-DST-SAV-18.png`

### BUG-352 Page takes more than 8 s to load

- **Where:** my-district-website · `/district-admin-dashboard/my-district-website/banners`
- **Roles:** district_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-DI-557310-P)
- **Steps:** Open /district-admin-dashboard/my-district-website/banners as district_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 8261 ms, 27 API calls
- **API:** 27 calls
- **State:** fixed. District dashboard tabs loaded twice on a fresh open: 42 data calls to 27.
- **Evidence:** `qa/evidence/crawl/district_admin/district_admin_dashboard_my_district_website_banners.jpg`

### BUG-353 Page loads clean

- **Where:** new · `/districts/new`
- **Roles:** district_admin · **Kind:** UI quality · **Failed cases:** 1 (CRAWL-DI-115556-U)
- **Steps:** Open /districts/new as district_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** error text on screen: Access Denied
- **API:** 8 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/district_admin/districts_new.jpg`

### BUG-354 Page loads clean

- **Where:** new · `/clubs/new`
- **Roles:** district_admin · **Kind:** UI quality · **Failed cases:** 1 (CRAWL-DI-794051-U)
- **Steps:** Open /clubs/new as district_admin; watch console, network, images
- **Expected:** No console errors, no failed API calls, no broken images, no error screen
- **Actual:** error text on screen: Access Denied
- **API:** 8 API calls, none failed
- **State:** owner decision. Not changed: the page is refused by today's access rules, and the owner has to say if it should open.
- **Evidence:** `qa/evidence/crawl/district_admin/clubs_new.jpg`

### BUG-355 Page takes more than 8 s to load

- **Where:** new-generation-service · `/clubs/[id]/new-generation-service/v2`
- **Roles:** district_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-DI-393549-P)
- **Steps:** Open /clubs/1/new-generation-service/v2 as district_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 10057 ms, 14 API calls
- **API:** 14 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/district_admin/clubs_1_new_generation_service_v2.jpg`

### BUG-356 Page takes more than 8 s to load

- **Where:** ocv-gov · `/clubs/[id]/ocv-gov/v2`
- **Roles:** club_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-TC-841962-P)
- **Steps:** Thane City View club dashboard opened as Super Admin through Global Search > Open. Open /clubs/1/ocv-gov/v2 as club_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 8023 ms, 11 API calls
- **API:** 11 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/club_tcv/clubs_1_ocv_gov_v2.jpg`

### BUG-357 Page takes more than 8 s to load

- **Where:** past-presidents · `/club-admin-dashboard/past-presidents`
- **Roles:** district_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-DI-225395-P)
- **Steps:** Open /club-admin-dashboard/past-presidents as district_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 8383 ms, 24 API calls
- **API:** 24 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/district_admin/club_admin_dashboard_past_presidents.jpg`

### BUG-358 Page takes more than 8 s to load

- **Where:** public-image-initiative · `/clubs/[id]/public-image-initiative/v2`
- **Roles:** district_admin · **Kind:** performance · **Failed cases:** 1 (CRAWL-DI-788204-P)
- **Steps:** Open /clubs/1/public-image-initiative/v2 as district_admin (cold, desktop)
- **Expected:** Loaded and quiet within 8 s
- **Actual:** 9378 ms, 14 API calls
- **API:** 14 calls
- **State:** server or data. Measured on a local copy: 8 to 14 small data calls, no repeats, slowest 39 ms. The page is slow only on the test server.
- **Evidence:** `qa/evidence/crawl/district_admin/clubs_1_public_image_initiative_v2.jpg`

### BUG-359 Phone width 390

- **Where:** push-logs · `/settings/push-logs`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-36)
- **Steps:** As super_admin: /settings/push-logs at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 553px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/push-logs/DEEP-DST-SAV-36.png`

### BUG-360 Phone width 390

- **Where:** ri-codes · `/settings/ri-codes`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-63)
- **Steps:** As super_admin: /settings/ri-codes at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 656px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/ri-codes/DEEP-DST-SAV-63.png`

### BUG-361 Prospect: empty form, long name, wrong email and phone

- **Where:** rotary-network · `/clubs/31753/rotary-network/potential-members/v2/add`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-PRO-02)
- **Steps:** Signed in as the ROW Test Club admin. Add Potential Member with nothing filled; then a 400-character name; email 'not-an-email'; phone 'abc-phone-' + 40 digits
- **Expected:** Empty form refused; name has a length limit; wrong email and phone refused
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. A letters-only phone with a valid email was tried by hand: refused, 'Phone number is not valid.' empty: writes none messages [] 'Error |  | Please enter a name. |  | OK'; name kept 400 chars; phone field kept 'abc-phone-9999xxxxxx' (50); bad save: ['POST /api/clubs/31753/potential-members 400'] [] 'Error |  | Email must be a valid email address. |  | OK'; saved row none
- **API:** POST /api/clubs/31753/potential-members 400
- **State:** fixed. Fixed: the server now answers over-long text with a plain message (round 1) and the input boxes have length limits (round 2 admin).
- **Evidence:** `qa/evidence/rotary-network/DEEP-MEM-PRO-02.png`

### BUG-362 Prospect: empty form, long name, wrong email and phone

- **Where:** rotary-network · `/clubs/1/rotary-network/potential-members/v2/add`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-PROT-01)
- **Steps:** Thane City View opened as Super Admin through Global Search > Open. Add Potential Member with nothing filled; then a 400-character name; email 'not-an-email'; phone 'abc-phone-' + 40 digits
- **Expected:** Empty form refused; name has a length limit; wrong email and phone refused
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. A letters-only phone with a valid email was tried by hand: refused, 'Phone number is not valid.' empty: writes none messages [] 'Error |  | Please enter a name. |  | OK'; name kept 400 chars; phone field kept 'abc-phone-9999xxxxxx' (50); bad save: ['POST /api/clubs/1/potential-members 400'] [] 'Error |  | Email must be a valid email address. |  | OK'; saved row none
- **API:** POST /api/clubs/1/potential-members 400
- **State:** fixed. Same pages as PRO-02 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).
- **Evidence:** `qa/evidence/rotary-network/DEEP-MEM-PROT-01.png`

### BUG-363 Phone width 390

- **Where:** rotary-org · `/settings/rotary-org`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-52)
- **Steps:** As super_admin: /settings/rotary-org at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 128px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/rotary-org/DEEP-DST-SAV-52.png`

### BUG-364 Phone width 390

- **Where:** rotary-org · `/settings/rotary-org/clubs`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-54)
- **Steps:** As super_admin: /settings/rotary-org/clubs at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 128px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/rotary-org/DEEP-DST-SAV-54.png`

### BUG-365 Phone width 390

- **Where:** rotary-org · `/settings/rotary-org/members`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-56)
- **Steps:** As super_admin: /settings/rotary-org/members at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 128px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/rotary-org/DEEP-DST-SAV-56.png`

### BUG-366 Phone width 390

- **Where:** rotary-org · `/settings/rotary-org/duplicates`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-59)
- **Steps:** As super_admin: /settings/rotary-org/duplicates at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 128px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/rotary-org/DEEP-DST-SAV-59.png`

### BUG-367 community-service: Auto-Suggest (AI) for the area of focus

- **Where:** service-projects · `/clubs/31753/community-service/v2/add`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-PRJ-09)
- **Steps:** Title and description filled > Auto-Suggest
- **Expected:** Suggestions appear
- **Actual:** calls ['POST /api/project-classification/suggest 501']; screen said ''
- **API:** POST /api/project-classification/suggest 501
- **State:** fixed. Fixed: Auto-suggest stays off by design while no AI key is set, and the screen now shows the plain message beside the button.
- **Evidence:** `qa/evidence/service-projects/DEEP-MTG-PRJ-09.png`

### BUG-368 international-service: Auto-Suggest (AI) for the area of focus

- **Where:** service-projects · `/clubs/31753/international-service/v2/add`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-PRJ-16)
- **Steps:** Title and description filled > Auto-Suggest
- **Expected:** Suggestions appear
- **Actual:** calls ['POST /api/project-classification/suggest 501']; screen said ''
- **API:** POST /api/project-classification/suggest 501
- **State:** fixed. Fixed: Auto-suggest stays off by design while no AI key is set, and the screen now shows the plain message beside the button.
- **Evidence:** `qa/evidence/service-projects/DEEP-MTG-PRJ-16.png`

### BUG-369 vocational-service: Auto-Suggest (AI) for the area of focus

- **Where:** service-projects · `/clubs/31753/vocational-service/v2/add`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-PRJ-24)
- **Steps:** Title and description filled > Auto-Suggest
- **Expected:** Suggestions appear
- **Actual:** calls ['POST /api/project-classification/suggest 501']; screen said ''
- **API:** POST /api/project-classification/suggest 501
- **State:** fixed. Fixed: Auto-suggest stays off by design while no AI key is set, and the screen now shows the plain message beside the button.
- **Evidence:** `qa/evidence/service-projects/DEEP-MTG-PRJ-24.png`

### BUG-370 new-generation-service: Auto-Suggest (AI) for the area of focus

- **Where:** service-projects · `/clubs/31753/new-generation-service/v2/add`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-PRJ-32)
- **Steps:** Title and description filled > Auto-Suggest
- **Expected:** Suggestions appear
- **Actual:** calls ['POST /api/project-classification/suggest 501']; screen said ''
- **API:** POST /api/project-classification/suggest 501
- **State:** fixed. Fixed: Auto-suggest stays off by design while no AI key is set, and the screen now shows the plain message beside the button.
- **Evidence:** `qa/evidence/service-projects/DEEP-MTG-PRJ-32.png`

### BUG-371 public-image-initiative: Auto-Suggest (AI) for the area of focus

- **Where:** service-projects · `/clubs/31753/public-image-initiative/v2/add`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-PRJ-40)
- **Steps:** Title and description filled > Auto-Suggest
- **Expected:** Suggestions appear
- **Actual:** calls ['POST /api/project-classification/suggest 501']; screen said ''
- **API:** POST /api/project-classification/suggest 501
- **State:** fixed. Fixed: Auto-suggest stays off by design while no AI key is set, and the screen now shows the plain message beside the button.
- **Evidence:** `qa/evidence/service-projects/DEEP-MTG-PRJ-40.png`

### BUG-372 Edit a duty

- **Where:** speakers · `/club-admin-dashboard/speakers`
- **Roles:** club_admin · **Kind:** functional · **Failed cases:** 1 (DEEP-MTG-DUT-12)
- **Steps:** Look for an edit action on a duty row
- **Expected:** A duty can be changed (member / date) without deleting it
- **Actual:** row buttons: ['Remove QA_TEST_ deep duty 020345 <img src=x onerror=alert(1)>']
- **API:** DELETE /api/clubs/31753/meeting-duties/1 204
- **State:** fixed. Fixed: an edit call was added to the API and an edit button per row to the screen; earlier listed as 'owner decision' in round1-admin.md.
- **Evidence:** `qa/evidence/speakers/DEEP-MTG-DUT-12.png`

### BUG-373 Sub-group: empty name refused, length limit

- **Where:** sub-groups · `/clubs/1/sub-groups`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-SUBT-01)
- **Steps:** Thane City View opened as Super Admin through Global Search > Open. Page opened by address (no menu item). Add Sub Group; save with no name; type 400 characters
- **Expected:** Not saved; the name has a length limit
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. save disabled when empty True; messages ['Required: Group Name'] ''; writes none; name kept 400 chars
- **API:** no write call
- **State:** fixed. Same pages as SUB-01 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).
- **Evidence:** `qa/evidence/sub-groups/DEEP-MEM-SUBT-01.png`

### BUG-374 Sub-group: empty name refused, length limit

- **Where:** sub-groups · `/clubs/31753/sub-groups`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-SUB-01)
- **Steps:** Signed in as the ROW Test Club admin. Page opened by address (no menu item). Add Sub Group; save with no name; type 400 characters
- **Expected:** Not saved; the name has a length limit
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. save disabled when empty True; messages ['Required: Group Name'] ''; writes none; name kept 400 chars
- **API:** no write call
- **State:** fixed. Fixed: the server now answers over-long text with a plain message (round 1) and the input boxes have length limits (round 2 admin).
- **Evidence:** `qa/evidence/sub-groups/DEEP-MEM-SUB-01.png`

### BUG-375 Phone width 390

- **Where:** tenants · `/settings/tenants`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-26)
- **Steps:** As super_admin: /settings/tenants at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 656px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/tenants/DEEP-DST-SAV-26.png`

### BUG-376 Top-up amount has an upper limit

- **Where:** wallet · `/club-admin-dashboard/wallet`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MNY-WAL-21)
- **Steps:** ROW Test Club admin > Wallet: type 99999999999
- **Test data:** `99999999999`
- **Expected:** Refused with a clear message (a sensible largest top-up)
- **Actual:** screen: ('Pay $99,999,999,999.00', 'ENABLED', '333,333,333,330 Email'); the quote request answers HTTP 500 {'message': 'Something went wrong. Please try again.', 'type': 'ServerError'}
- **API:** POST /api/auth/login 200
- **State:** fixed. Fixed: the largest single top-up is 100,000 on the server (error in the quote, no 500) and on the screen (Pay disabled); the owner should confirm the number.
- **Evidence:** `qa/evidence/wallet/DEEP-MNY-WAL-21.png`

### BUG-377 Web link: empty refused, title limit, script address refused

- **Where:** weblinks · `/clubs/31753/weblinks`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-WEB-01)
- **Steps:** Signed in as the ROW Test Club admin. Page opened by address (no menu item). Add Weblink; save empty; 400-character title; then URL 'javascript:alert(1)'
- **Expected:** Empty refused (title and URL required); title has a limit; a javascript: address is not saved
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. empty: ['*'] 'Error |  | Title is required. |  | OK'; title kept 400 chars; javascript: URL -> ['*'] 'Error |  | Enter a valid URL with http:// or https:// and a real domain ending such as .com or .in (e.g. https://example.com). |  | OK' calls []; saved none
- **API:** no write call
- **State:** fixed. Fixed: the server now answers over-long text with a plain message (round 1) and the input boxes have length limits (round 2 admin).
- **Evidence:** `qa/evidence/weblinks/DEEP-MEM-WEB-01.png`

### BUG-378 Web link: empty refused, title limit, script address refused

- **Where:** weblinks · `/clubs/1/weblinks`
- **Roles:** super_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-MEM-WEBT-01)
- **Steps:** Thane City View opened as Super Admin through Global Search > Open. Page opened by address (no menu item). Add Weblink; save empty; 400-character title; then URL 'javascript:alert(1)'
- **Expected:** Empty refused (title and URL required); title has a limit; a javascript: address is not saved
- **Actual:** Re-checked 11 Dec: the server does refuse over-long values (name over 200 / 300 characters answers 400 with a technical message such as "The field Name must be a string or array type with a maximum length of '200'"), so nothing over-long is stored. What remains is that the input box itself has no limit and the refusal text is technical. empty: ['*'] 'Error |  | Title is required. |  | OK'; title kept 400 chars; javascript: URL -> ['*'] 'Error |  | Enter a valid URL with http:// or https:// and a real domain ending such as .com or .in (e.g. https://example.com). |  | OK' calls []; saved none
- **API:** no write call
- **State:** fixed. Same pages as WEB-01 opened for club 1: plain server message (round 1) and input length limits (round 2 admin).
- **Evidence:** `qa/evidence/weblinks/DEEP-MEM-WEBT-01.png`

### BUG-379 Banner: a PDF as the image

- **Where:** website-data · `/clubs/31753/website-data/banners/v2/add`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-COM-WBN-02)
- **Steps:** Signed in as the ROW Test Club admin. Pick a PDF in the image box
- **Expected:** Refused with the allowed types named; no crop box
- **Actual:** With the file picker's type filter bypassed (as with drag and drop or 'All files'), a PDF opens the 'Crop Banner Image' box with Save enabled and no message. Whether the server then refuses it was not pushed further.
- **API:** no write call
- **State:** fixed. Fixed in the shared crop hooks: a PDF picked as the image is refused before the crop box opens.
- **Evidence:** `qa/evidence/website-data/DEEP-COM-WBN-02.png`
- **Notes / fix direction:** re-checked by hand 11 Dec (recheck.py): real, low: the screen itself does not check the file type

### BUG-380 Advertisement: a PDF as the image

- **Where:** website-data · `/clubs/31753/website-data/advertisements/v2/add`
- **Roles:** club_admin · **Kind:** validation · **Failed cases:** 1 (DEEP-COM-WAD-02)
- **Steps:** Signed in as the ROW Test Club admin. Pick a PDF in the image box
- **Expected:** Refused with the allowed types named; no crop box
- **Actual:** With the file picker's type filter bypassed, a PDF opens the 'Crop Advertisement Image' box with Save enabled and no message. Server outcome not pushed further.
- **API:** no write call
- **State:** fixed. Fixed in the shared crop hooks: a PDF picked as the image is refused before the crop box opens.
- **Evidence:** `qa/evidence/website-data/DEEP-COM-WAD-02.png`
- **Notes / fix direction:** re-checked by hand 11 Dec (recheck.py): real, low

### BUG-381 Phone width 390

- **Where:** year-wise-admin-rights · `/settings/year-wise-admin-rights`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-71)
- **Steps:** As super_admin: /settings/year-wise-admin-rights at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 656px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/year-wise-admin-rights/DEEP-DST-SAV-71.png`

### BUG-382 Phone width 390

- **Where:** zones · `/admin`
- **Roles:** super_admin · **Kind:** responsive · **Failed cases:** 1 (DEEP-DST-SAV-15)
- **Steps:** As super_admin: /admin at 390 wide
- **Expected:** No sideways page scroll
- **Actual:** page is 656px wider than the screen
- **API:** no write call
- **State:** fixed. Already fixed in the working copy (tab strip scrolls inside the hero); round 2 measured the page at 390 px in the browser.
- **Evidence:** `qa/evidence/zones/DEEP-DST-SAV-15.png`
