# Missing files and server items behind the 44 "server or data" bugs

Checked 11 Dec 2026, read-only. Requests made: test site about 60, rosteronwheels.com 38, legacy host 36, all one at a
time. No database writes (SELECT only on row_production). Nothing under `row/` was changed.

## Short answer

- 35 distinct picture files are missing behind 37 picture bugs. All 35 still answer 404 on the test site today.
- Every one belongs to a record made **before ROW's server existed** (June to October 2026, weblinks from 2025), in the
  test district (district id 1 = 5656, club id 1 = Thane City View), which was imported from RIZones. The database rows
  came across; the files did not. The URL building in ROW's code is right for all of them.
- None of the 35 files is on the live ROW site or the legacy host (all sampled requests 404). They are not on this PC.
- The only place they can still be is the RIZones media root. RIZones' own config names it:
  `D:\inetpub\vhosts\rotaryindia.org\httpdocs` (`reference/.../appsettings*.json`, `Media:WebRoot`). `rotaryindia.org`
  resolves to the same IP as ROW's server (163.128.34.90), so that folder is most likely **on the same machine**. I did
  not request anything from rotaryindia.org (project rule: no connection to RIZones servers), so this is not confirmed.
- OCV documents: same cause. 179 of 181 were uploaded between 2021 and 1 Sep 2026 (before ROW's server); the 2 that
  work were uploaded on ROW on 25 Nov 2026.
- BUG-247 is counted in the "broken pictures" group but is not a missing file (see the end).

## How ROW serves these files

- Browser asks `https://test.rosteronwheels.com/Documents/...` or `/uploads/...`.
- The site root web.config rewrites `/uploads`, `/Documents`, `/tempdocument` to the `api` application
  (`row/deploy/iis/root-site.web.config` lines 25-27).
- The API serves them from its web root: `<site root>\api\wwwroot\` unless `Media:WebRoot` is set on the server
  (`row/api/Program.cs` lines 8-25). If `Media:RedirectBaseUrl` is set, a file not on disk is redirected (302) to
  that host (`Program.cs` lines 1066-1094). On the test server a missing file answers 404, not 302, so
  `Media:RedirectBaseUrl` is not set there. There is no separate uploads site: one disk folder, the API's web root.
- So a file `/Documents/X/y.jpg` must be at `<api web root>\Documents\X\y.jpg`.

## Table per folder

Status columns: test = test.rosteronwheels.com, live = rosteronwheels.com, legacy = rotaryindiaapi.rosteronwheels.com
(same path, HEAD). "RIZones root" = `D:\inetpub\vhosts\rotaryindia.org\httpdocs`, not checked.

| Folder | Missing | Sample URL | Code that builds the URL / disk folder expected | Stored value in DB | test / live / legacy | Bugs |
|---|---|---|---|---|---|---|
| `/uploads/advertisement/` | 3 | `/uploads/advertisement/d3464c55-9aa6-4aa7-b033-11f1a04ff557.png` | `ClubAdvertisementService.cs` 42, 173: `wwwroot\uploads\advertisement\` | bare file name. `club_website_advertisement` ids 154 (club 1), 282, 285 (district 1); created Jun to Sep 2026 | 404 / 404 / 404 | 275 276 279 286 293 |
| `/uploads/banner/` | 4 | `/uploads/banner/fbfdcdb4-8d69-49b8-94cf-1403e92dc6f5.png` | `ClubBannerService.cs` 31, 156: `wwwroot\uploads\banner\` | bare file name. `club_website_banner` ids 190, 191 (club 1), 287, 292 (district 1); Jun to Aug 2026 | 404 / 404 / 404 | 277 278 280 287 294 |
| `/Documents/Weblink/Group1/` | 4 | `/Documents/Weblink/Group1/18022025071646PM_2037690.png` | `WeblinkService.cs` 36-37, 422: `wwwroot\Documents\Weblink\Group<club or district id>\` | bare file name. `weblinks` ids 100, 101 (club 1), 175, 176 (district 1); created Jan to Jul 2025 | 404 / 404 / 404 | 274 292 |
| `/Documents/announcement/Group1/` | 2 | `/Documents/announcement/Group1/announcement-1793342705660_8c34a51530102026121508PM.jpg` | `AnnouncementService.cs` 49-50, 357: `wwwroot\Documents\announcement\Group<id>\` | bare file name. `announcements` ids 1387, 1388; 30 Oct 2026 ("test ann", "web announcemt30") | 404 / 404 / 404 | 250 |
| `/Documents/Event/Group1/`, `Group2/`, `Group2765/` | 5 | `/Documents/Event/Group2765/event-1787203068993_9a8d76fc20082026104748AM.png` | `UpcomingEventService.cs` 50-51, 398: `wwwroot\Documents\Event\Group<id>\` | ids 2267, 2915: bare name (Group1). ids 2249, 2268, 2917: **full path stored with an old group number** (`/Documents/Event/Group2765/...`, `/Documents/Event/Group2/...`): 2765 and 2 are RIZones group ids of this club and district. Aug to Oct 2026 | 404 / 404 / 404 | 267 268 269 291 |
| `/Documents/directory/` | 3 | `/Documents/directory/5b63ecec-3959-452f-af1b-1d89b2cc4b57.jpg` | `MemberService.cs` 297-298, 1024: `wwwroot\Documents\directory\` | full path `/Documents/directory/<guid>`. `member_master_profile` ids 2190, 2192, 2199 (team accounts) | 404 / 404 / 404 | 259 281 285 |
| `/Documents/gallery/Group1/2026_27/Album<n>/` | 9 (8 albums) | `/Documents/gallery/Group1/2026_27/Album313/5537a7e4-720e-4745-b30a-516f6b9cec43.png` | `ProjectService.cs` 193, 493, 1008-1014: `wwwroot\Documents\gallery\Group<clubId>\<year>\Album<projectId>\` | bare file name. `rotary_project_photos_2026_27` ids 636, 779, 787, 941, 942, 945, 946, 947, 948; projects 344, 419, 426, 313, 297, 393, 332, 302 (made Jul to Oct 2026; six photo rows were re-written on 10 Dec when the project was saved again, same file names) | 404 / 404 / 404 | 255 256 257 258 260 261 262 264 265 266 271 272 273 |
| `/Documents/pastpresidents/Group1/` | 1 | `/Documents/pastpresidents/Group1/pp_image_cropper_138253B8-...41PM.jpg` | `PastPresidentService.cs` 36, 304 | bare file name. `past_presidents` id 193 ("Testing nukesh"), photo set 30 Jul 2026 | 404 / 404 / 404 | 263 |
| `/Documents/DistrictCommittee/Group2/` | 2 | `/Documents/DistrictCommittee/Group2/038c2b79-a896-4a3d-a2f1-f79c9c0a243a.jpg` | `DistrictModulesController.cs` 5585, 5660: `wwwroot\Documents\DistrictCommittee\Group<club or district id>\` | **full path stored with old group number 2**. `district_committee_member` ids 176 ("zys"), 178 ("test"); Jul 2026 | 404 / 404 / 404 | 282 |
| `/Documents/DistrictEvent/1/` | 1 | `/Documents/DistrictEvent/1/cc180c58-e54a-44c5-aae5-d387ad3f7783.jpg` | `DistrictModulesController.cs` 1782, 1959: `wwwroot\Documents\DistrictEvent\<districtId>\` | bare file name. photo row 543, project 299 ("sssssssssss"), 1 Jul 2026 | 404 / 404 / 404 | 283 |
| `/Documents/DistrictProject/1/` | 1 | `/Documents/DistrictProject/1/574c1be3-85b5-4bee-ab22-f0489951ede9.jpg` | `DistrictModulesController.cs` 1402, 1758: `wwwroot\Documents\DistrictProject\<districtId>\` | bare file name. photo row 630, project 338 ("okkkk"), 10 Jul 2026 | 404 / 404 / 404 | 289 |
| **Total** | **35** | | | | | **37 bugs** |

The full list of the 35 paths is at the end of this file.

### What closes each folder

For every folder the choice is the same, because the cause is the same:

1. **Copy the files on the server** (closes all 37 picture bugs if the files are still in the RIZones root): on the
   server, copy these folders from `D:\inetpub\vhosts\rotaryindia.org\httpdocs\` into the ROW API web root
   (`<test site root>\api\wwwroot\`), keeping the same sub-folder names, without overwriting files that already exist:
   `uploads\advertisement`, `uploads\banner`, `Documents\Weblink`, `Documents\announcement`, `Documents\Event`,
   `Documents\directory`, `Documents\gallery`, `Documents\pastpresidents`, `Documents\DistrictCommittee`,
   `Documents\DistrictEvent`, `Documents\DistrictProject`, `Documents\OCV`.
   Only this club and district are needed (ROW has no other RIZones content), so copying whole folders is more than
   needed; the 35 paths below plus `Documents\OCV\Group1\` are enough. Whether RIZones used the same folder names
   (for example `Group1` or `Group2765` for this club) can only be seen on the server disk. The Event and
   DistrictCommittee rows above suggest the old folders were named by the old group numbers (2765, 2).
   This needs the RIZones team's agreement, since it reads their site's folder.
2. **Or delete / clear the dead rows** (data fix, needs the owner's OK since it writes to production): the 35 files
   belong to test entries, so clearing the picture field or deleting the test record closes the bug without any file.
   Ids are in the table. Candidates that are plainly test entries: advertisements 154, 282, 285; banners 190, 191, 287,
   292; weblinks 101 ("TEST weblink"); announcements 1387, 1388; events 2249 ("TestEvent3"), 2915; past president 193;
   committee members 176, 178; projects 297, 299, 302, 313, 332, 338, 344, 393, 419, 426.
3. **No code change closes these.** The URL building is right. Not recommended: setting `Media:RedirectBaseUrl` to the
   RIZones host would make ROW depend on RIZones.

## Real data or tester leftovers

- QA_TEST_ records, or records made by this QA run and removed in cleanup: **0 of 35**.
- All 35 are in the imported test district (5656 / Thane City View), created by the team's own accounts
  (ids 1, 2058, 2059, 2060, 2063, 2190, 2195, 2196, 2199) or by RIZones-era users.
- Plain test entries by title or content: about 27 files (ads, banners, announcements, test projects, committee
  "zys" / "test", past president "Testing nukesh", event "TestEvent3", weblink "TEST weblink").
- Entries with real-looking titles, still inside the test district: 8 files (weblinks "Inst. Directory", "Cricket
  Game", "TRF Seminar"; events "World Blood Donor Day", "World Environment Day", "SAMARPAN"; 2 of the 3 member
  photos could be real pictures of team members).
- No file "never existed" as far as the database shows: each row was saved with a generated file name, so the
  upload happened on whichever server was running then (the RIZones one).

## OCV documents (BUG-039, BUG-046)

- Code: list and download build `/Documents/OCV/Group<clubId>/<FilePath>` (`OcvGovService.cs` 111, 192, 212, 803);
  download reads the disk first, then `Media:RedirectBaseUrl` if set (`OcvGovController.cs` 151-166,
  `CmrMediaLoader.cs`). Expected on disk: `<api web root>\Documents\OCV\Group1\<file>`.
- `ocv_documents`: 181 live rows, all club 1 (Thane City View). All 181 store a **bare file name**, no folder, no host.
  The stored pattern of the 2 that work and the 179 that fail is identical. The only difference is the upload date:

| Uploaded | Rows | Ids | UploadedBy | Result |
|---|---|---|---|---|
| 2021 | 74 | from 729 | RIZones-era user ids (for example 156959) | 404 |
| 2022 | 38 | | RIZones-era (390701) | 404 |
| 2023 to 2025 | 23 | includes 861 | RIZones-era (408052) | 404 |
| 18 Jun to 1 Sep 2026 | 44 | 866 to 910 | RIZones-era (1195734, 1195741) | 404 |
| 25 Nov 2026 | 2 | 911, 912 | ROW member 2063 | 200 |

- Checked directly: `/Documents/OCV/Group1/Screenshot_2026-11-23_..._b855718525112026065431AM.jpg` (id 911) answers 200
  on test; ids 729, 861, 907, 910 answer 404 on test, live and legacy.
- Closes it: copy the old club's OCV folder from the RIZones root into `<api web root>\Documents\OCV\Group1\`
  (the old folder may be named `Group2765`; copy its files into `Group1`). If the files are gone, the 179 rows are
  dead data: soft-delete them (`isdeleted = 1`, ids = every row with `created_date < '2026-11-01'`), with the
  owner's OK. Both bugs close either way.

## Do the files exist anywhere reachable?

| Host | Result |
|---|---|
| test.rosteronwheels.com | 35 of 35 pictures 404; OCV 4 of 4 old files 404, 1 new file 200 |
| rosteronwheels.com (live ROW site) | 36 of 36 sampled 404. Note: this host answers every `/Documents`, `/uploads` and `/api` path with the website's own "not found" page (also `/api/health` and the OCV file that works on test). So the live host has no API or media rewrite at these paths today; it is not a second copy of the media. |
| rotaryindiaapi.rosteronwheels.com (legacy) | 36 of 36 sampled 404 |
| Hosts inside stored paths | none. No stored value contains a host name. |
| rotaryindia.org (RIZones) | not requested (project rule). Same IP as ROW's server. Most likely source. |
| This PC (`row/api/wwwroot`, worktrees) | none of the 35 file names found |

## The other 4 server items

### BUG-158 district site address
- Changed since the test: `http://d5656.test.rosteronwheels.com/` now answers 200 and serves the district site
  (the wildcard `*.test` site binding works over http).
- Still open, two parts:
  1. The admin text "The website has no address yet". The API builds the district address only from the server
     setting `PleskSettings:ParentDomain` (`row/api/Services/WebsiteExtrasService.cs` lines 55 and 199-201). The club
     side also reads `system_settings.ClubWebsiteParentDomain` (= `test.rosteronwheels.com`), the district side does
     not. Server step: Plesk > test.rosteronwheels.com > File Manager > `api\web.config`, inside
     `<aspNetCore><environmentVariables>` add `PleskSettings__ParentDomain` = `test.rosteronwheels.com`, then recycle
     the API application pool. (Code alternative: make the district branch at line 199-201 read the same
     system setting as the club branch.)
  2. https on that host: see BUG-235 (same certificate).

### BUG-235 certificate on club and district hosts
- `https://rcrowlivetest.test.rosteronwheels.com`, `https://d5656.test...`, `https://rctcv.test...` all present the
  certificate `CN=*.rotaryindia.org` (Sectigo, valid to 16 May 2027): the server's default certificate, wrong name.
- Server step: get a wildcard certificate for `*.test.rosteronwheels.com` (Plesk > the `*.test.rosteronwheels.com`
  wildcard subdomain > SSL/TLS Certificates > Let's Encrypt, tick "Secure the wildcard domain"; this needs the DNS TXT
  record `_acme-challenge.test.rosteronwheels.com`). Then Hosting Settings of that wildcard site > Certificate:
  choose the new one. In IIS terms: the https binding (port 443, host `*.test.rosteronwheels.com`, SNI on) of the
  club-websites site must use that certificate. After that, set `ClubSite__UseHttps` = `true` in `api\web.config`
  so links use https. The owner's note says SSL comes at the production move; then the same step applies to
  `*.rosteronwheels.com`.

### BUG-300 version headers
Seen today: site root and `/admin`: `X-Powered-By: ASP.NET`, `X-Powered-By-Plesk: PleskWin` (no `Server` header any
more). `/api/*`: also `Server: Microsoft-IIS/10.0`.
- `X-Powered-By: ASP.NET`: in the server's web.config of the site root, of `admin\` and of `api\`, inside
  `<system.webServer><httpProtocol><customHeaders>` add `<remove name="X-Powered-By" />` (the repo template
  `row/api/web.config` line 15 already has it; the server's own file does not). Or once for the server: IIS Manager >
  server node > HTTP Response Headers > remove `X-Powered-By`.
- `Server: Microsoft-IIS/10.0` on `/api`: in the server's `api\web.config` add
  `<security><requestFiltering removeServerHeader="true" /></security>` under `<system.webServer>` (IIS 10).
- `X-Powered-By-Plesk`: added by Plesk for the whole server. Plesk > Tools & Settings > Server Settings (or IIS
  Manager > server node > HTTP Response Headers) remove `X-Powered-By-Plesk`; if Plesk puts it back, add
  `<remove name="X-Powered-By-Plesk" />` in the same `customHeaders` block of the three web.config files.

### BUG-301 Permissions-Policy
Seen today: not sent on the site root, `/admin/login` or `/api/health`.
- In the server's web.config of the site root, `admin\` and `api\`, in `<httpProtocol><customHeaders>` add
  `<add name="Permissions-Policy" value="camera=(), microphone=(), geolocation=()" />` (the same line is in the repo
  templates `row/api/web.config` line 16 and `row/club-website/public/web.config` line 98). Plesk way: the domain >
  IIS Settings / Additional headers is not per-folder, so editing the three files in File Manager is the direct way.
  Back up `api\web.config` first; it holds the API's secrets and must not be replaced by the repo copy.
- The fix note says the API now sends this header itself; the live `/api/health` answer does not carry it, so either
  the new API build is not on the server yet or IIS drops it. Check again after the next API upload.

### BUG-247 (in the list as a picture bug, but is neither)
Its rows are console errors with status 502 (one 400) and, twice, `/admin/brand/row-logo.png` as a broken image.
`/admin/brand/row-logo.png` answers 200 today (155,836 bytes). No file is missing: these were moments when the
server answered 502 (app pool busy or recycling during the crawl). Nothing to copy. Close by re-running that page
when the server is quiet; if 502s come back, look at the admin application pool in IIS (recycling, rapid-fail).

## Count of bugs each action would close

| Action | Bugs closed |
|---|---|
| Copy the old media folders from the RIZones root into the ROW API web root (or clear the dead test rows) | 37 picture bugs: 250, 255 to 269, 271 to 283, 285 to 287, 289, 291 to 294 |
| Copy the old OCV folder (or soft-delete the 179 old rows) | 2: BUG-039, BUG-046 |
| `PleskSettings__ParentDomain` on the API + wildcard certificate | 1: BUG-158 |
| Wildcard certificate for `*.test.rosteronwheels.com` | 1: BUG-235 |
| Remove the three version headers | 1: BUG-300 |
| Add Permissions-Policy in the three web.config files | 1: BUG-301 |
| Re-test only | 1: BUG-247 |

## Not determined

- Whether the files are really still in `D:\inetpub\vhosts\rotaryindia.org\httpdocs` and under which folder names
  (old group numbers or new ids). Needs a look at the server disk, or permission to request rotaryindia.org.
- What `Media:WebRoot` is set to on the test server (it is in the server's `api\web.config`, which I cannot read).
  The answers show only that the working web root holds the 25 Nov uploads and not the older files.
- How many other old records in the same folders also have missing files. The bug list covers only what the crawl
  saw on the pages it opened; the same cause applies to every file uploaded before ROW's server went up
  (about 30 Oct 2026).
- Where the live site's API and media are served (rosteronwheels.com answers the website's not-found page for
  `/api/health`).

## The 35 missing paths

```
/uploads/advertisement/d3464c55-9aa6-4aa7-b033-11f1a04ff557.png
/uploads/advertisement/d40a8f2e-dc0a-47bf-91a1-6d6eaafdfa0d.jpg
/uploads/advertisement/ed2606b0-176c-40a4-a84c-3c78f1d7522a.jpg
/uploads/banner/fbfdcdb4-8d69-49b8-94cf-1403e92dc6f5.png
/uploads/banner/3f445f54-1178-4a43-93cb-65ad6662b1ca.jpg
/uploads/banner/417ab9b9-6f08-44a9-bac6-e014a2912002.jpg
/uploads/banner/5ec7fc1f-76b1-48cc-bc48-3999d550d783.jpg
/Documents/Weblink/Group1/13032025064510PM_istockphoto-951945718-612x612.jpg
/Documents/Weblink/Group1/25072025022915PM_2bzHdxFrz4zbMCiBXoQuSBm4ytT.jpg
/Documents/Weblink/Group1/08012025113313AM_pexels-photo-85773.jpeg
/Documents/Weblink/Group1/18022025071646PM_2037690.png
/Documents/announcement/Group1/image_cropper_1793342543314_bd4906a530102026121237PM.jpg
/Documents/announcement/Group1/announcement-1793342705660_8c34a51530102026121508PM.jpg
/Documents/Event/Group1/event-1787203782157_53e30e9120082026105941AM.png
/Documents/Event/Group1/event-1790758784924_c0e0ca9b30092026022948PM.jpg
/Documents/Event/Group2/event-1792575314621_3e591b3f21102026030514PM.jpg
/Documents/Event/Group2765/event-1787203068993_9a8d76fc20082026104748AM.png
/Documents/Event/Group2765/event-1787141998381_3794b74719082026054958PM.png
/Documents/directory/5b63ecec-3959-452f-af1b-1d89b2cc4b57.jpg
/Documents/directory/04351476-5cde-4a29-9a3b-6cec22150ecd.png
/Documents/directory/06a51a0f-c53b-4605-b3e2-1960fb568a28.png
/Documents/gallery/Group1/2026_27/Album297/5e3aa0ed-13ab-4693-9684-6fba311d7608.png
/Documents/gallery/Group1/2026_27/Album302/a327b030-0f44-427b-b4d8-5d77393a802d.png
/Documents/gallery/Group1/2026_27/Album313/5537a7e4-720e-4745-b30a-516f6b9cec43.png
/Documents/gallery/Group1/2026_27/Album313/9f501f6a-86a3-437f-a973-9c6f2f929a83.png
/Documents/gallery/Group1/2026_27/Album332/868a220e-82b7-476f-86bd-42ba7592a01f.png
/Documents/gallery/Group1/2026_27/Album344/71ddc8ce-4e40-4206-9438-1b4415832334.png
/Documents/gallery/Group1/2026_27/Album393/2ea56e98-78d5-4c7f-9deb-5b9f61f92b82.png
/Documents/gallery/Group1/2026_27/Album419/98bba1c1-75d0-44d3-a293-9b991620b6d1.jpg
/Documents/gallery/Group1/2026_27/Album426/2dbcc910-7521-44f0-b0c9-a6fbf572a6af.jpg
/Documents/pastpresidents/Group1/pp_image_cropper_138253B8-24AD-44D5-933D-6941E871E910-2571-000001B4F0FB9BF1_7a0aeae330072026024641PM.jpg
/Documents/DistrictCommittee/Group2/038c2b79-a896-4a3d-a2f1-f79c9c0a243a.jpg
/Documents/DistrictCommittee/Group2/8ac4cfb0-472f-4db0-a8f2-d3781bc835a5.png
/Documents/DistrictEvent/1/cc180c58-e54a-44c5-aae5-d387ad3f7783.jpg
/Documents/DistrictProject/1/574c1be3-85b5-4bee-ab22-f0489951ede9.jpg
```
