# Projects and service flows

Covers service projects by avenue of service, the combined projects page, Rotary.org showcase sync, volunteers, service hours and youth programs.

Main files: `row/api/Controllers/ProjectsController.cs`, `ProjectClassificationController.cs`, `RotaryOrgProjectSyncController.cs`, `ClubRotaryOrgCredentialsController.cs`, `VolunteersController.cs`, `VolunteerExtrasController.cs`, `ServiceHoursController.cs`, `YouthController.cs`, `AgDashboardController.cs`, `row/api/Services/Push/ProjectPushBackgroundService.cs`.

How projects are stored: one project record has a module (avenue of service), a Rotary year, an area of focus, funding, beneficiaries, cost and photos. The six avenue pages below are the same form filtered by module. All of them call `/api/clubs/{clubId}/projects`.

```mermaid
flowchart TD
  A["Club Admin: Service Projects and Public Image"] --> B["Add project in one avenue"]
  B --> C["Fill details, area of focus, cost, beneficiaries"]
  C --> D["Upload photos and documents"]
  D --> E["Save: rotary_projects + rotary_project_photos"]
  E --> F["Push to members when published"]
  E --> G["Club monthly report lists the project"]
  E --> H["Citation auto points recalculated"]
  E --> I["Public project page and club website"]
  E --> J["Optional: sync to Rotary.org showcase"]
  J --> K["rotary_org_project_sync_log"]
```

## service-projects-and-public-image

- **Purpose:** The club's main projects page. Lists every project of the year across avenues and handles the Rotary.org showcase sync.
- **Who uses it:** Club Admin.
- **Entry points:** Projects > Service Projects & Public Image, route `/club-admin-dashboard/service-projects-and-public-image`.
- **Happy path:**
  1. Pick the Rotary year and an avenue tab.
  2. View, edit or delete a project (`DELETE /api/clubs/{clubId}/projects/{yearId}/{id}`).
  3. Save the club's Rotary.org sign-in once (`PUT /api/clubs/{clubId}/rotary-org-credentials`). It is stored encrypted.
  4. Press "Add To Rotary Org" or "Sync" on a project. A browser extension does the posting ("Install Extension").
  5. "Reset sync status" if a sync is stuck (`POST /api/rotary-org-sync/reset`).
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`, `rotary_project_audit_log`, `club_rotary_org_credentials`, `rotary_org_project_sync_log`.
- **Other modules affected:** `club-monthly-report`, `citation`, `project-sync` (Super Admin log), `projects` public gallery.
- **Notifications sent:** push to club members when a project is published (`ProjectPushBackgroundService`).

## projects

- **Purpose:** One key for several project views: the public project gallery, the club and district project lists, and the AG view.
- **Who uses it:** Anonymous visitors (`/projects`, `/projects/[id]`), Club Admin (`/clubs/[id]/projects/...`), District Admin (`/districts/[id]/projects/...`), AG (`/ag-dashboard/projects`).
- **Entry points:** home page link "Explore Our Projects"; club and district dashboards; AG My Clubs.
- **Happy path:** 1. Filter by module, area of focus, district or club. 2. Open a project to see details and photos. 3. Admins add, edit, move to another year (`POST /api/clubs/{clubId}/projects/{fromYearId}/{id}/move`) or delete. 4. District Admins manage district projects (`/api/districts/{districtId}/projects`).
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`.
- **Other modules affected:** all avenue modules below, `district-report`, public statistics.
- **Notifications sent:** push on publish.

## club-service

- **Purpose:** Projects and meetings in the Club Service avenue.
- **Who uses it:** Club Admin.
- **Entry points:** avenue tab on the projects page; routes `/clubs/[id]/club-service`, `/clubs/[id]/club-service/add`, `/clubs/[id]/club-service/v2/...`.
- **Happy path:** 1. "Add meeting" or project. 2. Fill details and pick a primary photo. 3. Save (`POST /api/clubs/{clubId}/projects`). 4. Edit (`PUT .../projects/{yearId}/{id}`), move or delete.
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`.
- **Other modules affected:** `club-monthly-report`, `citation`.
- **Notifications sent:** push on publish.

## community-service

- **Purpose:** Projects in the Community Service avenue.
- **Who uses it:** Club Admin.
- **Entry points:** avenue tab; routes `/clubs/[id]/community-service/v2`, `/v2/add`, `/v2/[projectId]/edit`.
- **Happy path:** 1. Add project. 2. The form can suggest a classification (`POST /api/project-classification/suggest`). 3. Set the primary photo. 4. Save, edit, move or delete through `/api/clubs/{clubId}/projects`.
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`.
- **Other modules affected:** `club-monthly-report`, `citation`, public gallery.
- **Notifications sent:** push on publish.

## international-service

- **Purpose:** Projects in the International Service avenue.
- **Who uses it:** Club Admin.
- **Entry points:** avenue tab; routes `/clubs/[id]/international-service`, `/add`, `/[projectId]`, `/v2/...`.
- **Happy path:** add a project with area of focus and funding, upload files, save through `/api/clubs/{clubId}/projects`. Edit, move or delete later.
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`.
- **Other modules affected:** `club-monthly-report`, `citation`.
- **Notifications sent:** push on publish.

## vocational-service

- **Purpose:** Projects in the Vocational Service avenue.
- **Who uses it:** Club Admin.
- **Entry points:** avenue tab; routes `/clubs/[id]/vocational-service`, `/add`, `/[projectId]`, `/v2/...`.
- **Happy path:** same form and calls as `international-service`.
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`.
- **Other modules affected:** `club-monthly-report`, `citation`.
- **Notifications sent:** push on publish.

## new-generation-service

- **Purpose:** Projects in the New Generations (youth) Service avenue.
- **Who uses it:** Club Admin.
- **Entry points:** avenue tab; routes `/clubs/[id]/new-generation-service`, `/add`, `/[projectId]`, `/v2/...`.
- **Happy path:** same form and calls as `international-service`.
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`.
- **Other modules affected:** `club-monthly-report`, `citation`, AG `youth` view.
- **Notifications sent:** push on publish.

## public-image-initiative

- **Purpose:** Public Image initiatives of the club (press, campaigns, media).
- **Who uses it:** Club Admin.
- **Entry points:** avenue tab; routes `/clubs/[id]/public-image-initiative`, `/add`, `/[projectId]`, `/v2/...`.
- **Happy path:** same form and calls as the avenue pages, with public image fields.
- **Data created or changed:** `rotary_projects`, `rotary_project_photos`.
- **Other modules affected:** `club-monthly-report`, `citation`.
- **Notifications sent:** push on publish.

## avenue

- **Purpose:** Short link. `/club-admin-dashboard/avenue` redirects to `/club-admin-dashboard/service-projects-and-public-image`.
- **Who uses it:** Club Admin.
- **Entry points:** `/club-admin-dashboard/avenue`.
- **Happy path:** open the route and land on the projects page.
- **Data created or changed:** none.
- **Other modules affected:** `service-projects-and-public-image`.
- **Notifications sent:** none.

## volunteers

- **Purpose:** Volunteer sign-up sheets with slots, a public share link, reminders and thank-you emails.
- **Who uses it:** Club Admin. Members sign up in the app. Anyone with the link signs up on the public page. Feature `volunteers`.
- **Entry points:** Projects > Volunteers (hidden by default); routes `/club-admin-dashboard/volunteers`, `/club-admin-dashboard/volunteers/[sheetId]`.
- **Happy path:**
  1. Create a sheet (`POST /api/clubs/{clubId}/volunteer-sheets`).
  2. "Add a slot" for each task and time.
  3. "Copy link" and share it. People sign up on `/public/volunteer/[token]`.
  4. "Add a reminder" and "Add a thank-you" follow-up emails.
  5. After the day, "Save hours" for each volunteer.
  6. Archive the sheet or "Copy as a new sheet".
- **Data created or changed:** `volunteer_sheets`, `volunteer_slots`, `volunteer_signups`, `volunteer_sheet_coordinators`, `volunteer_followups`, `volunteer_followup_sends`.
- **Other modules affected:** `volunteer` (public page), `service-hours`, `participation-points`.
- **Notifications sent:** reminder and thank-you emails (`VolunteerReminderBackgroundService`, `VolunteerFollowupBackgroundService`). "Email coordinators" sends on demand.

## service-hours

- **Purpose:** Members log service hours and contributions. Admins review them and report totals.
- **Who uses it:** Members in the app. Club Admin reviews. District Admin reads the district report. Feature `service_hours`.
- **Entry points:** Service Hours (hidden by default); routes `/club-admin-dashboard/service-hours`, `/district-admin-dashboard/service-hours`.
- **Happy path:** 1. A member logs hours in the app. 2. The Club Admin opens "To review" and approves or rejects (`POST /api/clubs/{clubId}/service-hours/{id}/review`). 3. The admin can record a contribution (`POST .../service-hours/contributions`). 4. Download the report in Excel.
- **Data created or changed:** `service_hours`, `service_contributions`.
- **Other modules affected:** `participation-points`, `volunteers`.
- **Notifications sent:** none confirmed.

## youth-programs

- **Purpose:** Youth programs: youth officers, participants (for example RYLA), and youth protection clearances.
- **Who uses it:** The district youth chair and club youth officers. Admins appoint them.
- **Entry points:** Youth Programs (hidden by default); routes `/club-admin-dashboard/youth-programs`, `/district-admin-dashboard/youth-programs`.
- **Happy path:** 1. An admin appoints a youth officer (`POST /api/youth/{kind}/{id}/officers`). 2. The officer adds a participant (`POST /api/youth/clubs/{clubId}/participants`). 3. The officer updates a participant's status. 4. The officer records a clearance for an adult volunteer (`PUT /api/youth/{kind}/{id}/clearances/{memberId}`).
- **Data created or changed:** `youth_officers`, `youth_participants`, `ypp_clearances`.
- **Other modules affected:** `new-generation-service`.
- **Notifications sent:** reminders for expiring clearances (`YouthReminderBackgroundService`, when `YouthReminders:Enabled` is on).

## youth

- **Purpose:** The AG's read-only view of New Generation Service activity across their clubs.
- **Who uses it:** AG.
- **Entry points:** `/ag-dashboard/youth` (opened by URL; the AG menu has My Clubs, Reports and Targets only).
- **Happy path:** open the page and read totals and charts per club (`GET /api/ag-dashboard/youth`).
- **Data created or changed:** none.
- **Other modules affected:** `new-generation-service`.
- **Notifications sent:** none.
