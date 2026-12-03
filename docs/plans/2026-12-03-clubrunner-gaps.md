# ClubRunner gaps (2026-12-03)

Owner asked to build the 7 ClubRunner features ROW lacked. Recon showed 3 already exist:

| # | ClubRunner feature | ROW today | Action |
|---|---|---|---|
| 1 | Meeting duty roster | `meeting_duties` (SpeakerService): admin "Speakers & Duties", app "my duties", reminders, bulletin | none |
| 6 | GDPR pseudo-anonymise | Privacy page: former members, erase preview, anonymise, approval (PrivacyService) | none |
| 7 | Image library page | Media library panel on the club website page (WebsiteBuilder) | none |
| 2 | Participation points | missing | build |
| 3 | Age distribution | district dashboard only | build club report |
| 4 | Member login activity | data only (login_audit_logs, LastMobileVisit) | build club report |
| 5 | Event types, templates, recurring | missing | build on club upcoming events |

Owner choices (2026-12-03): item 5 on ROW's own club calendar (not Kaizen Events); web admin + app.

## Design
- **Participation points** (flagged module `participation_points`, off until a SuperAdmin turns it on, like the other
  new modules). Points per Rotary year computed from data ROW already has, with club-set weights:
  meeting attended (present or approved make-up), meeting duty, volunteer sign-up, approved service hour (per hour);
  plus manual awards (points + reason) for anything else. Club admin: weights, leaderboard per year, add/remove manual
  award. App: my points per club this year, with the breakdown and my rank.
- **Age distribution + login activity**: one new club report endpoint each, shown as a "Member insights" page in club
  admin. Age bands 18-30/31-45/46-60/60+/unknown (same bands as the district dashboard). Login activity: per member the
  last web login and last app visit, filter "never" / "not in 90 days". Web only (reports).
- **Event types**: per-club list (name). Event gets an optional type; shown in the admin list and the app calendar.
- **Templates**: save an event's fields as a named template; "New from template" prefills the add form.
- **Recurring**: on add, repeat weekly / every 2 weeks / monthly, 2-26 times. Creates one event row per date, linked by
  `series_id`, so the app, websites and reminders need no change. Delete offers "this one" or "this and later ones".

## Done when (checked 2026-12-03)
- [x] API builds; new unit tests for points maths and the repeat-date rule pass; whole `dotnet test row/api.Tests` passes (1025 passed, 4 skipped)
- [x] Tables added additively in DatabaseInitializer, checked against `row_prod_copy` (4 tables + 2 columns created on start)
- [x] Points: weights save, leaderboard numbers match a hand count for one member on the copy (club 1, 2021-22: top member's 5 meetings = SQL count), manual award adds/removes, app endpoint answers
- [x] Feature off => points API 404 (club + app) and admin link hidden; typed URL goes to the dashboard
- [x] Age + login reports answer on the copy for one club; counts add up to the club's active members (341: 93)
- [x] Event types CRUD, event saves with a type, list shows it
- [x] Template save + "new from template" prefills
- [x] Repeat weekly x4 creates 4 linked events; delete "this and later" removes the right ones
- [x] Admin: `tsc` 0, vitest 262 pass, `check-design.mjs` 0 findings on the new/changed folders (whole-repo run still fails on older goal-flow/dashboard files, not touched here), pages screenshotted at 1440 + 375 without console errors
- [x] App: `flutter analyze` no errors, points screen + event type on calendar shown on the emulator (member 999, club 341)
- [x] `bash kb/rebuild.sh`; HANDOFF + ROW-CHANGES updated; committed on the owner's request (3 Dec)

## Found while checking
- Points use their own roster (members during the year plus anyone with recorded activity), not the attendance
  standing list: that list leaves out honorary members and anyone whose imported join date is after their attendance
  (club 1, 2021-22 showed an empty board before the fix).
