-- Reverses 2026-12-03-payment-accounts-stripe.sql. Connected Stripe accounts are forgotten (they stay on Stripe).
ALTER TABLE payment_accounts DROP COLUMN gateway_account_id;
ALTER TABLE payment_checkout_sessions DROP COLUMN fee_amount;
