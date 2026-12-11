## Not replayed, and why

| Item | Why |
|---|---|
| TokenFreshness, "member id that does not exist" exactly | A member row cannot be hard-deleted on this database (trigger "Hard delete not allowed"), and a token for an unknown id would have to be forged with the signing key, which lives only in the running API's environment and was not read. Replayed on a removed account instead (TOK-4, TOK-5, TOK-6: 401) |
| change-password guess limit (10 a minute) | Needs a loop of calls on the sign-in limiter that other runs share. The endpoint itself was replayed on a throwaway member (CHG-1 to CHG-4) |
| SEC-S-013, old reset links closed after a password change | No reset link can be read on the copy (it only exists in the email) |
| SEC-S-017 CORS, SEC-S-011 generic error text | Both rules run outside Development only; this API runs as Development |
| SEC-S-010 uploads buffered in memory | Not visible over HTTP. A 469 KB upload works (UPL-9) |
| DEEP-COM-ELG-01 email log time | No mail goes out locally. Seen in passing: the two "password changed" log rows this run wrote carry UTC times while MySQL `NOW()` on this machine is India time, so the note "local MySQL is already UTC" in modules-api.md is not right and the fix shows here |
| DEEP-COM-DME-08, a real resend to non-openers | No delivered-and-unopened district mail on the copy, no mail sent locally |
| DEEP-MTG-PRX-01, project with an unknown moduleId | Needs the full project form with photos; not built in this run |
| BUG-009 on project descriptions | Only the event feed was replayed (XSS-1); the project feeds use the same `PublicHtml.CleanIfMarkup` call |
| District dues per-club split (`PUT /api/club-dues/{id}/clubs/{clubId}/vendors`) | Campaign-level split was replayed (CDU-1, CDU-2); the per-club route needs a campaign with clubs, and the test district on the copy has none |
| CDU-41, ACC-14, CIT-57 edit, EVT-05, MBD-01, MEM-17 | The fix notes already carry a local replay for these; not repeated |
| round2-admin.md rows (apiError helper, Deactivate keeps the link in the browser, IIS header) | Admin screen or IIS, not the API. The API side of "Deactivate keeps the link" is WAD-3 |
| Membership dues, district-level create by a district admin | District dues are created by Super Admin only (by design); the district admin's content edit would change the one real campaign of 5656, so it was left alone |

## Seen on the way (not in the fix lists)

- Deleting a payment link or a membership dues leaves its automatic web link row live (`weblinks.isdeleted = 0`) pointing at a pay page that no longer exists. Editing the link's title does not rename the web link either.
- `POST /api/clubs/{clubId}/website-data/advertisements/upload-document` has no club check (`upload-image` beside it has `ClubYearlessAsync`): any signed-in user can upload a document there.
- The advert link rule accepts `mailto:`, `tel:` and links with no scheme (`www.example.org/x` saved as typed), while its message says "must be a web link (http or https)".
- `ClubDuesVendorDto` carries `[Range]` rules, but the vendors arrive as a JSON string and are parsed in the service, so those attributes never run (a negative or huge split amount in `VendorsJson` is not refused by them).
- Public event feed: plain text holding a `<` comes back HTML-encoded (`5 < 6 & fine` is sent as `5 &lt; 6 &amp; fine`, XSS-2). If the site shows text without a tag as plain text, a visitor sees the `&lt;`.
- `email_log` on the copy holds rows marked Sent to a real gmail address at 13:19 to 13:23 local time today (subjects "Roster On Wheels: Plan 2027-28 for District 2451"). They are from another local process, before this run started; this run's API has no mail key and sent nothing.

## Clean-up

Every record this run made was removed by id (`cleanup.py`), and the two uploaded advertisement files were deleted from `row/api/wwwroot/uploads/advertisement/` (git-ignored upload folder). `scan_left.py` searches every text column of every table for `QA_TEST_`; what is left:

- `member_master_profile` 2236 (`QA_TEST_ Member 2`) and 2237 (erased by the PRV-12 replay, now `Erased member`), with their `club_members` rows: marked deleted, not removed. The database refuses hard deletes on these two tables (trigger).
- Log rows, left as written: `audit_log`, `email_log` (2 failed "password changed" rows to `@example.invalid`), `member_change_log` (1).
- Rows of earlier runs that are not this run's (all created before 13:42 local): advertisement 293, banner 305, district committee groups 502 and 503, and `QA_TEST_` rows in `club_stories`, `district_citation_category`, `upcoming_event_types`.

Changed and put back: district 5656 Foundation goal field 21 (20000 -> 20001 -> 20000); youth officer appointments of members 2059 (club) and 2058 (district chair) were added for the test and removed.
