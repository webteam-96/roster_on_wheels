-- Reverses 2026-12-01-events-links.sql. The Events organizations and users stay in Events; only ROW's links go.
-- Switch Events off first (Events__Enabled=false) and remove DatabaseInitializer.EventsLinks.cs, or startup recreates them.
SET SQL_SAFE_UPDATES = 0;
DELETE dm FROM district_modules dm JOIN module_master m ON m.pk_module_id = dm.fk_module_id WHERE m.ModuleKey = 'events_qr';
DELETE cm FROM club_modules cm JOIN module_master m ON m.pk_module_id = cm.fk_module_id WHERE m.ModuleKey = 'events_qr';
DELETE FROM module_master WHERE ModuleKey = 'events_qr';
DELETE FROM platform_features WHERE feature_key = 'events_qr';
SET SQL_SAFE_UPDATES = 1;
DROP TABLE IF EXISTS events_user_links;
DROP TABLE IF EXISTS events_org_links;
