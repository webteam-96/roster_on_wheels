#!/usr/bin/env python3
"""Replays the model's paths against the REAL API, with signed Stripe events, on the throwaway verify-row stack.
usage: replay.py            (needs: python .claude/skills/verify-row/scripts/row_verify.py up)
Faults come from temporary database triggers that hit only the test order. Exit 0 = every result as recorded."""
import hashlib, hmac, json, sys, threading, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / ".claude" / "skills" / "verify-row" / "scripts"))
sys.dont_write_bytecode = True
import row_verify as rv

CLUB, DISTRICT, MEMBER, N = 31753, 1, 1, 7      # ROW Test Club; N = credits bought
S = rv.load() or rv.die("the verify-row stack is not up")
TAG = time.strftime("%H%M%S")
RESULTS, LOG = [], []

# What the code does today. True = the buyer gets exactly what they paid for. All True since the fix of 2026-12-15.
EXPECTED = {"normal": True, "repeated event": True, "error after credits": True, "error before credits": True,
            "crash": True, "overlap": True, "late payment": True}


def sql(q):
    r = rv.mysql(q)
    if r.returncode: rv.die(r.stderr)
    return r.stdout


def value(q):
    rows = [l for l in sql(q).splitlines() if l.startswith("|")]
    return rows[1].strip("| ").strip() if len(rows) > 1 else None


def order(flow, name):
    """One order waiting for payment plus its open checkout session, as PaymentCheckoutService.CreateAsync leaves them."""
    oid = f"VERIFY_{TAG}_{name.replace(' ', '_')}"
    if flow == "wallet":
        sql(f"INSERT INTO wallet_topup_orders (fk_district_id, fk_club_id, ScopeType, CreditType, BaseAmount, TotalAmount, CreditCount, RatePaise, Currency, RazorpayOrderId, created_by) "
            f"VALUES ({DISTRICT}, {CLUB}, 'club', 'Email', 5, 5, {N}, 1, 'USD', '{oid}', {MEMBER})")
        ref = value(f"SELECT pk_id FROM wallet_topup_orders WHERE RazorpayOrderId = '{oid}'")
    else:
        sql(f"INSERT INTO club_website_orders (fk_club_id, fk_district_id, OrderType, Subdomain, BaseAmount, TotalAmount, RazorpayOrderId, created_by) "
            f"VALUES ({CLUB}, {DISTRICT}, 'purchase', 'verify-{TAG}', 5, 5, '{oid}', {MEMBER})")
        ref = value(f"SELECT pk_id FROM club_website_orders WHERE RazorpayOrderId = '{oid}'")
    return checkout(flow, name, ref)


def checkout(flow, name, ref, fee=0):
    oid = f"VERIFY_{TAG}_{name.replace(' ', '_')}"
    token = hashlib.sha256(oid.encode()).hexdigest()
    sql(f"INSERT INTO payment_checkout_sessions (session_token, gateway, flow, flow_ref, merchant_order_id, amount, fee_amount, currency, description, status, expires_at, created_date) "
        f"VALUES ('{token}', 'stripe', '{flow}', {ref}, '{oid}', {5 + fee}, {fee}, 'USD', 'verify', 'open', DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR), UTC_TIMESTAMP())")
    return ref, token, f"pi_verify_{TAG}_{flow}_{ref}"


def send(token, pid, minor=500):
    return post("checkout.session.completed", {"id": "cs_" + pid, "object": "checkout.session", "payment_status": "paid", "payment_intent": pid,
                                               "amount_total": minor, "currency": "usd", "metadata": {"row_token": token}}, pid)


def post(kind, obj, event_id):
    """POST one event the way Stripe does, signed with this run's webhook secret."""
    body = json.dumps({"id": "evt_" + event_id, "object": "event", "api_version": "2025-01-01", "created": int(time.time()), "livemode": False,
                       "pending_webhooks": 1, "request": {"id": None, "idempotency_key": None}, "type": kind, "data": {"object": obj}})
    t = int(time.time())
    sig = hmac.new(S["stripe_webhook_secret"].encode(), f"{t}.{body}".encode(), hashlib.sha256).hexdigest()
    rq = urllib.request.Request(f"http://127.0.0.1:{rv.API_PORT}/api/public/payments/stripe/webhook", data=body.encode(), method="POST",
                                headers={"Content-Type": "application/json", "Stripe-Signature": f"t={t},v1={sig}"})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r: code = r.status
    except urllib.error.HTTPError as e: code = e.code
    except OSError: code = "no answer"
    LOG.append(f"    Stripe event {kind} -> {code}")
    return code


def balance(): return int(value(f"SELECT COALESCE(SUM(CreditCount), 0) FROM club_credits WHERE fk_club_id = {CLUB} AND CreditType = 'Email'"))
def website_paid(ref): return value(f"SELECT PaymentStatus FROM club_website_orders WHERE pk_id = {ref}") == "PAID"


class fault:
    """Temporary trigger(s): the statement touching the test order waits, then fails. Dropped on exit, whatever happens."""
    def __init__(self, *specs): self.specs = specs
    def __enter__(self):
        for i, (table, event, when, secs) in enumerate(self.specs):
            wait = f"DO SLEEP({secs}); " if secs else ""
            sql(f"DELIMITER $$\nCREATE TRIGGER verify_fault_{i} BEFORE {event} ON {table} FOR EACH ROW BEGIN IF {when} THEN {wait}SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'verify fault'; END IF; END$$")
    def __exit__(self, *a):
        for i in range(len(self.specs)): sql(f"DROP TRIGGER IF EXISTS verify_fault_{i}")


def verdict(name, good, seen):
    ok = good == EXPECTED[name]
    RESULTS.append(ok)
    word = "delivered exactly once" if good else "NOT delivered exactly once"
    print(f"{'as expected' if ok else 'UNEXPECTED '} {name:<22} {word}: {seen}" + ("" if good or not ok else "   [known finding]"))
    print("\n".join(LOG)); LOG.clear()


def session(token): return value(f"SELECT status FROM payment_checkout_sessions WHERE session_token = '{token}'")


def must(code, want, what):
    if code != want: rv.die(f"{what}: expected {want}, got {code}. The replay did not reach the step it tests; read _local/verify/run/api.log")


def main():
    ref, tok, pid = order("wallet", "normal"); b = balance()
    must(send(tok, pid), 200, "normal"); verdict("normal", balance() - b == N, f"{balance() - b} of {N} credits")
    send(tok, pid); verdict("repeated event", balance() - b == N, f"{balance() - b} of {N} credits")

    ref, tok, pid = order("wallet", "before"); b = balance()
    with fault(("club_credits", "UPDATE", f"NEW.TransactionId = '{pid}'", 0), ("club_credits", "INSERT", f"NEW.TransactionId = '{pid}'", 0)):
        must(send(tok, pid), 500, "error before credits")
    must(send(tok, pid), 200, "Stripe's retry")
    verdict("error before credits", balance() - b == N, f"{balance() - b} of {N} credits, session {session(tok)}, order IsCredited = {value(f'SELECT IsCredited FROM wallet_topup_orders WHERE pk_id = {ref}')}")

    ref, tok, pid = order("wallet", "after"); b = balance()
    with fault(("wallet_topup_orders", "UPDATE", f"NEW.pk_id = {ref} AND NEW.fk_credit_id IS NOT NULL", 0)):
        must(send(tok, pid), 500, "error after credits")
    must(send(tok, pid), 200, "Stripe's retry")
    verdict("error after credits", balance() - b == N, f"{balance() - b} of {N} credits")

    ref, tok, pid = order("website", "overlap")
    with fault(("club_website_orders", "UPDATE", f"NEW.pk_id = {ref}", 5)):
        first = []
        t = threading.Thread(target=lambda: first.append(send(tok, pid))); t.start()
        time.sleep(2)
        second = send(tok, pid)            # the same event again while the first is still being handled
        t.join()
    # Delivery comes first, so the second copy waits for the same row and fails or delivers: either way it is sent again.
    must(first[0], 500, "overlap, first copy")
    if second != 200: must(send(tok, pid), 200, "Stripe's retry")
    verdict("overlap", website_paid(ref), f"website order paid: {website_paid(ref)}, second copy answered {second}")

    ref, tok, pid = order("website", "crash")
    with fault(("club_website_orders", "UPDATE", f"NEW.pk_id = {ref}", 8)):
        t = threading.Thread(target=lambda: send(tok, pid)); t.start()
        time.sleep(3)
        rv.stop(S, "api"); t.join()        # the process dies in the middle of delivering
        time.sleep(7)                      # the abandoned statement ends with the fault, so it never applied
    rv.start_api(S)
    must(send(tok, pid), 200, "Stripe's retry after the crash")
    verdict("crash", website_paid(ref), f"website order paid: {website_paid(ref)}, session {session(tok)}")

    # The page expired (Stripe said so), then a payment that was already on its way arrives.
    ref, tok, pid = order("website", "late")
    sql(f"UPDATE payment_checkout_sessions SET status = 'cancelled' WHERE session_token = '{tok}'")
    must(send(tok, pid), 200, "late payment")
    verdict("late payment", website_paid(ref), f"website order paid: {website_paid(ref)}, session {session(tok)}")
    print("RESULT", "as recorded" if all(RESULTS) else "something changed, see UNEXPECTED above")
    raise SystemExit(0 if all(RESULTS) else 1)


if __name__ == "__main__": main()
