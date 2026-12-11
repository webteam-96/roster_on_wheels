# Platform setup flows

Everything a Super Admin does to create and configure the platform: zones, districts, clubs, tenants, modules, menus, master lists, Rotary.org sync, planning mode and the year-end rollover.

Main files: `row/api/Controllers/ZonesController.cs`, `DistrictsController.cs`, `ClubsController.cs`, `TenantsController.cs`, `FeaturesController.cs`, `MenuSwitchesController.cs`, `ModulesController.cs`, `RotaryYearsController.cs`, `RotaryOrgManualSyncController.cs`, `PlanningController.cs`, `YearRolloverController.cs`, `BoothSignupController.cs`, and the pages under `row/admin/src/app/admin` and `row/admin/src/app/settings`.

```mermaid
flowchart TD
  A["Setup: /admin, zones"] --> B["Add district: /districts/new"]
  B --> C["Tenant and edition: /settings/tenants"]
  C --> D["Modules and features: /settings/features, /admin/modules"]
  D --> E["Menus: /settings/menus"]
  B --> F["Clubs: /clubs/new or Rotary.org sync"]
  F --> G["Members: Settings > Rotary.org or club admin"]
  G --> H["Roles: District Admin, Club Admin, AG"]
  H --> I["District in daily use"]
  I --> J["Year-end rollover: /club-admin-dashboard/rollover"]
  J --> K["1 July: rotary_year_master moves on"]
```

## admin

- **Purpose:** The Super Admin start page ("Setup"). Lists zones and leads into districts and clubs.
- **Who uses it:** Super Admin.
- **Entry points:** menu Setup, route `/admin`.
- **Happy path:** 1. Open Setup. 2. Search or switch between grid and table view. 3. "Add Zone" opens `/zones/new`. 4. Open a zone to see its districts. 5. Delete a zone with `DELETE /api/zones/{id}`.
- **Data created or changed:** `zone_master`.
- **Other modules affected:** `districts`, `new`, `edit`.
- **Notifications sent:** none.

## settings

- **Purpose:** The Super Admin settings hub: a grid of cards, one per settings page.
- **Who uses it:** Super Admin.
- **Entry points:** `/settings`.
- **Happy path:** 1. Open Settings. 2. Pick a card. 3. The card opens its page.
- **Data created or changed:** none.
- **Other modules affected:** every `/settings/...` module.
- **Notifications sent:** none.

## districts

- **Purpose:** List the districts of the platform or of one zone.
- **Who uses it:** Super Admin. A District Admin reaches their own district only.
- **Entry points:** menu Districts, routes `/districts` and `/zones/[id]/districts`.
- **Happy path:** 1. Search the list. 2. Open a district to reach its dashboard. 3. Add (`/districts/new`) or edit (`/districts/edit/[id]`). 4. Delete with `DELETE /api/districts/{id}`.
- **Data created or changed:** `district_master`.
- **Other modules affected:** `tenants`, `clubs`, `currency`, `district-websites`.
- **Notifications sent:** none.

## clubs

- **Purpose:** List clubs and open one club. The same key covers the Super Admin list, the District Admin club list and the AG "My Clubs" pages.
- **Who uses it:** Super Admin (`/clubs`), District Admin (`/district-admin-dashboard/clubs`), AG (`/ag-dashboard/clubs`), Club Admin (own club page).
- **Entry points:** menus Clubs (Super Admin, District Admin) and My Clubs (AG).
- **Happy path:** 1. Search and filter the list. 2. Open a club to see its figures (members, board, e-governance, projects). 3. Super Admin can edit or delete (`DELETE /api/clubs/{id}`). 4. Export the list.
- **Data created or changed:** `club_master` on edit or delete only.
- **Other modules affected:** `membership`, `egovernance`, `projects`, `board-of-directors`.
- **Notifications sent:** none.

## new

- **Purpose:** The "add" forms for a zone, district, club and member.
- **Who uses it:** Super Admin (zone, district, club). Club Admin and District Admin (member).
- **Entry points:** `/zones/new`, `/districts/new`, `/clubs/new`, `/members/new`.
- **Happy path:**
  1. Fill the form. A club form includes logo, meeting place picked on a map, and switches for auto reminder, family login and active.
  2. Save: `POST /api/districts`, `POST /api/clubs` or `POST /api/clubs/{clubId}/members`.
  3. Uploads go through `POST /api/districts/upload`, `POST /api/clubs/upload`, `POST /api/members/upload`.
- **Data created or changed:** `zone_master`, `district_master`, `club_master`, `member_master_profile`, `club_members`.
- **Other modules affected:** `tenants` (a new district needs a tenant or subscription), `members`.
- **Notifications sent:** welcome email to a new member.

## edit

- **Purpose:** The "edit" forms for a zone, district, club and member.
- **Who uses it:** Super Admin, District Admin and Club Admin within their scope.
- **Entry points:** `/zones/edit/[id]`, `/districts/edit/[id]`, `/clubs/edit/[id]`, `/members/edit/[id]`.
- **Happy path:** 1. Open the record. 2. Change fields. 3. Save: `PUT /api/districts/{id}`, `PUT /api/clubs/{id}` or `PUT /api/members/{id}`. A member edit can also change honorary status and foundation designations.
- **Data created or changed:** the same tables as `new`, plus `member_change_log` and `member_foundation_designations`.
- **Other modules affected:** public websites read club and district details.
- **Notifications sent:** none confirmed.

## tenants

- **Purpose:** The lifecycle of a district as a customer: edition, trial, paid term, renewal.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Tenants, route `/settings/tenants`.
- **Happy path:**
  1. Pick a district.
  2. "Start a 60-day trial" (`POST /api/tenants/{districtId}/trial`).
  3. Change edition and press apply (`POST /api/tenants/{districtId}/apply-edition`). Module rows are switched on or off. Data is kept.
  4. "Convert to paid" (`POST /api/tenants/{districtId}/convert-trial`).
  5. "Open the planning workspace" starts planning for the district (`POST /api/planning/districts/{districtId}/start`).
- **Data created or changed:** `tenant_subscriptions`, `district_modules`, `club_modules`.
- **Other modules affected:** `subscription`, `editions`, `planning`, every module gated by the edition.
- **Notifications sent:** renewal notices by email 60 days before term end and reminders 7, 14 and 30 days after (`TenantRenewalService`).

## editions

- **Purpose:** Define what each edition (plan) contains.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Editions, route `/settings/editions`.
- **Happy path:** 1. Open an edition. 2. Tick the modules it includes. 3. "Save edition" (`PUT /api/editions/{code}`).
- **Data created or changed:** `edition_catalogue`, `edition_modules`.
- **Other modules affected:** `tenants` (apply edition), `modules`.
- **Notifications sent:** none.

## features

- **Purpose:** Platform-wide switches for flagged modules (for example wallet, grants, volunteers, planning mode, events and QR).
- **Who uses it:** Super Admin writes. Every signed-in user reads the result so the UI can hide pages.
- **Entry points:** menu Modules and Features, route `/settings/features`.
- **Happy path:** 1. Find the feature. 2. Flip the toggle (`PUT /api/features/{key}`). 3. Pages and API routes for that feature open or close (`FeatureGate`).
- **Data created or changed:** `platform_features`.
- **Other modules affected:** every flagged module. A route behind an off feature answers 404.
- **Notifications sent:** none.

## menus

- **Purpose:** Show or hide each entry of the Club Admin and District Admin side menus without a code change.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Menus, route `/settings/menus`.
- **Happy path:** 1. Pick the club or district menu. 2. Flip the switch for an entry (`PUT /api/menu-switches`). 3. The entry appears or disappears for all admins of that kind.
- **Data created or changed:** `menu_switches` (only the Super Admin's changes; defaults live in the nav files).
- **Other modules affected:** every entry marked `defaultOff` in the menus. A hidden entry's page still opens by URL, and module switches still apply.
- **Notifications sent:** none.

## modules

- **Purpose:** The module master: create a module, set its defaults and assign it to districts and clubs.
- **Who uses it:** Super Admin.
- **Entry points:** `/admin/modules`, `/admin/modules/new`, `/admin/modules/edit/[id]`.
- **Happy path:** 1. Create or edit a module (`POST /api/modules`, `PUT /api/modules/{id}`). 2. Set default for district, club or member. 3. Assign or unassign (`POST /api/districts/{districtId}/modules/assign`, `POST /api/clubs/{clubId}/modules/assign`, `.../unassign`). 4. "Assign to all" applies it everywhere.
- **Data created or changed:** `module_master`, `district_modules`, `club_modules`.
- **Other modules affected:** menus and pages keyed by a module (directory, reports, announcements, goal_setting, website_data). Removing the events module switches off the Events link.
- **Notifications sent:** none.

## module-categories

- **Purpose:** Group modules into categories.
- **Who uses it:** Super Admin.
- **Entry points:** `/admin/module-categories`.
- **Happy path:** add, rename or delete a category (`POST`, `PUT`, `DELETE /api/module-categories`).
- **Data created or changed:** `module_categories`.
- **Other modules affected:** `modules`.
- **Notifications sent:** none.

## module-master

- **Purpose:** A tabbed landing page for "Modules and features" that links modules, categories and assignments.
- **Who uses it:** Super Admin.
- **Entry points:** `/settings/module-master`.
- **Happy path:** open the page and pick a tab. The page has no write calls of its own.
- **Data created or changed:** none.
- **Other modules affected:** `modules`, `module-categories`, `features`.
- **Notifications sent:** none.

## club-modules

- **Purpose:** Short link. `/admin/club-modules` redirects to `/admin/modules?for=club`.
- **Who uses it:** Super Admin.
- **Entry points:** `/admin/club-modules`.
- **Happy path:** open the route and land on the module list filtered for clubs.
- **Data created or changed:** none. See `modules`.
- **Other modules affected:** `modules`.
- **Notifications sent:** none.

## district-modules

- **Purpose:** Short link. `/admin/district-modules` redirects to `/admin/modules?for=district`.
- **Who uses it:** Super Admin.
- **Entry points:** `/admin/district-modules`.
- **Happy path:** open the route and land on the module list filtered for districts.
- **Data created or changed:** none. See `modules`.
- **Other modules affected:** `modules`.
- **Notifications sent:** none.

## rotary-years

- **Purpose:** The list of Rotary years and which one is current.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Rotary Years, route `/settings/rotary-years`.
- **Happy path:** 1. View the years. 2. Add the next year (`POST /api/rotary-years/add-next`). 3. On 1 July `RotaryYearRolloverBackgroundService` moves the current flag by itself.
- **Data created or changed:** `rotary_year_master`.
- **Other modules affected:** every year-scoped module (projects, goals, reports, board, dues).
- **Notifications sent:** none.

## designations

- **Purpose:** Master list of officer designations used by boards and committees.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Designations, route `/settings/designations`.
- **Happy path:** add, edit, delete or reorder (`POST`, `PUT`, `DELETE /api/designations`, `PUT /api/designations/reorder-all`).
- **Data created or changed:** `designation_master`.
- **Other modules affected:** `board-of-directors`, `district-committee`.
- **Notifications sent:** none.

## area-of-focus

- **Purpose:** Master list of Rotary areas of focus used to classify projects.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Area of Focus, route `/settings/area-of-focus`.
- **Happy path:** add, edit, delete or reorder (`/api/area-of-focus`).
- **Data created or changed:** `area_of_focus_master`.
- **Other modules affected:** all project modules, `project-categorization`.
- **Notifications sent:** none.

## funding

- **Purpose:** Master list of project funding sources.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Funding, route `/settings/funding`.
- **Happy path:** add, edit or delete (`/api/funding`).
- **Data created or changed:** `funding_master`.
- **Other modules affected:** project forms.
- **Notifications sent:** none.

## ri-codes

- **Purpose:** Master list of Rotary International codes (for example membership type and termination codes) used by member forms and sync.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > RI Codes, route `/settings/ri-codes`.
- **Happy path:** add, edit or delete a code (`/api/ri-codes`).
- **Data created or changed:** `ri_codes`.
- **Other modules affected:** `members`, `edit`, `rotary-org`.
- **Notifications sent:** none.

## currency

- **Purpose:** Set each district's default currency.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Currency, route `/settings/currency`.
- **Happy path:** 1. Find the district. 2. Pick a currency (`PUT /api/districts/{id}/default-currency`). 3. Or fill all from each district's country (`POST /api/districts/default-currency/from-country`).
- **Data created or changed:** `district_master`.
- **Other modules affected:** dues, donations, wallet, reports that show money.
- **Notifications sent:** none.

## themes

- **Purpose:** Master list of club website themes with a preview image.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Themes, route `/settings/themes`.
- **Happy path:** add, edit or delete a theme and upload its image (`/api/themes`, `/api/themes/upload`).
- **Data created or changed:** `theme_master`.
- **Other modules affected:** `club-websites`, `my-club-website`, `website-purchase`.
- **Notifications sent:** none.

## translations

- **Purpose:** Review and correct UI text in the 8 languages, and the translation memory.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Translations, route `/settings/translations`.
- **Happy path:** 1. Search a string. 2. Edit the text for a language (`PUT /api/i18n/{locale}/{namespace}/{key}`). 3. Delete a wrong entry or a memory row (`DELETE /api/i18n/...`).
- **Data created or changed:** `i18n_strings`, `translation_memory`, `translation_usage`.
- **Other modules affected:** every page and email. `StringTranslationBackgroundService` fills missing strings.
- **Notifications sent:** none.

## app-maintenance

- **Purpose:** Put a route or area of the product into maintenance mode.
- **Who uses it:** Super Admin.
- **Entry points:** menu App Maintenance, route `/settings/app-maintenance`.
- **Happy path:** flip the toggle for an area (`PUT /api/app/route-maintenance`). Users see a maintenance screen.
- **Data created or changed:** `route_maintenance`.
- **Other modules affected:** the app and the admin pages for that area.
- **Notifications sent:** none.

## mobile-version

- **Purpose:** Register app versions and whether an update is forced.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Mobile Version, route `/settings/mobile-version`.
- **Happy path:** "Add Version", set the flags, save (`POST /api/admin/mobile-versions`). The app checks its version at start.
- **Data created or changed:** `mobile_app_versions`.
- **Other modules affected:** the mobile app.
- **Notifications sent:** none.

## global-search

- **Purpose:** Find any district or club and open its dashboard as Super Admin.
- **Who uses it:** Super Admin.
- **Entry points:** menu Global Search, route `/settings/global-search`.
- **Happy path:** 1. Type a name or number (`GET /api/admin/global-search?q=`). 2. Press Open. 3. The district or club dashboard opens with a "Back to Search" link.
- **Data created or changed:** none.
- **Other modules affected:** `dashboard`, `overview`.
- **Notifications sent:** none.

## global-member-search

- **Purpose:** Find a member anywhere on the platform and fix contact details or soft-delete.
- **Who uses it:** Super Admin.
- **Entry points:** menu Global Member Search, route `/settings/global-member-search`.
- **Happy path:** 1. Search. 2. "Edit mobile & email" (`PUT /api/admin/global-member-search/{id}/contact`). 3. "Delete member" (`POST /api/admin/global-member-search/{id}/soft-delete`).
- **Data created or changed:** `member_master_profile`, `club_members`, `superadmin_audit`.
- **Other modules affected:** `members`, `login` (email is the sign-in name).
- **Notifications sent:** none confirmed.

## rotary-org

- **Purpose:** Manual sync between ROW and Rotary.org: clubs, members, duplicates and member match.
- **Who uses it:** Super Admin.
- **Entry points:** menu Rotary.org, routes `/settings/rotary-org`, `/settings/rotary-org/clubs`, `/members`, `/duplicates`, `/member-match`.
- **Happy path:**
  1. Clubs: compare a district's clubs side by side and add, edit or remove one at a time (`/api/admin/rotary-org-manual-sync/clubs`).
  2. Members: compare a club's members and reconcile (`/members/reconcile-district`).
  3. Duplicates: move data to member A or B, or "Save & Keep Both".
  4. Refresh the cached Rotary.org data (`/clubs/refresh-cache`).
- **Data created or changed:** `club_master`, `member_master_profile`, `club_members`, `rotary_org_clubs_cache`, `rotary_org_club_members_cache`, `rotary_org_terminated_cache`, `rotary_org_sync_log`, `sync_exception_log`.
- **Other modules affected:** `members`, `ri-data`, `subscription` (officers), reports.
- **Notifications sent:** a full background sync emails a result workbook to the person who started it.

```mermaid
sequenceDiagram
  participant SA as Super Admin
  participant W as Settings Rotary.org page
  participant A as ROW API
  participant R as Rotary.org API
  participant D as MySQL
  SA->>W: Pick district and club
  W->>A: Refresh cache
  A->>R: Read clubs and members
  A->>D: Store in rotary_org cache tables
  W->>A: Load side by side comparison
  SA->>W: Add, edit or soft-delete one row
  W->>A: Write action
  A->>D: Update club_master or member tables, write sync log
```

## project-sync

- **Purpose:** Read-only log of project pushes to the Rotary.org showcase, per club and project.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Project Sync, route `/settings/project-sync`.
- **Happy path:** pick a club, open a project, read its sync history (`GET /api/settings/project-sync/...`).
- **Data created or changed:** none. Reads `rotary_org_project_sync_log`.
- **Other modules affected:** `service-projects-and-public-image`.
- **Notifications sent:** none.

## project-categorization

- **Purpose:** Report of how projects are classified by module and area of focus.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Project Categorization, route `/settings/project-categorization`.
- **Happy path:** open the page and export the full report.
- **Data created or changed:** none.
- **Other modules affected:** `area-of-focus`, project modules.
- **Notifications sent:** none.

## international-president

- **Purpose:** Name, photo and theme of the Rotary International President for a year, shown on dashboards and sites.
- **Who uses it:** Super Admin.
- **Entry points:** menu International President, route `/settings/international-president`.
- **Happy path:** pick the year, fill the details, upload a photo, save (`PUT /api/admin/international-president`).
- **Data created or changed:** `international_president`.
- **Other modules affected:** dashboards, public pages.
- **Notifications sent:** none.

## district-governor

- **Purpose:** Record each district's governor per Rotary year, with photo and message.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > District Governor, route `/settings/district-governor`.
- **Happy path:** "Add District Governor", search a member or add as non-member, write the message, save (`POST /api/district-governors`).
- **Data created or changed:** `district_governors`.
- **Other modules affected:** `district-governors` public page, district dashboards, officer progression.
- **Notifications sent:** none.

## club-leadership

- **Purpose:** See each club's president and secretary, fix them, make them Club Admin and schedule a leadership email.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Club Leadership, route `/settings/club-leadership`.
- **Happy path:** 1. Filter by district and year. 2. "Add President" or "Add Secretary". 3. Make the person Club Admin (`POST /api/admin/club-leadership/make-admin`). 4. "Schedule Email" (`POST /api/admin/club-leadership/schedule-email`). 5. Export to Excel.
- **Data created or changed:** `board_of_directors`, `member_roles`, `club_leadership_email_schedule`, `club_leadership_email_log`.
- **Other modules affected:** `board-of-directors`, `members`.
- **Notifications sent:** Club Admin assignment email, sent now or by `ClubLeadershipEmailBackgroundService` at the scheduled time.

## booth-signups

- **Purpose:** Review district sign-ups made by governors-elect at the public booth page and set the district up.
- **Who uses it:** Super Admin.
- **Entry points:** menu Booth sign-ups, route `/settings/booth-signups`.
- **Happy path:** 1. Open the list. 2. "Mark paid and set up" (`POST /api/booth/signups/{id}/provision`) creates the tenant, gives every club Club Basic and starts planning. 3. Or "Reject".
- **Data created or changed:** `tenant_subscriptions`, `club_modules`, `planning_roles`.
- **Other modules affected:** `booth` (public), `tenants`, `planning`. Needs `planning_mode` on.
- **Notifications sent:** email to the governor-elect with the launchpad link.

## help-centre

- **Purpose:** Write and publish help articles shown on the website, in the app and behind the admin Help link.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Help Centre, routes `/settings/help-centre`, `/settings/help-centre/[id]`.
- **Happy path:** create a category, write an article, add images, publish (`/api/help/admin/articles`, `/api/help/admin/categories`). Articles are sanitized on save and translated on read.
- **Data created or changed:** `help_articles`, `help_categories`.
- **Other modules affected:** public help pages, the app help screen.
- **Notifications sent:** none.

## astryx-preview

- **Purpose:** An internal preview page of the UI component kit. It has sample data only.
- **Who uses it:** Developers and testers who are signed in.
- **Entry points:** `/astryx-preview` (no menu entry).
- **Happy path:** open the page and view the sample components. No API calls.
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## planning

- **Purpose:** Planning mode. The governor-elect prepares next year before 1 July: appoints officers, invites them and runs the cut-over.
- **Who uses it:** Super Admin starts it. The governor-elect runs it. Elect district roles and District Admins can see it. Invited officers accept through a link.
- **Entry points:** `/planning` and `/planning/accept/[token]`. Feature `planning_mode` must be on.
- **Happy path:**
  1. Super Admin starts planning for a district from Settings > Tenants.
  2. The governor-elect adds officers and events for the next year (`POST /api/planning/districts/{districtId}/appointments`).
  3. "Send invitation" emails each officer. The officer opens `/planning/accept/[token]` and accepts (`POST /api/planning/invites/accept`).
  4. "Run the cut-over" takes the plan live, or `PlanningCutoverBackgroundService` does it when the cut-over time passes.
- **Data created or changed:** `planning_roles`, `board_of_directors`, `district_committee_group`, `upcoming_events`, `ri_outbound_queue` (queued, nothing sends it yet).
- **Other modules affected:** `board-of-directors`, `district-committee`, `rollover`, `tenants`.
- **Notifications sent:** invitation emails. "Email to president and secretary" sends the onboarding kit.

## rollover

- **Purpose:** Year-end rollover for a club or a district. Carries structure into the next Rotary year.
- **Who uses it:** Club Admin and District Admin with admin rights on both years.
- **Entry points:** Settings > Year-end Rollover, routes `/club-admin-dashboard/rollover` and `/district-admin-dashboard/rollover`.
- **Happy path:**
  1. Open the page. The preview lists every change (`GET /api/rollover/{scope}/{scopeId}`).
  2. Pick which committees, members and officers to carry over.
  3. Press Confirm (`POST /api/rollover/{scope}/{scopeId}/apply`).
  4. The outgoing club president is added as Immediate Past President.
  5. "Undo last rollover" (`POST /api/rollover/runs/{runId}/undo`) removes exactly the rows the run added. Undo stops if someone edited those rows since.
- **Data created or changed:** `year_rollover_run`, `year_rollover_item`, `sub_groups`, `sub_group_members`, `board_of_directors`, `district_committee_*`, `past_presidents`.
- **Other modules affected:** `board-of-directors`, `committees`, `sub-groups`, `district-committee`, `past-presidents`, `rotary-years`.
- **Notifications sent:** none.

```mermaid
flowchart TD
  A["Admin opens Year-end Rollover"] --> B["Preview: nothing changes yet"]
  B --> C{"Admin rights on both years?"}
  C -- "No" --> X["Refused"]
  C -- "Yes" --> D["Pick committees, members, officers"]
  D --> E["Confirm: apply"]
  E --> F["Rows inserted for next year, each recorded in year_rollover_item"]
  F --> G["Outgoing president added as Immediate Past President"]
  G --> H{"Mistake?"}
  H -- "Yes" --> I["Undo: soft-deletes the recorded rows"]
  H -- "No" --> J["1 July: current year flag moves"]
```
