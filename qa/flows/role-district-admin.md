# Role journey: District Admin

The District Admin runs one district: its clubs, Assistant Governors, district committee, goals, reporting, communication, dues and the district website. Their side menu has 40 entries in 11 groups, 18 of them hidden until a Super Admin switches them on (`qa/inventory.json`, `nav.district_admin`).

## What the role can see and do

- Read and manage everything inside their own district, including each club's pages.
- Assign Club Admins, Assistant Governors and their club groups.
- Set district goals, award questions and targets, and read every club's reports.
- Send announcements, events, newsletters, documents and mass email to the district.
- Create district dues and approve offline payments from clubs.
- Connect the district's payment account and buy the district subscription.
- Edit the district website.

Limits: no access to other districts. Reads on another district or its clubs answer 403, and Super Admin pages redirect to the District Admin's own overview. With the year rule on, changes are limited to the Rotary years they hold. Some routes need the district subscription when enforcement is on.

## Side menu

| Group | Entries (hidden by default in italics) |
|---|---|
| Overview | Overview |
| Members & Clubs | Directory, District Committee, Assistant Governors, Clubs, *Committees*, *Contacts* |
| Goals & Awards | RCC Goals, *Goal Setting*, *Targets*, *RCC & District Goals*, *Rotary.org Goals*, *District Set Goals*, *Escalation Alerts* |
| Club Reporting | E-Governance, *Report Builder* |
| Projects & Events | Projects / Events, Events, *Youth Programs*, *Service Hours* |
| Foundation & Giving | Foundation Designations, Donations, Grants |
| Communication | Communication, Quick Links, *Surveys* |
| Engagement & Network | *Engagement*, *Member Map*, *Business Directory*, *Job Board*, *Speaker Bureau*, *Chat Moderation* |
| Dues & Payments | District Dues, Payments, Wallet |
| District Website | My District Website |
| Settings | Email Settings, Subscription, Privacy Requests, Year-end Rollover |

Payments needs feature `payments.connect`, Wallet needs `modules.wallet`, Privacy Requests needs `privacy.enabled`. Events needs the Events and QR module.

## A real day

```mermaid
flowchart TD
  A["Sign in"] --> B["Overview: district figures and club grid"]
  B --> C["E-Governance: which clubs submitted this month"]
  C --> D{"Club missing a report?"}
  D -- "Yes" --> E["Open the club, remind its admin"]
  D -- "No" --> F["Download the district report"]
  B --> G["Directory: assign a Club Admin"]
  B --> H["Assistant Governors: set groups"]
  B --> I["Goals: propose targets, review RCC goals"]
  B --> J["Communication: announcement or mass email"]
  B --> K["District Dues: approve offline payments"]
  B --> L["Donations and Grants: review applications"]
  B --> M["My District Website: update content"]
  K --> N["Payments: connected account status"]
```

1. **Sign in** and land on Overview (`/district-admin-dashboard/overview`). See [egovernance-dashboards.md#overview](egovernance-dashboards.md#overview).
2. **Check reporting.** Open E-Governance, pick the month, see which clubs submitted. Open a club's detail. Download Excel or Word. See [egovernance-dashboards.md#egovernance](egovernance-dashboards.md#egovernance).
3. **Look after people.** Directory to find a member and assign a Club Admin. District Committee to add officers. Assistant Governors to assign clubs to each AG. See [members.md](members.md).
4. **Goals and awards.** RCC Goals for Rotary Club Central figures. When switched on: propose Targets, maintain District Set Goals and Escalation rules. See [goals.md](goals.md).
5. **Projects and events.** Add district events and projects. Open the Events hub when the module is on. See [meetings-attendance.md#district-events](meetings-attendance.md#district-events) and [events.md](events.md).
6. **Communicate.** Publish an announcement with a publish time. Members get a push, and an email if chosen. Send a mass email from Quick Links. See [communication.md](communication.md).
7. **Foundation and giving.** Record designations, run a donation campaign, run a grant cycle and decide applications. See [foundation-giving.md](foundation-giving.md).
8. **Dues and payments.** Create district dues, email all clubs, approve or reject offline payments, check the connected account. See [dues-payments.md#club-dues](dues-payments.md#club-dues).
9. **Website.** Update banners, pages and languages of the district site. See [websites.md#my-district-website](websites.md#my-district-website).
10. **Settings.** Email sender and templates, subscription status and renewal, privacy requests.
11. **Year end.** Run Year-end Rollover for the district committee and confirm officer progression. See [platform-setup.md#rollover](platform-setup.md#rollover).

## Things to test for this role

- Another district's id in any URL or API call is refused.
- A Club Admin assigned here receives the role email and can sign in.
- An AG assigned to three clubs sees exactly those three.
- An offline dues payment moves from pending to paid only after approval, and the club gets the receipt.
- A hidden menu entry's page still opens by URL, and its feature flag still applies.
