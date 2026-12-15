using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

public partial class DatabaseInitializer
{
    /// <summary>
    /// Hosted checkout sessions and connected payment accounts (Services/Payments, Controllers/PaymentAccountsController).
    /// Additive only; same SQL in database/schema.sql and database/maintenance/2026-11-04-payment-checkout.sql.
    /// Undo: database/maintenance/2026-11-04-payment-checkout-down.sql.
    /// </summary>
    /// <summary>
    /// Stripe columns (2026-12-03-payment-accounts-stripe.sql), run on EVERY startup like the Events tables: production
    /// runs with Database:SkipInit=true, and every checkout writes fee_amount. Additive and re-runnable.
    /// </summary>
    public async Task EnsurePaymentColumnsAsync()
    {
        using var connection = RowDb.Connect(_connectionString);
        await connection.OpenAsync();
        await EnsurePaymentCheckoutTablesAsync(connection);
        // Mismatches, refunds, disputes (PaymentIssues); same SQL in 2026-12-15-payment-issues.sql.
        await connection.ExecuteAsync(@"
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
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        // Stripe Connect account id (acct_...).
        await AddColumnIfNotExists(connection, "payment_accounts", "gateway_account_id", "VARCHAR(64) NULL AFTER gateway");
        // Processing fee passed on to the payer; amount = price + fee_amount.
        await AddColumnIfNotExists(connection, "payment_checkout_sessions", "fee_amount", "DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER amount");
    }

    private static async Task EnsurePaymentCheckoutTablesAsync(MySqlConnection connection)
    {
        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS payment_checkout_sessions (
                pk_id BIGINT NOT NULL AUTO_INCREMENT,
                session_token CHAR(64) NOT NULL,
                gateway VARCHAR(30) NOT NULL,
                flow VARCHAR(30) NOT NULL,
                flow_ref BIGINT NOT NULL,
                merchant_order_id VARCHAR(100) NOT NULL,
                amount DECIMAL(14,2) NOT NULL,
                currency VARCHAR(10) NOT NULL,
                description VARCHAR(300) NOT NULL,
                return_url VARCHAR(1000) NULL,
                cancel_url VARCHAR(1000) NULL,
                status VARCHAR(20) NOT NULL,
                gateway_payment_id VARCHAR(100) NULL,
                expires_at DATETIME NOT NULL,
                created_date DATETIME NOT NULL,
                completed_date DATETIME NULL,
                PRIMARY KEY (pk_id),
                UNIQUE KEY uq_payment_checkout_token (session_token),
                UNIQUE KEY uq_payment_checkout_order (merchant_order_id),
                KEY ix_payment_checkout_flow (flow, flow_ref)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS payment_accounts (
                pk_id INT NOT NULL AUTO_INCREMENT,
                owner_type VARCHAR(10) NOT NULL,
                owner_id INT NOT NULL,
                gateway VARCHAR(30) NOT NULL,
                display_name VARCHAR(100) NOT NULL,
                currency VARCHAR(10) NOT NULL,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                verified_at DATETIME NULL,
                created_by INT NOT NULL,
                created_date DATETIME NOT NULL,
                PRIMARY KEY (pk_id),
                UNIQUE KEY uq_payment_account_owner (owner_type, owner_id, gateway)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        // Online / offline collection switch per district or club (2026-12-09-payment-collection.sql). No row = online.
        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS payment_collection_settings (
                owner_type VARCHAR(10) NOT NULL,
                owner_id INT NOT NULL,
                collect_online TINYINT(1) NOT NULL DEFAULT 1,
                modified_by INT NOT NULL,
                modified_date DATETIME NOT NULL,
                PRIMARY KEY (owner_type, owner_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS club_dues_member_account_payments (
                pk_id BIGINT NOT NULL AUTO_INCREMENT,
                fk_club_dues_member_id INT NOT NULL,
                fk_route_account_id INT NOT NULL DEFAULT 0,
                fk_payment_id INT NULL,
                IsPaid TINYINT(1) NOT NULL DEFAULT 0,
                PaidDate DATETIME NULL,
                created_date DATETIME NOT NULL,
                modified_date DATETIME NULL,
                isdeleted TINYINT(1) NOT NULL DEFAULT 0,
                PRIMARY KEY (pk_id),
                UNIQUE KEY uq_club_dues_member_account (fk_club_dues_member_id, fk_route_account_id),
                KEY ix_club_dues_member_account_payment (fk_payment_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }
}
