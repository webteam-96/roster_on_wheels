"""Stripe sandbox end to end: real Checkout pages paid with Stripe's test cards, settled only by the signed webhook.

    python -I kb/tools/payments_stripe_e2e.py <api_base> <mysql_port> <database>

Needs, in the environment:
  ROW_E2E_JWT_SECRET      the API's JwtSettings__Secret
  ROW_E2E_WEBHOOK_SECRET  the API's Payments__Stripe__WebhookSecret (the whsec_ printed by `stripe listen`)
The API runs with Payments__Provider=stripe and a sandbox key (sk_test_ / rkcs_test_), and `stripe listen --forward-to
<api>/api/public/payments/stripe/webhook` runs alongside. Local copies only, never production: temporary rows are
tagged and removed at the end. Playwright (python, chromium) drives checkout.stripe.com.

Test cards (https://docs.stripe.com/testing): 4242 4242 4242 4242 pays; 4000 0000 0000 0002 is declined;
4000 0000 0000 9995 is declined for insufficient funds.
"""
import base64, hashlib, hmac, json, os, subprocess, sys, time, urllib.error, urllib.request

from playwright.sync_api import sync_playwright

API, PORT, DB = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SECRET = os.environ['ROW_E2E_JWT_SECRET']
WHSEC = os.environ['ROW_E2E_WEBHOOK_SECRET']
MYSQL = r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe"
fails = 0


def sql(q):
    return subprocess.run([MYSQL, "-uroot", "-h127.0.0.1", f"-P{PORT}", DB, "-N", "-e", q],
                          capture_output=True, text=True, check=True).stdout.strip()


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def token(member_id, roles="SuperAdmin"):
    body = {"memberId": str(member_id), "name": "e2e", "email": "e2e@example.org", "roles": roles,
            "iss": "JwtIssuer", "aud": "JwtAudience", "iat": int(time.time()), "exp": int(time.time()) + 900}
    signing = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(body).encode())}"
    return f"{signing}.{b64(hmac.new(SECRET.encode(), signing.encode(), hashlib.sha256).digest())}"


def call(method, path, tok=None, body=None, headers=None, raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    h = {"Content-Type": "application/json", **(headers or {})}
    if tok:
        h["Authorization"] = f"Bearer {tok}"
    req = urllib.request.Request(API + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            text = r.read().decode()
            return r.status, json.loads(text) if text else None
    except urllib.error.HTTPError as e:
        text = e.read().decode()
        try:
            return e.code, json.loads(text)
        except ValueError:
            return e.code, text


def check(name, ok, detail=""):
    global fails
    print(("PASS " if ok else "FAIL ") + name + (f"  {detail}" if detail and not ok else ""))
    if not ok:
        fails += 1


def signed_webhook(event, secret=WHSEC, t=None):
    body = json.dumps(event).encode()
    t = t or int(time.time())
    sig = hmac.new(secret.encode(), f"{t}.".encode() + body, hashlib.sha256).hexdigest()
    return call("POST", "/api/public/payments/stripe/webhook", raw=body, headers={"Stripe-Signature": f"t={t},v1={sig}"})


def completed_event(tok, amount_minor, currency, pi="pi_e2e_forged"):
    return {"id": "evt_e2e_" + tok[:8], "object": "event", "api_version": "2020-08-27", "type": "checkout.session.completed",
            "created": int(time.time()), "data": {"object": {"id": "cs_e2e", "object": "checkout.session", "payment_status": "paid",
            "payment_intent": pi, "amount_total": amount_minor, "currency": currency.lower(), "metadata": {"row_token": tok}}}}


def fill(page, placeholder, value):
    """Stripe draws its fields inside iframes: fill the first visible field with this placeholder in any frame."""
    for frame in page.frames:
        try:
            loc = frame.get_by_placeholder(placeholder)
            if loc.count() and loc.first.is_visible():
                loc.first.fill(value)
                return True
        except Exception:  # Stripe swaps frames while it loads
            continue
    return False


def pay_on_stripe(page, url, card):
    """Fills Stripe's hosted Checkout page and submits; returns the URL the browser ends on and any error text."""
    page.goto(url, wait_until="domcontentloaded")
    for i in range(60):
        if fill(page, "Card number", card):
            break
        if i % 3 == 2:  # several methods offered: open "Card"
            for frame in page.frames:
                try:
                    option = frame.get_by_role("button", name="Card", exact=True)
                    if option.count() and option.first.is_visible():
                        option.first.click()
                        break
                except Exception:
                    continue
        page.wait_for_timeout(1000)
    else:
        raise RuntimeError("Stripe Checkout card field not found")
    fill(page, "you@example.com", "e2e@example.org")
    fill(page, "MM / YY", "12 / 34")
    fill(page, "Security code", "123")
    fill(page, "First and last name", "E2E Tester")
    fill(page, "ZIP", "10001")
    for frame in page.frames:
        try:
            btn = frame.get_by_role("button", name="Pay", exact=True)
            if btn.count():
                btn.first.click()
                break
        except Exception:
            continue
    for _ in range(90):
        if "checkout.stripe.com" not in page.url:
            return page.url, None
        page.wait_for_timeout(1000)
    page.screenshot(path=os.path.join(os.environ.get("ROW_E2E_SHOTS", "."), f"stripe_{card[-4:]}.png"), full_page=True)
    err = []
    for frame in page.frames:
        try:
            err += [t for t in frame.locator("[role=alert]").all_inner_texts() if t.strip()]
        except Exception:
            pass
    return page.url, " ".join(err)


def wait_for(q, want, seconds=40):
    for _ in range(seconds):
        if sql(q) == want:
            return True
        time.sleep(1)
    return False


sa = sql("SELECT mr.fk_member_master_profile_id FROM member_roles mr JOIN roles r ON r.pk_role_id=mr.fk_role_id "
         "WHERE r.RoleName='SuperAdmin' AND mr.IsActive=1 AND mr.isdeleted=0 LIMIT 1")
SA = token(sa)
club = sql("SELECT c.pk_club_id FROM club_master c JOIN district_master d ON d.pk_district_id=c.fk_district_id "
           "WHERE c.isdeleted=0 AND d.DistrictNumber='5656' ORDER BY c.pk_club_id LIMIT 1")
wallet_rows, tokens = [], []


def wallet_order():
    st, order = call("POST", "/api/wallet/create-order", SA,
                     {"scope": "club", "clubId": int(club), "creditType": "Email", "amount": 5000,
                      "returnPath": "/club-admin-dashboard/wallet"})
    if st == 200:
        wallet_rows.append(order["topupOrderId"])
        tokens.append(order["checkout"]["token"])
    return st, order


def credited(order):
    return f"SELECT IsCredited FROM wallet_topup_orders WHERE pk_id={order['topupOrderId']}"


try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        # The admin need not run: answer its return page here, so the URL Stripe sends the payer to can be checked.
        page.route("http://localhost:3300/**", lambda route: route.fulfill(status=200, body="ROW return page"))

        # 1. Test card 4242: Stripe takes the money, the webhook settles the order.
        st, order = wallet_order()
        check("wallet: order returns a Stripe Checkout session", st == 200 and order["checkout"]["gateway"] == "stripe"
              and order["checkout"]["redirectUrl"].startswith("https://checkout.stripe.com/"), str(order)[:300])
        t = order["checkout"]["token"]
        check("wallet: nothing credited before paying", sql(credited(order)) == "0")
        # Card fee passed on (run with Payments__Stripe__Fees__<CUR>__Percent / __Fixed set): payer pays price + fee.
        st, q = call("GET", "/api/wallet/quote?creditType=Email&amount=5000", SA)
        st, sess = call("GET", f"/api/public/payments/checkout/{t}")
        check("fee: quote shows the card fee and the payable total",
              float(q["processingFee"]) > 0 and abs(float(q["payableTotal"]) - float(q["totalAmount"]) - float(q["processingFee"])) < 0.001, str(q))
        check("fee: checkout charges price + the same fee the quote showed",
              abs(float(sess["fee"]) - float(q["processingFee"])) < 0.001
              and abs(float(sess["amount"]) - float(order["totalAmount"]) - float(sess["fee"])) < 0.001, f"{sess} {order.get('totalAmount')}")
        check("price per email = platform charge + provider cost",
              abs(float(q["pricePerCredit"]) - float(q["platformChargePerCredit"]) - float(q["providerCostPerCredit"])) < 1e-9
              and float(q["providerCostPerCredit"]) > 0 and q["creditCount"] == int(5000 // float(q["pricePerCredit"])), str(q))
        end, err = pay_on_stripe(page, order["checkout"]["redirectUrl"], "4242424242424242")
        check("4242: Stripe sends the payer back to ROW's return page", end.startswith("http://localhost:3300/admin/club-admin-dashboard/wallet"), f"{end} {err}")
        check("4242: webhook credits the wallet", wait_for(credited(order), "1"), sql(credited(order)))
        check("4242: session closed as paid with the PaymentIntent id",
              sql(f"SELECT CONCAT(status,' ',LEFT(gateway_payment_id,3)) FROM payment_checkout_sessions WHERE session_token='{t}'") == "paid pi_")
        fk_credit = sql(f"SELECT fk_credit_id FROM wallet_topup_orders WHERE pk_id={order['topupOrderId']}")

        # 2. Replays: a resent event changes nothing.
        st, sess = call("GET", f"/api/public/payments/checkout/{t}")
        minor, cur = int(round(float(sess["amount"]) * 100)), sess["currency"]
        st, _ = signed_webhook(completed_event(t, minor, cur))
        check("replayed event answers 200 and credits nothing twice", st == 200
              and sql(f"SELECT fk_credit_id FROM wallet_topup_orders WHERE pk_id={order['topupOrderId']}") == fk_credit)

        # 3. Declined cards: Stripe refuses on its page, nothing is credited.
        for card, label in (("4000000000000002", "generic decline"), ("4000000000009995", "insufficient funds")):
            st, order2 = wallet_order()
            end, err = pay_on_stripe(page, order2["checkout"]["redirectUrl"], card)
            check(f"{card} ({label}): payer stays on Stripe with an error", "checkout.stripe.com" in end and bool(err), f"{end} {err}")
            time.sleep(4)
            check(f"{card} ({label}): nothing credited", sql(credited(order2)) == "0")
        browser.close()

    # 4. Webhook security (signed here with the same secret the API holds).
    st, order3 = wallet_order()
    t3 = order3["checkout"]["token"]
    st, sess3 = call("GET", f"/api/public/payments/checkout/{t3}")
    minor3, cur = int(round(float(sess3["amount"]) * 100)), sess3["currency"]
    st, _ = signed_webhook(completed_event(t3, minor3, cur), secret="whsec_wrong")
    check("wrong signature: 400, nothing credited", st == 400 and sql(credited(order3)) == "0", str(st))
    st, _ = signed_webhook(completed_event(t3, minor3, cur), t=int(time.time()) - 3600)
    check("stale timestamp (replay attack): 400", st == 400, str(st))
    st, _ = call("POST", "/api/public/payments/stripe/webhook", raw=json.dumps(completed_event(t3, minor3, cur)).encode())
    check("no signature: 400", st == 400, str(st))
    st, _ = signed_webhook(completed_event(t3, minor3 - 1, cur))
    check("amount not what the server priced: nothing credited", st == 200 and sql(credited(order3)) == "0", str(st))
    st, _ = signed_webhook(completed_event(t3, minor3, "jpy" if cur.lower() != "jpy" else "usd"))
    check("currency not what the server priced: nothing credited", st == 200 and sql(credited(order3)) == "0", str(st))
    st, _ = signed_webhook({**completed_event(t3, minor3, cur), "type": "checkout.session.expired"})
    check("expired session closes as cancelled", st == 200 and
          sql(f"SELECT status FROM payment_checkout_sessions WHERE session_token='{t3}'") == "cancelled")
    st, _ = signed_webhook({**completed_event("0" * 64, 100, "usd")})
    check("unknown session token: 200, ignored", st == 200, str(st))
    st, _ = signed_webhook({"id": "evt_x", "object": "event", "api_version": "2020-08-27", "type": "customer.created",
                            "created": int(time.time()), "data": {"object": {"id": "cus_x", "object": "customer"}}})
    check("event type ROW does not use: 200", st == 200, str(st))

    # 5. Payee flows need the owner's verified Stripe account: refused cleanly when there is none.
    st, cov = call("GET", f"/api/payments/coverage?ownerType=club&ownerId={club}", SA)
    check("coverage lists stripe", st == 200 and cov["gateways"] == ["stripe"], str(cov))
finally:
    for r in wallet_rows:
        fk = sql(f"SELECT IFNULL(fk_credit_id,0) FROM wallet_topup_orders WHERE pk_id={r}")
        if fk != "0":
            sql(f"DELETE FROM club_credits WHERE pk_credit_id={fk}")
        sql(f"DELETE FROM wallet_topup_orders WHERE pk_id={r}")
    for t in tokens:
        sql(f"DELETE FROM payment_checkout_sessions WHERE session_token='{t}'")

print(f"\n{fails} failed")
sys.exit(1 if fails else 0)
