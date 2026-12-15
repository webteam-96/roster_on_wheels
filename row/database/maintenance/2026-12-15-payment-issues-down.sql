-- Undo of 2026-12-15-payment-issues.sql. The list of checked and unchecked payments is lost; Stripe keeps its own record.
DROP TABLE IF EXISTS payment_issues;
