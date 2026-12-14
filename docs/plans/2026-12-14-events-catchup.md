# Events catch-up: kaizen_events_merge e2d29aa9 -> 9bcc0d37 (14 Dec)

23 commits since the 9 Dec catch-up (backend 130 files, web 67, mobile 3). 6 new EF migrations: RegistrationsPhoneCreatedAtIndex,
SettlementExternalLines, MembershipLanes, SettlementAdjustmentLines, P08iUserAppFirstSeen, P08iSponsorTierOrder.
The bridge needed no route change: the new routes are under `events/**` and `me/**`, which it already forwards.

## Done (14 Dec, uncommitted)
| Events change | ROW |
|---|---|
| Event setup checklist (7de80218), GET events/{id}/setup | "Event setup" card on the event Overview (`components/events/SetupChecklist.tsx`, `lib/events/setup.ts`); each open item links to its ROW page; Gate and Badges pages open a tab from `?tab=` |
| My setup card (63b51a45, f865409e), GET me/setup | "My setup" card on the Events start page `/events/manage` (only when the caller has districts/clubs with Events) |
| Setup lanes (8b0fc211, ba4de77f), invite `lanes`, PUT staff/{id}/lanes | Team page: add as Event manager, Registration lead or Operations lead; an event admin's role can be changed in place; list shows the lead name |
| CCT: delete any session (998523d9) | Delete on every session, the current one included |
| Sponsor tier order (f198661b), PUT sponsors/tier-order | "Tier order" panel on Content > Sponsors; Up / Down saves at once |
| Found on the way (bug, not new) | CCT start / delete / delete referrals were always refused: Events reads the passkey only from `X-Cct-Passkey`, which the bridge did not forward. Bridge forwards it now (test `Cct_passkey_reaches_events`); CCT > Sessions has a passkey field |

## Left out on purpose
- Members "Installed / Not installed" (7ff97088): Events stamps it from an Events app sign-in or device; ROW members use
  the ROW app, which never signs in to Events, so every ROW member would read "Not installed".
- Finance / settlements (da7df137, 3feaf460, ef813128, a800a06c, 7d572ffc, 7a6078ac), Forgot password captcha (60001e24),
  global email templates (aad361e0), payment hold wording (3c375c72): money is Stripe-only in ROW and off for Events;
  identity and platform screens are ROW's own.
- My registrations / badges by verified phone (06e83389, 11ec6a93): server-side only, nothing for ROW to change.
- Not built: greying out buttons for a lead outside their lane (Events refuses the write with a 403 and ROW shows its
  message), and the custom mix of lanes (shown read-only if set in Events itself).

## Checks
- admin `tsc` 0 errors, vitest 329 passed (3 new in `lib/events/catchup-1214.test.ts`); api EventsBridge + module
  access tests 250 passed.
- Live, local: ROW API (row_prod_copy) bridged to a fresh local Events instance from 9bcc0d37 (DB row_events_local on
  3317): 16 of 16 bridge checks passed (setup checklist ticks itself, My setup, invite a lead, staff lanes route, tier
  order save + read, CCT start refused without passkey and accepted with it, delete the current session). Browser
  (admin dev on :3300): hub My setup card, Overview checklist, Gate `?tab=booths`, Team lead choices, Sponsors tier
  move saved, CCT passkey enables the buttons.
- Not checked: changing an accepted event admin's lanes in the UI (needs an accepted invite), the phone app.

## Local test recipe (what was needed)
Events needs `Finance__BankDataKey` and `Finance__ActionCodeKey` (base64 32 bytes) and `Public__BaseUrl` (staff
invites) beyond its Development settings; the ROW -> Events super_admin grant comes from the role sync, which only runs
with background jobs on, so locally add the platform `super_admin` membership in the local Events DB by hand. The local
copy had no district with the events_qr module: assigned to district 1 (5656) in row_prod_copy only. Create the local
Events DB with the server's default collation, not utf8mb4_unicode_ci (CCT dashboard query mixes collations).

## Deploy
`deploy/events/` (api + cli, README inside): ROW's own Events instance, not uploaded (owner OK). ROW api + admin need
a fresh build for these screens; `deploy/api` and `deploy/admin` are still the 11 Dec build.
