# ClubRunner and DACdb features in ROW

## Why these do not show as modules

The research found 54 features that ClubRunner or DACdb have. 53 of them are built in ROW. Many do not show on the club or district admin menu for two reasons:

- On 9 Dec the club and district admin menus were cut back to the RIZones shape at the owner's request. 46 menu entries (28 club, 18 district) were taken off. Most ClubRunner and DACdb features sat behind those entries: Attendance, Speakers and Duties, Speaker Bureau, Volunteers, Service Hours, Youth Programs, Surveys, Contacts, Committees, Member Lists, Profile Updates, RI Data, Member Insights, Anniversaries, Participation Points, Member Map, Business Directory, Accounts, Report Builder, Job Board.
- Several were built as an addition inside an existing screen (for example email tracking inside Mass Emails, makeups inside Attendance), so they never had a module name of their own.

The pages still exist and open by their address. Super Admin > Settings > Menus has one switch per menu entry to put any of them back on the menu without a new build. That Menus screen is written but not yet deployed to the test site.

Of the 53 built features: 11 have an entry on a menu today, 28 are switched off on the menus, 14 have no menu entry of their own (they sit inside another screen or in the mobile app).

## The list

Sources: docs/superpowers/plans/2026-11-19-competitor-gaps.md and docs/plans/2026-12-03-clubrunner-gaps.md. "Detailed test" counts the full create / edit / delete checks for the module that holds the feature; "Failed checks" counts every failed check of that module, all test kinds.

| # | Feature | Source | Built | Menu | Detailed test | Failed checks |
|---|---|---|---|---|---|---|
| 1 | Printable directory, mailing labels, name badges, table tents | Gap list 10 | Yes | No menu entry of its own | 62 pass, 11 fail | 17 |
| 2 | Member directory export (Excel + PDF) | Area 1.1 | Yes | On the club and district menu | 62 pass, 11 fail | 17 |
| 3 | Attendance makeups, exemptions, leave of absence, rules per member type | Gap list 5 | Yes | Built, switched off on the club menu | 67 pass, 3 fail | 12 |
| 4 | Attendance: close / reopen meeting, monthly report to district from recorded attendance | Gap list 5 | Yes | Built, switched off on the club menu | 67 pass, 3 fail | 12 |
| 5 | Email: resend to non-openers, open / click / bounce tracking | Gap list 6 | Yes | No menu entry of its own | 40 pass, 3 fail | 4 |
| 6 | Bulletin builder from stories, stories approval, non-member subscribers, sub-group send | Gap list 6 | Yes | No menu entry of its own | 18 pass, 1 fail | 1 |
| 7 | Email templates, attachments, signature | Area 3 | Yes | No menu entry of its own | Not yet | 0 |
| 8 | Invoices and statements (printable), member balances, QuickBooks export | Gap list 7 | Yes | Built, switched off on the club menu | 43 pass, 2 fail | 2 |
| 9 | Meal charges onto invoices | Gap list 7 | Yes | Built, switched off on the club menu | 43 pass, 2 fail | 2 |
| 10 | Club accounts ledger | Area 2 | Yes | Built, switched off on the club menu | 43 pass, 2 fail | 2 |
| 11 | Ledger extras: payees, bank reconciliation, payment voucher PDF, aged balances | Area 2 | Yes | Built, switched off on the club menu | 43 pass, 2 fail | 2 |
| 12 | Grants lifecycle: budgets, approval, interim and final reports, documents | Gap list 8 | Yes | On the club and district menu | 10 pass, 1 fail | 1 |
| 13 | Grants extras: qualified clubs, monthly cash flow, editable email templates | Gap list 8 | Yes | On the club and district menu | 10 pass, 1 fail | 1 |
| 14 | Surveys and polls | Gap list 9 | Yes | Built, switched off on the club and district menu | 55 pass, 4 fail | 4 |
| 15 | Website donations with campaigns, tax receipt letters | Gap list 13a | Yes | On the club and district menu | 33 pass, 1 fail | 1 |
| 16 | District speaker bureau with ratings | Gap list 13b | Yes | Built, switched off on the club and district menu | 26 pass, 0 fail | 0 |
| 17 | Youth programs: RYLA, RLI, Youth Protection | Gap list 12 | Yes | Built, switched off on the club and district menu | 12 pass, 1 fail | 1 |
| 18 | Ask members by email to update their profile (profile update requests) | Area 1.3 | Yes | Built, switched off on the club menu | 8 pass, 0 fail | 0 |
| 19 | Years of service and anniversaries report | Area 1.4 | Yes | Built, switched off on the club menu | Not yet | 0 |
| 20 | Carry committees to next year, nested subcommittees, private committee documents | Area 1.5 | Yes | Built, switched off on the club and district menu | 18 pass, 1 fail | 1 |
| 21 | Contacts export and merge | Area 1.6 | Yes | Built, switched off on the club and district menu | 51 pass, 0 fail | 0 |
| 22 | Friends of the club (non-member type) | Area 1.11 | Yes | Built, switched off on the club and district menu | 51 pass, 0 fail | 0 |
| 23 | Prospect tasks assigned to members, new-prospect notifications | Area 1.7-8 | Yes | No menu entry of its own | Not yet | 0 |
| 24 | One-click GDPR erase / anonymise, with second approval | Area 1.9 | Yes | On the club and district menu | 14 pass, 1 fail | 1 |
| 25 | Officer progression auto-filled (PN to PE to P to IPP) | Area 1.10 | Yes | No menu entry of its own | 8 pass, 0 fail | 1 |
| 26 | Year-end rollover | Area 1 | Yes | On the club and district menu | Not yet | 0 |
| 27 | Tags on members and contacts | Area 1.12 | Yes | Built, switched off on the club menu | 21 pass, 0 fail | 0 |
| 28 | Custom profile fields | Area 1.13 | Yes | Built, switched off on the club menu | 21 pass, 0 fail | 0 |
| 29 | Smart lists (saved filters reused in email and reports) | Area 1.14 | Yes | Built, switched off on the club menu | 21 pass, 0 fail | 0 |
| 30 | Custom report builder, scheduled send | Area 1.15 | Yes | Built, switched off on the club and district menu | 31 pass, 0 fail | 0 |
| 31 | Member map and business directory | Area 1.16 | Yes | Built, switched off on the club and district menu | 2 pass, 0 fail | 0 |
| 32 | Second sign-in step (MFA) and email code sign-in | Area 4 | Yes | No menu entry of its own | Not yet | 0 |
| 33 | Club admin limit (max 3 per club) | Owner 19 Nov | Yes | No menu entry of its own | Not yet | 0 |
| 34 | Cross-district access grants | Area 5 | Yes | No menu entry of its own | Not yet | 0 |
| 35 | Website page builder, members-only pages and files | Area 4 | Yes | On the club and district menu | Not yet | 0 |
| 36 | Website extras: SEO, social cards, QR, search, sitemap | Area 4 | Yes | On the club and district menu | Not yet | 0 |
| 37 | WordPress connector (API keys + plugin with shortcodes) | Area 4 | Yes | No menu entry of its own | Not yet | 0 |
| 38 | Service hours and engagement (members log hours with photo) | Area 5 | Yes | Built, switched off on the club and district menu | 29 pass, 0 fail | 0 |
| 39 | Volunteer sign-up sheets with confirmation and follow-up emails | Area 5 | Yes | Built, switched off on the club menu | 35 pass, 0 fail | 0 |
| 40 | Mobile leader tools (leaders send reset link, etc.) | Area 4 | Yes | No menu entry of its own | Not yet | 0 |
| 41 | RI data tools: officer compare, transfer-in wizard | Area 5 | Yes | Built, switched off on the club menu | 2 pass, 0 fail | 0 |
| 42 | Job board (jobs + B2B offers) | Area 5 | Yes | Built, switched off on the district menu | 15 pass, 0 fail | 0 |
| 43 | Help centre | Area 4 | Yes | No menu entry of its own | Not yet | 0 |
| 44 | Meeting duty roster (speakers and duties) | ClubRunner 3 Dec #1 | Yes | Built, switched off on the club menu | 27 pass, 2 fail | 2 |
| 45 | Participation points with leaderboard | ClubRunner 3 Dec #2 | Yes | Built, switched off on the club menu | 18 pass, 0 fail | 0 |
| 46 | Age distribution report (Member insights) | ClubRunner 3 Dec #3 | Yes | Built, switched off on the club menu | 4 pass, 1 fail | 1 |
| 47 | Member login activity report | ClubRunner 3 Dec #4 | Yes | Built, switched off on the club menu | 4 pass, 1 fail | 1 |
| 48 | Event types, event templates, recurring events | ClubRunner 3 Dec #5 | Yes | No menu entry of its own | 43 pass, 2 fail | 17 |
| 49 | Image library | ClubRunner 3 Dec #7 | Yes | On the club and district menu | Not yet | 0 |
| 50 | Real payments (Stripe Checkout + Connect) | Gap list 1 | Yes | No menu entry of its own | Not yet | 0 |
| 51 | Rotary.org sync on the server | Gap list 2 | Yes | Built, switched off on the club and district menu | 2 pass, 0 fail | 0 |
| 52 | Club website hosting on own address | Gap list 3 | Yes | On the club and district menu | Not yet | 0 |
| 53 | Event registration forms (Events + QR) | Gap list 4 | Yes | On the club and district menu | 2 pass, 0 fail | 63 |
| 54 | SMS | Gap list 11 | No | Not built (owner decision 19 Oct: no SMS) | Not yet | 0 |
