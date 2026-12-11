# Auth and account flows

Covers sign-in, password recovery, two-step verification, executive sign-in, app to web sign-on and the login announcement.

Main files: `row/api/Controllers/AuthController.cs`, `AccountSecurityController.cs`, `ExecutiveSignInController.cs`, `WebSsoController.cs`, `MobileAuthController.cs`, `DashboardResolverController.cs`, `row/api/Services/AuthService.cs`, `AccountSecurityService.cs`, `ExecutiveSignInService.cs`. Pages under `row/admin/src/app/login`, `forgot-password`, `reset-password`, `exec-signin`, `sso`, `account/security`.

Rules that apply to every flow here.

- One-time codes and links go by email only. ROW sends no SMS.
- Sign-in routes are rate limited (`auth` policy). Repeated failures lock by account and by IP. Error text does not reveal whether an email exists.
- Reset tokens are stored hashed. Emails that carry a secret are masked in `email_log`.
- Every sign-in attempt is written to `login_audit_logs`.

## login

- **Purpose:** Sign in to the admin web app and land on the right dashboard.
- **Who uses it:** Super Admin, District Admin, AG, Club Admin, Member.
- **Entry points:** `/login`. No menu entry.
- **Happy path:**
  1. User enters email and password and presses Sign In. `POST /api/auth/login`.
  2. If the account needs two-step verification, the page asks for the code. First time: `POST /api/auth/mfa/setup`. Every time: `POST /api/auth/mfa/verify`.
  3. If the password is temporary, the page forces a change (`POST /api/auth/change-password`).
  4. The page asks `GET /api/dashboard/resolve-landing`. District Admin and Club Admin dashboards come first. Super Admin is the landing only when it is the person's sole role. A member with no admin role lands on `/`.
  5. Alternative: "Sign in with an email code" sends a magic link (`POST /api/auth/magic-link`), and the link is consumed with `POST /api/auth/magic-link/consume`.
  6. If a login announcement is active for the user's scope, it is shown once after sign-in.
- **Data created or changed:** `login_audit_logs`, `auth_login_challenges`, `auth_magic_links`, `member_mfa`, `member_credentials` (on password change), `login_announcement_reads`.
- **Other modules affected:** every dashboard, `security`, `login-announcement`, `login-logs`.
- **Notifications sent:** email with the magic link when asked. Email after a password change.

```mermaid
sequenceDiagram
  participant U as User
  participant W as Login page
  participant A as ROW API
  participant D as MySQL
  U->>W: Email and password
  W->>A: POST /api/auth/login
  A->>D: Check credentials and lockout, write login_audit_logs
  alt Two-step needed
    A-->>W: Challenge
    U->>W: 6-digit code
    W->>A: POST /api/auth/mfa/verify
  end
  A-->>W: Session
  W->>A: GET /api/dashboard/resolve-landing
  A-->>W: Route for the highest dashboard role
  W-->>U: Dashboard
```

## forgot-password

- **Purpose:** Ask for a password reset link.
- **Who uses it:** Anyone with an account.
- **Entry points:** "Forgot Password?" on `/login`, route `/forgot-password`.
- **Happy path:** 1. Enter email. 2. Press "Send Reset Link" (`POST /api/auth/forgot-password`). 3. The page always shows the same message. 4. A cooldown limits one reset per member every 2 minutes.
- **Data created or changed:** `password_reset_tokens` (hashed token).
- **Other modules affected:** `reset-password`.
- **Notifications sent:** password reset email.

## reset-password

- **Purpose:** Set a new password from the emailed link.
- **Who uses it:** Anyone who asked for a reset.
- **Entry points:** link in the email, route `/reset-password`.
- **Happy path:** 1. Open the link. 2. Enter the new password. 3. Press "Reset Password" (`POST /api/auth/reset-password`). 4. Sign in at `/login`.
- **Data created or changed:** `member_credentials`, `password_reset_tokens` (token used).
- **Other modules affected:** `login`.
- **Notifications sent:** "password changed" email.

## exec-signin

- **Purpose:** Let a current club executive on record at Rotary International sign in with an email code, without a password. Part of the subscription flow.
- **Who uses it:** Club presidents, secretaries and other executives listed in `ri_club_officers`.
- **Entry points:** `/exec-signin`, linked from the login page and from subscription invitations.
- **Happy path:**
  1. Executive enters their email and presses "Send code" (`POST /api/auth/exec-code/request`).
  2. A 6-digit code arrives by email.
  3. Executive enters the code (`POST /api/auth/exec-code/verify`).
  4. The API gives the Club Admin role marked `member_roles.via_subscription = 1`.
  5. An executive of a club with no subscription may still sign in, only to buy one.
- **Data created or changed:** `member_roles`, `auth_login_challenges`, `login_audit_logs`.
- **Other modules affected:** `subscription`. The daily subscription pass removes the role when the person leaves office.
- **Notifications sent:** email with the code.

## sso

- **Purpose:** Carry a signed-in app user into the web admin without typing the password again.
- **Who uses it:** App users who open a web page from the app.
- **Entry points:** `/sso?token=...`, opened by the app.
- **Happy path:** 1. The app asks `POST /api/mobile/auth/web-sso-token`. 2. The app opens `/sso` with the token. 3. The page exchanges it (`POST /api/auth/sso-exchange`). 4. The page resolves the landing route and redirects. On failure it offers "Go to login".
- **Data created or changed:** none beyond the session.
- **Other modules affected:** `login`.
- **Notifications sent:** none.

## security

- **Purpose:** The member's own account security page: turn two-step verification on or off and get recovery codes. A Club Admin can also set the club's policy.
- **Who uses it:** Any signed-in member. This is the main signed-in web page for a plain member.
- **Entry points:** `/account/security` (profile menu).
- **Happy path:**
  1. Press "Turn on" (`POST /api/account-security/mfa/enrol`).
  2. Scan the code in an authenticator app and confirm it (`POST /api/account-security/mfa/confirm`).
  3. Save the recovery codes. New ones: `POST /api/account-security/mfa/recovery-codes`.
  4. "Turn off" calls `POST /api/account-security/mfa/disable`.
  5. Club policy: `PUT /api/account-security/club-policy/{clubId}`.
- **Data created or changed:** `member_mfa`, `member_mfa_recovery_codes`, `club_security_policy`.
- **Other modules affected:** `login`. Super Admins can be forced to use two-step with `AccountSecurity:RequireMfaForSuperAdmins`.
- **Notifications sent:** none confirmed.

## password-resets

- **Purpose:** A Club Admin handles members who asked for help with their password in the app.
- **Who uses it:** Club Admin.
- **Entry points:** "Password resets" button on the club member list, route `/clubs/[id]/password-resets`.
- **Happy path:** 1. Open the list of requests. 2. Press send for a member (`POST /api/clubs/{clubId}/members/{memberId}/password-reset`). 3. The member gets a reset email.
- **Data created or changed:** `club_password_reset_requests`, `password_reset_tokens`.
- **Other modules affected:** `members`, `reset-password`.
- **Notifications sent:** password reset email to the member.

## login-announcement

- **Purpose:** A notice shown to chosen users right after sign-in, on web and in the app.
- **Who uses it:** Super Admin writes it. Users in the chosen zones, districts or roles see it.
- **Entry points:** Settings > Login Announcement, route `/settings/login-announcement`.
- **Happy path:** 1. Write the text with the editor. 2. Pick the audience (zones, districts). 3. Save (`POST /api/login-announcements`). 4. Toggle active (`PUT /api/login-announcements/{id}/toggle`). 5. Users see it once after sign-in and the read is recorded.
- **Data created or changed:** `login_announcements`, `login_announcement_reads`.
- **Other modules affected:** `login`, the app's login.
- **Notifications sent:** none. It is shown in the product only.
