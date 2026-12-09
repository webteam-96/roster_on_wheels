# Live test: Events + QR, click-through and phone run (2026-12-07)

Brief: finish the Events + QR live pass left open on 2 Dec (`2026-12-02-events-and-regression-live-test.md`): QR
check-in, member side in the app, cleanup of QA02 records, Turnstile keys. Safety rules of
`2026-11-30-strict-live-testing.md` apply (agent may sign in itself). Site: https://test.rosteronwheels.com
(`row_production`).

**Result: stopped at step 0.** On live, the platform feature `events_qr` is OFF and the Events and QR module is not
assigned to district 5656 or ROW Test Club 31753. The brief says to stop in that case: switching it on is the owner's
decision. No flag, module or setting was changed. No record was written. Steps 1 to 3 did not run; step 4 (Turnstile)
is done below, from the repo and one public read-only call.

## Step 0: live state (read only, 2026-12-07 05:41 UTC)

Evidence file: `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\events\step0-evidence.txt`.

| Check | Call | Result |
|---|---|---|
| Feature `events_qr` | `GET /api/features` (Super Admin) | `enabled: false` |
| Module in the catalogue | `GET /api/modules` | id 40 "Events and QR", key `events_qr`, active, not default for district or club |
| Module on district 5656 (id 1) | `GET /api/districts/1/modules` | 21 modules, `events_qr` NOT among them |
| Module on ROW Test Club 31753 | `GET /api/clubs/31753/modules` | 28 modules, `events_qr` NOT among them |
| Signed-in bridge | `GET /api/events/events`, `/api/events/me/registrations`, `/api/events-links` (SA, DA, CA) | 404 "This feature is not available." (feature gate works) |
| Events instance | `GET /api/health/events` | 200 `{"status":"ok"}` |
| Public bridge | `GET /api/events/public/events` | 200 `{"ok":true,"data":[]}`: no public event on live |
| Public captcha config | `GET /api/events/public/captcha` | provider `turnstile`, site key = Cloudflare test key (starts `1x00`) |
| Logins | `POST /api/Auth/login` | SA, DA, CA OK. AG: 401 "Invalid credentials" (not retried, to avoid a lockout) |

On 2 Dec the feature and the module were on (the 2 Dec pass created QA02 records). Someone switched them off since;
this report does not say who or why.

Leftover QA02 records: the public list is empty, so no QA02 event is public now. Whether the QA02 event and its
registration REG-0001 still sit in `row_events` (as draft or archived) cannot be read while the feature is off (the
signed-in bridge answers 404). Unknown, not cleaned.

## Second attempt (owner approval relayed by the coordinator: "Switch Events on for the test scope? yes")

Scratch: `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\events\` (`stateA-before.json`,
`stateA-after.json`, `B1-features-events-on.png`).

| Step | Action | Result |
|---|---|---|
| A | Recorded state before any change | `events_qr` off; district 5656: 21 modules; ROW Test Club 31753: 28 modules; `events_qr` in neither (`stateA-before.json`) |
| B1 | Super Admin, Settings > Features: "Events and QR" switched on (admin UI) | PUT `/api/features/events_qr` `{"enabled":true}` 204, card shows On (screenshot B1) |
| B2 | Super Admin, Modules (`/admin/admin/modules?for=district`): assign module 40 to district 5656 | **Not done: the agent's permission system refused the action** (live production write). Not retried and not worked around |
| Revert | Feature switched back off on the same Features page, about 1 minute after B1 | PUT `{"enabled":false}` 204, card shows Off |
| Verify | API re-read compared with state A | features identical (`events_qr` false); 5656 modules identical (21); club 31753 modules identical (28); `events_qr` assigned nowhere |

Why the revert: with the feature on and the module assigned nowhere, only Super Admin sees the Events menu. The test
scope could not be built and the run could not go on, and a half-done change on live is worse than state A. Steps C
(scope leak check), D (web, phone, cleanup) and E did not run beyond this revert.

Side effects to know: while the browser sign-in was being set up, one sign-in attempt for `qa@example.invalid`
returned 401 on live (it shows in the login logs; no account involved). The Super Admin browser session was signed in
by replaying the API login response, so a ROW session token for that account appeared in the agent transcript
(8 h expiry, about 14:05 UTC on 7 Dec). The password did not appear.

**To continue:** the owner (not an agent) grants the agent permission for these live admin writes (feature switch +
module assignment on 5656 / 31753), or switches them on personally in Modules & Features. Then re-run from step C of
the coordinator's list.

## Done when (from the 2 Dec plan, updated)

- [ ] Events + QR as Super Admin, 5656: create / edit / publish / form / public registration / badge / list / export
      were PASS on 2 Dec. Still open: QR check-in, member side in the app, delete of the QA02 event. **Blocked: feature off.**
- [x] Events + QR as District Admin and Club Admin: what each role may and may not do (2 Dec, PASS).
- [ ] Public event pages at 375 / 768 / 1440 with a real event: passed 2 Dec; re-check **blocked** (no public event).
- [ ] Phone: event visible, register, badge/QR, check-in. **Blocked: feature off** (app screens read the gated bridge).
- [ ] Cleanup: QA02 event + REG-0001 removed. **Blocked: feature off**; nothing new was created on 7 Dec.
- [x] Turnstile: where the keys go and the owner steps (below).

## Results table

| Area | Action | Result | Evidence |
|---|---|---|---|
| Step 0 | Feature + module state read | DONE (feature OFF, module not assigned) | `GET /api/features`, `/api/districts/1/modules`, `/api/clubs/31753/modules`, all 200 |
| Gate | Signed-in bridge refuses while feature off (SA, DA, CA) | PASS | 404 `feature: events_qr` x 5 calls |
| Health | Events instance reachable through ROW | PASS | `/api/health/events` 200 ok |
| Public | Public events list answers while feature off | PASS (by design, FeatureGate.cs line 153) | 200, empty list |
| Captcha | Production-grade Turnstile keys | FAIL | public captcha config returns the Cloudflare test site key |
| Login | AG test login | FAIL (credentials in `_local/live-logins.env` out of date, or account changed) | 401 |
| Steps 1-3 | Web click-through, phone run, cleanup | NOT RUN (stop rule) | — |

Counts: PASS 3, FAIL 2, not run: steps 1 to 3.

## Findings (ranked)

1. **Blocker (owner decision): Events is off on live.** `events_qr` is disabled and the module is assigned to neither
   5656 nor ROW Test Club. To finish the pass, the owner turns on Settings > Features > "Events and QR" and assigns the
   module to district 5656 and ROW Test Club 31753 (Super Admin > Modules), then this pass is re-run from step 1.
2. **Major (before go-live): Turnstile runs on Cloudflare's always-pass test keys.** Any captcha check on the Events
   instance passes. In ROW the only captcha-guarded Events route that guests can reach is the public contact form
   (`POST /api/events/public/contact`, forwarded by `EventsBridgeController.PublicWrite`; rate limit `public-form`
   still applies). Events panel login / forgot-password are blocked by ROW's allowlist. Fix: real keys, steps below.
3. **Minor: public Events routes stay open while `events_qr` is off** (`/api/events/public/*`, incl. POST). Intended
   (`row/api/Services/FeatureGate.cs` comment at line 153: guests' links keep working), but it means switching the
   feature off does not stop guest registrations or contact posts for an event that is still published. The full kill
   switch is `Events__Enabled=false` in the server `api\web.config`. Owner should know this when "off" is meant as "off".
4. **Minor (test data): AG login in `_local/live-logins.env` fails (401).** Update the file before the next AG pass.

## Step 4: Cloudflare Turnstile keys (owner steps)

Where they are used: only the ROW Events instance (`Kaizen.Api`, IIS site `RowEvents`, 127.0.0.1:5180) checks
captcha. ROW API and ROW admin do not hold Turnstile keys and ROW's own pages do not show the widget (the Events
captcha only guards its contact form and its own panel login, which ROW does not expose). Setting names come from
`reference/kaizen_events_merge/backend/Kaizen.Infrastructure/Captcha/CaptchaOptions.cs`. In Production the Events API
refuses to start without the site key and secret key, which is why test keys were put in on 2 Dec.

1. Sign in to the Cloudflare dashboard (any Cloudflare account; the domain does not need to be on Cloudflare).
2. Turnstile > Add widget. Name: "ROW Events". Hostnames: `test.rosteronwheels.com` (add the production host when the
   site moves). Widget mode: Managed. Create.
3. Copy the **Site Key** and the **Secret Key** (keep the secret out of chat, email and git).
4. On the server, back up `D:\Inetpub\vhosts\rosteronwheels.com\row-events\api\web.config`, then in its environment
   variables set:
   - `Captcha__Provider` = `Turnstile`
   - `Captcha__Turnstile__SiteKey` = the site key
   - `Captcha__Turnstile__SecretKey` = the secret key
   - `Captcha__AllowedHostnames__0` = `test.rosteronwheels.com` (a success for any other host is then refused)
   - leave `Captcha__Turnstile__VerifyUrl` unset (default is Cloudflare's siteverify URL)
5. Update the off-server copy `_local/deploy/events/server-config/api.web.config` the same way (never commit it).
6. Restart the IIS site `RowEvents` (IIS Manager). Check `https://test.rosteronwheels.com/api/health/events` = ok, and
   `GET https://test.rosteronwheels.com/api/events/public/captcha` shows the new site key (it no longer starts `1x00`).
   If the site does not start, the Events log names the missing key.

## Ready to switch on live?

**Not yet verified** (still true after the second attempt, which was reverted at step B2). What 2 Dec proved still stands (admin flow, roles, public pages, health is ok today), but the
parts that decide go-live (QR check-in, member side in the app, cleanup) cannot run while the feature is off.
Remaining blockers:
1. Owner: switch on `events_qr` + assign the module to 5656 / ROW Test Club (test scope), then re-run steps 1 to 3 of
   this pass (QA-0712 records, app run on AVD `afc_tablet`, check-in, cleanup of QA-0712 and QA02).
2. Owner: real Turnstile keys (steps above).
3. Known open from earlier plans: badge QR points at `/scan/<token>` (a phone camera gets 404; scanners strip the
   prefix), gate scan needs a booth token (ask A12), payments wait for Stripe.
