# Sign in and landing page

An administrator signs in with e-mail and password and lands on the dashboard of their highest role.

## Sub-features

- `signin-role` each role lands on its own dashboard.
- `signin-wrong` a wrong password is refused with a message and no session.

## How to get to it (user POV)

- Open `/login`.
- Open any page while signed out: the app sends you to `/login`.

## Driving it with row_verify

Preconditions: stack up, fewer than 10 sign-ins in the last minute.

- **Each role.** Run `V login super_admin`, `V login district_admin`, `V login club_admin`, `V login ag`. Each fills the real
  form and prints where it landed: `/settings`, `/district-admin-dashboard/overview`,
  `/club-admin-dashboard/dashboard/overview` and `/ag-dashboard...`.
- **Wrong password.** Run `V pw club_admin cookie-clear`, `V pw club_admin localstorage-clear`,
  `V pw club_admin goto /login`, `V pw club_admin fill "getByPlaceholder('Enter your email')" "nobody@example.invalid"`,
  `V pw club_admin fill "getByPlaceholder('Enter your password')" "wrong"`,
  `V pw club_admin click "locator('button[type=submit]')"`. The page stays on `/login` and shows an error. Sign in again with
  `V login club_admin`.
- **Proof.** `V proof <role> signin-landing`, and `V sql "SELECT * FROM login_audit_logs ORDER BY 1 DESC LIMIT 3"` shows the
  attempts.

## Gotchas

- 429 means the limit of 10 a minute, not a broken login.
- The AG account works only on this stack: `up` sets its password on the copy.
- A plain member is refused here by design; members use the mobile app.
