# E-governance, dashboards and reporting flows

Covers the dashboards each role lands on, e-governance, the club monthly report, club and district reports, AG reports, the report builder, OCV documents and the scheduled platform reports.

Main files: `row/api/Controllers/ClubAdminDashboardController.cs`, `DistrictAdminDashboardController.cs`, `AgDashboardController.cs`, `AgReportsController.cs`, `ClubMonthlyReportController.cs`, `ClubReportController.cs`, `DistrictReportController.cs`, `ReportsController.cs`, `CustomReportsController.cs`, `OcvGovController.cs`, `PublicOcvLiveDocumentsController.cs`, `DailyStatsReportController.cs`, `DistrictPerformanceReportController.cs`, `row/api/Services/ClubMonthlyReportService.cs`, `CmrSubmissionMailer.cs`, `CustomReportService.cs`.

```mermaid
flowchart TD
  M["Meetings, projects, TRF, members"] --> R["Club monthly report"]
  R --> S["Club Admin submits: upload to district"]
  S --> E["District e-governance: status per club"]
  S --> X["Email with PDF to district recipients"]
  O["OCV documents uploaded by club"] --> E
  C["Citation points"] --> E
  E --> D["District report: Word and Excel"]
  E --> A["AG reports for assigned clubs"]
  B["Report builder: saved custom reports"] --> Z["Run, export or scheduled email"]
```

## club-admin-dashboard

- **Purpose:** The Club Admin area root. `/club-admin-dashboard` redirects to `/club-admin-dashboard/dashboard/overview`.
- **Who uses it:** Club Admin.
- **Entry points:** landing after sign-in.
- **Happy path:** sign in and land on the overview.
- **Data created or changed:** none.
- **Other modules affected:** `dashboard`.
- **Notifications sent:** none.

## district-admin-dashboard

- **Purpose:** The District Admin area root. `/district-admin-dashboard` redirects to `/district-admin-dashboard/overview`.
- **Who uses it:** District Admin.
- **Entry points:** landing after sign-in.
- **Happy path:** sign in and land on the overview.
- **Data created or changed:** none.
- **Other modules affected:** `overview`.
- **Notifications sent:** none.

## ag-dashboard

- **Purpose:** The AG area root. `/ag-dashboard` redirects to `/ag-dashboard/clubs`.
- **Who uses it:** AG.
- **Entry points:** landing after sign-in.
- **Happy path:** sign in and land on My Clubs.
- **Data created or changed:** none.
- **Other modules affected:** `clubs`.
- **Notifications sent:** none.

## district

- **Purpose:** Old AG route. `/ag-dashboard/district` redirects to `/ag-dashboard/clubs`.
- **Who uses it:** AG.
- **Entry points:** `/ag-dashboard/district`.
- **Happy path:** open the route and land on My Clubs.
- **Data created or changed:** none.
- **Other modules affected:** `clubs`.
- **Notifications sent:** none.

## dashboard

- **Purpose:** The club dashboard: overview cards for membership, foundation, e-governance, communication and payments, plus the Rotary Network tab. The same key covers the older `/clubs/[id]/dashboard` and `/districts/[id]/dashboard` pages.
- **Who uses it:** Club Admin. District Admin and Super Admin when they open a club or district.
- **Entry points:** Dashboard > Overview; routes `/club-admin-dashboard/dashboard/overview`, `/club-admin-dashboard/dashboard/rotary-network`, `/clubs/[id]/dashboard`, `/districts/[id]/dashboard`.
- **Happy path:** 1. Pick the Rotary year. 2. Read the cards. 3. Open a card to go to its module. 4. "Add Rotary.org login" saves the club's Rotary.org sign-in (`PUT /api/clubs/{clubId}/rotary-org-credentials`). 5. "Sync projects" starts a showcase sync.
- **Data created or changed:** `club_rotary_org_credentials` only. The rest is read only.
- **Other modules affected:** every club module (it reads them all).
- **Notifications sent:** none.

## overview

- **Purpose:** The district overview: membership, foundation, e-governance and communication figures with a club grid. For a club, `/club-admin-dashboard/overview` redirects to the club dashboard overview.
- **Who uses it:** District Admin.
- **Entry points:** Overview; route `/district-admin-dashboard/overview`.
- **Happy path:** 1. Pick the year. 2. Read the district cards and the club grid. 3. Open a club.
- **Data created or changed:** none.
- **Other modules affected:** `clubs`, `egovernance`, `foundation`, `membership`.
- **Notifications sent:** none.

## e-governance

- **Purpose:** The club's E-Governance page: monthly report status, OCV documents, citation points and the Reports tab in one place.
- **Who uses it:** Club Admin. Module key `reports`.
- **Entry points:** Club Reporting > E-Governance, route `/club-admin-dashboard/e-governance`.
- **Happy path:**
  1. Pick the year.
  2. Monthly report tab: open a month and fill it (see `club-monthly-report`).
  3. OCV tab: upload or replace documents (`POST /api/clubs/{clubId}/ocv-gov/documents`).
  4. Citation tab: refresh auto points and save manual points.
  5. Reports tab: download Excel reports. The Report Builder button opens `custom-reports`.
- **Data created or changed:** `club_monthly_reports`, `ocv_documents`, `district_citation_club_entry`.
- **Other modules affected:** `club-monthly-report`, `ocv-gov`, `citation`, `club-report`, `custom-reports`.
- **Notifications sent:** see `club-monthly-report`.

## egovernance

- **Purpose:** E-Governance for the district and the AG: every club's report status, documents and awards, plus the district's question setup.
- **Who uses it:** District Admin, AG (their clubs), Club Admin (older club route).
- **Entry points:** Club Reporting > E-Governance (district); routes `/district-admin-dashboard/egovernance`, `/ag-dashboard/egovernance`, `/club-admin-dashboard/egovernance`, `/districts/[id]/egovernance/v2/[clubId]`.
- **Happy path:** 1. Pick year and month. 2. See which clubs submitted. 3. Open one club's detail. 4. "Add question" to maintain award questions and criteria (`POST /api/disha-awards/...`). 5. "Download All as Excel" or Word. 6. `POST /api/districts/{districtId}/awards-clear` resets award entries.
- **Data created or changed:** `disha_*` and `district_citation_*` setup tables on edit. Otherwise read only.
- **Other modules affected:** `club-monthly-report`, `citation`, `district-report`, `district-set-goals`.
- **Notifications sent:** none.

## club-monthly-report

- **Purpose:** The club's monthly report (CMR) to the district: membership, meetings, projects, TRF and remarks for one month.
- **Who uses it:** Club Admin writes and submits. District Admin reads.
- **Entry points:** E-Governance; routes `/clubs/[id]/club-monthly-report`, `/clubs/[id]/club-monthly-report/[yearId]/[month]`, `.../preview`, and the `v2` equivalents; district routes under `/districts/[id]/club-monthly-report/...`.
- **Happy path:**
  1. Open the month. The report is created (`POST /api/clubs/{clubId}/monthly-reports/init/{yearId}/{month}`).
  2. Step through the sections. Meetings, projects and TRF entries of the month are listed. "Add Meeting", "Add Project" and "Add / Edit TRF Contributions" open those modules.
  3. Save member information (`PUT .../monthly-reports/member-info/{reportId}`).
  4. Preview the report. A Word or PDF copy can be generated.
  5. Submit: "upload to district" (`POST .../monthly-reports/upload-to-district/{reportId}`).
  6. Optionally send the report by email (`POST .../monthly-reports/send-report-email`).
- **Data created or changed:** `club_monthly_reports`.
- **Other modules affected:** `attendance`, project modules, `trf`, `egovernance`, `escalation`, `citation`.
- **Notifications sent:** on submit, `CmrSubmissionMailer` emails the PDF to the recipients set by the district (with copies). Reminder emails for missing reports are logged in `district_report_reminder_log`.

```mermaid
sequenceDiagram
  participant CA as Club Admin
  participant W as Monthly report pages
  participant A as ROW API
  participant D as MySQL
  participant B as Brevo
  CA->>W: Open year and month
  W->>A: POST init
  A->>D: Create club_monthly_reports row
  W->>A: GET meetings, projects, member stats
  CA->>W: Review, add remarks, save
  W->>A: PUT member-info
  CA->>W: Submit
  W->>A: POST upload-to-district
  A->>D: Mark submitted
  A->>B: Email PDF to district recipients
```

## club-report

- **Purpose:** Club-level reports in Excel: members, goals, analytics and documents.
- **Who uses it:** Club Admin.
- **Entry points:** E-Governance Reports tab; routes `/clubs/[id]/club-report`, `/clubs/[id]/club-report/v2`.
- **Happy path:** pick a report and the year, press Excel to download.
- **Data created or changed:** none.
- **Other modules affected:** reads members, goals, OCV, analytics.
- **Notifications sent:** none.

## district-report

- **Purpose:** District-level reports: pick sections and clubs, download in Excel or Word.
- **Who uses it:** District Admin.
- **Entry points:** E-Governance Reports; route `/districts/[id]/district-report`.
- **Happy path:** 1. Pick year and date range. 2. Tick report sections ("Select all", "Expand all"). 3. Press Excel or Word (`POST /api/disha-awards/district/{districtId}/report-full`, `/clubs-report`).
- **Data created or changed:** none.
- **Other modules affected:** reads goals, awards, monthly reports, OCV.
- **Notifications sent:** none.

## reports

- **Purpose:** Two report pages under one key. The AG's Reports page for their clubs, and the Super Admin's platform Reports page.
- **Who uses it:** AG (`/ag-dashboard/reports`), Super Admin (`/settings/reports`).
- **Entry points:** menu Reports for both roles.
- **Happy path:** 1. Pick year, district or clubs and sections. 2. Download Excel or Word. 3. Super Admin can also "Download Club Analytics" and run a report across all districts.
- **Data created or changed:** none.
- **Other modules affected:** same sources as `district-report`.
- **Notifications sent:** none.

## ag-reports

- **Purpose:** Standalone AG report page with ready-made club reports.
- **Who uses it:** AG.
- **Entry points:** `/ag-reports` (by URL or link).
- **Happy path:** pick a report, the year and clubs (`GET /api/ag/reports/my-clubs`, `/my-years`), then download it as Excel (`GET /api/ag/reports/{endpoint}`).
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## custom-reports

- **Purpose:** The Report Builder. Build a report from fields and filters, save it, run it, export it and email it to officers.
- **Who uses it:** Club Admin, District Admin. Super Admin can run across all districts.
- **Entry points:** Club Reporting > Report Builder (hidden by default; also a button on the E-Governance Reports tab); routes `/club-admin-dashboard/custom-reports`, `/district-admin-dashboard/custom-reports`.
- **Happy path:** 1. "New report". 2. Pick the data set and columns. 3. "Add filter". 4. Run (`POST /api/clubs/{scopeId}/custom-reports/run`). 5. Save. 6. Export (`.../custom-reports/export`). 7. Switch on a schedule, or press "Email officers now" (`.../custom-reports/{id}/send`).
- **Data created or changed:** `custom_reports`.
- **Other modules affected:** reads members and related data. Reports carry contact details, so reads are limited to managers.
- **Notifications sent:** report email to officers, on demand or by `CustomReportScheduleBackgroundService` (when `CustomReports:ScheduleJob` is on).

## ocv-gov

- **Purpose:** Official Club Visit (OCV) and governance documents of a club, by category.
- **Who uses it:** Club Admin uploads. District Admin and AG read.
- **Entry points:** E-Governance OCV tab; routes `/clubs/[id]/ocv-gov`, `/clubs/[id]/ocv-gov/[categoryCode]`, `/live-documents`, `/report`, and `v2` equivalents.
- **Happy path:** 1. Open a category. 2. Upload a document with its date (`POST /api/clubs/{clubId}/ocv-gov/documents`). 3. Edit or delete it. 4. Open "live documents" to share a public list. 5. Download the Excel report.
- **Data created or changed:** `ocv_documents`. Categories and types come from `ocv_document_category`, `ocv_document_type`.
- **Other modules affected:** `egovernance`, `ocv-live-documents`.
- **Notifications sent:** none.

## ocv-live-documents

- **Purpose:** A public read-only list of a club's live documents for one module.
- **Who uses it:** Anyone with the link.
- **Entry points:** `/ocv-live-documents/[clubId]/[moduleKey]`.
- **Happy path:** open the link and press Open on a document.
- **Data created or changed:** none.
- **Other modules affected:** `ocv-gov`.
- **Notifications sent:** none.

## daily-stats-report

- **Purpose:** A daily platform statistics email for the operators, with a page to view and run it.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Daily Stats Report, route `/settings/daily-stats-report`.
- **Happy path:** open the page, pick a date, press go to view, or run it now (`POST /api/daily-stats-report/run`).
- **Data created or changed:** none confirmed.
- **Other modules affected:** none.
- **Notifications sent:** report email to the configured recipients, daily (`DailyStatsReportBackgroundService`).

## district-performance-report

- **Purpose:** A scheduled district performance email, with a log and a test send.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > District Performance Report, route `/settings/district-performance-report`.
- **Happy path:** open the log, pick a district, send a test (`POST /api/district-performance-report/send-test`).
- **Data created or changed:** `district_performance_report_log`.
- **Other modules affected:** none.
- **Notifications sent:** report email per district at its local send hour (`DistrictPerformanceReportBackgroundService`, checked every hour).
