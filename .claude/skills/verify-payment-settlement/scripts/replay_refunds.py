#!/usr/bin/env python3
"""Refunds, disputes, mismatches and double payments against the REAL API on the verify-row stack, with signed events.
usage: replay_refunds.py            (needs the stack up, like replay.py). Exit 0 = every check passed."""
import json, sys, threading, time
import replay as rp
from replay import sql, value, must, session

fails = 0


def check(name, ok, seen=""):
    global fails
    fails += not ok
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {seen}"))


def refund(pid, minor, total=550, order=None):
    return rp.post("charge.refunded", {"id": "ch_" + pid, "object": "charge", "payment_intent": pid, "amount": total, "amount_refunded": minor,
                                       "currency": "usd", "refunded": minor >= total, "metadata": {"row_order": order} if order else {}}, f"{pid}_{minor}")


def dispute(pid, status, kind="updated", minor=550):
    return rp.post(f"charge.dispute.{kind}", {"id": "dp_" + pid, "object": "dispute", "payment_intent": pid, "amount": minor, "currency": "usd",
                                              "status": status, "reason": "product_not_received"}, f"{pid}_{status}")


def issue(pid, kind): return value(f"SELECT CONCAT(IF(resolved_at IS NULL, 'open', 'done'), ': ', note) FROM payment_issues WHERE gateway_payment_id = '{pid}' AND kind = '{kind}'") or ""


def dues(name, members):
    """A district dues order for `members` members of the test club, open and priced 5.00 + 0.50 fee."""
    return rp.checkout("club_dues", name, insert("club_dues_payments", f"fk_club_dues_id={DUES}, fk_club_id={rp.CLUB}, Amount=5, MemberCountCovered={members}, IsPaid=0, IsOnline=1, PaymentStatus='ACTIVE', created_date=NOW()"), fee=0.5)


def insert(table, values): return value(f"INSERT INTO {table} SET {values}; SELECT LAST_INSERT_ID() AS id")
def covered(): return int(value(f"SELECT COUNT(*) FROM club_dues_members WHERE fk_club_dues_id={DUES} AND IsPaid=1"))


year = "v" + rp.TAG
DUES = insert("club_dues", f"fk_district_id={rp.DISTRICT}, RotaryYear='{year}', Purpose='verify', DefaultPerMemberRate=1, IsActive=1, isdeleted=0")
insert("club_dues_clubs", f"fk_club_dues_id={DUES}, fk_club_id={rp.CLUB}")
for m in range(1, 7): insert("club_dues_members", f"fk_club_dues_id={DUES}, fk_club_id={rp.CLUB}, fk_member_profile_id={900000 + m}, Rate=1")

try:
    # District dues: two orders at once, three members each. Every member is covered once.
    (a, ta, pa), (b, tb, pb) = dues("dues_a", 3), dues("dues_b", 3)
    ts = [threading.Thread(target=rp.send, args=(t, p, 550)) for t, p in ((ta, pa), (tb, pb))]
    [t.start() for t in ts]; [t.join() for t in ts]
    check("dues: two payments at the same moment cover six different members", covered() == 6, covered())
    check("dues: part refund changes nothing and is listed", refund(pa, 100) == 200 and covered() == 6 and issue(pa, "refund").startswith("open: Part refund: 1.00 of 5.50 USD"), issue(pa, "refund"))
    check("dues: refund of the price without the fee counts as full", refund(pa, 500) == 200 and covered() == 3 and session(ta) == "refunded", (covered(), session(ta)))
    check("dues: the refund is recorded as done", issue(pa, "refund").startswith("done: Refunded in full"), issue(pa, "refund"))
    check("dues: a repeated refund changes nothing", refund(pa, 500) == 200 and covered() == 3)
    check("dues: a repeated paid event after the refund does not pay again", rp.send(ta, pa, 550) == 200 and covered() == 3 and session(ta) == "refunded")

    # Covering fails halfway: nothing is half-saved, and the next event delivers.
    c, tc, pc = dues("dues_c", 3)
    with rp.fault(("club_dues_member_account_payments", "UPDATE", f"NEW.fk_payment_id = {c} AND NEW.fk_club_dues_member_id % 2 = 0", 0)):
        must(rp.send(tc, pc, 550), 500, "dues error halfway")
    check("dues: an error halfway leaves nothing behind", covered() == 3 and value(f"SELECT IsPaid FROM club_dues_payments WHERE pk_club_dues_payment_id={c}") == "0")
    check("dues: the next event delivers", rp.send(tc, pc, 550) == 200 and covered() == 6, covered())

    check("dispute opened: listed, nothing changes", dispute(pc, "needs_response", "created") == 200 and covered() == 6 and issue(pc, "dispute").startswith("open: The payer disputes"), issue(pc, "dispute"))
    check("dispute lost: members owe again", dispute(pc, "lost", "closed") == 200 and covered() == 3 and session(tc) == "refunded" and issue(pc, "dispute").startswith("done:"), (covered(), issue(pc, "dispute")))
    check("dispute: an older event arriving late changes nothing", dispute(pc, "under_review") == 200 and issue(pc, "dispute").startswith("done:"))
    check("dispute won: payment stays", dispute(pb, "needs_response", "created") == 200 and dispute(pb, "won", "closed") == 200 and covered() == 3 and issue(pb, "dispute").startswith("done:"))

    # Donation
    camp = insert("donation_campaigns", f"scope_type='club', scope_id={rp.CLUB}, title='verify {rp.TAG}', currency='USD', created_by={rp.MEMBER}")
    d = insert("donations", f"fk_campaign_id={camp}, donor_name='Verify', donor_email='verify@example.org', amount=5, currency='USD', merchant_order_id='VERIFY_D_{rp.TAG}', created_date=UTC_TIMESTAMP()")
    d, td, pd = rp.checkout("donation", "donation", d)
    must(rp.send(td, pd), 200, "donation paid"); st = lambda: value(f"SELECT status FROM donations WHERE pk_donation_id={d}")
    check("donation: paid, then refunded", st() == "paid" and refund(pd, 500) == 200 and st() == "refunded", st())

    # ROW's own sale
    w, tw, pw = rp.order("website", "refund"); must(rp.send(tw, pw), 200, "website paid")
    check("website order refunded: listed for a Super Admin, order untouched", refund(pw, 500) == 200 and rp.website_paid(w) and issue(pw, "refund").startswith("open:"), issue(pw, "refund"))

    # Two checkouts of one order, both paid
    w, t1, p1 = rp.order("website", "twice"); _, t2, p2 = rp.checkout("website", "twice2", w); p2 += "b"
    must(rp.send(t1, p1), 200, "first"); must(rp.send(t2, p2), 200, "second")
    check("paid twice: listed", issue(p2, "duplicate").startswith("open:") and not issue(p1, "duplicate"))
    check("paid twice: refunding one leaves the order paid and closes the line", refund(p2, 500) == 200 and session(t1) == "paid" and session(t2) == "refunded" and issue(p2, "duplicate").startswith("done:"), issue(p2, "duplicate"))

    # Wrong amount, unknown order, refund before the paid event
    w, tm, pm = rp.order("website", "mismatch")
    check("wrong amount: nothing delivered, listed", rp.send(tm, pm, 400) == 200 and not rp.website_paid(w) and issue(pm, "mismatch").startswith("open: 4.00 USD"), issue(pm, "mismatch"))
    check("wrong amount: refunding it closes the line", refund(pm, 400) == 200 and issue(pm, "mismatch").startswith("done:"), issue(pm, "mismatch"))
    check("unknown order: listed", rp.send("0" * 64, f"pi_verify_{rp.TAG}_unknown") == 200 and issue(f"pi_verify_{rp.TAG}_unknown", "mismatch").startswith("open:"))
    w, te, pe = rp.order("website", "early")
    check("refund before the paid event: Stripe is asked to send it again", refund(pe, 500, order=f"VERIFY_{rp.TAG}_early") == 503)
    check("a refund that is not ROW's is ignored", refund("pi_not_ours_" + rp.TAG, 500) == 200)

    # Super Admin only
    code = lambda role, m, path, body=None: rp.rv.http(m, rp.rv.ORIGIN + path, rp.rv.token(role), body)[0]
    check("list: Super Admin only", [code(r, "GET", "/api/payment-issues") for r in ("super_admin", "district_admin", "club_admin")] == [200, 403, 403])
    i = value(f"SELECT pk_id FROM payment_issues WHERE gateway_payment_id='{pw}'")
    check("mark as done: needs a note, works once, Super Admin only",
          [code("club_admin", "POST", f"/api/payment-issues/{i}/resolve", {"note": "x"}), code("super_admin", "POST", f"/api/payment-issues/{i}/resolve", {"note": " "}),
           code("super_admin", "POST", f"/api/payment-issues/{i}/resolve", {"note": "Credits taken back"}), code("super_admin", "POST", f"/api/payment-issues/{i}/resolve", {"note": "again"})] == [403, 400, 204, 404])
finally:
    sql(f"UPDATE club_dues SET isdeleted=1, IsActive=0 WHERE pk_club_dues_id={DUES}")
print("RESULT", "all passed" if not fails else f"{fails} FAILED")
raise SystemExit(bool(fails))
