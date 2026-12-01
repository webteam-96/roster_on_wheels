-- Kaizen Events links (plan docs/plans/2026-12-01-events-qr-integration.md, E4/E5): which Events organization a ROW
-- district or club uses, and each ROW member's Events user id. Additive and re-runnable.
-- Undo: 2026-12-01-events-links-down.sql. Same SQL as api/Services/DatabaseInitializer.EventsLinks.cs.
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events_user_links (
    row_user_id INT NOT NULL PRIMARY KEY,
    events_user_id VARCHAR(36) NOT NULL,
    created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- VARCHAR, not CHAR(36): MySqlConnector reads CHAR(36) as a Guid and the API's string ids then fail to load.
-- Fixes tables made by the first CHAR(36) version; harmless to re-run.
ALTER TABLE events_org_links MODIFY events_org_id VARCHAR(36) NOT NULL;
ALTER TABLE events_user_links MODIFY events_user_id VARCHAR(36) NOT NULL;

-- 1 = ROW granted this user Events platform super_admin (nightly role sync, Events:GrantSuperAdmin); only those are revoked.
-- MySQL 8 has no ADD COLUMN IF NOT EXISTS: run once (the API's startup adds it the same way when missing).
ALTER TABLE events_user_links ADD COLUMN platform_admin TINYINT(1) NOT NULL DEFAULT 0;

-- "Events and QR" module (plan E12): assignable per district and club in Settings > Modules and the district / club
-- module screens; assigned to none. Inserted once by key, so a SuperAdmin's later edit or delete is kept.
INSERT INTO module_master (ModuleName, ModuleKey, fk_category_id, ModuleLevel, IconClass, Description, RouteUrl,
                           IsDefaultForDistrict, IsDefaultForClub, IsDefaultForMember, SortOrder, IsActive, created_date)
SELECT 'Events and QR', 'events_qr', c.pk_category_id, 'Both', 'Ticket',
       'Registered and ticketed events: forms, registrations, badges and QR entry.', '/events/manage',
       0, 0, 1, 99, 1, NOW()
FROM module_categories c
WHERE c.CategoryName = 'Master Modules' AND c.isdeleted = 0
  AND NOT EXISTS (SELECT 1 FROM module_master WHERE ModuleKey = 'events_qr')
LIMIT 1;
-- The platform feature events_qr stays off until a SuperAdmin turns it on in Settings > Features (platform_features).
