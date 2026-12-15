# App Store review: recording script and reply (15 Dec 2026)

**This repo is public: never write a login, password or name of a real member in this file.** Copy the text, then replace
every [FILL ...] in App Store Connect only. Ask the owner for the logins.

Order for the iOS developer
1. Pull `main`. The new part is Settings > Delete account: after "Request sent" the app signs out to the sign-in screen.
2. Settle section C with the owner first (it may need another app change).
3. Raise the build number in `row/mobile/pubspec.yaml`, build with the same `API_BASE_URL` as the last submission, upload to TestFlight.
4. Record the video on a real iPhone (section A), then send the reply (section B) and the new build.

## A. Recording script (about 3 to 4 minutes)

Before you start
- Real iPhone on the latest iOS, with the NEW build installed from TestFlight (the build that will be submitted).
- Turn on Do Not Disturb. Delete the app first so it opens as a new install.
- Sign in with the review account. The test club should hold made-up names only: no real phone numbers or emails on screen.
- From another test login, send one harmless chat message to the review account (needed for step 7).
- Control Centre > Screen Recording. Record in one take, without cuts.

| # | Do this | Why Apple wants it |
|---|---|---|
| 1 | From the home screen, tap the ROW icon and let it open | must begin with launching the app |
| 2 | Sign-in screen: pause 3 seconds, then sign in with email and password. Accept any permission prompts | login |
| 3 | Home: scroll once slowly | main screen |
| 4 | Open the club, then the member directory, then one member | core feature |
| 5 | Open Calendar / Events and one event | core feature |
| 6 | Open one project or meeting, then Notifications | core feature |
| 7 | Menu > Chat: open the chat, send "Hello", then press and hold the OTHER person's message > Report message > Report | user content and reporting |
| 8 | Press and hold the same person's message again > Block this member > Block. Their messages disappear (a one-to-one chat closes). Then Chat > the block icon at the top > Unblock | user content and blocking |
| 9 | Menu > Settings > Delete account. Read the dialog, type DELETE, tap Continue | account deletion |
| 10 | "Request sent" > OK. The app returns to the sign-in screen. Stop recording | end of the deletion flow |

What step 9 really does: it sends a deletion REQUEST to the admins. Nothing is deleted until an admin approves it.
After recording, reject that request in the admin (Privacy requests) so the review account stays usable.

## B. Reply for App Store Connect (also paste into App Review Information > Notes)

1. Screen recording
Attached: recorded on a physical [FILL iPhone model] running iOS [FILL version]. It starts with launching the app and
shows login, the main member features, chat with message reporting and blocking, and the account deletion flow.
There is no account registration in the app: accounts are created by a club or district administrator.
There is no paid content and no purchase for members in the app.
Account deletion: Settings > Delete account. The member confirms by typing DELETE, the request goes to the club or
district administrators and the member is signed out. An administrator processes it within [FILL number] days and the
member is told by email. On completion the sign-in, profile, photos and contact details are deleted; records
that must be kept, such as attendance and dues, stay without the name.

2. Purpose and audience
ROW (Roster On Wheels) is a membership app for Rotary clubs and districts. Its users are club members and the volunteer
officers who run clubs. Clubs often keep member lists, meetings, attendance and projects in separate spreadsheets and
messages. ROW puts them in one place: members find each other, see meetings and events, follow club projects and receive
club notices; officers keep the records up to date.

3. Access
Open the app, enter the email and password below and tap Sign In. No sample files are needed.
Member account: [FILL review email] / [FILL password]
Club administrator account: [FILL test login] / [FILL password]
Main features: Home; club and member directory; calendar and events; projects; notifications; Menu > Chat;
Menu > Settings.

4. External services
- Firebase Cloud Messaging (push notifications) and Firebase Analytics (usage statistics), Google
- Brevo: sends email such as sign-in codes
- Rotary.org (Rotary International) API: club and member data for clubs that connect it
- OpenStreetMap: map images on the member map
- [FILL translation provider set on the server, or delete this line]
- ROW's own server holds the app data. [FILL: "No AI service is used in the app", only after confirming the AI assistant is off]
- Payments: no payment is offered to members in this app

5. Regions
The app works the same way in all regions. Language, currency format and time zone follow the user or club.

6. Regulated industry and protected material
The app is not in a regulated industry. [FILL: attach the written permission or licence to use the Rotary name, marks
and Rotary.org data, or explain the relationship]

7. In-App Purchase
None. Nothing can be purchased by members in the app.

## C. Settle before resubmitting
- Blocking: built on 15 Dec 2026. The server (API) must be updated BEFORE the recording, or Block fails with an error.
- Rotary permission: question 6 needs a document.
- Guideline 3.2: Apple may ask if this belongs in a private channel. Say that any Rotary club can join, if that is true.
