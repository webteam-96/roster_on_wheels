# Engagement flows

Covers member milestones and spotlight cards, anniversaries, participation points, the member map and business directory, the job board and chat moderation.

Main files: `row/api/Controllers/EngagementController.cs`, `ProfileUpdatesController.cs` (anniversaries report), `ParticipationPointsController.cs`, `MemberMapController.cs`, `JobBoardController.cs`, `ChatController.cs`, `row/api/Services/EngagementService.cs`, `ChatService.cs`, `ChatHub.cs`.

Most of these features are used by members in the mobile app. The web pages here are the admin side: settings, review queues and reports. All menu entries in this area are hidden by default until a Super Admin switches them on.

```mermaid
flowchart TD
  A["Member activity: attendance, projects, service hours, giving"] --> B["Engagement events recorded"]
  B --> C["Milestones and new Paul Harris Fellows highlighted"]
  C --> D["Spotlight card queue: pending"]
  D --> E{"Admin review"}
  E -- "Approve" --> F["Card shown in app, bulletin and greetings"]
  E -- "Reject" --> G["Card dropped"]
  A --> H["Participation points and leaderboard"]
  M["Member adds map pin or business listing in app"] --> N["Listing review by admin"]
  N --> O["Member map and business directory"]
  P["Member reports a chat message"] --> Q["Chat moderation: hide, mute, resolve"]
```

## engagement

- **Purpose:** Highlights of membership milestones and new Paul Harris Fellows, the spotlight card queue, and district settings for milestone years and the Governor's message.
- **Who uses it:** Club Admin and District Admin review cards. Members read highlights in the app. Feature `engagement`.
- **Entry points:** Engagement > Engagement; routes `/club-admin-dashboard/engagement`, `/district-admin-dashboard/engagement`.
- **Happy path:** 1. Open the queue of pending spotlight cards. 2. Preview or download a card image. 3. Approve or Reject (`POST /api/engagement/spotlight-cards/{id}/{decision}`). 4. District: set milestone years and the Governor message and save (`PUT /api/districts/{districtId}/engagement/settings`).
- **Data created or changed:** `engagement_events`, `engagement_district_settings`.
- **Other modules affected:** `bulletins`, `greetings`, the app home screen, `foundation-designations`.
- **Notifications sent:** milestone notices by email or push in the district's local day (`EngagementBackgroundService`). The exact channel per notice was not confirmed.

## anniversaries

- **Purpose:** The years-of-service and anniversaries report of a club.
- **Who uses it:** Club Admin.
- **Entry points:** Engagement > Anniversaries, route `/club-admin-dashboard/anniversaries`.
- **Happy path:** open the report, pick a period, Print or "Export CSV". A designation can be added to a member from the row.
- **Data created or changed:** none by the report. `member_foundation_designations` when a designation is added.
- **Other modules affected:** `greetings`, `engagement`, `profile-updates`.
- **Notifications sent:** none.

## participation-points

- **Purpose:** Points for taking part in club life, with rules, awards and a leaderboard.
- **Who uses it:** Club Admin sets it up. A member sees their own points in the app. Feature `participation_points`.
- **Entry points:** Engagement > Participation Points, route `/club-admin-dashboard/participation-points`.
- **Happy path:** 1. Set "Points per activity" and Save (`PUT /api/clubs/{clubId}/participation-points/rules`). 2. "Add award" for a threshold (`POST .../participation-points/awards`). 3. Read the Leaderboard.
- **Data created or changed:** `participation_point_rules`, `participation_point_awards`.
- **Other modules affected:** reads `attendance`, `service-hours`, `volunteers`.
- **Notifications sent:** none confirmed.

## member-map

- **Purpose:** A map of members who chose to share a pin.
- **Who uses it:** Club Admin, District Admin and members of that club or district. A member manages only their own pin, in the app.
- **Entry points:** Engagement > Member Map; routes `/club-admin-dashboard/member-map`, `/district-admin-dashboard/member-map`.
- **Happy path:** open the map and browse pins (`GET /api/clubs/{id}/member-map` or `/api/districts/{id}/member-map`).
- **Data created or changed:** none on the web page. `member_map_pins` when a member sets a pin in the app.
- **Other modules affected:** `business-directory`.
- **Notifications sent:** none.

## business-directory

- **Purpose:** Members' business listings, reviewed before they are shown.
- **Who uses it:** Members create listings in the app. Club Admin and District Admin review. The club website shows approved listings of the district.
- **Entry points:** Engagement > Business Directory; routes `/club-admin-dashboard/business-directory`, `/district-admin-dashboard/business-directory`.
- **Happy path:** 1. Search the listings. 2. Open a pending one. 3. Approve or "Do not approve" (`POST /api/business-directory/{id}/review`).
- **Data created or changed:** `business_listings`.
- **Other modules affected:** public club website, `member-map`.
- **Notifications sent:** none confirmed.

## job-board

- **Purpose:** Job postings and business offers shared between members of a district.
- **Who uses it:** Members post in the app. District Admin moderates. Members only, no public route. Feature `job_board`.
- **Entry points:** Engagement & Network > Job Board, route `/district-admin-dashboard/job-board`.
- **Happy path:** 1. Open the tabs for posts and reports. 2. Remove or Reject a post (`PUT /api/districts/{districtId}/job-board/{postId}/review`). 3. Refresh.
- **Data created or changed:** `job_board_posts`, `job_board_reports`.
- **Other modules affected:** the app job board screen.
- **Notifications sent:** none confirmed.

## chat-moderation

- **Purpose:** Handle reported chat messages: hide a message, mute a member in a conversation, resolve the report.
- **Who uses it:** Club Admin, District Admin. Chat itself is in the app (feature `chat`).
- **Entry points:** Engagement > Chat Moderation; routes `/club-admin-dashboard/chat-moderation`, `/district-admin-dashboard/chat-moderation`.
- **Happy path:** 1. Open the report list. 2. Read the reported message in context. 3. Hide it (`POST /api/{scope}/{ownerId}/chat-moderation/messages/{messageId}/hide`). 4. Mute the sender if needed (`.../conversations/{conversationId}/mute/{memberId}`). 5. Resolve the report (`.../reports/{reportId}/resolve`).
- **Data created or changed:** `chat_messages`, `chat_members`, `chat_reports`.
- **Other modules affected:** the app chat. Chat writes are not in `audit_log`; the messages and reports are their own record.
- **Notifications sent:** none.
