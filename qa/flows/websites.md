# Website flows

Covers the public club website, the public district website, how a club buys and gets its site, the content pages behind both sites, and the Super Admin tools.

Main files: `row/api/Controllers/ClubWebsitesController.cs`, `WebsiteBillingController.cs`, `ClubWebsitePublicController.cs`, `ClubWebsitePublicDataV2Controller.cs`, `DistrictWebsitesController.cs`, `DistrictWebsitePublicDataController.cs`, `WebsitePagesController.cs`, `WebsiteExtrasController.cs`, `WebsiteLanguagesController.cs`, `WebsiteDataModulesController.cs`, `TrainingAppointmentController.cs`, `ClubStoriesController.cs`, `row/api/Services/ClubWebsiteActivationService.cs`, `WebsiteProvisioningBackgroundService.cs`, `DnsPointingChecker.cs`, and the site code in `row/club-website` and `row/district-website`.

How the sites work: both public sites are static front ends that read the ROW public API. The club site is one build with themes. The district site has 7 designed themes and one is chosen per district. A host such as `d<number>.` is routed to the district build.

```mermaid
flowchart TD
  A["Club Admin: Website purchase wizard"] --> B["Quote and subdomain check"]
  B --> C["Create order, pay through checkout"]
  C --> D["Order paid: flow website"]
  D --> E["Background provisioning sets up the site"]
  E --> F["Activation email to the club"]
  F --> G["Club Admin fills Website Data"]
  G --> H["Public club website reads the public API"]
  S["Super Admin: Club Websites"] --> E
  S --> T["Start trial and notify"]
  E --> R["Renewal reminders before expiry"]
```

## my-club-website

- **Purpose:** The club's website home in the admin: status, address, expiry, and a training session booking.
- **Who uses it:** Club Admin. Module key `website_data`.
- **Entry points:** Club Website > My Club Website, route `/club-admin-dashboard/my-club-website`.
- **Happy path:** 1. See whether the site is live, on trial or expired. 2. Open the content editor (`website-data`). 3. "Request a Training Date" books a slot (`POST /api/training-appointments/book`). 4. Reschedule if needed. 5. "Join Zoom" on the day.
- **Data created or changed:** `website_training_appointments`.
- **Other modules affected:** `website-data`, `website-purchase`, `club-websites`.
- **Notifications sent:** booking confirmation email (not confirmed in code).

## website

- **Purpose:** Short link. `/club-admin-dashboard/website` redirects to `/club-admin-dashboard/my-club-website`.
- **Who uses it:** Club Admin.
- **Entry points:** `/club-admin-dashboard/website`.
- **Happy path:** open the route and land on My Club Website.
- **Data created or changed:** none.
- **Other modules affected:** `my-club-website`.
- **Notifications sent:** none.

## website-purchase

- **Purpose:** The wizard a club uses to buy or renew its website.
- **Who uses it:** Club Admin.
- **Entry points:** from My Club Website, route `/club-admin-dashboard/website-purchase`.
- **Happy path:**
  1. Choose the plan and see the quote (`GET /api/website-billing/quote`).
  2. Choose a subdomain and check it is free (`GET /api/website-billing/check-subdomain`).
  3. "Confirm & Continue", then "Continue to Payment" (`POST /api/website-billing/create-order`).
  4. Pay on the hosted page. The order is settled (flow `website`).
  5. The page polls the order status. `WebsiteProvisioningBackgroundService` sets the site up so the browser never waits.
  6. "Go to My Club Website".
- **Data created or changed:** `club_website_orders`, `club_websites`, `club_website_logs`, `payment_checkout_sessions`.
- **Other modules affected:** `my-club-website`, `club-websites`, `pay` (a pay link can be emailed to someone else: `/pay/club-website/[token]`).
- **Notifications sent:** pay link email when requested, activation email when the site is ready, renewal reminder emails (`ClubWebsiteReminderBackgroundService`).

## website-data

- **Purpose:** The content behind the public club site (and the older district content pages): about, banners, advertisements, contact details, menu, social links, theme, gallery and more.
- **Who uses it:** Club Admin, District Admin.
- **Entry points:** from My Club Website; 39 routes under `/clubs/[id]/website-data/...` (about, advertisements, banners, contact-details, menu, social-links, theme and others, each with `v2` add and edit pages) and district equivalents.
- **Happy path:** 1. Pick a content type. 2. "Add" an item, upload an image (`POST /api/clubs/{clubId}/website-data/about/upload`). 3. Save (`POST /api/clubs/{clubId}/website-data/about` and the matching route per type). 4. Toggle active, edit or delete. 5. Open the public site to check. The site cache for the club is purged on change.
- **Data created or changed:** `club_website_about`, `club_website_advertisement`, `club_website_banner`, `club_website_contact_detail`, `club_website_menu`, `club_website_submenu`, `club_website_social_link`, `club_website_theme`.
- **Other modules affected:** public club website, `website-data-modules` (which content types exist).
- **Notifications sent:** none.

## my-district-website

- **Purpose:** The content editor for the public district website.
- **Who uses it:** District Admin.
- **Entry points:** District Website > My District Website; 11 routes under `/district-admin-dashboard/my-district-website/...` (about, advertisements, banners, contact-details, extras, pages, languages and others).
- **Happy path:** 1. Open a section. 2. Add or edit an item and upload its image (`POST /api/districts/{districtId}/website-data/about`, `.../upload-image`). 3. Activate or deactivate it. 4. Build custom pages and extras. 5. Choose which languages the site offers. 6. Open the public district site to check.
- **Data created or changed:** district website content tables written by `DistrictModulesController` (website-data routes), `website_pages`, `website_media`, `website_extras`, `website_languages`, `website_translations`.
- **Other modules affected:** public district website, `district-websites`, `district-themes`.
- **Notifications sent:** none.

## club-websites

- **Purpose:** Super Admin control of every club website: add, activate, deactivate, trial, domains, pricing and training slots.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Club Websites, route `/settings/club-websites`.
- **Happy path:**
  1. "Add Website" for a club with subdomain and theme (`POST /api/admin/club-websites`).
  2. Activate (`POST /api/admin/club-websites/{id}/activate`) or deactivate.
  3. "Start Trial & Notify" for many clubs at once (`POST /api/admin/club-websites/bulk-start-trial`).
  4. For an own domain, run the domain check (`POST /api/admin/club-websites/check-domain-pointing`).
  5. Set pricing in the Settings tab.
  6. Export the list.
- **Data created or changed:** `club_websites`, `club_website_pricing`, `club_website_logs`, `club_website_orders`.
- **Other modules affected:** `my-club-website`, `website-purchase`, `themes`, `wallet` (pricing calls).
- **Notifications sent:** trial start and activation emails to the club.

## district-websites

- **Purpose:** Super Admin control of district websites and their hosting.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > District Websites, route `/settings/district-websites`.
- **Happy path:** 1. "Add Website" for a district (`POST /api/admin/district-websites`). 2. Activate, or retry a failed activation. 3. Issue the certificate. 4. Use the hosting tools ("Test Connection", "List All Subdomains", force delete a subdomain). 5. Export to Excel.
- **Data created or changed:** `district_websites`, `district_website_logs`.
- **Other modules affected:** `my-district-website`, `district-themes`.
- **Notifications sent:** none confirmed.

## district-themes

- **Purpose:** The list of district website themes, with search. Read only in the admin.
- **Who uses it:** Super Admin.
- **Entry points:** Settings > Districts tabs, route `/settings/district-themes`.
- **Happy path:** open the page and browse the themes. The page makes no API write. The theme of a district is set with its website record.
- **Data created or changed:** none on this page.
- **Other modules affected:** `district-websites`, public district site.
- **Notifications sent:** none.

## website-data-modules

- **Purpose:** Master list of the content types offered in Website Data.
- **Who uses it:** Super Admin.
- **Entry points:** menu Website Data Modules, route `/settings/website-data-modules`.
- **Happy path:** "Add Module", edit, delete or reorder (`/api/website-data-modules`, `PUT .../reorder`).
- **Data created or changed:** `website_data_module_master`.
- **Other modules affected:** `website-data`.
- **Notifications sent:** none.

## websites

- **Purpose:** The public finder of club and district websites.
- **Who uses it:** Anonymous visitors.
- **Entry points:** home page link "District & Club Websites", route `/websites`.
- **Happy path:** filter by district or name, press a site to open it. "Reset filters" clears the search.
- **Data created or changed:** none. Visits to club sites are counted in `club_website_visits` by the sites themselves.
- **Other modules affected:** `club-websites`, `district-websites`.
- **Notifications sent:** none.

## stories

- **Purpose:** Review stories that members write for the club website.
- **Who uses it:** Club Admin or the club's editor. Members write stories in the app.
- **Entry points:** `/clubs/[id]/stories`.
- **Happy path:** 1. Open a pending story. 2. Approve, "Ask for changes" or Reject (`POST /api/club-stories/{clubId}/{id}/review`). 3. Approved stories are public on the club website and can be used in bulletins.
- **Data created or changed:** `club_stories`.
- **Other modules affected:** public club website, `bulletins`.
- **Notifications sent:** none confirmed.
