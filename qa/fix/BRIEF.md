# Fix pass: shared brief

Owner (11 Dec): "fix all of the things, once done let me know". Testing found the bugs; now they get fixed in code, locally. Nothing is committed or deployed by you.

## Where the bugs are
- `qa/bugs.md`: 216 bugs from the first test pass (BUG-001...), sorted Critical to Low, each with steps, expected, actual, fix direction.
- `qa/results.csv`: rows with `status=FAIL` and `case_id` starting `DEEP-` are the detailed-test failures (steps, expected, actual, notes columns). Read them with Python csv (`csv.field_size_limit(10**8)`); the file is 16 MB, never cat it.
- `qa/security-report.md`: security findings (SEC-...).
- Testers are still adding DEEP rows; re-read before each round.

## State of the working copy
- `row/api` and `row/admin` already hold UNCOMMITTED fixes (dues ownership checks, ViewerScope tenant scoping, PageClamp, RoleGate page guards, id guards). Before fixing a bug, check whether the working copy already fixes it; if so, mark it "already fixed" and move on. Never revert existing changes. Never `git stash`, never `git checkout --` a file, no commits, no pushes, no deploys.
- Owner rules: club admin sees own club only; district admin own district(s) and their clubs; plain member and AG logins never reach club-admin or district-admin screens; a member sees only members of own club. No WhatsApp, no SMS. UI copy: no em dashes, no emoji.

## How to fix
- Root cause, once, in the shared code (a validator, a service, a guard), not per endpoint where one place can do it. Grep every caller of what you touch.
- Smallest change that fully fixes it. No new dependencies, no refactors, no new features.
- Server-side validation for every input bug (never client only): amounts not negative and within a sane upper limit, required text not empty, emails valid, ids must exist and belong to the caller's tenant, dates sane. Errors return 400 / 403 / 404 / 409 with a plain message, never 500.
- Each fixed bug that is logic (validation, access, money) gets a test in `row/api.Tests` (API) or a vitest (admin), following the existing test files.
- Do not change database schema unless a bug cannot be fixed otherwise; if needed, write a reversible script pair under `row/database/maintenance/` like the existing ones and say so in the report. Do not run anything against the live database or the test site.

## Checks you must run and paste the last lines of
- API: several API fixers now work in the same working copy at once (owner wants everything done by 19:00 today, 11 Dec). To keep builds apart, ALWAYS pass your own artifacts folder to every dotnet command: `dotnet test row/api.Tests --artifacts-path C:/rowfix/<your name>` and `dotnet run --no-launch-profile --artifacts-path C:/rowfix/<your name>`. Never build without it. Edit only the files of your own area where you can; a shared file (Program.cs, a common validator) may be edited with small, targeted Edits only, re-reading it first. If the build fails in a file you did not touch, another fixer is mid-edit: wait 60 seconds and build again (up to 5 times) before reporting it. Run the full test suite at the end; a failure in a test of another area is reported, not fixed by you.
- Deadline: stop fixing and send your final report by 17:30 local time today, whatever is left. Say exactly what is left.
- Admin: in `row/admin`: `npx tsc --noEmit`, `npx eslint <changed folders>`, `npx vitest run`.
- Local proof for API fixes: MySQL copy runs on 127.0.0.1:3317 (db `row_prod_copy`, root, no password). Start the API from `row/api` with
  `ConnectionStrings__DefaultConnection="Server=127.0.0.1;Port=3317;Database=row_prod_copy;User=root;Password=;AllowUserVariables=true" JwtSettings__Secret="local-fix-check-0123456789abcdef0123456789abcdef-0123456789" Database__SkipInit=true BackgroundJobs__Enabled=false Brevo__ApiKey="" ASPNETCORE_ENVIRONMENT=Development ASPNETCORE_URLS=http://127.0.0.1:<your port> dotnet run --no-launch-profile`
  and replay the failing request: it must now be refused (or work) as expected. Logins: `qa/tools/qaenv.py` `creds(role)` (same passwords on the copy). Stop the API when done. If SkipInit hides a table your fix needs, say so.
- No load, no loops of many calls, nothing against test.rosteronwheels.com.

## Not yours to decide (list under "Owner decisions", do not change)
- Anything that changes who may see what beyond the owner rules above, removal of a feature, pricing, server / IIS / certificate / DNS settings, data repair on the live database.

## Report (short, plain words)
Table: bug id or case id | fixed / already fixed / not fixed (why) | files changed | test added | local proof (request and status before -> after). Then: checks output tail, owner decisions, anything you are unsure of. Write the same table to the file named in your task.
