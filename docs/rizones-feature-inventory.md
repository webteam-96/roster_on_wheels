# RIZones: modules, features and functions

What RIZones has, down to the functions inside each module. Written 2026-12-14 from the RIZones code in
`reference/` (web + API `e8990fa2`, 2 Dec 2026; app `39c38dc`, 1 Dec 2026; both confirmed up to date by a pull on
14 Dec).

How it was made: every function of the API (163 controllers, about 1,700 functions), every web admin page (518) and
every app screen was listed by script, then grouped by module. Function names are taken from the code; nothing here
was clicked through in a running RIZones.

Not covered: what the public club and district websites show page by page, and the exact fields on each form
(for fields see `document/ROW-Field-Module-Matrix.md`, a scan of 13 Oct 2026).

Words used: "CRUD" = list, view, add, edit, delete. "App" = the Flutter mobile app.

---

## 1. Sign-in, roles and dashboards

**Sign-in (web)**
- Login, logout, forgot password, reset password, change password
- Login logs
- Secretary session: start and exit (goal secretary works inside a limited session)
- Web single sign-on: issue a token, exchange it
- Dashboard resolver: sends each user to the right home for their role (web and app)

**Sign-in (app)**
- Request OTP, verify OTP (with SMS auto-read), logout
- "My context": the user's clubs, districts and roles
- Mobile login check (Super Admin tool to check why a number cannot sign in)
- Welcome screen, terms screen
- App version check and forced update; maintenance mode

**Roles and admin rights**
- Assign and remove a role; list members with roles
- Club admin years and district admin years (year-wise admin rights): view and edit
- Assign, edit years of, and remove a district admin; a district admin can assign another district admin
- District admin club access (all clubs or selected clubs)
- Zonal coordinator: view, assign, remove
- RI Director: list, profile, assign, send login details, remove
- Super Admin list, goal setting access per Super Admin, Super Admin OTP (send, verify)
- Super Admin role configuration
- Audit log

**Super Admin settings hub**
- One page linking every settings, master, log and report tool listed below

**District Admin dashboard**
- Overview, Membership, Foundation, Communication, E-Governance (also per club), Members, Rotary Network
- Rotary Network: live terminated members, with a cache refresh that can be started and tracked
- Membership goal, foundation goal and project targets: view and save
- Club award status and club My Rotary status: view and save
- Quick links tab
- App: stat cards, analytical cards, club bar chart, donut chart, leaderboard card

**Club Admin dashboard**
- Tabs: Overview, Foundation, Membership, Avenue, E-Governance, Communication, Website, Payments
- Dashboard sub-tabs: Directory, Board of Directors, Marketplace, Rotary Network
- Service projects overview and per avenue
- Terminated members from Rotary.org
- Available years selector

**Assistant Governor dashboard**
- Clubs list, club detail, District view, Membership, Projects (with project detail), TRF, Excellence, Youth
- App adds: Overview, Goals tab, Youth Services tab

**RI Director dashboard**
- Own context and home
- Own communication set (see section 3)
- Reports by zone, district, club, member and communications

**Zonal dashboard**
- Zone info
- Approval requests with filters, detail and history; approve and reject
- Districts in the zone, clubs, district beneficiaries

**Club Moderator dashboard**
- Projects waiting for the moderator, project detail, approve, reject, year summary

**Member home (app)**
- Home, unified dashboard with modules by scope, My Clubs, all-club access, helpline
- My club websites, my district websites

---

## 2. Membership

**Members**
- CRUD, photo upload, device token (view and set)
- Add a member to a club, remove a member from a club with a removal preview
- Member years in a club, terminated members
- COG designation: view and update; COG member search (app)
- My Profile: view and edit; profile options
- Member settings: privacy and notification choices

**Search**
- Global member search: search, member card, soft delete, update contact
- Global search; list of districts with no zone
- Find a Rotarian: search and detail
- Club Finder: search, near me, club detail, members and member detail, events and event detail, projects by year and project detail
- Share contact

**Duplicate member check**
- Count, list, compare a pair, resolve (merge), save a remark, dismiss, undo dismiss, revert a merge, merge history
- Filter by district and club

**Club people**
- Board of Directors: CRUD, reorder, years, member search; designations CRUD and reorder
- Club leadership: view, save, make a member admin, schedule the leadership email, view and delete schedules, schedule log, email status
- Past presidents: CRUD, member search, past years
- Honorary members: view and set
- Potential members: CRUD

**District people**
- District Governor master: CRUD, photo, member search, filters by district and year
- International President master: view by year, save, delete, photo
- District committee: members CRUD with photo and reorder; groups CRUD with reorder; group members CRUD;
  sub groups CRUD with reorder; sub group members CRUD; add a non-member; list members removed by sync
- Assistant Governors: list, years with data, clubs available, member search, save, delete
- Club moderators: list, clubs available, save, delete by assignment or by member
- District directory

**Structure**
- Clubs: CRUD, bulk upload, club and Rotary logos (upload, set)
- Districts: CRUD, bulk upload, clubs and members of a district, default currency
- Zones: CRUD, districts in a zone, Zonal Awards on or off per zone
- Countries list

**Rotary Network and analytics**
- Rotary Network view (club and district)
- Membership analytics; club analytics Excel export
- Membership summary card (app)

**Attendance**
- CRUD, years, club members for marking
- Attendance by QR: settings for all clubs or per club; in the app, QR status, QR key, today's meetings, scan, mark self
- Attendance matrix report

**Greetings**
- Birthday and anniversary settings and image (club and district)
- Background job that sends them

**Directory data collection**
- Collection forms: CRUD, on and off, choose member fields
- Reminders, report, Excel report, public link
- Public form: admin login, search, masked details, OTP, photo upload, submit

---

## 3. Communication

Each of these exists for clubs and for districts unless noted.

- **Announcements:** CRUD, image upload
- **Login announcement popup:** CRUD, on and off, active list, acknowledge one or many
- **Upcoming events:** CRUD, image upload
- **District events:** CRUD, image and photo upload, move to another year, available years
- **Online event link** (district)
- **Calendar (app):** my clubs, club calendar, my districts, district calendar, detail screens
- **Documents:** CRUD, file upload
- **Newsletters:** CRUD, file upload, years
- **Web links:** CRUD, tree view, on and off; app shows RI, district and club links
- **Mass email:** CRUD, send, recipients list and count, sender info, image upload
- **Sub groups:** CRUD, detail, club members, available years
- **Push notifications:** device register and unregister, notifications list; push logs (recent, recipients, stuck, send now)
- **Notification and privacy settings** (app)
- **WhatsApp and SMS:** reminders by WhatsApp on dues and events, incoming webhook, WhatsApp info per club and district, WhatsApp log
- **Email and WhatsApp credits:** see Wallet and credits in section 8
- **District quick links**

**RI Director's own set**
- Announcements, upcoming events, documents, newsletters, web links: CRUD with uploads
- Sub groups: CRUD, years, available members
- Mass emails: CRUD and send, recipient count
- Credits: balance, list, add, history

---

## 4. Service projects

**Projects (club)**
- CRUD, move to another year, years, ongoing projects
- Image and document upload; photos: add, delete, set the main photo
- Avenues: Club Service, Community Service, International Service, Vocational Service, New Generation Service
- Public Image initiatives
- Project classification: search and suggest

**District projects**
- CRUD, photo upload, move, available years
- District view of each club's projects, with years

**Masters**
- Area of Focus: CRUD, reorder, image
- Categories and sub-categories: CRUD, reorder
- Funding and currency: CRUD

**Project approval (moderation)**
- Check whether a club has a moderator
- Approve and reject pages reached by link, moderator approve and reject, project detail, year summary

**Direct beneficiaries**
- Approval request, approve and reject pages by link
- Direct beneficiaries limit (setting)

**PPH camps** (club and district)
- Camps: CRUD, on and off
- Attendees: list, detail, history by mobile number, report, edit, delete
- Readings: add, edit, delete

**RNI camp** (district, app)
- Camp form and attendance

**Rotary.org project sync**
- Create a sync token, confirm, reset
- Sync log: search clubs, a club's projects, a project's history

**Public pages**
- Public project page, share link and share image
- Public project statistics: overview, years, states, districts, clubs, areas, summary, project list, facets

---

## 5. Goals

**Goal setting (club, district, zone)**
- Categories, month-wise categories, oversight categories
- Club goal form and district goal form: view and save
- Monthly figures for club and district: view and save; district monthly oversight
- Target split for district and for club
- District's list of club goals, club goal matrix, monthly matrix, district summary matrix
- Zone: districts, zone district form (view, save)
- Overview and scoped overview

**Goal lock and unlock**
- Lock and unlock club goals, district goals, zone district goals; bulk lock districts

**Goal setting roles**
- Role assignments: list, create, revoke, add a holder, change, set years, change designation
- Send login details, send assignment emails, export
- Designations: list and add; member search; my assignments; observer roles; director zones

**Goal secretary**
- CRUD, on and off, send login

**Goal messages**
- Comments on a goal
- Threads: list, messages, post; unread flag; mark seen
- Zone threads and owner threads
- Direct messages: contacts, conversation, post, unread
- Goal groups: list, conversation, post, unread, personal contacts
- District messages: list, post, inbox
- Messages list, roster and report

**Goal reports and exports**
- Reports: goal district, district setting, zone, district, club
- Excel: district goals, club goals, all clubs' goals, district monthly, club monthly

**Goal imports**
- Foundation monthly import, foundation club import, district membership import
- Sample files; convert a foundation club file

**Goals against Rotary.org**
- Rotary.org values, red/amber/green bands, clubs by band, source dates, years
- District report, all clubs report, club report; lock all clubs
- Sync: status, start, cancel, nightly run, "as on" date, remove login

**New goal flow (District Set Goals)**
- District set goals and its clubs: view and save; locks
- Club set goals: view, save, monthly; district monthly
- Reports for district and club set goals
- RISAO sources and sync
- RCC points: view and save; question order and category order
- Club answers

**Disha**
- Disha awards: categories CRUD, automatic questions CRUD, manual questions CRUD
- Goals for club, district and RCC: view and save, goal state, locks
- Answers, district monthly
- Reports: overview, district overview, full report, district full report, clubs report, district report
- Refresh one district or all
- Disha board, ranking, districts; Disha groups: CRUD and group goals; refresh automatic points

**RCC goals**
- District: view, save, lock; club: view, save
- Reports: district, club, Rotary goals
- Background fetcher for RCC goals

**Foundation and membership goals**
- Club foundation goals: list, save, delete
- District membership goal and foundation goal

---

## 6. E-Governance and reports

**Club Monthly Report**
- Years and months, open or create a report
- Meetings and projects of the month, member statistics, member info
- Preview; download as Word (two formats) and PDF
- Upload to the district; send the report email
- District side: report years, months, month detail, send a reminder
- Submission email settings per district

**OCV and Governor visit**
- Categories; document types CRUD
- Documents: upload, edit, delete, download
- OCV report: view, Word, Excel, live tables
- Live documents export; public OCV live documents (view and Word)

**District Awards (citation)**
- Masters: activities, meeting types, area of focus, categories and sub-categories
- Categories per district: CRUD; description
- Automatic questions: CRUD; manual criteria: CRUD
- Club points, club report, single club report, available years, citation matrix
- Club side: view citation, save manual entries, refresh automatic points
- Awards configuration: set, clear status, clear all, restore all
- Background job that calculates automatic points
- District website: citation performance by year

**Zonal Awards**
- Questions, available years
- District entries: view, save manual, import automatic from Excel, sample file
- Zone awards: view and save; export structure
- Import logs; yearly and monthly reports with Excel

**Club reports**
- Club report, annual report, available years
- Data collection: all members, Board of Directors, district committee
- Avenue of service raw data, annual club service raw data, avenue report in Word
- Club profile report with officer history

**District reports**
- District report, available years
- Data collection: all members, Board of Directors, district committee
- OCV and Governor report; club officers from Rotary.org
- Avenue of service for all clubs and by club count; avenue report in Word

**AG reports**
- My clubs and my years
- Clubs, club members, leadership, Board of Directors, websites, announcements, upcoming events, attendance, documents
- Rotary projects, TRF contributions, PPH camps, newsletters, club monthly reports
- Members full details, contact summary, addresses, mobile app users, potential members, family details
- App: report settings and Excel export

**Platform reports (Super Admin), each with Excel export**
- Structure: districts, zones, zone coordinators, clubs, district governors, international president
- People: members by role, club members, club leadership, Board of Directors, district committee, Assistant Governors, moderators
- Members full details, contact summary, addresses, mobile app users, potential members
- Websites: club websites, district websites, themes, club social links
- Masters: Rotary years, designations, module master, areas of focus, categories, funding
- Activity: announcements, upcoming events, district upcoming events, attendance, documents, newsletters, web links, mass emails
- Projects and awards: Rotary projects, project count per club, TRF contributions, PPH camps and attendees, Zonal Awards, district citation
- Money: membership dues, event payment links, RI Director credits
- Other: club monthly reports, OCV documents

**Other reports**
- Daily stats report: preview, run now
- District performance report: settings, districts, view, Excel, zone view, zone Excel, send test
- Club award status and My Rotary status
- Club excellence and youth tracking

---

## 7. Foundation (TRF)

- Funds: CRUD
- Contributions: CRUD, year total, month total, contributions for a month
- Foundation goals (club and district)
- Foundation data import (see Goal imports)
- Donate: public page (options, OTP, PAN check, order, payment check); admin (summary, members, payments, resend receipt)

---

## 8. Payments and dues

**Membership dues (member pays club)**
- Dues: CRUD, basic edit, on and off
- Member fees: list, allocate default fees, edit a member's fee
- Offline payment: record, view, edit, delete, revert
- Pending offline approvals; approve or reject
- Receipts: send by payment or by fee
- Reminders by email and WhatsApp, single and bulk
- Settlements: refresh and report
- Export members; Google Sheet: create and delete
- App for club admin: the same list, offline, approval, receipt and reminder functions
- My Membership Dues (app): my dues, detail, receipt PDF
- Public pay page: search member, OTP, dues status, pay online, submit offline payment, payment check, report and export

**Club dues (club pays district)**
- Dues: CRUD, on and off, sync, rate per club
- Clubs and club members in a due
- Offline: record, view, edit; offline bank accounts
- Approve or reject; send receipt
- Vendors per club and for all clubs
- Reminders by email and WhatsApp, single and bulk; test email
- Export; pay link; Google Sheet: create, delete, resync all
- Club officer side: my clubs, view, pay, verify, pay link, offline
- Page content: view and edit
- Public pay page, payment check, report; public approval page

**Dues approval**
- Public approval pages for dues and for club dues

**Event payment links**
- Links: CRUD (simple and full), on and off
- Registrations: CRUD; designations for registration
- Vendor splits
- Members: list, payment detail, offline payment (record, edit)
- Receipts; reminders by email and WhatsApp, single and bulk
- Settlements: refresh and report; export members; Google Sheet
- Event masters: T-shirt sizes and food preferences, CRUD
- Public page: link details, clubs of a district, member search, OTP, pay, payment check, public report

**Wallet and credits**
- Wallet top-up: quote, order, payment check
- Public wallet page: search, choose club or district, quote, pay
- Wallet links: districts, club balances, credit entries; usage reports for club website, WhatsApp and email, by club and district
- Credit management: CRUD, manual deduct, history, club and district balance, notifications, usage history

**Payment gateway setup**
- Cashfree KYC: list, OTP, save, delete, on and off, vendor detail, refresh status, sync vendor
- Razorpay route accounts: list, OTP, create, edit, refresh, delete
- PAN verification: status and verify
- Payment webhooks for dues, club dues, events, wallet, donations and website purchase

---

## 9. Websites

**Club website content**
- About: CRUD, image
- Banners and advertisements: CRUD, image and document upload, reorder, years
- Menus and sub-menus: CRUD, on and off, reorder, document upload
- Social links: CRUD, reorder
- Contact details: CRUD, years
- Logos; club theme; website data modules: CRUD and reorder

**District website content**
- The same set: about, banners, advertisements, menus and sub-menus, social links, contact details, logo
- District themes: CRUD, image, set active, by district and by host

**Website management (Super Admin)**
- Club websites: list, status, logs, history, settings, CRUD
- Activate, retry activation, retry SSL, deactivate, bulk start trial, send reminder
- Domain check; hosting panel tools (connection test, list and delete subdomains, diagnostics, recycle app pools)
- Pricing: default pricing with OTP, pricing by year, batch pricing, pricing reminders
- Payment account per club website
- District websites: list, status, logs, CRUD, activate, retry, deactivate
- Themes master: CRUD, image

**Website purchase**
- Quote, subdomain check, order, payment check, order status, latest order
- Public purchase page; renew link
- Website training (app); training appointments: availability, book, reschedule, my bookings, all bookings, weekly settings and overrides

**Data the public sites read**
- Club: years, about, banners, advertisements, Board of Directors, directory, past presidents, calendar, projects and project detail, meetings, menus, International President, District Governor, upcoming events, newsletters, gallery, past events, impact
- District: menus, citation performance
- Website directory: list of district and club websites

---

## 10. Public RIZones website

- About us, contact us, tutorial, download page
- Our leaders, regional leaders, district governors, international and national leaders, committee
- Events and past events, projects, websites list
- Prospective member form
- OCV live documents
- Legal: privacy policy, terms and conditions, refunds and cancellations

---

## 11. Settings and masters (Super Admin)

- Rotary years: list, current year, add next year
- Year rule settings: global, per district, per club; messages; preflight check
- Designations
- Module master: modules CRUD, categories CRUD, icon, usage, "coming soon" flag
- Module assignment: per district and per club, assign, unassign, bulk assign club defaults
- Static pages: About us, Contact us, Tutorial
- App version: list, CRUD, activate, deactivate
- App maintenance; route maintenance (switch a page or route off)
- System settings: view, save
- Rotary.org sync: ping, bootstrap, status
- Rotary.org manual sync: compare clubs and members, refresh caches, add or update a club or member from Rotary.org,
  delete, sync summary and reports, sync exceptions (list, resolve), sweep and reconcile a club or district, mark synced
- Club Rotary.org login details: view and save
- RI admin cleanup: preview and run

---

## 12. Logs

- Audit log
- Login logs
- Email log: list, detail, summary, export; the same for one club and for one district
- WhatsApp log: list, detail, summary, export, backfill; the same for one club and for one district
- Push notification logs

---

## 13. App-only settings

- App lock and security settings
- Text size, font family, colour theme
- Helpline
- Web view for linked pages

---

## 14. Other

- AI assistant: own login, conversations (list, open, delete), chat; background worker that builds its index; test set
- Third-party API: member details for partner systems (two integrations)
- Marketplace tab on the club dashboard
- Background programs: greetings, awards automatic calculation, Rotary.org sync, RCC goals fetcher, Rotary.org reports fetcher, assistant index
- Tools kept in the repo: file usage report, photo compress tool
