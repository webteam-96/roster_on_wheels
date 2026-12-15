# Member directory

A club admin sees the club's members, searches them, and opens a member's details.

## Sub-features

- `members-list` shows the members of the admin's own club.
- `members-search` narrows the list while typing, with a clear empty state.
- `members-view` opens the details panel.

## How to get to it (user POV)

- Club dashboard, tab `Directory`.
- Direct page: `/club-admin-dashboard/membership`.

## Driving it with row_verify

Preconditions: `V login club_admin`.

- **From the dashboard.** `V pw club_admin goto /club-admin-dashboard/dashboard/overview`, then
  `V pw club_admin click "getByRole('link', { name: 'Directory', exact: true })"`. The heading reads `Membership`.
- **Search.** `V pw club_admin fill "getByRole('searchbox', { name: 'Search members' })" "Poonam"`. One button
  `View details for Poonam` remains.
- **Details.** `V pw club_admin click "getByRole('button', { name: 'View details for Poonam' })"`. A `dialog` opens with the
  headings `Poonam`, `Personal Details` and `Membership`. `V proof club_admin members-view`.
- **No match.** `V pw club_admin press Escape`, then fill the search with `zzzz`: `No members match your search.`
- **Second view.** `V api club_admin GET "/api/clubs/31753/members?pageSize=50"`: `totalCount` equals the number of rows on the page.

## Gotchas

- The row also has `Make ... an admin` and `Remove admin role from ...` buttons. Clicking the wrong one changes rights (on the
  copy only, but it spoils later steps). Use full names.
- Evidence shows real names and phone numbers: keep it in `_local`.
