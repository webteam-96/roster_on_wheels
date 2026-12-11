# Role journey: Member

A member is a Rotarian who belongs to one or more clubs and holds no admin role. The member's web surface is small. Almost everything a member does happens in the mobile app. This file describes both.

## What the role can see and do on the web

The admin web app has one signed-in page in the member area: `/account/security`. A member who signs in on the web with no admin role lands on the public home page `/`.

| Page | Route | Flow |
|---|---|---|
| Sign in, reset password | `/login`, `/forgot-password`, `/reset-password` | [auth-account.md#login](auth-account.md#login) |
| Account security: two-step verification | `/account/security` | [auth-account.md#security](auth-account.md#security) |
| Pay own dues from an email link | `/pay/...` | [dues-payments.md#pay](dues-payments.md#pay) |
| Approve an offline payment (if named approver) | `/dues-approval/[token]` | [dues-payments.md#dues-approval](dues-payments.md#dues-approval) |
| Confirm own profile from an email link | `/public/profile-update/[token]` | [public-pages.md#profile-update](public-pages.md#profile-update) |
| Donate to a campaign | `/public/donate/[id]` | [foundation-giving.md#donate](foundation-giving.md#donate) |
| Sign up as a volunteer | `/public/volunteer/[token]` | [public-pages.md#volunteer](public-pages.md#volunteer) |
| Register for an event, open own badge | `/register/[slug]`, `/badge` | [events.md](events.md) |
| Unsubscribe from broadcast email | `/unsubscribe/[token]` | [communication.md#unsubscribe](communication.md#unsubscribe) |
| Club and district public websites | separate sites | [websites.md](websites.md) |
| Public pages and legal pages | `/`, `/projects`, `/privacy-policy` and others | [public-pages.md](public-pages.md) |

A current club executive can also use `/exec-signin` to get temporary Club Admin access. See [auth-account.md#exec-signin](auth-account.md#exec-signin).

## What the role can see and do in the mobile app

The app (`row/mobile`, Flutter) calls `/api/mobile/...` and the shared routes. Screens found in `row/mobile/lib/presentation/screens`:

| Area | App screens | Related flow |
|---|---|---|
| Sign in | `login` (welcome, login, forgot and reset password), `splash`, `maintenance` | [auth-account.md](auth-account.md) |
| Home | `home`, `unified_dashboard`, `notifications`, `help` | [communication.md](communication.md) |
| Profile | `profile` (view, edit, my designations, club profile fields), `preferences`, `settings`, `security`, `privacy` | [members.md](members.md), [privacy-security.md](privacy-security.md) |
| Directory | `members`, `find_rotarian`, `club_finder`, `clubs`, `my_clubs`, `share_contact`, `friends` | [members.md](members.md) |
| Calendar and meetings | `calendar`, `attendance_qr` | [meetings-attendance.md](meetings-attendance.md) |
| Dues | `my_dues` (my membership dues, my invoices, receipt), `club_dues_pay`, `wallet` | [dues-payments.md](dues-payments.md) |
| Giving and service | `donations`, `service_hours`, `volunteers`, `youth` | [foundation-giving.md](foundation-giving.md), [projects.md](projects.md) |
| Community | `chat`, `engagement`, `anniversaries`, `participation_points`, `member_map`, `job_board`, `surveys`, `prospects`, `invite_prompts` | [engagement.md](engagement.md) |
| Events | `events_hub` (event detail, registration, badge, inbox, scanner) | [events.md](events.md) |
| Web pages inside the app | `web_view` (uses the app to web sign-on) | [auth-account.md#sso](auth-account.md#sso) |

Which tiles a member sees depends on the modules assigned to their club and district, the platform features, and the club's subscription level. When the API answers `app_subscription_required`, the app shows a full-screen lock.

## A real day

```mermaid
flowchart TD
  A["Welcome email with sign-in details"] --> B["Install the app, sign in"]
  B --> C["Login announcement, if one is active"]
  C --> D["Home: tiles for the club's modules"]
  D --> E["Notification: new announcement or event"]
  E --> F["Open it, add the event to the calendar"]
  D --> G["Meeting day: show the living QR code"]
  G --> H["Club Admin scans, attendance marked"]
  D --> I["My dues: see what is owed"]
  I --> J["Pay online through checkout, or upload offline proof"]
  J --> K["Receipt by email and in the app"]
  D --> L["Profile: update details and language"]
  D --> M["Directory: find a Rotarian"]
  D --> N["Chat, surveys, volunteering, service hours"]
  D --> O["Privacy: consent, ask for own data to be erased"]
```

1. **Join.** The Club Admin adds the member, or the Rotary.org sync brings them in. A welcome email arrives. See [members.md#new-v2](members.md#new-v2).
2. **Sign in to the app.** Email and password (`POST /api/mobile/auth/login`), or an emailed sign-in link. Two-step verification if the member or the club's policy requires it. The app registers the device for push (`member_fcm_tokens`).
3. **Choose a language.** One of the 8 UI languages, saved with `PUT /api/members/me/language`. Emails follow it.
4. **Read notices.** Announcements, events, newsletters and documents arrive as push notifications and sit in the notification feed. Birthday and anniversary greetings arrive by email and push.
5. **Attend.** Show the QR code on meeting day. Add a makeup for a missed meeting.
6. **Pay.** Open My dues, pay online or record an offline payment with proof. Get the receipt.
7. **Take part.** Answer a survey, sign up for a volunteer slot, log service hours, read highlights, chat with the club.
8. **Keep data right.** Edit the profile, or confirm it from the emailed link. Set a map pin or a business listing if wanted.
9. **Use privacy rights.** Give or withdraw consent for broadcast messages. Ask for erasure. See [privacy-security.md#privacy](privacy-security.md#privacy).

Notifications a member can receive: email (Brevo) and push (Firebase) only. No SMS and no WhatsApp.

## Things to test for this role

- A member with no admin role cannot open any `/club-admin-dashboard`, `/district-admin-dashboard`, `/ag-dashboard` or `/settings` page.
- Member API reads are limited to their own clubs. Another member's private rows (dues, makeups, service hours) are not returned.
- Blood group and family fields are empty in every response while those switches are off.
- A member without consent gets no broadcast email or push.
- Times in the app show in the member's zone while the stored value is UTC.
- Each of the 8 languages renders the home screen and one email correctly.
