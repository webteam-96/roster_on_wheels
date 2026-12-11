# Meetings and attendance flows

Covers club attendance, QR attendance, speakers and duties, the district speaker bureau, meeting compliance and the club and district event calendars.

Main files: `row/api/Controllers/AttendanceController.cs`, `AttendanceMakeupsController.cs`, `MobileAttendanceQrController.cs`, `AttendanceQrSettingsController.cs`, `MeetingsController.cs`, `SpeakersController.cs`, `SpeakerBureauController.cs`, `UpcomingEventsController.cs`, `DistrictModulesController.cs` (district events), `row/api/Services/AttendanceService.cs`, `UpcomingEventService.cs`, `row/api/Services/Push/EventPushBackgroundService.cs`, `ReminderPushBackgroundService.cs`.

The Events module with registration and badges is a separate product instance. See [events.md](events.md). This file is about ROW's own meeting and event calendar.

## attendance

- **Purpose:** Record who attended each club meeting, plus makeups, leave and exemptions, and show attendance percentages.
- **Who uses it:** Club Admin. Members see their own record and add their own makeups in the app.
- **Entry points:** Meetings & Events > Attendance (hidden by default); routes `/club-admin-dashboard/attendance`, `/clubs/[id]/attendance`, `/clubs/[id]/attendance/add`, `/clubs/[id]/attendance/[attendanceId]`.
- **Happy path:**
  1. Add a meeting: date, type, agenda and minutes (`POST /api/clubs/{clubId}/attendance`).
  2. Tick members present. Add visiting Rotarians, guests, partners and delegates.
  3. Save. Edit later with `PUT /api/clubs/{clubId}/attendance/{id}`.
  4. Record leave (`POST /api/clubs/{clubId}/attendance/leaves`) and makeups (`POST .../attendance/makeups`).
  5. Create a calendar feed link for the club (`POST /api/clubs/{clubId}/calendar-feed`).
  6. Print or export the register.
- **Data created or changed:** `club_attendance`, `club_attendance_members`, `club_attendance_rotarians`, `club_attendance_visitors`, `club_attendance_anns`, `club_attendance_annets`, `club_attendance_delegates`, `club_attendance_makeups`, `club_member_leaves`, `club_member_attendance_exemptions`, `club_attendance_settings`, `meeting_calendar_feeds`.
- **Other modules affected:** `club-monthly-report` (meetings feed the report), `meeting-compliance`, `participation-points`, `invoices` (meal billing reads attendance), `grants` (qualification).
- **Notifications sent:** meeting reminders by email and push when the reminder job is on (`MeetingReminderBackgroundService`, `Meetings:ReminderJob`).

```mermaid
flowchart TD
  A["Club Admin adds meeting"] --> B["Mark members present"]
  B --> C["Add visitors and guests"]
  C --> D["Save: club_attendance tables"]
  Q["Member shows living QR in the app"] --> R["Admin scans it"]
  R --> D
  M["Member adds own makeup in the app"] --> D
  D --> E["Attendance percentage per member"]
  D --> F["Club monthly report picks up the meeting"]
  D --> G["District meeting compliance"]
```

## attendance-qr

- **Purpose:** Switch QR attendance on for all clubs or for chosen clubs.
- **Who uses it:** Super Admin sets it. Club Admins scan and members show their code, both in the app.
- **Entry points:** Settings > Attendance QR, route `/settings/attendance-qr`.
- **Happy path:**
  1. Super Admin turns "QR Attendance for all clubs" on (`PUT /api/settings/attendance-qr/all`) or "Switch on for this club" (`PUT /api/settings/attendance-qr/club/{clubId}`).
  2. The member's app fetches a day key once a day. The key is a keyed hash of member id and date, so the server stores nothing.
  3. The app draws a new QR every half second from that key.
  4. The Club Admin scans the code in the app. The server checks the signature and marks the member present.
- **Data created or changed:** `system_settings` (the switches), `club_attendance_members` (when a scan is accepted).
- **Other modules affected:** `attendance`.
- **Notifications sent:** none.

## speakers

- **Purpose:** Plan speakers and meeting duties for upcoming meetings.
- **Who uses it:** Club Admin. Members see the public speaker list and their own duties in the app. Feature `volunteers`.
- **Entry points:** Meetings & Events > Speakers & Duties (hidden by default), route `/club-admin-dashboard/speakers`.
- **Happy path:** 1. Add a speaker with date and topic (`POST /api/clubs/{clubId}/speakers`). 2. "Assign duty" to a member (`POST /api/clubs/{clubId}/meeting-duties`). 3. Share a good speaker to the district bureau (`POST /api/clubs/{clubId}/speakers/{speakerId}/share-to-bureau`).
- **Data created or changed:** `club_speakers`, `meeting_duties`.
- **Other modules affected:** `bulletins` (reads speakers for a date range), `speaker-bureau`, club website.
- **Notifications sent:** duty reminders to the assigned member (`VolunteerReminderBackgroundService`).

## speaker-bureau

- **Purpose:** A district-wide list of approved speakers that clubs can find, book and rate.
- **Who uses it:** District Admin approves. Club Admin proposes, books and rates. Members of the district read approved speakers.
- **Entry points:** Speaker Bureau (hidden by default); routes `/club-admin-dashboard/speaker-bureau`, `/district-admin-dashboard/speaker-bureau`.
- **Happy path:** 1. Club proposes a speaker. 2. District approves. 3. A club presses "Book speaker" and records the talk. 4. After the talk the club rates it ("Save rating"). 5. The district can hide a rating (`POST .../speaker-bureau/ratings/{ratingId}/hide`).
- **Data created or changed:** `speaker_bureau_entries`, `speaker_bureau_talks`, `speaker_bureau_ratings`.
- **Other modules affected:** `speakers`.
- **Notifications sent:** none confirmed.

## meeting-compliance

- **Purpose:** Let the district set a rule for how often clubs must meet and see which clubs meet it.
- **Who uses it:** District Admin. Feature `meetings`.
- **Entry points:** `/district-admin-dashboard/meeting-compliance` (no menu entry in the current menu).
- **Happy path:** 1. Set the rule (`PUT /api/districts/{districtId}/meeting-compliance/rule`). 2. Read the club list with meetings held against the rule.
- **Data created or changed:** `meeting_rules`.
- **Other modules affected:** `attendance`, `escalation`.
- **Notifications sent:** none confirmed.

## upcoming-events

- **Purpose:** The club or district event calendar: an event with date, place, image, audience and reminders.
- **Who uses it:** Club Admin, District Admin. Members see events in the app and on the public site.
- **Entry points:** Communication page tabs and club or district pages; routes `/clubs/[id]/upcoming-events`, `/clubs/[id]/upcoming-events/add`, `/districts/[id]/upcoming-events/...`.
- **Happy path:**
  1. "Add event". Fill title, date and time, venue and audience.
  2. Upload an image (`POST /api/clubs/{clubId}/upcoming-events/upload`).
  3. "Add Reminder" for one or more reminder times.
  4. Choose whether to send email as well.
  5. Save (`POST /api/clubs/{clubId}/upcoming-events`).
  6. Reuse an event type or template (`POST /api/clubs/{clubId}/event-types`, `.../event-templates`).
- **Data created or changed:** `upcoming_events`, `upcoming_event_reminders`, `upcoming_event_types`, `upcoming_event_templates`, `event_push_log`, `event_reminder_push_log`.
- **Other modules affected:** `communication`, the app calendar, club and district websites, `contacts` (invite prompts).
- **Notifications sent:** push when the publish time passes and at each reminder time. Email when "send email" is on, with email credits reserved.

```mermaid
sequenceDiagram
  participant CA as Club Admin
  participant A as ROW API
  participant D as MySQL
  participant J as Background jobs
  participant F as Firebase
  participant B as Brevo
  CA->>A: Save event with publish time and reminders
  A->>D: upcoming_events and upcoming_event_reminders
  loop Every 60 seconds
    J->>D: Events and reminders that are due and not sent
    J->>F: Push to club members with consent
    J->>B: Email if send email is on
    J->>D: Mark sent and write push log
  end
```

## district-events

- **Purpose:** District-level events for a Rotary year, shown on the district dashboard and reports.
- **Who uses it:** District Admin.
- **Entry points:** Projects & Events > Projects / Events; routes `/districts/[id]/district-events`, `/districts/[id]/district-events/add`, `/districts/[id]/district-events/v2/...`.
- **Happy path:** 1. Add an event with date, details and photos (`POST /api/districts/{districtId}/district-events`). 2. Upload files (`.../district-events/upload`). 3. Edit or delete. 4. Move it to another Rotary year if it was filed in the wrong one (`POST .../district-events/{fromYearId}/{id}/move`).
- **Data created or changed:** district event tables per Rotary year, written by `DistrictModulesController` (the exact table name was not confirmed).
- **Other modules affected:** `district-report`, `foundation` (district Projects / Events page), district website.
- **Notifications sent:** none confirmed.
