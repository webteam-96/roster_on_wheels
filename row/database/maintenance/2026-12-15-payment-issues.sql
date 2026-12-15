-- Payments a person should check: mismatches, refunds, disputes (2026-12-15). Optional: the API makes the same table
-- at startup. Safe to run again. Undo: 2026-12-15-payment-issues-down.sql
CREATE TABLE IF NOT EXISTS payment_issues (
    pk_id BIGINT NOT NULL AUTO_INCREMENT,
    kind VARCHAR(20) NOT NULL,
    gateway_payment_id VARCHAR(100) NOT NULL,
    session_token CHAR(64) NULL,
    flow VARCHAR(30) NULL,
    merchant_order_id VARCHAR(100) NULL,
    description VARCHAR(300) NULL,
    amount DECIMAL(14,2) NULL,
    currency VARCHAR(10) NULL,
    note VARCHAR(500) NOT NULL,
    created_at DATETIME NOT NULL,
    resolved_at DATETIME NULL,
    resolved_by INT NULL,
    resolution VARCHAR(500) NULL,
    PRIMARY KEY (pk_id),
    UNIQUE KEY uq_payment_issue (gateway_payment_id, kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
