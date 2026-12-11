# Public pages flows

Covers the pages an anonymous visitor can open in the admin web app: the public home and information pages, the legal pages, and the token pages reached from emails (invite, profile update, volunteer sign-up, booth sign-up, project share).

Main files: pages under `row/admin/src/app/(site)`, `row/admin/src/app/public`, `row/admin/src/app/invite`, and the legal pages at `row/admin/src/app/privacy-policy`, `terms-and-conditions`, `cookies`, `data-processing-agreement`, `refunds-and-cancellations`. API: `PublicProjectController.cs`, `PublicProjectShareController.cs`, `PublicJoinController.cs`, `ProfileUpdatesController.cs`, `VolunteersController.cs`, `BoothSignupController.cs`, `PublicBrandController.cs`.

Other public pages are documented with their area: pay pages in [dues-payments.md](dues-payments.md), donation page in [foundation-giving.md](foundation-giving.md), event pages in [events.md](events.md), the website finder in [websites.md](websites.md), sign-in pages in [auth-account.md](auth-account.md).

Rules for public forms: anonymous write routes are rate limited per IP (`public-form`), use a honeypot field and a minimum fill time, and store consent with its date. Token pages work by the token alone and show nothing if the token is wrong or expired.

```mermaid
flowchart TD
  V["Visitor"] --> H["Home /"]
  H --> A["About, leaders, governors, committee"]
  H --> P["Projects gallery /projects"]
  H --> W["Website finder /websites"]
  H --> L["Legal: privacy, terms, cookies, DPA, refunds"]
  H --> S["Sign in /login"]
  E["Email or shared link"] --> T{"Token page"}
  T --> I["Invite RSVP /invite/token"]
  T --> U["Profile update /public/profile-update/token"]
  T --> N["Volunteer sign-up /public/volunteer/token"]
  T --> J["Project share /public/project/id"]
  B["Booth QR"] --> G["District sign-up /public/booth"]
  G --> Q["Super Admin reviews in Booth sign-ups"]
```

## home

- **Purpose:** The public landing page of the web app.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/`.
- **Happy path:** read the page and follow a link: "Know More About Rotary", "Explore Our Projects", "District & Club Websites", or sign in.
- **Data created or changed:** none.
- **Other modules affected:** `projects`, `websites`, `login`. The public site can be switched off with the `site.public` feature.
- **Notifications sent:** none.

## about-us

- **Purpose:** The About page. A second copy is reachable inside the Super Admin area at `/admin/about-us`.
- **Who uses it:** Anonymous visitors, Super Admin.
- **Entry points:** `/about-us`, `/admin/about-us`.
- **Happy path:** read the page, follow "Explore Our Projects" or "Contact Us".
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## contact-us

- **Purpose:** Contact details of the platform. Also at `/admin/contact-us`.
- **Who uses it:** Anonymous visitors, Super Admin.
- **Entry points:** `/contact-us`, `/admin/contact-us`.
- **Happy path:** read the contact details and follow the links. The page has no form and no API call in the inventory.
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## cookies

- **Purpose:** The cookie policy.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/cookies`, footer link.
- **Happy path:** read the page.
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## privacy-policy

- **Purpose:** The privacy policy.
- **Who uses it:** Anonymous visitors. Linked from every public form.
- **Entry points:** `/privacy-policy`, footer link.
- **Happy path:** read the page, follow "Contact Us" for questions.
- **Data created or changed:** none.
- **Other modules affected:** `privacy` (the policy describes those rights).
- **Notifications sent:** none.

## terms-and-conditions

- **Purpose:** The terms of service.
- **Who uses it:** Anonymous visitors. Linked from every public form and pay page.
- **Entry points:** `/terms-and-conditions`, footer link.
- **Happy path:** read the page. It links to the privacy policy, refunds and contact pages.
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## refunds-and-cancellations

- **Purpose:** The refund and cancellation policy for payments.
- **Who uses it:** Anonymous visitors, payers.
- **Entry points:** `/refunds-and-cancellations`, linked from the terms and contact pages.
- **Happy path:** read the page.
- **Data created or changed:** none.
- **Other modules affected:** pay pages link here.
- **Notifications sent:** none.

## data-processing-agreement

- **Purpose:** The data processing agreement offered to districts and clubs.
- **Who uses it:** Anonymous visitors, district officers. Linked from Settings > Tenants.
- **Entry points:** `/data-processing-agreement`.
- **Happy path:** read the page.
- **Data created or changed:** none.
- **Other modules affected:** `tenants`.
- **Notifications sent:** none.

## tutorial

- **Purpose:** A getting-started page with links to the app and the legal pages. Also at `/admin/tutorial`.
- **Who uses it:** Anonymous visitors, new users, Super Admin.
- **Entry points:** `/tutorial`, `/admin/tutorial`.
- **Happy path:** read the steps, press "Download App" or "Find a Club Website".
- **Data created or changed:** none.
- **Other modules affected:** `download`, `websites`.
- **Notifications sent:** none.

## download

- **Purpose:** The page that points to the mobile app in the stores.
- **Who uses it:** Anonymous visitors, members.
- **Entry points:** `/download`.
- **Happy path:** open the page and follow the store link for the device. The page has no actions or API calls in the inventory, so its content was not confirmed further.
- **Data created or changed:** none.
- **Other modules affected:** the mobile app.
- **Notifications sent:** none.

## our-leaders

- **Purpose:** A public page of leaders with a biodata PDF and a video introduction for each.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/our-leaders`.
- **Happy path:** read the page, open "Biodata (PDF)" or "Video introduction".
- **Data created or changed:** none. No API call in the inventory: the content is in the page.
- **Other modules affected:** none.
- **Notifications sent:** none.

## district-governors

- **Purpose:** A public page about district governors.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/district-governors`.
- **Happy path:** read the page and follow its links.
- **Data created or changed:** none. No API call in the inventory. Whether it shows the records kept in Settings > District Governor was not confirmed.
- **Other modules affected:** `district-governor` (Super Admin).
- **Notifications sent:** none.

## regional-leaders

- **Purpose:** A public directory of Rotary's regional leaders with contact details.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/regional-leaders`.
- **Happy path:** read the directory. Content is in the page component (`components/pages/regional-leaders`).
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## international-national

- **Purpose:** A public list of official Rotary sites, grouped as International, National and Fellowship.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/international-national`.
- **Happy path:** read the list and open an outside site.
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## committee

- **Purpose:** A public page listing the advisors and the web committee behind the platform.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/committee`.
- **Happy path:** read the page. Content is fixed in the page.
- **Data created or changed:** none.
- **Other modules affected:** none.
- **Notifications sent:** none.

## prospective-member

- **Purpose:** A three-step public enquiry form for someone who wants to join a club: your details, your district and club, confirm.
- **Who uses it:** Anonymous visitors.
- **Entry points:** `/prospective-member`.
- **Happy path:** 1. Enter your details. 2. Choose the district and club. 3. Confirm and press "Submit enquiry".
- **Data created or changed:** expected: a prospect for the chosen club (`potential_members` or `contacts`). The submit call was not found in the page file and the inventory lists no API call for this page, so this was not confirmed.
- **Other modules affected:** `rotary-network`, `contacts`.
- **Notifications sent:** expected: new-prospect notice to the club. Not confirmed.

## invite

- **Purpose:** The guest RSVP page behind a member's personal invite link.
- **Who uses it:** A guest invited by a member. Feature `contacts_growth`.
- **Entry points:** `/invite/[token]`.
- **Happy path:** 1. Open the link and read the event. 2. Enter name and contact details, tick consent. 3. Submit the RSVP (`POST /api/public/invite/{token}/rsvp`).
- **Data created or changed:** `contacts` (the guest), `member_invite_links` (use recorded).
- **Other modules affected:** `contacts`, `rotary-network`, `upcoming-events`.
- **Notifications sent:** new-prospect notice to the club's chosen members (settings in `prospect_notify_settings`).

## profile-update

- **Purpose:** The page a member opens from the "please check your profile" email.
- **Who uses it:** A member, without signing in. The token identifies them.
- **Entry points:** `/public/profile-update/[token]`.
- **Happy path:** 1. Open the link. 2. Correct the fields, or press "Everything is correct". 3. "Save my profile" (`POST /api/public/profile-update/{token}`).
- **Data created or changed:** `member_master_profile`, `member_address_details`, `profile_update_requests` (marked answered).
- **Other modules affected:** `profile-updates`, `membership`.
- **Notifications sent:** none.

## volunteer

- **Purpose:** The public sign-up page of a volunteer sheet.
- **Who uses it:** Anyone with the share link.
- **Entry points:** `/public/volunteer/[token]`.
- **Happy path:** 1. Open the link and read the slots. 2. Pick a slot. 3. Enter name and email and tick consent. 4. "Sign me up" (`POST /api/public/volunteers/{token}/signup`).
- **Data created or changed:** `volunteer_signups`.
- **Other modules affected:** `volunteers`.
- **Notifications sent:** reminder and thank-you emails later, as set on the sheet.

## project

- **Purpose:** The public share page of one project, with its photos.
- **Who uses it:** Anyone with the link.
- **Entry points:** `/public/project/[projectId]`.
- **Happy path:** open the link (`GET /api/public/projects/{projectId}`), browse the photos, press Download for an image.
- **Data created or changed:** none.
- **Other modules affected:** project modules.
- **Notifications sent:** none.

## booth

- **Purpose:** The public sign-up form a governor-elect fills at a booth to sign their district up.
- **Who uses it:** Governors-elect. No sign-in.
- **Entry points:** `/public/booth`.
- **Happy path:** 1. The page loads the plan and member band options (`GET /api/public/booth/options`). 2. Fill the district, contact and plan. 3. Submit (`POST /api/public/booth/signups`). 4. Nothing else happens until a Super Admin marks the sign-up paid in `booth-signups`.
- **Data created or changed:** a booth sign-up record (table name not confirmed).
- **Other modules affected:** `booth-signups`, `tenants`, `planning`.
- **Notifications sent:** none at sign-up. The launchpad email follows when the Super Admin sets the district up.
