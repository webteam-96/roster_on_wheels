# Strict testing of ROW web and mobile app on the live test site (2026-11-30)

Owner request (30 Nov): "take the testing in our hands", thorough and strict, web and mobile app, so the app can go for
review. Payments and Events/QR are NOT started (payments: ask first; Events/QR: plan later from
`reference/kaizen_events_merge`). Everything else that is open gets completed.

Owner choices: test on the **live site only** (test.rosteronwheels.com, production database); bugs are **fixed,
re-tested and logged in OMS**; mobile = **Android emulator, every screen** (iOS: developer with the Mac).

## Done when
- Every module of OMS page 3 has been exercised in the browser in each role that can open it (Super Admin, District
  Admin / DG, Club Admin, AG, member where it applies): list, add, edit, delete, search/filter, export, empty and error
  states, mobile width (375 px) for public pages. Each result has a screenshot or a recorded check.
- Every app screen has been opened on the Android emulator as member, club admin and district admin, with the main
  actions done once.
- QA bugs ROW-48 to ROW-69 and ROW-93 to ROW-97 re-run on live by their own steps: pass -> Done (QA column) with a
  comment; fail -> reported to the owner.
- Every new bug: an OMS bug with steps and screenshot, fixed in code, re-tested, listed for the owner's commit/deploy.
- A results table per module (pass / fail / blocked) in `_local/qa/live-2026-11-30/` and summarised on OMS page 9.

## Safety rules (production data)
- Fresh backup of `row_production` before the first write.
- Writes only in district 5656 and **ROW Test Club (club 31753)**: its 5 members all have Kaizen emails.
  Club 1 (Thane City View) has 14 members with outside email addresses: read-only there.
- Anything that sends email or push (announcements, mass email, events, Make Admin, greetings, newsletters): only to
  ROW Test Club members. District-wide sends are tested up to preview/recipient count, never sent.
- Test records are named with the prefix `QA30` and removed at the end; a cleanup list is kept as records are made.
- No payment, no real Rotary.org write, no settings change on Super Admin config without putting it back exactly.
- Passwords are never typed by Claude: the owner signs in (Chrome for web, the emulator for the app).

## How
- Web: Claude in Chrome on the owner's signed-in session, one tab, sequential (role switching is per session, so
  parallel browser agents would collide). Playwright CLI for repeatable checks that need no sign-in (public pages,
  375/768/1440 screenshots).
- App: debug build of `row/mobile` on emulator-5554 pointed at https://test.rosteronwheels.com; screens driven by
  adb and screenshots after the owner signs in.
- Parallel agents: bug fixes in worktrees (one per bug area), and preparing per-module test steps; browser runs stay
  sequential.
- Order: 1) QA bug re-test, 2) Super Admin modules, 3) District Admin, 4) Club Admin, 5) AG / member, 6) public
  sites, 7) app, 8) cleanup + report.
