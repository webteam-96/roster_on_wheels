using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

public partial class DatabaseInitializer
{
    /// <summary>
    /// Kaizen Events webhooks (Services/Events/EventsWebhookService.cs). Additive only; same SQL in
    /// database/maintenance/2026-12-01-events-webhooks.sql (undo: 2026-12-01-events-webhooks-down.sql).
    /// </summary>
    private static async Task EnsureEventsWebhooksTablesAsync(MySqlConnection connection)
    {
        await connection.ExecuteAsync(EventsWebhooksSql);
        // Webhooks look a member up by their Events user id.
        if (await connection.ExecuteScalarAsync<int>(@"
                SELECT COUNT(*) FROM information_schema.STATISTICS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events_user_links' AND INDEX_NAME = 'ix_events_user_links_events_user'") == 0)
            await connection.ExecuteAsync("ALTER TABLE events_user_links ADD INDEX ix_events_user_links_events_user (events_user_id)");
    }

    internal const string EventsWebhooksSql = @"
        CREATE TABLE IF NOT EXISTS events_webhook_deliveries (
            delivery_id VARCHAR(36) NOT NULL PRIMARY KEY,
            type VARCHAR(40) NOT NULL,
            received_at DATETIME NOT NULL,
            KEY ix_events_webhook_deliveries_received (received_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        CREATE TABLE IF NOT EXISTS events_registration_members (
            registration_id VARCHAR(36) NOT NULL PRIMARY KEY,
            fk_member_id INT NOT NULL,
            created_at DATETIME NOT NULL,
            KEY ix_events_registration_members_member (fk_member_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        CREATE TABLE IF NOT EXISTS events_notifications (
            id INT AUTO_INCREMENT PRIMARY KEY,
            fk_member_id INT NOT NULL,
            type VARCHAR(40) NOT NULL,
            title VARCHAR(250) NOT NULL,
            body VARCHAR(500) NULL,
            deep_link VARCHAR(100) NOT NULL,
            event_slug VARCHAR(80) NULL,
            created_at DATETIME NOT NULL,
            KEY ix_events_notifications_member (fk_member_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";
}
