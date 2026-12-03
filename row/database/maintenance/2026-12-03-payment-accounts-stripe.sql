-- Stripe Connect: the connected account id (acct_...) of a district's or club's payment account.
-- Additive. Undo: 2026-12-03-payment-accounts-stripe-down.sql. The API also adds it on start (DatabaseInitializer.Payments.cs).
SET @have := (SELECT COUNT(*) FROM information_schema.COLUMNS
              WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_accounts' AND COLUMN_NAME = 'gateway_account_id');
SET @sql := IF(@have = 0, 'ALTER TABLE payment_accounts ADD COLUMN gateway_account_id VARCHAR(64) NULL AFTER gateway', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Processing fee passed on to the payer (amount = price + fee_amount).
SET @have := (SELECT COUNT(*) FROM information_schema.COLUMNS
              WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_checkout_sessions' AND COLUMN_NAME = 'fee_amount');
SET @sql := IF(@have = 0, 'ALTER TABLE payment_checkout_sessions ADD COLUMN fee_amount DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER amount', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
