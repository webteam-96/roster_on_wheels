# Events catch-up: kaizen_events_merge 9bcc0d37 -> 81b24581 (15 Dec)

5 new EF migrations (listed in `deploy/events/README.txt`). One new rule to know about: an organisation admin can no
longer publish an event alone. They ask to go live, and a Super Admin approves or rejects.

## Done (uncommitted, not uploaded)
| Events change | ROW |
|---|---|
| Go-live approval | "Go live" card on the event (`components/events/GoLiveCard.tsx`); Super Admin > Events > Approvals (`app/events/approvals/page.tsx`) |
| Notices to the organiser | Notices card on the Events start page (`components/events/NoticesCard.tsx`); its links open ROW pages (`lib/events/notices.ts`) |
| Comments on setup items | Thread under each checklist item, opened by `?comments=<item>` (`components/events/SetupComments.tsx`) |
| Logo and banner are required before going live | Both can be uploaded on the event form. ROW stores the file, Events keeps the link, because the Events server has no public address |
| Bridge | `approvals` and `platform` paths are for ROW Super Admins only (`EventsRoutes.IsSuperAdminArea`); refund approval needs the payments switch; fund transfer and bank account approvals are blocked |

## Left out on purpose
Razorpay, Cashfree, settlements, fund transfers and bank accounts: ROW takes money through Stripe only.

## Before the new Events build is uploaded
- Upload it together with the ROW api and admin. The old admin has no Approvals page, so no event could go live.
- Check that `Events__OrgAdminsManageLifecycle` is `true` on the Events server. Without it club and district admins
  cannot create events.

## Checks
- `kb/tools/events_approvals_e2e.py`: 28 of 28, on ROW's own Events build and an empty `row_events` database.
- Browser: create with logo, comment, ask, reject with reason, notice, ask again, approve, event active.
- Run it locally: `ROW_VERIFY_EVENTS=1` with the `verify-row` skill.
