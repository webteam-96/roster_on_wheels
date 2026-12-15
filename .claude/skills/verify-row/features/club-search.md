# Club search

Super Admin finds one club by name, Rotary ID or district number.

## Sub-features

- `clubs-search` returns the matching clubs.
- `clubs-role` other roles do not reach the page.

## How to get to it (user POV)

- Super Admin settings, `Clubs`.
- Direct page: `/clubs`.

## Driving it with row_verify

Preconditions: `V login super_admin`.

- **Search.** `V pw super_admin goto /clubs`, then
  `V pw super_admin fill "getByRole('searchbox', { name: 'Club name, Rotary ID or district number' })" "ROW Test Club"` and
  `V pw super_admin click "getByRole('button', { name: 'Search', exact: true })"`. The list shows `1 of 1` with
  `ROW Test Club`, district 5656, `Active`. `V proof super_admin clubs-search`.
- **Second view.** `V sql "SELECT pk_club_id, ClubName FROM club_master WHERE ClubName LIKE 'ROW Test Club%'"`.

## Gotchas

- Typing alone does not search: the `Search` button does.
- `exact: true` matters; `Back to Search` also contains the word.
- `Delete <club>` sits beside `Edit <club>` in each row.
