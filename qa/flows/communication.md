# Communication flows

Covers announcements, newsletters, documents, mass email, bulletins, greetings, web links, surveys, email settings, credits and the email and push logs.

Main files: `row/api/Controllers/AnnouncementsController.cs`, `NewslettersController.cs`, `DocumentsController.cs`, `ClubMassEmailsController.cs`, `MassEmailComposeController.cs`, `MassEmailMediaController.cs`, `ClubBulletinsController.cs`, `BulletinSubscribersController.cs`, `CommsController.cs`, `GreetingsController.cs`, `WeblinksController.cs`, `SurveysController.cs`, `EmailLogController.cs`, `PushLogsController.cs`, `CreditManagementController.cs`, `row/api/Services/EmailService.cs`, `EmailScheduledSendBackgroundService.cs`, `row/api/Services/Push/*`, `row/workers/GreetingsWorker`.

Channels: email through Brevo and in-app push through Firebase. There is no SMS and no WhatsApp. Broadcast email and push skip members who have not given consent, and suppressed addresses (`comm_suppressions`). Email sends use email credits (`club_credits`), reserved before sending and refunded on failure.

```mermaid
sequenceDiagram
  participant AD as Admin
  participant A as ROW API
  participant D as MySQL
  participant J as Background jobs
  participant F as Firebase
  participant B as Brevo
  participant M as Member app and inbox
  AD->>A: Save announcement with publish time and audience
  A->>D: announcements row, push not sent
  loop Every 60 seconds
    J->>D: Items past publish time and not sent
    J->>F: Push to members of the club or district
    F-->>M: Notification
    J->>D: Reserve email credits
    J->>B: Email if send email is on
    B-->>M: Email
    J->>D: Mark sent, write push log and email_log
  end
  B->>A: Delivery webhook
  A->>D: comm_webhook_events, opens and bounces
```

## communication

- **Purpose:** The Communication hub. Tabs for announcements, events, newsletters, documents and mass email, with counts for the year.
- **Who uses it:** Club Admin, District Admin. Module key `announcements`.
- **Entry points:** Communication > Communication; routes `/club-admin-dashboard/communication`, `/district-admin-dashboard/communication`, `/club-admin-dashboard/communication/mass-email/compose`, `/mass-email/[emailId]`.
- **Happy path:** 1. Pick a tab. 2. Add or open an item. 3. For mass email: compose, pick recipients, save as draft or send. 4. Open a sent email to see delivery and "Retry Failed".
- **Data created or changed:** see the modules below.
- **Other modules affected:** `announcements`, `upcoming-events`, `newsletters`, `documents`, `mass-emails`, `sub-groups`.
- **Notifications sent:** see each module.

## announcements

- **Purpose:** Short notices to a club or district, with an image, a publish time and reminders.
- **Who uses it:** Club Admin, District Admin. Members read them in the app.
- **Entry points:** Communication tab; routes `/clubs/[id]/announcements`, `/add`, `/[announcementId]`, `/v2/...`, and `/districts/[id]/announcements/...`.
- **Happy path:**
  1. "Add announcement". Enter title and text.
  2. Upload an image (`POST /api/clubs/{clubId}/announcements/upload`).
  3. Pick the audience and the publish date and time.
  4. "Add Reminder" if needed. Tick "send email" if wanted.
  5. Save (`POST /api/clubs/{clubId}/announcements`).
  6. Changing the publish time later resets the send so it goes out again.
- **Data created or changed:** `announcements`, `announcement_reminders`, `announcement_push_log`, `announcement_reminder_push_log`, `email_log`.
- **Other modules affected:** the app notification feed, `email-log`, `push-logs`, credits.
- **Notifications sent:** push at publish time (`AnnouncementPushBackgroundService`), push at each reminder (`ReminderPushBackgroundService`), email when chosen (`EmailScheduledSendBackgroundService`).

## newsletters

- **Purpose:** Publish a newsletter as a file or link to a club or district.
- **Who uses it:** Club Admin, District Admin. Members read it in the app.
- **Entry points:** Communication tab; routes `/clubs/[id]/newsletters`, `/add`, `/[newsletterId]`, `/v2/...`, and district equivalents.
- **Happy path:** 1. "Add newsletter". 2. Choose the attachment type and upload (`POST /api/clubs/{clubId}/newsletters/upload`). 3. Set the publish time and audience. 4. Save (`POST /api/clubs/{clubId}/newsletters`).
- **Data created or changed:** `newsletters`, `newsletter_push_log`.
- **Other modules affected:** club and district websites, `email-log`.
- **Notifications sent:** push at publish time (`NewsletterPushBackgroundService`). Email when chosen.

## documents

- **Purpose:** Share documents with members, with an access type.
- **Who uses it:** Club Admin, District Admin. Members open them in the app.
- **Entry points:** Communication tab; routes `/clubs/[id]/documents`, `/add`, `/[documentId]`, `/v2/...`, and district equivalents.
- **Happy path:** 1. "Add document". 2. Upload the file (`POST /api/clubs/{clubId}/documents/upload`). 3. Set the access type and date. 4. Save (`POST /api/clubs/{clubId}/documents`).
- **Data created or changed:** `club_documents`, `document_push_log`.
- **Other modules affected:** the app documents screen.
- **Notifications sent:** push when published (`DocumentPushBackgroundService`).

## mass-emails

- **Purpose:** Send an email to members, sub groups, contacts or chosen people, and follow delivery.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** Communication > mass email; routes `/clubs/[id]/mass-emails`, `/compose`, `/[emailId]`, and `/districts/[id]/mass-emails/...`.
- **Happy path:**
  1. "Compose email". Write subject and body. Use a template or add a signature.
  2. Pick the recipient type and attach files.
  3. "Save as Draft" (`POST /api/clubs/{clubId}/mass-emails`) or send (`POST .../mass-emails/{id}/send`).
  4. Credits are reserved for the number of recipients.
  5. Open the sent email to see delivered, opened and failed.
  6. "Retry failed" or "Resend to" people who did not open (`POST .../mass-emails/{id}/resend-non-openers`).
- **Data created or changed:** `club_mass_emails`, `club_mass_email_recipients`, `mass_email_templates`, `mass_email_attachments`, `mass_email_signatures`, `club_credits`, `club_credit_usage_history`, `email_log`.
- **Other modules affected:** `comms-settings` (sender, suppressions), `email-log`, `club-email-credits`, `member-lists`.
- **Notifications sent:** the email itself. Brevo's webhook updates delivery state (`POST /api/webhooks/brevo`).

## bulletins

- **Purpose:** A club bulletin built from sections (speakers, events, stories), sent to members and outside subscribers.
- **Who uses it:** Club Admin.
- **Entry points:** from mass email ("Bulletins"); routes `/clubs/[id]/bulletins`, `/clubs/[id]/bulletins/[bulletinId]`, `/clubs/[id]/bulletins/subscribers`.
- **Happy path:** 1. Create a bulletin (`POST /api/clubs/{clubId}/bulletins`). 2. Order the sections with "Move up" and "Move down". 3. Preview (`POST .../bulletins/preview`). 4. "Save draft" or Send (`POST .../bulletins/{id}/send`). 5. Open "Opens, clicks and resend". 6. Manage outside subscribers.
- **Data created or changed:** `club_bulletins`, `club_bulletin_deliveries`, `club_bulletin_subscribers`.
- **Other modules affected:** `speakers`, `upcoming-events`, `stories`, `engagement` (highlights).
- **Notifications sent:** the bulletin email.

## quick-links

- **Purpose:** The district's shortcut page to mass email, sub groups and other everyday tools.
- **Who uses it:** District Admin.
- **Entry points:** Communication > Quick Links; routes `/district-admin-dashboard/quick-links`, `/quick-links/mass-email`, `/mass-email/compose`, `/mass-email/[emailId]`, `/quick-links/sub-groups/...`.
- **Happy path:** 1. Open Quick Links. 2. Compose a district mass email with templates, signature and attachments. 3. Send (`POST /api/districts/{districtId}/mass-emails/{id}/send`). 4. Maintain district sub groups.
- **Data created or changed:** `club_mass_emails` (district rows), `mass_email_templates`, `sub_groups`.
- **Other modules affected:** `mass-emails`, `sub-groups`, `contacts`.
- **Notifications sent:** the email itself.

## comms-settings

- **Purpose:** Email settings for a club or district: sender profile, own sending domain, templates and the suppression list.
- **Who uses it:** Club Admin, District Admin. Feature `communication`.
- **Entry points:** Settings > Email Settings; routes `/club-admin-dashboard/comms-settings`, `/district-admin-dashboard/comms-settings`.
- **Happy path:** 1. "Save sender profile" (`PUT /api/{scope}/{id}/comms/settings`). 2. "Add domain" and "Check DNS" until verified. 3. "New template", optionally Translate, "Save template". 4. Remove an address from the suppression list when the person asks to receive email again.
- **Data created or changed:** `comm_settings`, `comm_sender_domains`, `comm_templates`, `comm_suppressions`.
- **Other modules affected:** every email this club or district sends, `unsubscribe`.
- **Notifications sent:** none (a test "Send again" may send one email).

## unsubscribe

- **Purpose:** The public page behind the unsubscribe link in every broadcast email.
- **Who uses it:** Any email recipient.
- **Entry points:** `/unsubscribe/[token]`.
- **Happy path:** open the link. The page calls `POST /api/public/comms/unsubscribe/{token}` and confirms.
- **Data created or changed:** `comm_suppressions`, `member_channel_consents`.
- **Other modules affected:** all later broadcast emails skip this address.
- **Notifications sent:** none.

## greetings

- **Purpose:** Birthday and anniversary greeting settings for a club or a district.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** club and district pages; routes `/clubs/[id]/greetings`, `/districts/[id]/greetings`.
- **Happy path:** 1. Switch greetings on. 2. Choose channels and the message. 3. Save (`PUT /api/clubs/{clubId}/greetings`). 4. `GreetingsWorker` runs daily and sends to members whose day it is, in the district's local date.
- **Data created or changed:** greeting settings per club and district, `greeting_send_log`, `club_credits`.
- **Other modules affected:** credits (one per send unless switched off), `anniversaries`.
- **Notifications sent:** greeting by email and push. A member covered by both club and district gets one from each.

## weblinks

- **Purpose:** Useful links shown to members in the app and on dashboards.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** `/clubs/[id]/weblinks`, `/districts/[id]/weblinks`.
- **Happy path:** "Add Weblink" with title and URL, save (`POST /api/clubs/{clubId}/weblinks`). Toggle active, edit or delete.
- **Data created or changed:** `weblinks`.
- **Other modules affected:** the app web links screen.
- **Notifications sent:** none.

## surveys

- **Purpose:** Surveys and polls for members of a club or district.
- **Who uses it:** Club Admin, District Admin write. Members answer in the app.
- **Entry points:** Communication > Surveys (hidden by default); routes `/club-admin-dashboard/surveys`, `/surveys/[surveyId]`, and district equivalents.
- **Happy path:** 1. Create a survey (`POST /api/{scope}/{id}/surveys`). 2. "Add a question" and order them. 3. Publish (`.../surveys/{surveyId}/publish`). 4. Members in the audience answer in the app. 5. Read results, "Download CSV". 6. "Close now".
- **Data created or changed:** `surveys`, `survey_questions`, `survey_responses`, `survey_answers`, `survey_notifications`.
- **Other modules affected:** the app surveys screen.
- **Notifications sent:** a notice to the audience on publish (recorded in `survey_notifications`; the channel was not confirmed).

## email-log

- **Purpose:** The log of every email sent for a club, a district or the platform, with status.
- **Who uses it:** Club Admin, District Admin, Super Admin.
- **Entry points:** `/club-admin-dashboard/email-log`, `/district-admin-dashboard/email-log`, Super Admin menu Email Log `/settings/email-log`.
- **Happy path:** filter by date, type and status, search an address, export (`GET /api/email-log/{base}`, `/summary`, `/export`).
- **Data created or changed:** none. Reads `email_log`. Secrets in emails are masked in the log.
- **Other modules affected:** all email senders write here.
- **Notifications sent:** none.

## push-logs

- **Purpose:** The log of push notifications: recent sends and stuck items, with a manual send.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Push Logs, route `/settings/push-logs`.
- **Happy path:** open "Recent" and "Stuck". Press send now for a stuck item (`POST /api/admin/push-logs/send-now`).
- **Data created or changed:** push log tables (`announcement_push_log`, `event_push_log`, `newsletter_push_log`, `document_push_log`, `project_push_log`).
- **Other modules affected:** all push senders. `PushLogCleanupBackgroundService` trims old rows.
- **Notifications sent:** the push, when "send now" is used.

## club-email-credits

- **Purpose:** Add, edit or deduct email credits for clubs, and see usage.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Club Email Credits, route `/settings/club-email-credits`.
- **Happy path:** 1. Pick district and club. 2. "Add Credit" with amount and validity (`POST /api/credit-management`). 3. Edit, deduct (`.../{id}/deduct`) or delete. 4. Download the list.
- **Data created or changed:** `club_credits`, `club_credit_offline_log`, `club_credit_usage_history`.
- **Other modules affected:** `mass-emails`, `greetings`, scheduled emails, `wallet`. Expired credits are closed by `CreditExpiryBackgroundService`.
- **Notifications sent:** none confirmed.

## district-email-credits

- **Purpose:** The same credit screen for districts.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > District Email Credits, route `/settings/district-email-credits`.
- **Happy path:** same steps as `club-email-credits`, for a district.
- **Data created or changed:** `club_credits` (district rows), `club_credit_offline_log`.
- **Other modules affected:** district mass email and greetings.
- **Notifications sent:** none confirmed.

## email-credits

- **Purpose:** Short link. `/settings/email-credits` redirects to `/settings/club-email-credits`.
- **Who uses it:** Super Admin.
- **Entry points:** `/settings/email-credits`.
- **Happy path:** open the route and land on club email credits.
- **Data created or changed:** none.
- **Other modules affected:** `club-email-credits`.
- **Notifications sent:** none.

## credit-management

- **Purpose:** Short link. `/settings/credit-management` redirects to `/settings/wallet?view=offline`.
- **Who uses it:** Super Admin.
- **Entry points:** `/settings/credit-management`.
- **Happy path:** open the route and land on the wallet page, offline credits view.
- **Data created or changed:** none.
- **Other modules affected:** `wallet`.
- **Notifications sent:** none.
