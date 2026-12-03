# Live test: Events + QR end to end, and a regression pass (2026-12-02)

Owner request (2 Dec): "do the testing of the whole system" while design work runs in another session. Owner choices:
Events + QR full + a regression re-check of every module per role; web only (app is a second pass later); the
30 Nov safety rules (`docs/plans/2026-11-30-strict-live-testing.md`) apply unchanged.

Site: https://test.rosteronwheels.com (production database `row_production`). Build live: API `81f642c1` + the
Events Super Admin fix (uploaded 13:06), admin from `8be655b1`, Events instance `RowEvents` (127.0.0.1:5180).

## Done when
- [ ] Events + QR, as Super Admin, district 5656 (all done EXCEPT: QR check-in = app pass; member side = app pass; event delete at the end = pending): every Events screen opened; a `QA02` event created, edited,
      published; registration form built; a registration made from the public page; badge issued; QR check-in done;
      registrations list, export and the member side checked; the event archived / deleted at the end.
- [x] Events + QR as District Admin (5656) and as Club Admin (ROW Test Club 31753): what each role may and may not do.
- [ ] Regression (pages DONE for all 4 roles; write flow done for Club Admin only, District Admin skipped, AG read-only): every menu page of Super Admin, District Admin, Club Admin and AG opened on live with no error, no
      blank area, no failed API call; one add -> list -> delete flow per role in ROW Test Club.
- [x] Public: ROW website, club site, district site (d5656) and the event public pages at 375 / 768 / 1440.
- [ ] Every finding: steps + screenshot in `_local/qa/live-2026-12-02/FINDINGS.md`; real bugs fixed in code,
      re-tested, listed for the owner's deploy. Test records removed; cleanup list kept.

## Safety (production data)
- Backup of `row_production` (owner, Workbench) before the first write.
- Writes only in district 5656 / ROW Test Club 31753; records named `QA02`; sends only to ROW Test Club members;
  no payments (Events payments stay off); no Rotary.org writes; settings put back exactly.
- The owner signs in (Chrome); Claude never types passwords. One browser tab, sequential.

## Results
Evidence: `_local/qa/live-2026-12-02/FINDINGS.md`, screenshots in `public/` and `events/` there.

| Area | Result |
|---|---|
| Events + QR, Super Admin | PASS end to end (create, form, publish, public page, register REG-0001, list, CSV/Excel, badges). QR scan: app pass |
| Events, District Admin / Club Admin / AG access | PASS (DA sees 5656, AG sees nothing to manage) |
| Regression crawl | SA 255, DA 68, CA 52, AG 11 pages: 0 errors; only expected redirects and the by-design youth-chair 403 |
| Add / list / delete | Club Admin PASS (ROW Test Club web link); District Admin skipped (dashboard was on 5657) |
| Public pages | PASS; 30 Nov known items still open (images, *.test SSL, district About text) |
| Bugs fixed in code | Events SuperAdmin rights (live 13:06); Events tables on every start + recycle bin (RotaryApi.dll 13:38, not uploaded); 3 Events texts (admin, not built) |

