using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

public partial class DatabaseInitializer
{
    /// <summary>
    /// Kaizen Events links (Services/Events/EventsLinkService.cs, plan 2026-12-01). Additive only; same SQL in
    /// database/maintenance/2026-12-01-events-links.sql (undo: 2026-12-01-events-links-down.sql).
    /// enabled = 0 keeps the Events org for a later switch-on instead of creating a second one.
    /// </summary>
    private static async Task EnsureEventsLinksTablesAsync(MySqlConnection connection)
    {
        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS events_org_links (
                id INT AUTO_INCREMENT PRIMARY KEY,
                row_scope_type VARCHAR(8) NOT NULL,
                row_scope_id INT NOT NULL,
                events_org_id VARCHAR(36) NOT NULL,
                enabled TINYINT(1) NOT NULL DEFAULT 1,
                created_at DATETIME NOT NULL,
                created_by INT NULL,
                UNIQUE KEY uk_events_org_scope (row_scope_type, row_scope_id),
                UNIQUE KEY uk_events_org_id (events_org_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS events_user_links (
                row_user_id INT NOT NULL PRIMARY KEY,
                events_user_id VARCHAR(36) NOT NULL,
                created_at DATETIME NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        // VARCHAR, not CHAR(36): MySqlConnector reads CHAR(36) as a Guid and Dapper then cannot fill the string ids.
        // Re-running MODIFY is harmless; it fixes tables made by the first CHAR(36) version.
        await connection.ExecuteAsync("ALTER TABLE events_org_links MODIFY events_org_id VARCHAR(36) NOT NULL");
        await connection.ExecuteAsync("ALTER TABLE events_user_links MODIFY events_user_id VARCHAR(36) NOT NULL");
        // 1 = ROW granted this user Events platform super_admin (EventsLinkService.SyncPlatformAdminsAsync); only those are revoked.
        await AddColumnIfNotExists(connection, "events_user_links", "platform_admin", "TINYINT(1) NOT NULL DEFAULT 0");

        // "Events and QR" module (plan E12): assignable per district and club on the existing module screens; assigned
        // to none by default. Inserted once by key: a SuperAdmin's later edit or delete of the row is kept.
        await connection.ExecuteAsync(@"
            INSERT INTO module_master (ModuleName, ModuleKey, fk_category_id, ModuleLevel, IconClass, Description, RouteUrl,
                                       IsDefaultForDistrict, IsDefaultForClub, IsDefaultForMember, SortOrder, IsActive, created_date)
            SELECT 'Events and QR', 'events_qr', c.pk_category_id, 'Both', 'Ticket',
                   'Registered and ticketed events: forms, registrations, badges and QR entry.', '/events/manage',
                   0, 0, 1, 99, 1, NOW()
            FROM module_categories c
            WHERE c.CategoryName = 'Master Modules' AND c.isdeleted = 0
              AND NOT EXISTS (SELECT 1 FROM module_master WHERE ModuleKey = 'events_qr')
            LIMIT 1");
    }
}
