# Replay over HTTP of fixes that had unit tests only (11 Dec)

Local API `http://127.0.0.1:5090` (today's uncommitted fixes) on the local MySQL copy `row_prod_copy`. Nothing touched the test site or a live database.
Signed in once each as Super Admin, district admin of 5656 (district id 1) and club admin of ROW Test Club (31753); two throwaway members were made on the copy for the sign-in, password and erase cases.
Scripts: `qa/fix/replay/` (`p1*` money rules, `p2*` normal use, `p3*` the rest, `cleanup.py`, `scan_left.py`, `make_report.py`). Raw rows: `qa/fix/replay/results.jsonl`.

**{TOTAL} cases: {PASS} PASS, {FAIL} FAIL.** No FAIL is a normal action being refused: every normal create, edit, delete and upload went through.

## What the FAIL rows mean

1. **Payment link vendor split is only checked on one of its two save routes (EPL-10, EPL-11, EPL-12, EPL-14).** `POST /api/event-payment-links/{id}/vendor-splits` applies the new rule (0 and 100.5 refused in percentage mode, 10.005 refused in amount mode). The wizard routes the admin screen uses, `POST /api/event-payment-links/create-full` and `PUT /api/event-payment-links/{id}/update-full`, insert the splits with no check: percentage 0 and 100.5 were saved, amount 10.005 was saved as 10.01. Code: `EventPaymentLinkService.CreateFullPaymentLinkAsync` and `UpdateFullPaymentLinkAsync` (the two `INSERT INTO event_payment_vendor_splits` blocks) do not call `ValueRules.Split`.
2. **A goal figure of 12.345 is accepted but stored as 12.35 (GOAL-1).** The DTO no longer refuses decimals, and `goal_entries.NumericValue` is `decimal(18,2)`, so the third decimal is rounded away. The same holds for a percentage split of 33.333 on a payment link: accepted, stored 33.33 (`event_payment_vendor_splits.SplitAmount` is `decimal(12,2)`; rows EPL-2 and EPL-13, counted as PASS because the ask there was "accepted").
3. **A password change made in the same second the token was issued does not end that token (TOK-2a).** Seen only because the script changed the password under a second after signing in. With a 3 second gap the old token is refused (TOK-2 PASS). Cause: `LastPasswordChangeDate` has whole seconds and the check is "changed later than issued".
