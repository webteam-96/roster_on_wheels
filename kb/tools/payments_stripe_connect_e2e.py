"""Stripe Connect against stripe-mock: a club connects its own Stripe account, dues are refused until Stripe enables it,
then Checkout pays the club (destination charge) and the signed webhook settles the dues.

    docker run -d --rm --name row-stripe-mock -p 12111:12111 stripe/stripe-mock:latest
    python -I kb/tools/payments_stripe_connect_e2e.py <api_base> <mysql_port> <database>

The API runs with Payments__Provider=stripe, Payments__Stripe__SecretKey=sk_test_123,
Payments__Stripe__ApiBase=http://localhost:12111 and Payments__Stripe__WebhookSecret=$ROW_E2E_WEBHOOK_SECRET.
JWT secret from ROW_E2E_JWT_SECRET. Local copies only: temporary rows are tagged 'e2e-stripe' and removed.
stripe-mock checks every request against Stripe's OpenAPI spec but returns canned objects (fixed ids, no URLs for
Checkout), so this proves the requests are valid and the ROW side is right; payments_stripe_e2e.py covers real pages.
"""
import base64, hashlib, hmac, json, os, subprocess, sys, time, urllib.error, urllib.request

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
            "iss": "JwtIssuer", "aud": "JwtAudience", "exp": int(time.time()) + 900}
    signing = f"{b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())}.{b64(json.dumps(body).encode())}"
    return f"{signing}.{b64(hmac.new(SECRET.encode(), signing.encode(), hashlib.sha256).digest())}"


def payer_token(dues_id, member_id):
    payload = b64(json.dumps({"d": dues_id, "m": member_id, "e": int(time.time()) + 600}).encode())
    return f"{payload}.{b64(hmac.new(SECRET.encode(), payload.encode(), hashlib.sha256).digest())}"


def call(method, path, tok=None, body=None, headers=None, raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    h = {"Content-Type": "application/json", **(headers or {})}
    if tok:
        h["Authorization"] = f"Bearer {tok}"
    req = urllib.request.Request(API + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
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


def signed_webhook(event):
    body = json.dumps(event).encode()
    t = int(time.time())
    sig = hmac.new(WHSEC.encode(), f"{t}.".encode() + body, hashlib.sha256).hexdigest()
    return call("POST", "/api/public/payments/stripe/webhook", raw=body, headers={"Stripe-Signature": f"t={t},v1={sig}"})


def event(kind, obj):
    return {"id": f"evt_e2e_{time.time_ns()}", "object": "event", "api_version": "2020-08-27", "type": kind,
            "created": int(time.time()), "data": {"object": obj}}


sa = sql("SELECT mr.fk_member_master_profile_id FROM member_roles mr JOIN roles r ON r.pk_role_id=mr.fk_role_id "
         "WHERE r.RoleName='SuperAdmin' AND mr.IsActive=1 AND mr.isdeleted=0 LIMIT 1")
SA = token(sa)
club = sql("SELECT c.pk_club_id FROM club_master c JOIN district_master d ON d.pk_district_id=c.fk_district_id "
           "WHERE c.isdeleted=0 AND d.DistrictNumber='5656' AND NOT EXISTS (SELECT 1 FROM payment_accounts a "
           "WHERE a.owner_type='club' AND a.owner_id=c.pk_club_id) "
           "AND NOT EXISTS (SELECT 1 FROM membership_dues md WHERE md.fk_club_id=c.pk_club_id AND md.RotaryYear='2026-27' AND md.isdeleted=0) "
           "ORDER BY c.pk_club_id LIMIT 1")
district = sql(f"SELECT fk_district_id FROM club_master WHERE pk_club_id={club}")
stranger = sql(f"SELECT pk_member_master_profile_id FROM member_master_profile WHERE pk_member_master_profile_id<>{sa} "
               f"AND pk_member_master_profile_id NOT IN (SELECT fk_member_master_profile_id FROM member_roles WHERE IsActive=1 AND isdeleted=0 AND fk_role_id<>0) LIMIT 1")
tokens = []

try:
    md = sql(f"INSERT INTO membership_dues (fk_club_id, fk_district_id, RotaryYear, Purpose, OnlineSurchargePercent, IsActive, isdeleted) "
             f"VALUES ({club},{district},'2026-27','e2e-stripe',0,1,0); SELECT LAST_INSERT_ID();")
    sql(f"INSERT INTO membership_dues_member_fees (fk_membership_dues_id, fk_member_profile_id, AnnualAmount, Semi1Amount, Semi2Amount, isdeleted) "
        f"VALUES ({md},{stranger},120,60,60,0)")

    # 1. No connected account: the club cannot take money, and ROW does not take it in its place.
    st, o = call("POST", f"/api/public/membership-dues/{md}/pay", None, {"feeType": 1},
                 {"X-Payer-Token": payer_token(int(md), int(stranger))})
    check("dues before the club connects Stripe: refused with a clear message", st == 400 and "Stripe" in str(o), f"{st} {o}")

    # 2. Connect: the API creates an Express account and returns Stripe's onboarding link. No keys are asked for.
    st, _ = call("POST", "/api/payments/accounts", token(stranger, ""), {"ownerType": "club", "ownerId": int(club),
                 "gateway": "stripe", "displayName": "e2e-stripe", "currency": "USD"})
    check("a member who is not the club's admin cannot connect (403)", st == 403, str(st))
    st, a = call("POST", "/api/payments/accounts", SA, {"ownerType": "club", "ownerId": int(club), "gateway": "stripe",
                 "displayName": "e2e-stripe", "currency": "USD"})
    check("connect returns Stripe's onboarding link", st == 200 and (a.get("onboardingUrl") or "").startswith("https://"), f"{st} {a}")
    acct = sql(f"SELECT gateway_account_id FROM payment_accounts WHERE owner_type='club' AND owner_id={club} AND gateway='stripe'")
    check("the acct_ id is stored, no secret", acct.startswith("acct_"), acct)
    check("not verified until Stripe enables charges", a.get("verifiedAt") is None)
    st, a2 = call("POST", "/api/payments/accounts", SA, {"ownerType": "club", "ownerId": int(club), "gateway": "stripe",
                  "displayName": "e2e-stripe", "currency": "USD"})
    check("connecting again reuses the same account", st == 200 and a2["id"] == a["id"] and
          sql(f"SELECT COUNT(*) FROM payment_accounts WHERE owner_type='club' AND owner_id={club}") == "1")
    st, v = call("POST", f"/api/payments/accounts/{a['id']}/verify", SA)
    check("re-check while onboarding is unfinished: fresh onboarding link, still unverified",
          st == 200 and v.get("onboardingUrl") and v.get("verifiedAt") is None, f"{st} {v}")

    st, o = call("POST", f"/api/public/membership-dues/{md}/pay", None, {"feeType": 1},
                 {"X-Payer-Token": payer_token(int(md), int(stranger))})
    check("dues while onboarding is unfinished: still refused", st == 400, f"{st} {o}")

    # 3. Stripe reports the account can take card payments (Connect webhook).
    st, _ = signed_webhook(event("account.updated", {"id": acct, "object": "account", "charges_enabled": True}))
    check("account.updated with charges enabled marks the account verified", st == 200 and
          sql(f"SELECT verified_at IS NOT NULL FROM payment_accounts WHERE pk_id={a['id']}") == "1")

    # 4. Now the member pays: Checkout Session with the club as destination (stripe-mock validates the request).
    st, o = call("POST", f"/api/public/membership-dues/{md}/pay", None, {"feeType": 1},
                 {"X-Payer-Token": payer_token(int(md), int(stranger))})
    check("dues: Checkout Session created with the club's account as destination", st == 200 and o["checkout"]["gateway"] == "stripe", f"{st} {o}")
    t = o["checkout"]["token"]
    tokens.append(t)
    check("dues: not paid before the webhook", sql(f"SELECT IsPaid FROM membership_dues_payments WHERE pk_id={o['paymentId']}") == "0")
    st, sess = call("GET", f"/api/public/payments/checkout/{t}")
    if os.environ.get("ROW_E2E_EXPECT_FEE"):
        # The club receives the dues (transfer amount = price); the payer also pays the card fee, which stays with ROW.
        check("dues: payer is charged dues + card fee", float(sess["fee"]) > 0
              and abs(float(sess["amount"]) - float(sess["fee"]) - 120) < 0.001, str(sess))
    paid = {"id": "cs_e2e", "object": "checkout.session", "payment_intent": "pi_e2e_dues",
            "amount_total": int(round(float(sess["amount"]) * 100)), "currency": sess["currency"].lower(), "metadata": {"row_token": t}}
    st, _ = signed_webhook(event("checkout.session.completed", {**paid, "payment_status": "unpaid"}))
    check("dues: bank-debit style 'completed but unpaid' settles nothing yet", st == 200 and
          sql(f"SELECT IsPaid FROM membership_dues_payments WHERE pk_id={o['paymentId']}") == "0")
    st, _ = signed_webhook(event("checkout.session.async_payment_succeeded", {**paid, "payment_status": "paid"}))
    check("dues: signed webhook marks the member's dues paid", st == 200 and
          sql(f"SELECT IsPaid FROM membership_dues_payments WHERE pk_id={o['paymentId']}") == "1")

    # 5. Stripe disables the account (e.g. verification lapsed): back to unverified, new payments refused.
    st, _ = signed_webhook(event("account.updated", {"id": acct, "object": "account", "charges_enabled": False}))
    check("account.updated with charges disabled unverifies the account", st == 200 and
          sql(f"SELECT verified_at IS NULL FROM payment_accounts WHERE pk_id={a['id']}") == "1")
finally:
    sql("DELETE s FROM membership_dues_settlements s JOIN membership_dues d ON d.pk_membership_dues_id=s.fk_membership_dues_id WHERE d.Purpose='e2e-stripe'")
    sql("DELETE p FROM membership_dues_payments p JOIN membership_dues d ON d.pk_membership_dues_id=p.fk_membership_dues_id WHERE d.Purpose='e2e-stripe'")
    sql("DELETE f FROM membership_dues_member_fees f JOIN membership_dues d ON d.pk_membership_dues_id=f.fk_membership_dues_id WHERE d.Purpose='e2e-stripe'")
    sql("DELETE FROM membership_dues WHERE Purpose='e2e-stripe'")
    sql("DELETE FROM payment_accounts WHERE display_name='e2e-stripe'")
    for t in tokens:
        sql(f"DELETE FROM payment_checkout_sessions WHERE session_token='{t}'")

print(f"\n{fails} failed")
sys.exit(1 if fails else 0)
