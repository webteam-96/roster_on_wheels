# Members and structure flows

Covers the member directory, adding and editing members, contacts and prospects, committees, boards, the district committee and Assistant Governor groups.

Main files: `row/api/Controllers/MembersController.cs`, `ClubsController.cs`, `AdminController.cs` (roles), `MemberFlexController.cs`, `ContactsController.cs`, `ContactToolsController.cs`, `ProfileUpdatesController.cs`, `RiDataToolsController.cs`, `CommitteesController.cs`, `SubGroupsController.cs`, `BoardOfDirectorsController.cs`, `OfficerProgressionController.cs`, `PastPresidentsController.cs`, `PotentialMembersController.cs`, `DistrictModulesController.cs` (district committee, AG), `row/api/Services/MemberService.cs`, `RoleService.cs`.

Member data rules: blood group and family fields are blanked in every response while `member.bloodGroup` and `member.familyDetails` are off (`row/api/Privacy/MemberDataGuard.cs`). Changes to a member are logged in `member_change_log`.

```mermaid
flowchart TD
  A["Rotary.org sync or manual sync"] --> M["Member record: member_master_profile + club_members"]
  B["Club Admin adds member: /members/new-v2"] --> M
  C["RI Data transfer-in wizard"] --> M
  M --> D["Welcome email with sign-in details"]
  M --> E["Directory: /club-admin-dashboard/membership"]
  E --> F["Assign role: Club Admin, District Admin"]
  E --> G["Board, committees, sub groups"]
  E --> H["Profile update request by email link"]
  F --> I["Role email with temporary password"]
  M --> J["Mobile app: member signs in"]
```

## membership

- **Purpose:** The Directory. One page with the member list, role actions and, for districts, committee tabs.
- **Who uses it:** Club Admin, District Admin, AG (read only for their clubs).
- **Entry points:** menu Dashboard > Directory (club), Members & Clubs > Directory (district); routes `/club-admin-dashboard/membership`, `/district-admin-dashboard/membership`, `/ag-dashboard/membership`.
- **Happy path:**
  1. Open the Directory and search or filter.
  2. Open "More actions" on a member.
  3. Make or remove an admin (`POST /api/admin/assign-role`, `POST /api/admin/remove-role`).
  4. Set which Rotary years the admin holds (`POST /api/admin/club-admin-years`, `POST /api/districts/{districtId}/members/{memberId}/admin-years`).
  5. Mark honorary status (`PATCH /api/clubs/{clubId}/members/{memberId}/honorary-status`).
- **Data created or changed:** `member_roles`, `club_members`, `member_change_log`.
- **Other modules affected:** `login` (landing depends on roles), `year-wise-admin-rights`, `club-admin-limit`.
- **Notifications sent:** role assignment email with a temporary password. Email when a role or membership is removed.

## members

- **Purpose:** The older full member list for one club or one district, with the same role actions.
- **Who uses it:** Club Admin, District Admin, Super Admin.
- **Entry points:** `/clubs/[id]/members`, `/districts/[id]/members` (opened from a club or district page).
- **Happy path:** 1. Switch between grid and table view. 2. Apply filters. 3. Use "More actions" to edit, assign roles, set COG designation (`PUT /api/clubs/{clubId}/members/{memberId}/cog-designation`) or remove a member from the club (`DELETE /api/clubs/{clubId}/members/{memberId}`). 4. "Password resets" opens the reset queue.
- **Data created or changed:** `club_members`, `member_roles`, `member_change_log`.
- **Other modules affected:** `membership`, `password-resets`, `edit-v2`.
- **Notifications sent:** same as `membership`.

## new-v2

- **Purpose:** The current "add member" form.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** "Add member" on the Directory, route `/members/new-v2`.
- **Happy path:**
  1. Search first, so an existing person is reused.
  2. Fill personal, contact and club details. Add family members if the feature is on.
  3. Upload a photo (`POST /api/members/upload`).
  4. Save (`POST /api/clubs/{clubId}/members` or `POST /api/members`).
- **Data created or changed:** `member_master_profile`, `club_members`, `member_address_details`, `member_family_details`, `member_credentials`.
- **Other modules affected:** `membership`, dues allocation, mailing lists.
- **Notifications sent:** welcome email to the new member (`EmailService.SendNewMemberWelcomeEmailAsync`).

## edit-v2

- **Purpose:** The current "edit member" form.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** Edit on a Directory row, route `/members/edit-v2/[id]`.
- **Happy path:** 1. Change details. 2. Add or remove foundation designations (`POST`, `DELETE /api/members/{memberId}/foundation-designations`). 3. Change honorary status or COG designation. 4. Save (`PUT /api/members/{id}`).
- **Data created or changed:** `member_master_profile`, `member_address_details`, `member_family_details`, `member_foundation_designations`, `member_change_log`.
- **Other modules affected:** `foundation-designations`, `anniversaries`, public directories.
- **Notifications sent:** none confirmed.

## member-lists

- **Purpose:** Tags, custom profile fields and smart lists for a club.
- **Who uses it:** Club Admin.
- **Entry points:** Members > Member Lists (hidden by default), route `/club-admin-dashboard/member-lists`.
- **Happy path:** 1. "Add tag" (`POST /api/clubs/{clubId}/tags`). 2. "Add field" for a custom profile field (`POST /api/clubs/{clubId}/profile-fields`). 3. Build a smart list from filters and preview it (`POST /api/clubs/{clubId}/smart-lists/preview`). 4. Save it. 5. "Open Mass Email" creates a draft to that list.
- **Data created or changed:** `club_tags`, `club_tag_assignments`, `club_profile_fields`, `club_profile_values`, `club_smart_lists`.
- **Other modules affected:** `communication` (recipients), the app profile screen (members see member-visible fields).
- **Notifications sent:** none.

## member-insights

- **Purpose:** Login activity per member: last web sign-in and last app visit.
- **Who uses it:** Club Admin.
- **Entry points:** Dashboard > Member Insights (hidden by default), route `/club-admin-dashboard/member-insights`.
- **Happy path:** open the page and filter by "Never signed in" or "Not signed in for 90 days" (`GET /api/clubs/{clubId}/member-insights/logins`).
- **Data created or changed:** none. Reads `login_audit_logs` and `member_device_sessions`.
- **Other modules affected:** none.
- **Notifications sent:** none.

## contacts

- **Purpose:** Non-member contacts and contact groups (friends of the club, prospects, guests), with import, export, duplicate merge and guest invite prompts.
- **Who uses it:** Club Admin, District Admin. Feature `contacts_growth`.
- **Entry points:** Members > Contacts (hidden by default); routes `/club-admin-dashboard/contacts`, `/contacts/friends`, and the district equivalents.
- **Happy path:**
  1. Add a contact (`POST /api/{scope}/{ownerId}/contacts`) or import a spreadsheet (`.../contacts/import`).
  2. Group contacts (`.../contact-groups`).
  3. "Find duplicates" and merge.
  4. "Invite to an event" schedules an invite prompt to members (`POST /api/clubs/{clubId}/invite-prompts`).
  5. Export to Excel or CSV.
- **Data created or changed:** `contacts`, `contact_groups`, `contact_group_members`, `contact_merge_log`, `invite_prompts`, `invite_prompt_log`.
- **Other modules affected:** `communication` (contacts as recipients), `invite` public page, `rotary-network`.
- **Notifications sent:** invite prompts to members by push and email (`InvitePromptBackgroundService`).

## profile-updates

- **Purpose:** Ask members to check and complete their own profile through an emailed link.
- **Who uses it:** Club Admin.
- **Entry points:** Members > Profile Updates (hidden by default), route `/club-admin-dashboard/profile-updates`.
- **Happy path:** 1. Pick members or "Ask all with incomplete profiles". 2. Send (`POST /api/clubs/{clubId}/profile-updates/requests`). 3. The member opens the link and saves (`profile-update` public page). 4. The admin sees who answered.
- **Data created or changed:** `profile_update_requests`, then `member_master_profile` when the member saves.
- **Other modules affected:** `profile-update`, `anniversaries`.
- **Notifications sent:** email with the personal link.

## ri-data

- **Purpose:** Compare the club's officers and members with what Rotary International holds, and bring in people RI lists who are missing in ROW.
- **Who uses it:** Club Admin (also District Admin and Super Admin).
- **Entry points:** Members > RI Data (hidden by default), route `/club-admin-dashboard/ri-data`.
- **Happy path:** 1. Open the officer compare. 2. Open the RI list. 3. Select people. 4. "Next: choose an action", then "Next: confirm". 5. Transfer in (`POST /api/clubs/{clubId}/ri-tools/transfer-in`).
- **Data created or changed:** `member_master_profile`, `club_members`. Reads `rotary_org_club_members_cache` and `ri_club_officers`. It never calls Rotary.org itself.
- **Other modules affected:** `rotary-org`, `membership`.
- **Notifications sent:** none confirmed.

## committees

- **Purpose:** Enhanced committees: a subcommittee tree, private documents and committee email.
- **Who uses it:** Club Admin, District Admin, and committee members for their own committee.
- **Entry points:** Committees (hidden by default); routes `/club-admin-dashboard/committees`, `/district-admin-dashboard/committees`.
- **Happy path:** 1. Pick a committee. 2. Set its parent (`PUT /api/committees/{kind}/{id}/parent`). 3. Upload a document (`POST /api/committees/{kind}/{id}/documents`). 4. Send a message to the committee (`POST /api/committees/{kind}/{id}/messages`).
- **Data created or changed:** `committee_documents`, `committee_messages`, `sub_groups` or `district_committee_group`.
- **Other modules affected:** `sub-groups`, `district-committee`.
- **Notifications sent:** committee message by email to its members.

## sub-groups

- **Purpose:** Named groups of members inside a club or district, used as committees and as mailing audiences.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** `/clubs/[id]/sub-groups`, `/districts/[id]/sub-groups` (from Communication and Committees).
- **Happy path:** 1. "Add Sub Group". 2. Search and add members. 3. Save (`POST /api/clubs/{clubId}/sub-groups`). 4. Edit or delete later.
- **Data created or changed:** `sub_groups`, `sub_group_members`.
- **Other modules affected:** `communication`, `bulletins`, `announcements` (audience), `rollover`. Board changes rebuild auto groups (`BodSubGroupAutoService`).
- **Notifications sent:** none.

## board-of-directors

- **Purpose:** The club's officers for each Rotary year, in order, plus officer progression.
- **Who uses it:** Club Admin. Members read it in the app and on the club website.
- **Entry points:** Dashboard > Board of Directors; routes `/club-admin-dashboard/board-of-directors`, `/clubs/[id]/board-of-directors/v2`.
- **Happy path:**
  1. Pick the year.
  2. Add a director: member, designation, order (`POST /api/clubs/{clubId}/board-of-directors`).
  3. Reorder (`PUT .../reorder`), edit or delete.
  4. Name the President-Nominee (`POST /api/officer-progression`). Later steps are suggested and written only when confirmed (`POST /api/officer-progression/steps/{stepId}/confirm`).
  5. Export CSV.
- **Data created or changed:** `board_of_directors`, `officer_progression`, `officer_progression_step`, auto `sub_groups`.
- **Other modules affected:** `club-leadership`, `rollover`, `subscription` (executives), club website "leaders" page.
- **Notifications sent:** none confirmed.

## past-presidents

- **Purpose:** The list of the club's past presidents by year.
- **Who uses it:** Club Admin.
- **Entry points:** Dashboard > Past Presidents; routes `/club-admin-dashboard/past-presidents`, `/clubs/[id]/past-presidents/v2`.
- **Happy path:** add, edit or delete an entry with year, member or name, and photo (`/api/clubs/{clubId}/past-presidents`).
- **Data created or changed:** `past_presidents`.
- **Other modules affected:** `rollover`, club website.
- **Notifications sent:** none.

## district-committee

- **Purpose:** The district's committee: members, groups, sub groups and committee documents for a Rotary year.
- **Who uses it:** District Admin.
- **Entry points:** Members & Clubs > District Committee; routes under `/district-admin-dashboard/district-committee/...` (committee, groups, sub-groups, documents).
- **Happy path:**
  1. "Add Committee Member": search a member or add as non-member (`POST /api/districts/{districtId}/committee/members`, `.../add-as-non-member`).
  2. Create groups and sub groups, then add members to them.
  3. Reorder members (`PUT .../committee/members/reorder`).
  4. Upload committee documents.
- **Data created or changed:** `district_committee_member`, `district_committee_group`, `district_committee_group_member`, `district_committee_sub_group`, `district_committee_sub_group_member`, `district_committee_documents`.
- **Other modules affected:** `committees`, `rollover`, `planning`, district website "team" pages.
- **Notifications sent:** none confirmed.

## ag

- **Purpose:** Assign Assistant Governors and the clubs each one looks after for a Rotary year.
- **Who uses it:** District Admin.
- **Entry points:** Members & Clubs > Assistant Governors; routes `/district-admin-dashboard/ag`, `/districts/[id]/ag/v2`.
- **Happy path:**
  1. Pick the year.
  2. Search and select a member.
  3. Tick the clubs in their group.
  4. Save (`POST /api/districts/{districtId}/ag`).
  5. Remove an AG with `DELETE /api/districts/{districtId}/ag/member/{memberId}`.
- **Data created or changed:** `district_ag`, `member_roles`.
- **Other modules affected:** `ag-dashboard`, `targets`, `reports` (AG scope), `escalation`.
- **Notifications sent:** email to the AG when assigned and when removed (`SendAgAssignedEmailAsync`, `SendAgRemovedEmailAsync`).

```mermaid
sequenceDiagram
  participant DA as District Admin
  participant W as Assistant Governors page
  participant A as ROW API
  participant D as MySQL
  participant B as Brevo
  DA->>W: Pick year, member and clubs
  W->>A: POST /api/districts/ID/ag
  A->>D: Write district_ag and the AG role
  A->>B: AG assigned email
  A-->>W: Saved
  Note over A,D: The AG now sees only these clubs in /ag-dashboard
```

## rotary-network

- **Purpose:** Potential members (prospects) of a club and their follow-up tasks. The district sees the totals.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** club dashboard Rotary Network tab; routes `/clubs/[id]/rotary-network`, `/clubs/[id]/rotary-network/potential-members/v2`, `.../follow-ups`, and district equivalents.
- **Happy path:** 1. "Add Potential Member" (`POST /api/clubs/{clubId}/potential-members`). 2. Add a follow-up task with a reminder day (`POST /api/clubs/{clubId}/prospect-tasks`). 3. Update the status as the prospect moves on. 4. Delete when closed.
- **Data created or changed:** `potential_members`, `prospect_tasks`, `prospect_notifications`, `prospect_notify_settings`.
- **Other modules affected:** `contacts`, `prospective-member` and public join forms, membership growth targets.
- **Notifications sent:** reminder emails for due tasks and new-prospect notices (`ProspectFollowUpBackgroundService`).
