-- Online / offline collection switch per district or club (admin Payments page). No row = collects online.
-- The API also creates this table on startup (DatabaseInitializer.Payments.cs). Undo: 2026-12-09-payment-collection-down.sql.
CREATE TABLE IF NOT EXISTS payment_collection_settings (
    owner_type VARCHAR(10) NOT NULL,
    owner_id INT NOT NULL,
    collect_online TINYINT(1) NOT NULL DEFAULT 1,
    modified_by INT NOT NULL,
    modified_date DATETIME NOT NULL,
    PRIMARY KEY (owner_type, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
