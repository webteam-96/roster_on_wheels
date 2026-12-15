---
name: verify-row
description: Launch ROW (Roster On Wheels) locally and prove behaviour in the real admin web app and API. Use after changing row/api or row/admin, or whenever a claim about a screen, role, permission, upload or API answer needs evidence. Starts a throwaway copy of the database on its own ports; never touches the live site.
---

# Verify ROW

Primary surface: the admin web app (`row/admin`, Next.js) on the ROW API (`row/api`, ASP.NET Core, MySQL). Everything
goes through one helper. Run it from the repo root:

```
python .claude/skills/verify-row/scripts/row_verify.py <command>      # no command: prints the list
```

Below, `V` stands for `python .claude/skills/verify-row/scripts/row_verify.py`.

Not covered: the Flutter app (`row/mobile`: `flutter test`), club and district sites (`row/club-website`), the public site
(`row/website`), the workers, and the Events module (a separate product, off unless asked for, see "Optional parts" at the end).

## Why not just run the API and the admin yourself

- `row/admin/.next` is often the build made for the server: it has the **live test site's** address compiled in, so
  serving it locally drives the live database. The helper makes its own build and refuses one that points elsewhere.
- `qa/tools/sql.sh` reads the **live** database unless `QA_DB_LOCAL=1`. Use `V sql` here.
- The database copy holds real members' push tokens and e-mail addresses, and `row/api/App_Data` holds the real Firebase
  key. The helper leaves the key out, switches background jobs off and points all outgoing HTTP at a dead address.
  Do not start the API another way to "test sending".

## Launch

```
V up                   # about 2 minutes; 4 or more when row/admin changed and must be rebuilt
V up --rebuild-admin   # force the admin build
```

Ready when it prints `UP http://127.0.0.1:5180/admin`. By then the database answers a query, the API has refused a
wrong password, and the sign-in page has loaded. It builds the API from your working tree, copies
`_local/rowdb/data` to `_local/verify/run/db`, and starts:

| Part | Port | Note |
|---|---|---|
| MySQL copy | 3327 | database `row_prod_copy`, user root, no password |
| API | 5166 | Development settings, own content folder (uploads do not reach the repo) |
| Admin | 3166 | production build, served under `/admin` |
| Proxy | 5180 | one address, like the server. Use only this one in a browser |

One run at a time: the address is compiled into the admin build, so the ports are fixed. `up` refuses when a port is
taken or a run exists. It can run beside the developer stack (3317 / 5066 / 3066 / 5080) except that the developer MySQL
on 3317 must be stopped while the copy is made. Never stop a process the helper did not start; ask.

Needs on this PC: .NET SDK, Node with `row/admin/node_modules`, Python with `playwright`, `playwright-cli`, MySQL 8.4
(`MYSQL_BIN` overrides its folder), `qa/.env` (test logins) and the database copy.

**Database copy.** `_local/rowdb/data` is a MySQL data folder made from production; git does not hold it. If it is
missing, stop: making a new one reads the live database and needs the owner's OK. The schema files in `row/database`
alone give an empty site with no logins.

After an API change: `V down`, `V up`. The API creates some missing tables and columns at start, but the full
initializer is skipped; run a new migration from `row/database/maintenance` with `V sql "<statements>"`.

## Doctor

```
V doctor
```

Read-only. Run it first when anything looks off. It checks that the four processes are ours and listening, that API and
admin were built from the current source, that the admin build calls only this stack, that the database is the copy,
and that saved sign-ins are still valid. Any `BAD` line: do what the line says before trusting a result.

## Drive

```
V login club_admin                          # signs in through the real form, opens that role's browser
V pw club_admin goto /clubs/31753/documents # admin route; add no /admin
V pw club_admin snapshot                    # what is on the page: roles, names, refs
V pw club_admin click "getByRole('button', { name: 'Add document' })"
V pw club_admin fill "getByPlaceholder('Document title')" "VERIFY doc"
V api club_admin GET /api/clubs/31753/documents     # second view of the data, as that role
V sql "SELECT Title, isdeleted FROM club_documents ORDER BY 1 DESC LIMIT 3"
V restart-api                               # kills the API like a crash and starts the same build
V rebuild-api                               # builds the API from the current source, keeps the admin build and the database
```

`pw <role>` passes everything on to `playwright-cli` in that role's own session, so two roles can be open at once.
Other useful commands: `select`, `press`, `upload <file>`, `console error`, `requests`, `resize 375 812`.

- Use role + accessible name, or the placeholder. The `ref=` numbers change with every page load.
- Pages load data after the first paint: take a new `snapshot` until the expected text is there.
- An exit code other than 0, or `### Error` in the output, means the step did not happen. Read it.
- Sign-in is limited to 10 a minute. One `login` per role lasts the whole run.

| Role | Who | May see |
|---|---|---|
| `super_admin` | member 1 | everything |
| `district_admin` | member 2058 | districts 5656 and 5657 and their clubs |
| `club_admin` | member 2059 | ROW Test Club (31753); also a plain member of club 1 |
| `ag` | member 2210 | clubs of their group. `up` gives this account a known password on the copy |

Pick the flow from [features/README.md](features/README.md).

## Evidence

Goes to `_local/verify/evidence/<run>/` (path printed by `up`, `doctor` and `down`). It is gitignored because it shows
real members' data and this repository is **public**: never copy it into the repo or an issue.

```
V proof club_admin documents-2-listed     # writes .aria.txt and .png; fails if a file is missing
```

`V api` and `V sql` append to `api.log` and `sql.log` there; `down` adds the server logs.

A proof must:
- use the real path a user takes (the form, the button), not an API call or SQL in place of it;
- show the action and its result: the filled form, then the list or record after it;
- check the side effect too: the row, the file under `_local/verify/run/content/wwwroot`, the log entry;
- check a refusal where access matters: the same call as a role from another club must answer 403;
- say what was off. E-mail, push, payments, Rotary.org and Google calls cannot leave this stack, so "sent" is
  **not** proven here. Say so, do not mock it.

Open the screenshots and look at them before you report.

## Cleanup

```
V down
```

Stops only what `up` started (by process id and start time), deletes `_local/verify/run`, frees the ports, and lists the
evidence it kept. Run it after a failed `up` as well: the next `up` refuses until you do. It also puts your `row/admin/.next`
back if a build was interrupted. Data you made needs no cleaning: the database copy is deleted.

## Optional parts

Set before `up`:
- `ROW_VERIFY_E2E=1`: for the `kb/tools/*_e2e.py` scripts. Emails go to a fake provider on 127.0.0.1:5198, DNS to a fake
  server, and background jobs run. The email webhook secret is `verify-webhook-secret`. Set `ROW_E2E_EMAIL_SAFE=1` for the scripts.
- `ROW_VERIFY_EVENTS=1`: also starts ROW's own Events build (`deploy/events`) on port 5170 with an empty database.

`restart-api` reuses the same build. New API code needs `rebuild-api` (keep `ROW_VERIFY_E2E=1` set if `up` had it). New admin code needs `down` then `up`.
