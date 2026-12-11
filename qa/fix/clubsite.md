# Club website fixes (11 Dec)

Only `row/club-website` was changed. Nothing committed, nothing deployed, nothing sent to the test site.

| Case | Result | Files changed | Test added | Local proof |
|---|---|---|---|---|
| DEEP-COM-WCD-06 (contact details not on the Gold site, empty "Find us") | Partly fixed. The empty "Find us" heading is fixed. Showing the saved email and phone is NOT changed: it is an owner decision (see below). | `src/layouts/SiteGold.jsx` | none (markup only) | Gold theme, club 31753, local API on 5087: footer "Find us" heading visible with nothing under it before, hidden after; shown again when the club has a social link. Screenshots: `qa/evidence/website-data/DEEP-COM-WCD-06-footer-before.png`, `...-footer-after.png` |
| DEEP-COM-WLN-04 (search title and description only on the share-bot page) | Fixed for browsers and for crawlers that run JavaScript (Googlebot does). | `src/shared/rotaryPage.js`, `src/shared/websiteExtras.js`, `src/api/clubService.js`, `src/App.jsx` | `src/shared/websiteExtras.test.js` (siteSearchText) | Home page title "ROW Test Club" -> "QA_TEST_ search title"; meta description "ROW Test Club. The club's projects..." -> "QA_TEST_ search description"; /about keeps its own title "About" and gets the saved description; back to home by a menu click shows the saved title again. Script text in the title did not run. |

## What was wrong

**WCD-06.** Two separate things.
1. The Gold theme reads the contact correctly (`about.contacts[].email / .phone` from `/api/public/club/{id}/v2/about`, same as the classic theme). Nothing arrives because `src/lib/http.js` removes every phone and email field, and the whole `contacts` list, from every API answer, for all 13 themes. That is deliberate: `row/ROW-CHANGES.md`, "Club website replaced (2026-11-17)", owner decision "keep contact details hidden". So no theme shows the saved contact, not only Gold.
2. The footer "Find us" column holds only the club's social links. With no social links the heading was drawn over an empty column. Now the column is hidden until there is a link.

**WLN-04.** The site never asked for the saved text. `index.html` has the fixed title "Rotary Club"; at run time the title was always the club name and the description a fixed sentence. The saved text was read only by the API's link-preview page. Now the site reads `/api/public/website-languages/club/{id}` once per page load and uses the same rule as the preview page: the saved search title on the home page, the saved description on every page. With nothing saved the old title and description stay.

## What a client-rendered site can and cannot do

- Can: set the title and description in the browser. People see it in the tab; Google reads it because Googlebot runs the page's JavaScript.
- Cannot without a server change: put the text in the first HTML answer. A crawler that does not run JavaScript still gets "Rotary Club" and no description. Fixing that needs the server to write the tags into `index.html` per host (an IIS / API change, not in this folder).
- Not done on purpose: sending Googlebot to the link-preview page. That page lives on the API host and jumps straight back to the club site, so Google would be given a different page from the one people see.

## Checks

`package.json` has only dev / build / preview: no typecheck, lint or test script.
- `node --test src/shared/websiteExtras.test.js`: tests 7, pass 7, fail 0.
- `npx vite build --outDir C:/rowfix/clubsite-dist`: built in 1.46s, no errors (the project's own `dist/` was not touched).

## Owner decisions

- Show the contact a club saves under Website Data > Contact details on its public site? Today the site hides all phone and email fields by the 17 Nov decision, while the admin screen lets the club save one. If yes, the change is small: let the `contacts` list of the About answer through the filter in `src/lib/http.js` (members' phones and emails elsewhere stay hidden). All themes already have the place for it.

## Not sure / left

- The saved-text proof replaced the public feed's answer in the browser (the local copy has no saved search text for club 31753; nothing was written to the database). The real local feed was called and has the same field names.
- A title containing markup is cleaned by the site's existing text filter before use, so "<script>..." typed into the title is dropped from the tab title.
- Other themes' footers were not checked for empty headings.
- `README.md` "Known gap" line about link previews is out of date; not edited.
