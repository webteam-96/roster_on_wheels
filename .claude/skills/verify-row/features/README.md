# ROW verification map

The maintained list of user-facing flows and how to prove them. Read this first, then the feature file.

## Baseline preconditions

- `V up` has printed `UP`, and `V doctor` shows no `BAD` line. `V` = `python .claude/skills/verify-row/scripts/row_verify.py`.
- The role in the recipe is signed in: `V login <role>`.
- Test club: ROW Test Club, id 31753, district 5656 (id 1). Club 31766 belongs to another district: use it for refusals.
- The Rotary year in use has id 47 (2026-27).

## Driving conventions

- Commands are literal. Run them from the repo root.
- Records you create start with `VERIFY`.
- After a `goto` or a save, repeat `V pw <role> snapshot` until the expected text shows; do not trust the first one.
- Each recipe starts from its first page, not from where another recipe ended.

## Proof and skip reporting

- `V proof <role> <feature>-<step>` before and after the change, then a second view with `V api` or `V sql`.
- Name the sub-feature ID and the entry point with each result.
- A path you could not reach is reported as not verified, with the command and the reason. Do not count it as covered by
  another path.
- A broken recipe is a finding (the app changed, or the map is old). Fix the map, never loosen the check.

## Feature entry contract

Each file has a title, one paragraph, and four H2 sections in this order: `Sub-features`, `How to get to it (user POV)`,
`Driving it with row_verify`, `Gotchas`.

## Features

- [Sign in and landing page](./sign-in.md): the four admin roles, wrong password, where each role lands.
- [Club documents](./club-documents.md): add, list, delete, file upload, refusal for another club.
- [Member directory](./member-directory.md): club admin's list, search, member details.
- [Club search](./club-search.md): Super Admin finds a club among tens of thousands.
- [Areas of focus](./areas-of-focus.md): Super Admin master data, add and delete.

Not mapped yet: projects, dues and payments, events, goals, e-governance, announcements, websites. The flows are described in
`qa/flows/*.md`. Settlement of online payments has its own check: the `verify-payment-settlement` skill.
