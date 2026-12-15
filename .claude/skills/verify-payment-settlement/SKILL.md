---
name: verify-payment-settlement
description: Check that a paid Stripe order in ROW is delivered exactly once, whatever order events, errors and crashes come in. Use when a change touches the Stripe webhook, PaymentCheckoutService, PaymentSettlementService, or any SettleOnlineAsync / CreditOnceAsync / ActivateAsync / MarkOnlineDuesPaymentPaidAsync in row/api, or when someone reports a payment that was taken but not credited.
---

# Verify payment settlement

**Never twice:** one payment gives the buyer what they paid for at most once. Otherwise ROW gives away credits or marks
dues covered that nobody paid.

**Never lost:** once ROW has told Stripe "received" (HTTP 200), the buyer has what they paid for. Otherwise the card is
charged, the buyer gets nothing, and nobody is told, because Stripe stops sending the event.

The checks, run from the repo root:

```
python .claude/skills/verify-payment-settlement/scripts/check.py --paths   # under a second, needs only Python and git
python .claude/skills/verify-row/scripts/row_verify.py up                  # about 2 minutes, see the verify-row skill
python .claude/skills/verify-payment-settlement/scripts/replay.py          # about 1 minute, the real API
python .claude/skills/verify-payment-settlement/scripts/replay_refunds.py  # under a minute, the real API
python .claude/skills/verify-row/scripts/row_verify.py down
```

- `check.py` explores every order of steps in a small model (`model.py`), and reports when the covered code changed.
- `replay.py` sends signed Stripe events to the real API on a throwaway database and makes the same faults happen.

- `replay_refunds.py` does the same for refunds, disputes, wrong amounts, orders paid twice and two dues payments at once.

All exit 0 only when the result is the recorded one.

## Does my change need this?

Yes if `check.py` prints `CHANGED`. It compares each covered method with the record in `scripts/coverage.json`, which also holds
the **sync commit**: the commit at which the model was last confirmed to describe the code. Comments and spacing do not count.

| Model step | Code (row/api) |
|---|---|
| event arrives, answer 200 / 500 | `Controllers/StripeWebhookController.cs`: `Receive`, `PaidAsync`, `CloseAsync` |
| order of the steps | `Services/Payments/PaymentCheckoutService.cs`: `ConfirmPaidAsync`, `SettleAsync` |
| `look`, `close` | same file: `GetAsync`, `MarkPaidAsync`; `TryCloseAsync` ends a session without a payment |
| `claim`, `deliver`, `after` for wallet | `Services/WalletService.cs`: `SettleOnlineAsync`, `CreditOnceAsync`, `CreditOnceInTransactionAsync`, `AddPurchasedCreditsAsync` |
| one transaction for wallet and club dues | `Services/RowDb.cs`: `AtomicallyAsync` |
| the same for club dues | `Services/ClubDuesService.cs`: `SettleOnlineAsync`, `CoverUnpaidMembersAsync` |
| subscription | `Services/SubscriptionBillingService.cs`: `SettleOnlineAsync`, `ActivateAsync` |
| website | `Services/WebsiteBillingService.cs`: `SettleOnlineAsync`, `MarkPaidAsync` |
| membership dues | `Services/MembershipDuesService.cs`: `MarkOnlineDuesPaymentPaidAsync` |
| event link, donation | `EventPaymentLinkService.cs`, `DonationService.cs`: `SettleOnlineAsync` |

Also yes, although no hash can see it, when you add a new payment flow to `SettleAsync`'s switch (that one shows as changed),
a second caller of these methods, or a job that re-checks paid sessions. Add the code to `COVERED` in `check.py`.

## Fixed on 2026-12-15

Commit 4523f5d0a could lose a paid order in three ways: a database error after the order was marked paid, the API stopping
before delivery, and two overlapping copies of the event. Now delivery comes first and the session is marked paid last, and
wallet credits and club dues save claim and delivery in one transaction. The old code stays in `check.py` as a `GUARDS` line
that must break. There are no known findings.

## Reading the result

- `holds`: no order of steps within the bounds breaks either property.
- `KNOWN FINDING`: breaks as recorded above. Not caused by your change.
- `UNEXPECTED BREAKS` with a numbered path: read the path as a story of one payment. Open the code at each step.
- `UNEXPECTED holds` on a known finding: the model no longer shows the bug. Good only if you meant to fix it.
- `GUARDS` line not as expected: the check has lost its teeth. Fix the model before you trust anything else.

**Real bug or modelling error?** Check each step of the path in the code: is it one committed statement, does the error really
reach that `catch`, is that answer really sent? Then replay it: copy the nearest scenario in `replay.py` and make the
fault happen there. If the real API delivers exactly once, the model is wrong: fix the model. If not, it is a bug: report it with
the path. Never loosen `never_twice` or `never_lost`, and never add to `KNOWN_LOST` or flip `EXPECTED`, to get a pass.

## When covered code changed

1. Read the diff: `git diff <sync commit> -- <file>` for each `CHANGED` method.
2. Compare with the facts in `FLOWS` in `check.py`, per flow:
   - `atomic`: are marking the order paid and delivering it one transaction (or one statement)?
   - `parts`: how many separately committed statements deliver?
   - `row_guard`: does the claim still have `AND IsCredited = 0` (`IsPaid = 0`, `status = 'pending'`, `FOR UPDATE` and a status check)?
   - `session_guard`: does `ConfirmPaidAsync` still stop at a session that is `paid` or `refunded`?
   - `settle_first`: is the session marked paid only after settling, and is a cancelled or failed session still settled?
   Change the facts to what the code now says. If the steps themselves changed, change `run_step` in `model.py`.
3. Run `check.py --paths`. A new break is a finding about the change.
4. Run the replay. It tests the real code, so it also catches a fact you judged wrongly.
5. If the change fixes a known finding: remove it from `KNOWN_LOST`, set it to `True` in `EXPECTED` in `replay.py`, and update the list above.
6. Commit the code. Then `check.py --accept` records the new hashes and moves the sync commit. Do this **only** after steps 2 to 4
   show that the model describes the code at that commit. It refuses while covered files are uncommitted.

## Scope

Checked: one order, up to 3 sendings of the event, 2 handled at once. Each flow is checked against one kind of fault
at a time and against all of them together.

Assumed: each UPDATE is atomic and durable (InnoDB); Stripe resends until it gets a 2xx, may send an event twice, and stops after a
2xx; the signature check works.

Not covered: `checkout.session.expired` and `async_payment_failed` racing a paid event; creating the checkout page;
receipts, e-mails and sheets after settlement; the switched-off Razorpay and Cashfree paths; Stripe itself.

The model is plain Python so that nothing needs installing. No verifier runs on this C# with its SQL, which is why the replay
exists: it ties the model to the real code.
