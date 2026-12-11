# Goals and awards flows

Covers goal setting, Rotary Club Central (RCC) goals, district set goals, targets, the citation (awards) points and escalation alerts.

Main files: `row/api/Controllers/GoalSettingController.cs`, `GoalFlowController.cs`, `GoalSettingRotaryController.cs`, `GoalRotarySyncController.cs`, `RccGoalsReportController.cs`, `DishaAwardsController.cs`, `DistrictAwardsConfigController.cs`, `CitationMatrixController.cs`, `TargetDashboardController.cs`, `TargetProposalsController.cs`, `GrowthController.cs`, `EscalationController.cs`, `row/api/Services/GoalSettingService.cs`, `row/workers/RccGoalsFetcher`, `row/workers/AwardsAutoCalcWorker`.

Note on names: the code calls the awards engine "disha". In the product it appears as Citation, E-Governance questions and District Set Goals.

```mermaid
flowchart TD
  A["District defines categories, questions and points"] --> B["Clubs enter goals and answers"]
  R["Rotary.org / RCC figures synced"] --> C["Auto points calculated"]
  B --> D["Manual points saved by the club"]
  C --> E["Citation score per club"]
  D --> E
  E --> F["Club ranking and district report"]
  T["District proposes targets"] --> U["Club accepts or counters"]
  U --> V["Target dashboard: district, AG, club"]
  V --> W["Escalation alerts when a club falls behind"]
```

## goal-setting

- **Purpose:** Goals per category for clubs and the district, with monthly or quarterly split, locks and messages between district and clubs.
- **Who uses it:** Club Admin, District Admin. The key `goal_setting` gates the menu.
- **Entry points:** Goals > Goal Setting (hidden by default); routes `/club-admin-dashboard/goal-setting`, `/district-admin-dashboard/goal-setting`, `/district-admin-dashboard/goal-setting/clubs`, `/clubs/[clubId]`.
- **Happy path:**
  1. Pick the year and a goal category.
  2. Club enters its goals and saves (`POST /api/goal-setting/clubs/{categoryId}`).
  3. Split a target by quarter or month (`POST /api/goal-setting/targets/split/clubs/{categoryId}`).
  4. District enters district goals (`POST /api/goal-setting/districts/{categoryId}`).
  5. District locks or unlocks a category (`POST /api/goal-setting/{scope}/{categoryId}/lock`).
  6. District sends a message to clubs on a category (`POST /api/goal-setting/district-messages/{categoryId}/{districtId}`).
  7. "Download report".
- **Data created or changed:** `goal_categories`, `goal_fields`, `goal_entries`, `goal_entries_monthly`, `goal_comments`, `goal_locks`, `goal_message_thread_seen`.
- **Other modules affected:** `goal-overviews`, `rcc-goals`, `district-report`, the app goal screens.
- **Notifications sent:** goal messages appear in the product. Email or push for them was not confirmed.

## goal-setting-rotary

- **Purpose:** Pull goal figures from Rotary.org for the district using a saved Rotary.org sign-in.
- **Who uses it:** District Admin.
- **Entry points:** Goals & Awards > Rotary.org Goals (hidden by default), route `/district-admin-dashboard/goal-setting-rotary`.
- **Happy path:** 1. Save the Rotary.org sign-in (stored encrypted). 2. "Sync now" (`POST /api/goal-setting-rotary/sync/start`). 3. Watch progress, or "Cancel sync". 4. Optionally allow a nightly sync (`.../sync/nightly`). 5. "Remove saved login" deletes the sign-in.
- **Data created or changed:** `goal_rotary_org_values`, `district_rotary_refresh_jobs`.
- **Other modules affected:** `rcc`, `rcc-goals`, `district-set-goals`, `citation`.
- **Notifications sent:** none confirmed.

## rcc

- **Purpose:** RCC Goals. Shows Rotary Club Central goals and achievements for a club, or for every club of a district.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** Goals > RCC Goals; routes `/club-admin-dashboard/rcc`, `/district-admin-dashboard/rcc`, `/district-admin-dashboard/rcc/clubs`, `/rcc/clubs/goals`.
- **Happy path:** 1. Pick the year. 2. Switch between quarterly and month-wise views. 3. District: sync from Rotary.org as in `goal-setting-rotary`. 4. Download the report.
- **Data created or changed:** `goal_rotary_org_values` on sync. Otherwise read only.
- **Other modules affected:** `rcc-goals`, `district-set-goals`.
- **Notifications sent:** none.

## rcc-goals

- **Purpose:** The combined "RCC & District Goals" page: RCC figures next to the district's own goals and awards settings.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** Goals > RCC & District Goals (hidden by default); routes `/club-admin-dashboard/rcc-goals`, `/district-admin-dashboard/rcc-goals`.
- **Happy path:** 1. Review goals by category. 2. Save club goals (`POST /api/goal-setting/clubs/{categoryId}`). 3. District syncs Rotary.org figures. 4. Download.
- **Data created or changed:** `goal_entries`, `goal_entries_monthly`, `goal_rotary_org_values`, `district_awards_config`.
- **Other modules affected:** `goal-setting`, `rcc`, `citation`.
- **Notifications sent:** none.

## district-set-goals

- **Purpose:** Goals the district sets for its clubs, with questions, points and a club ranking.
- **Who uses it:** District Admin sets them. Club Admin answers.
- **Entry points:** Goals > District Set Goals (hidden by default); routes `/district-admin-dashboard/district-set-goals`, `/club-admin-dashboard/district-set-goals`.
- **Happy path:**
  1. District opens "Open Questions" and defines categories, auto questions and manual criteria (`POST /api/disha-awards/categories`, `/auto-questions`, `/manual-criteria`).
  2. Club opens its page, enters goals (`PUT /api/goal-flow/district-set-goals/club/{clubId}/goals`) and answers (`POST .../answers`).
  3. "Refresh auto" recalculates auto points (`POST /api/clubs/{clubId}/citation/refresh-auto`).
  4. District reads "Club Ranking" and "By Club" and downloads the report.
- **Data created or changed:** `disha_category`, `disha_auto_question`, `disha_manual_criteria`, `disha_goal`, `disha_goal_answers`, `district_set_goal_targets`, `dsg_rcc_points`.
- **Other modules affected:** `citation`, `egovernance`, `district-report`.
- **Notifications sent:** none.

## disha-goals

- **Purpose:** Old route kept for links. `/disha-goals` redirects to `/settings/global-search`. `/district-admin-dashboard/disha-goals` redirects to `/district-admin-dashboard/overview`.
- **Who uses it:** nobody directly.
- **Entry points:** the two routes above.
- **Happy path:** open the route and be redirected.
- **Data created or changed:** none.
- **Other modules affected:** `district-set-goals` holds the real feature.
- **Notifications sent:** none.

## goal-overviews

- **Purpose:** An oversight view of goals and goal messages across districts.
- **Who uses it:** Signed-in users with an oversight goal role (for example zone-level roles in `goal_role_assignments`) and Super Admin.
- **Entry points:** `/goal-overviews` (no side menu entry; the landing resolver can route goal roles here).
- **Happy path:** 1. Switch between Goals and Messages. 2. Filter All or Unread. 3. "View clubs" for a district. 4. "Download report" (`GET /api/goal-setting/district-report`, `/goals-excel/clubs-all/oversight`).
- **Data created or changed:** `goal_message_thread_seen` when a thread is read.
- **Other modules affected:** `goal-setting`.
- **Notifications sent:** none.

## goal-imports

- **Purpose:** Import foundation and membership figures from spreadsheets into goal data.
- **Who uses it:** Super Admin.
- **Entry points:** menu "Goal Setting | Data Import", route `/settings/goal-imports`.
- **Happy path:** 1. Pick the year and the import kind: District Foundation, Club Foundation or District Membership. 2. Upload the file. 3. Import (`POST /api/goal-setting/foundation-import`, `/foundation-import/club`, `/membership-import`).
- **Data created or changed:** `goal_foundation_import_months`, `goal_entries`, `goal_entries_monthly`.
- **Other modules affected:** `goal-setting`, `foundation`, `district-report`.
- **Notifications sent:** none.

## targets

- **Purpose:** Membership and other growth targets. The district proposes, the club accepts or counters, and all three levels watch progress.
- **Who uses it:** District Admin, AG, Club Admin. Feature `target_dashboard`.
- **Entry points:** Targets (hidden by default for club and district; on the AG menu); routes `/district-admin-dashboard/targets`, `/ag-dashboard/targets`, `/club-admin-dashboard/targets`.
- **Happy path:**
  1. District presses Propose for its clubs (`PUT /api/districts/{districtId}/targets/proposals`).
  2. Club presses Take to accept, or enters its own number (`PUT /api/clubs/{clubId}/growth/target`).
  3. The dashboard shows each club against target. The district sees all clubs, the AG their clubs, the club itself.
  4. "Export targets".
- **Data created or changed:** `club_growth_targets`.
- **Other modules affected:** `escalation`, `overview`, `rotary-network`.
- **Notifications sent:** target alerts and celebrations by email and push (`TargetAlertsBackgroundService`).

```mermaid
sequenceDiagram
  participant DA as District Admin
  participant A as ROW API
  participant CA as Club Admin
  participant AG as Assistant Governor
  DA->>A: Propose targets for clubs
  A-->>CA: Proposal shown on Targets page
  CA->>A: Take the proposal or counter with own target
  A-->>DA: Accepted or countered
  AG->>A: Open Targets for my clubs
  A-->>AG: Progress per club
```

## membership-goal

- **Purpose:** The district's membership goal for the year.
- **Who uses it:** District Admin.
- **Entry points:** district dashboard goal card, route `/districts/[id]/membership-goal/v2/edit`.
- **Happy path:** enter the goal and save (`POST /api/district-admin-dashboard/membership-goal`). "Clear goal" removes it.
- **Data created or changed:** `district_membership_goal`.
- **Other modules affected:** `overview`, `targets`.
- **Notifications sent:** none.

## citation

- **Purpose:** The citation (awards) score of a club: auto points from data and manual points the club claims.
- **Who uses it:** Club Admin enters manual points. District Admin configures and reads all clubs. Feature `modules.citation`.
- **Entry points:** E-Governance tabs; routes `/clubs/[id]/citation`, `/clubs/[id]/citation/v2`, `/districts/[id]/citation`, `/districts/[id]/citation/v2`.
- **Happy path:**
  1. District defines categories, auto questions and manual criteria.
  2. Club opens Auto Points and presses refresh (`POST /api/clubs/{clubId}/citation/refresh-auto`).
  3. Club opens Manual Points, picks options and saves (`POST /api/clubs/{clubId}/citation/save-manual`).
  4. District reads the totals per club.
- **Data created or changed:** `district_citation_category`, `district_citation_auto_question`, `district_citation_manual_criteria`, `district_citation_club_entry`, `club_award_status`.
- **Other modules affected:** `egovernance`, `district-report`, `excellence`, projects and TRF (they feed auto points).
- **Notifications sent:** none to users. The auto-calc worker emails a completion note to the operators.

## escalation

- **Purpose:** Rules that raise an alert when a club misses reports, meetings or targets, and the log of alerts.
- **Who uses it:** District Admin. Feature `escalation`.
- **Entry points:** Goals & Awards > Escalation Alerts (hidden by default), route `/district-admin-dashboard/escalation`.
- **Happy path:** 1. Set the rules and who is told at each step. 2. "Save rules" (`PUT /api/districts/{districtId}/escalation/settings`). 3. The daily pass writes alerts. 4. Read the alert log.
- **Data created or changed:** `escalation_rules`, `escalation_alerts`.
- **Other modules affected:** `targets`, `club-monthly-report`, `meeting-compliance`.
- **Notifications sent:** alert emails to the people named in the rules.

## excellence

- **Purpose:** The AG's read-only comparison of their clubs across citation categories.
- **Who uses it:** AG.
- **Entry points:** `/ag-dashboard/excellence` (by URL).
- **Happy path:** open the page, pick a metric, compare clubs (`GET /api/ag-dashboard/excellence`).
- **Data created or changed:** none.
- **Other modules affected:** `citation`.
- **Notifications sent:** none.
