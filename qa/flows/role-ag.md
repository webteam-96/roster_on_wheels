# Role journey: Assistant Governor (AG)

An Assistant Governor looks after a group of clubs in one district for a Rotary year. The group is set by the District Admin in `district_ag`. The AG's view is read only: they watch and report, they do not edit club data. Their side menu has 3 entries (`qa/inventory.json`, `nav.ag`).

## What the role can see and do

- See only the clubs assigned to them for the selected year.
- For each club: membership figures, e-governance status, projects, foundation giving.
- Download reports for their clubs.
- See targets and progress for their clubs.

Limits: no write actions on club data in the AG pages (the inventory shows no write calls for the AG area). No access to clubs outside the group. If the same person is also a Club Admin, they switch dashboards and get that role's rights there.

## Side menu and pages

| Menu entry | Route | Flow |
|---|---|---|
| My Clubs | `/ag-dashboard/clubs`, `/ag-dashboard/clubs/[clubId]` | [platform-setup.md#clubs](platform-setup.md#clubs) |
| Reports | `/ag-dashboard/reports` | [egovernance-dashboards.md#reports](egovernance-dashboards.md#reports) |
| Targets | `/ag-dashboard/targets` | [goals.md#targets](goals.md#targets) |

My Clubs is one page that merges membership, e-governance and projects for the group. These older AG pages still open by URL:

| Route | Flow |
|---|---|
| `/ag-dashboard/membership` | [members.md#membership](members.md#membership) |
| `/ag-dashboard/egovernance` | [egovernance-dashboards.md#egovernance](egovernance-dashboards.md#egovernance) |
| `/ag-dashboard/projects` | [projects.md#projects](projects.md#projects) |
| `/ag-dashboard/trf` | [foundation-giving.md#trf](foundation-giving.md#trf) |
| `/ag-dashboard/excellence` | [goals.md#excellence](goals.md#excellence) |
| `/ag-dashboard/youth` | [projects.md#youth](projects.md#youth) |
| `/ag-reports` | [egovernance-dashboards.md#ag-reports](egovernance-dashboards.md#ag-reports) |
| `/ag-dashboard`, `/ag-dashboard/district` | redirect to My Clubs |

On a phone the header has a menu button that opens the same three entries. The mobile app also has AG screens (`row/mobile/lib/presentation/screens/ag`, `ag_reports`).

## A real day

```mermaid
flowchart TD
  A["District Admin assigns AG and clubs"] --> B["AG gets the assignment email"]
  B --> C["Sign in: lands on My Clubs"]
  C --> D["Pick the Rotary year"]
  D --> E["Scan the club list: members, reports, projects"]
  E --> F{"A club is behind?"}
  F -- "Yes" --> G["Open the club detail page"]
  G --> H["Contact the club president outside the product"]
  F -- "No" --> I["Targets: progress per club"]
  I --> J["Reports: download Excel or Word for the group"]
  J --> K["Share with the District Governor"]
```

1. **Get assigned.** The District Admin picks the AG and their clubs. The AG receives an email (`SendAgAssignedEmailAsync`). See [members.md#ag](members.md#ag).
2. **Sign in.** `/login`. The landing resolver sends an AG to `/ag-dashboard/clubs` unless they also hold a District Admin or Club Admin role, which come first.
3. **Review My Clubs.** One row per club with membership, monthly report status and projects. Export the list.
4. **Open a club.** `/ag-dashboard/clubs/[clubId]` shows that club's figures for the year.
5. **Check targets.** `/ag-dashboard/targets` shows each club against its target. The district proposes and the club accepts. The AG reads.
6. **Download reports.** `/ag-dashboard/reports`: pick the year, clubs and sections, download Excel or Word.
7. **When removed.** The AG gets a removal email and loses the AG dashboard.

## Things to test for this role

- The club list matches `district_ag` for the selected year, and changes with the year.
- A club id outside the group in `/ag-dashboard/clubs/[clubId]` is refused.
- No button on any AG page changes club data.
- District Admin and Super Admin pages redirect away.
- The 12-month chart and report downloads use the selected Rotary year.
