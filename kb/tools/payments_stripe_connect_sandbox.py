"""Stripe Connect on a real Stripe sandbox: a club already connected through ROW (Connect button -> Accounts v2 ->
Stripe onboarding completed by a person, with Stripe's test data) receives membership dues paid with test card 4242.
Checks: ROW marked the account verified from Stripe's account.updated, the payer pays dues + card fee, the club is
seller of record and receives exactly the dues, the fee stays with ROW.

    python -I kb/tools/payments_stripe_connect_sandbox.py <api_base> <club_id>

Env: ROW_E2E_JWT_SECRET (the API's JWT key), ROW_E2E_STRIPE_KEY (sandbox sk_test_... key, never commit it).
The API runs with Payments__Provider=stripe and the same key; `stripe listen --forward-to <api>/api/public/payments/stripe/webhook
--forward-connect-to <same>` delivers the webhooks. Onboarding cannot be scripted (Stripe shows a CAPTCHA to automated
browsers): connect the club in ROW and finish Stripe's page by hand first. Local copy only; test rows are removed.
"""
import sys, os, json, time, urllib.request, urllib.error, base64, hmac, hashlib
API, CLUB = sys.argv[1].rstrip("/"), sys.argv[2]
KEY = os.environ["ROW_E2E_STRIPE_KEY"].strip()
SECRET = os.environ["ROW_E2E_JWT_SECRET"]
os.environ.setdefault("ROW_E2E_WEBHOOK_SECRET", "unused")
HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv = ["x", API, "3317", "row_prod_copy"]
src = open(os.path.join(HERE, "payments_stripe_e2e.py"), encoding="utf-8").read()
g = {"__name__": "helpers"}; exec(src[:src.index("sa = sql(")], g)
sql, call, check, pay_on_stripe, wait_for, b64 = g["sql"], g["call"], g["check"], g["pay_on_stripe"], g["wait_for"], g["b64"]
ACCT = sql(f"SELECT gateway_account_id FROM payment_accounts WHERE owner_type='club' AND owner_id={CLUB} AND gateway='stripe'")
def payer_token(dues_id, member_id):
    payload = b64(json.dumps({"d": dues_id, "m": member_id, "e": int(time.time()) + 600}).encode())
    return f"{payload}.{b64(hmac.new(SECRET.encode(), payload.encode(), hashlib.sha256).digest())}"
def stripe(path, data=None, method="GET"):
    req = urllib.request.Request("https://api.stripe.com/v1/" + path, data=data, method=method,
                                 headers={"Authorization": "Basic " + base64.b64encode((KEY + ":").encode()).decode()})
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        return json.load(e)


sa = sql("SELECT mr.fk_member_master_profile_id FROM member_roles mr JOIN roles r ON r.pk_role_id=mr.fk_role_id WHERE r.RoleName='SuperAdmin' AND mr.IsActive=1 AND mr.isdeleted=0 LIMIT 1")
member = sql(f"SELECT pk_member_master_profile_id FROM member_master_profile WHERE pk_member_master_profile_id<>{sa} AND pk_member_master_profile_id NOT IN (SELECT fk_member_master_profile_id FROM member_roles WHERE IsActive=1 AND isdeleted=0 AND fk_role_id<>0) LIMIT 1")
token_ = None
try:
    club = CLUB
    district = sql(f"SELECT fk_district_id FROM club_master WHERE pk_club_id={club}")
    check("club's account is verified in ROW (by Stripe's account.updated webhook)",
          sql(f"SELECT verified_at IS NOT NULL FROM payment_accounts WHERE owner_type='club' AND owner_id={club} AND gateway_account_id='{ACCT}'") == "1")
    md = sql(f"INSERT INTO membership_dues (fk_club_id, fk_district_id, RotaryYear, Purpose, OnlineSurchargePercent, Currency, IsActive, isdeleted) VALUES ({club},{district},'2026-27','e2e-stripe',0,'USD',1,0); SELECT LAST_INSERT_ID();")
    sql(f"INSERT INTO membership_dues_member_fees (fk_membership_dues_id, fk_member_profile_id, AnnualAmount, Semi1Amount, Semi2Amount, isdeleted) VALUES ({md},{member},120,60,60,0)")
    st, o = call("POST", f"/api/public/membership-dues/{md}/pay", None, {"feeType": 1}, {"X-Payer-Token": payer_token(int(md), int(member))})
    check("dues: real Checkout Session", st == 200 and o["checkout"]["redirectUrl"].startswith("https://checkout.stripe.com/"), f"{st} {str(o)[:300]}")
    token_ = o["checkout"]["token"]
    st, sess = call("GET", f"/api/public/payments/checkout/{token_}")
    print("   session:", sess["amount"], sess["currency"], "fee", sess["fee"])
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1280, "height": 900})
        pg.route("http://localhost:3300/**", lambda r: r.fulfill(status=200, body="ROW"))
        pg.goto(o["checkout"]["redirectUrl"]); pg.wait_for_timeout(6000); pg.screenshot(path=os.path.join(os.environ.get("ROW_E2E_SHOTS", "."), "dues_checkout.png"))
        end, err = pay_on_stripe(pg, o["checkout"]["redirectUrl"], "4242424242424242")
        b.close()
    check("dues: paid with 4242, webhook marks the member's dues paid",
          wait_for(f"SELECT IsPaid FROM membership_dues_payments WHERE pk_id={o['paymentId']}", "1"), f"{end} {err}")
    pi_id = sql(f"SELECT gateway_payment_id FROM payment_checkout_sessions WHERE session_token='{token_}'")
    pi = stripe(f"payment_intents/{pi_id}")
    ch = stripe(f"charges/{pi['latest_charge']}")
    tr = stripe(f"transfers/{ch['transfer']}") if ch.get("transfer") else {}
    print("   stripe: charged", pi.get("amount"), pi.get("currency"), "on_behalf_of", pi.get("on_behalf_of"),
          "destination", (pi.get("transfer_data") or {}).get("destination"), "transfer", tr.get("amount"), "to", tr.get("destination"))
    check("Stripe charged the payer dues + card fee", pi.get("amount") == round(float(sess["amount"]) * 100), str(pi.get("amount")))
    check("the club is seller of record (on_behalf_of) and the destination", pi.get("on_behalf_of") == ACCT
          and (pi.get("transfer_data") or {}).get("destination") == ACCT)
    check("the club received exactly the dues (120.00), the fee stayed with ROW", tr.get("amount") == 12000 and tr.get("destination") == ACCT, str(tr)[:200])
finally:
    sql("DELETE s FROM membership_dues_settlements s JOIN membership_dues d ON d.pk_membership_dues_id=s.fk_membership_dues_id WHERE d.Purpose='e2e-stripe'")
    sql("DELETE p FROM membership_dues_payments p JOIN membership_dues d ON d.pk_membership_dues_id=p.fk_membership_dues_id WHERE d.Purpose='e2e-stripe'")
    sql("DELETE f FROM membership_dues_member_fees f JOIN membership_dues d ON d.pk_membership_dues_id=f.fk_membership_dues_id WHERE d.Purpose='e2e-stripe'")
    sql("DELETE FROM membership_dues WHERE Purpose='e2e-stripe'")
    if token_: sql(f"DELETE FROM payment_checkout_sessions WHERE session_token='{token_}'")
print("\n", g["fails"], "failed")
