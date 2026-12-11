# Deep functional test: shared brief (11 Dec 2026)

The owner asked for EVERY feature to be tested in detail and is angry that only page loads were checked. Your job is the
full working cycle of every feature in your group, in a real browser, on the test site. A page that loads is not a test.

## Target and logins
- Site: https://test.rosteronwheels.com (admin under /admin). It runs on the PRODUCTION database. Real members exist.
- Logins come from `qa/.env` through `qaenv.creds(role)`; never print, log or write a credential or token anywhere.
- Tenants you may write in: ROW Test Club (club id 31753, login role `club_admin`), Thane City View (club id 1, as
  `super_admin` through Global Search > Open: `ui.open_club`), District 5656 (district id 1, role `district_admin`),
  Super Admin screens (role `super_admin`), AG (see `qa/accounts.md`). Read `qa/accounts.md` first.
- Helpers (Playwright Python, sync): `qa/tools/ui.py` (`Session(pw, role)`, `.go(path)`, `.mark()`, `.calls()`,
  `.shot(module, case_id)`, `.text()`, `.form_dump()`, `open_club`), `qa/tools/results.py` (`R.add(**row)` is
  file-locked and safe from parallel agents; `R.created(kind, id, name, how, cleanup)`; `R.remove(prefix)`),
  `qa/tools/sql.sh "<sql>"` (READ-ONLY selects to verify what was saved). Working example of the expected depth:
  `qa/tools/crud_comm.py`. Per-module pages, fields and endpoints: `qa/design/lld-modules.json`, `qa/inventory.json`,
  `qa/hidden-modules.json`. What each competitor feature should do: `docs/superpowers/plans/2026-11-19-competitor-gaps.md`,
  `docs/plans/2026-12-03-clubrunner-gaps.md`, `qa/competitor-features.md`.
- Git Bash: write scripts as files (no heredoc Python with regex), run with `PYTHONIOENCODING=utf-8 python <file>`.

## What "in detail" means, per feature
1. Open it the way a user does (menu if it is on the menu; by address if it is hidden, and say which).
2. CREATE with valid data: every field filled once. Verify the saved row by SQL select AND in the list AND on the
   view/edit page (values match what was typed).
3. VALIDATION: empty required fields, too long text (300+ chars), wrong formats (email, phone, date, negative and huge
   numbers), script text `<img src=x onerror=alert(1)>` in a text field (must show as text), double click on Save
   (must not create two rows).
4. EDIT: change every field, save, verify again by SQL and UI.
5. Every other button and action of the feature: filters, search, sort, pagination, export / download / print (file
   really downloads and has the rows), status changes (publish, approve, reject, close, reopen), sub-screens, tabs.
6. DELETE your record; verify gone in UI and soft/hard deleted in SQL.
7. ACCESS: the same address and the same write API call as another login that must not have it (club admin of the
   other club; AG; district admin where it is club-only) must be refused.
8. Phone width (390) once per screen: usable, nothing cut off.
Record what a feature CANNOT do that its description says it should (missing or stub = FAIL, severity High).

## Hard rules
- Every record you create is named `QA_TEST_ deep <feature> <HHMMSS>`. Edit and delete ONLY your own QA_TEST_ records.
  Never edit, delete, approve, pay, email or message a real member's or club's data.
- NEVER trigger email, push or in-app notification to real people: leave "notify / send email" unticked; for mass
  email / bulletins / surveys / volunteer sheets send only to the QA accounts in `qa/accounts.md` or save as draft; if
  a send cannot be limited to QA accounts, do not send: record BLOCKED with the reason.
- Never change the 4 main test logins' password, email or roles. Never run year-end rollover, erase/anonymise on a
  real person, Rotary.org sync pushes, bulk imports over real data, or anything described as irreversible: test up to
  the confirmation dialog, record BLOCKED "destructive on shared data".
- Payments: Stripe TEST cards only (4242 4242 4242 4242; decline 4000 0000 0000 9995). If the page shows live keys, stop.
- A module that is switched off: test it by address. If the API answers 404/403 "feature off", do NOT flip a global
  feature switch; record BLOCKED "feature flag off on test" (it is covered by the local e2e run). Switching a module
  on for ROW Test Club only (per-club module screen) is allowed if you record the previous state and put it back.
- Do not edit anything under `row/` (no code fixes), do not commit, do not deploy, do not spawn agents.
- The site may answer slowly or 503 for the first 20 minutes (a load test is finishing): wait and retry, do not log
  those as bugs.

## Recording
- One row per check through `R.add(...)`: case_id `DEEP-<GROUP>-<MODULE3>-<nn>`, module (inventory module name),
  feature, route, role, category (`functional` | `validation` | `authz` | `responsive`), steps, test_data, expected,
  actual, status PASS | FAIL | BLOCKED, severity for FAIL (Critical data loss / wrong tenant, High feature broken,
  Medium wrong behaviour with workaround, Low cosmetic), api_calls (`s.calls()`), screenshot (`s.shot(...)`).
  Before a rerun of a module, `R.remove("DEEP-<GROUP>-<MODULE3>-")` for that module only.
- Keep your scripts in `qa/deep/<group>/` so the pass can be rerun after fixes.
- Before you report: SQL check that no `QA_TEST_ deep` record of yours is left (or list what is left and why).

## Report (your final message; it is read by the lead, not the owner)
Per feature: what you exercised (create / validate / edit / actions / delete / access / phone), counts PASS / FAIL /
BLOCKED, each FAIL with case id, steps, expected, actual; features you could not reach and why; leftovers; anything
you are unsure about. Do not claim a feature works unless you saved and verified data in it.
