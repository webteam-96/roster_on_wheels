# Role journey: Club Admin

The Club Admin runs one club: members, board, meetings, projects, foundation giving, the monthly report, communication, dues and the club website. Their side menu has 47 entries in 12 groups. 28 of them are hidden until a Super Admin switches them on (`qa/inventory.json`, `nav.club_admin`).

## What the role can see and do

- Manage the club's members, board of directors, past presidents and sub groups.
- Record projects, TRF contributions and attendance.
- Fill and submit the club monthly report and upload governance documents.
- Send announcements, events, newsletters, documents and mass email to the club.
- Set up club dues, record and approve offline payments, pay district dues.
- Connect the club's payment account, buy the club subscription, buy and edit the club website.
- Handle privacy requests and run the year-end rollover.

Limits: one club only. With the year rule on, changes are limited to the Rotary years they hold office in. A club at Reporting level (district subscribed, club not) is closed on routes that need the Club subscription when enforcement is on. An executive who signed in with an email code holds the role only while in office.

## Side menu

| Group | Entries (hidden by default in italics) |
|---|---|
| Dashboard | Overview, Directory, Board of Directors, Past Presidents, *Member Insights* |
| Members | *Member Lists*, *Contacts*, *Profile Updates*, *RI Data*, *Committees* |
| Meetings & Events | Events, *Attendance*, *Speakers & Duties*, *Speaker Bureau* |
| Projects | Service Projects & Public Image, *Volunteers*, *Service Hours*, *Youth Programs* |
| Foundation & Giving | The Rotary Foundation, Foundation Designations, Donations, Grants |
| Goals | RCC Goals, *Goal Setting*, *Targets*, *RCC & District Goals*, *District Set Goals* |
| Club Reporting | E-Governance, *Report Builder* |
| Communication | Communication, *Surveys* |
| Engagement | *Engagement*, *Anniversaries*, *Participation Points*, *Member Map*, *Business Directory*, *Chat Moderation* |
| Club Dues | Club Dues, *Accounts*, *Payments*, *District Dues*, *Wallet* |
| Club Website | My Club Website |
| Settings | Email Settings, Subscription, Privacy, Year-end Rollover |

Hidden pages still open by URL. The Events entry needs the Events and QR module.

## A real day

```mermaid
flowchart TD
  A["Sign in"] --> B["Overview: club cards for the year"]
  B --> C["Directory: add or edit a member"]
  C --> D["Welcome email goes to the new member"]
  B --> E["After the meeting: record attendance"]
  B --> F["Add a service project with photos"]
  B --> G["Record TRF contributions"]
  E --> H["E-Governance: open this month's report"]
  F --> H
  G --> H
  H --> I["Submit: upload to district"]
  I --> J["District gets the PDF by email"]
  B --> K["Communication: announcement with publish time"]
  K --> L["Members get push, and email if chosen"]
  B --> M["Club Dues: set up, remind, approve offline"]
  B --> N["My Club Website: update content"]
```

1. **Sign in** and land on the club overview (`/club-admin-dashboard/dashboard/overview`). See [egovernance-dashboards.md#dashboard](egovernance-dashboards.md#dashboard).
2. **Members.** Open the Directory. Add a member with the new member form. The member gets a welcome email. Assign another Club Admin if needed. See [members.md#membership](members.md#membership) and [members.md#new-v2](members.md#new-v2).
3. **Board.** Keep the Board of Directors for the year and name the President-Nominee. See [members.md#board-of-directors](members.md#board-of-directors).
4. **Meetings.** Record attendance after each meeting, or scan members' QR codes in the app. See [meetings-attendance.md#attendance](meetings-attendance.md#attendance).
5. **Projects.** Add each service project under its avenue with photos, and sync it to the Rotary.org showcase if the club uses that. See [projects.md](projects.md).
6. **Foundation.** Record TRF contributions and designations, run a donation campaign, apply for a district grant. See [foundation-giving.md](foundation-giving.md).
7. **Monthly report.** In E-Governance open the month, check the meetings, projects and TRF pulled in, preview, and submit to the district. See [egovernance-dashboards.md#club-monthly-report](egovernance-dashboards.md#club-monthly-report).
8. **Communicate.** Publish announcements and events, send a newsletter or a mass email, check delivery. See [communication.md](communication.md).
9. **Dues.** Create the dues run, send reminders, record offline payments and approve them, send receipts. Pay the district's dues for the club. See [dues-payments.md#membership-dues](dues-payments.md#membership-dues) and [dues-payments.md#club-dues](dues-payments.md#club-dues).
10. **Website.** Buy the site once, then keep its content current. See [websites.md](websites.md).
11. **Settings.** Sender profile, subscription, privacy requests.
12. **Year end.** Run Year-end Rollover so committees and officers carry into the new year. See [platform-setup.md#rollover](platform-setup.md#rollover).

The mobile app gives a Club Admin the same core tools on a phone: member list, reports, dues, password resets, QR attendance scanning (`row/mobile/lib/presentation/screens/admin`, `members`, `reports`, `attendance_qr`).

## Things to test for this role

- Another club's id in a URL or API call is refused, also for reads of accounts, contacts and reports.
- A new member receives the welcome email and can sign in to the app.
- A submitted monthly report shows as submitted for the district and the email with the PDF is in the Email Log.
- An announcement with a future publish time sends its push only after that time.
- An offline dues payment needs approval before the member shows as paid.
- With the year rule on, last year's admin cannot edit the new year.
