"""Exhaustive check of how one paid Stripe order is settled: every order of steps, faults and repeated events, up to
the bounds below. Plain Python, nothing to install. Run through check.py; read ../SKILL.md first.

One step here = one committed database statement (or one transaction) in the code:
  look      ConfirmPaidAsync reads the session         a session already paid is answered 200, nothing runs
  close     PaymentCheckoutService.MarkPaidAsync       payment_checkout_sessions: -> paid
  claim     first UPDATE of the flow's settle method   e.g. WalletService.CreditOnceAsync: IsCredited 0 -> 1
  deliver   what the buyer paid for                    e.g. WalletService.AddPurchasedCreditsAsync
  after     bookkeeping after delivery                 e.g. UPDATE wallet_topup_orders SET fk_credit_id
  reopen    (code before 15 Dec 2026)                  its catch block put the session back to open
  reply     the webhook's HTTP answer
"""
from collections import deque, namedtuple

MAX_EVENTS = 3       # times Stripe sends the event
MAX_AT_ONCE = 2      # deliveries being handled at the same moment

# How the code guards a settlement. Each field is a fact about the source; SKILL.md says where to look.
#   parts          committed statements that deliver the goods (2 stands for "several")
#   atomic         claim and delivery are one transaction or one statement
#   session_guard  a session already paid stops the event (the look step, or the close itself when it comes first)
#   row_guard      the claim has      AND IsCredited = 0 / IsPaid = 0 / status = 'pending'
#   settle_first   settle runs first, and the session is marked paid only afterwards
Code = namedtuple("Code", "parts atomic session_guard row_guard settle_first")
State = namedtuple("State", "session claimed delivered workers acked sent errors drops crashes reopen_errors")

TEXT = {
    "look": "reads the checkout session",
    "close": "the checkout session is marked paid (MarkPaidAsync)",
    "claim": "the order is marked paid (first UPDATE of the settle method)",
    "deliver": "the buyer gets what they paid for",
    "after": "bookkeeping after delivery is saved",
    "reopen": "the session is put back to open",
}


def run_step(c, s, pc):
    """Effect of one committed step: (session, claimed, delivered, next step)."""
    ses, cl, d = s.session, s.claimed, s.delivered
    if pc == "look": return ses, cl, d, ("reply200" if c.session_guard and ses == "paid" else "claim")
    if pc == "close":
        if c.settle_first: return "paid", cl, d, "reply200"
        if c.session_guard and ses == "paid": return ses, cl, d, "reply200"     # AlreadyClosed
        return "paid", cl, d, "claim"
    if pc == "claim":
        done = "close" if c.settle_first else "reply200"
        if c.row_guard and cl: return ses, cl, d, done                          # claimed == 0: return
        if c.atomic: return ses, True, d + c.parts, "after"
        return ses, True, d, "deliver0"
    if pc.startswith("deliver"):
        n = int(pc[7:]) + 1
        return ses, cl, d + 1, ("after" if n == c.parts else f"deliver{n}")
    if pc == "after": return ses, cl, d, ("close" if c.settle_first else "reply200")
    if pc == "reopen": return "open", cl, d, "reply500"
    raise AssertionError(pc)


def text(pc): return TEXT["deliver" if pc.startswith("deliver") else pc]


def moves(c, s, at_once):
    ws = s.workers
    if s.sent < MAX_EVENTS and len(ws) < at_once:
        yield f"Stripe sends the paid event (time {s.sent + 1})", s._replace(sent=s.sent + 1, workers=ws + ("look" if c.settle_first else "close",))
    if ws and s.crashes:
        yield "the API process dies (crash, recycle, deploy); Stripe gets no answer", s._replace(workers=(), crashes=s.crashes - 1)
    for i, pc in enumerate(ws):
        def put(nxt): return ws[:i] + ((nxt,) if nxt else ()) + ws[i + 1:]
        who = f"request {i + 1}: " if len(ws) > 1 else ""
        if pc == "reply200": yield who + "answers 200, so Stripe stops sending", s._replace(workers=put(None), acked=True); continue
        if pc == "reply500": yield who + "answers 500, so Stripe will send the event again", s._replace(workers=put(None)); continue
        ses, cl, d, nxt = run_step(c, s, pc)
        changed = (ses, cl, d) != (s.session, s.claimed, s.delivered)
        say = text(pc)
        if pc == "close" and s.session == "paid" and c.session_guard and not c.settle_first: say = "finds the session already paid"
        if pc == "claim" and s.claimed: say = "finds the order already marked paid, so delivers nothing" if c.row_guard else "marks the order paid a second time"
        yield who + say, s._replace(session=ses, claimed=cl, delivered=d, workers=put(nxt))
        # Only an error inside SettleAsync reaches the catch that reopens; elsewhere it goes straight to 500.
        to = "reopen" if not c.settle_first and pc not in ("close", "reopen") else "reply500"
        which = "reopen_errors" if pc == "reopen" else "errors"
        if getattr(s, which):
            yield who + f"database error before: {text(pc)}", s._replace(workers=put(to), **{which: getattr(s, which) - 1})
        if changed and s.drops:
            yield who + f"{text(pc)}, but the connection drops before the API hears so", s._replace(session=ses, claimed=cl, delivered=d, workers=put(to), drops=s.drops - 1)


def never_twice(c, s): return s.delivered <= c.parts


def never_lost(c, s):
    """Once Stripe has its 200 and nothing is being handled, nobody will ever come back to this order."""
    return not (s.acked and not s.workers) or s.delivered >= c.parts


PROPERTIES = {"never twice": never_twice, "never lost": never_lost}


def explore(c, errors=0, drops=0, crashes=0, reopen_errors=0, at_once=1):
    """Breadth first over every reachable state. Returns (states seen, {property: shortest path to a break})."""
    first = State("open", False, 0, (), False, 0, errors, drops, crashes, reopen_errors)
    came, queue, broken = {first: None}, deque([first]), {}
    while queue:
        s = queue.popleft()
        for name, ok in PROPERTIES.items():
            if name not in broken and not ok(c, s):
                path, at = [], s
                while came[at]: at, label = came[at]; path.append(label)
                broken[name] = path[::-1]
        for label, t in moves(c, s, at_once):
            if t not in came: came[t] = (s, label); queue.append(t)
    return len(came), broken
