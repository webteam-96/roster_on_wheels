-- Cross-district access is removed from ROW (owner 2026-12-15). The code no longer reads this table, so running this is
-- optional and only tidies up. It deletes the old grants for good: back the table up first. Uses stay in audit_log.
-- Undo (empty table): 2026-12-15-remove-cross-district-access-down.sql
DROP TABLE IF EXISTS district_access_grants;
