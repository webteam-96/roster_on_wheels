-- Undo of 2026-12-15-recorded-meetings.sql. Entries already added to reports stay. Put the previous API back first,
-- or the running one adds the column again at its next start.
ALTER TABLE club_attendance DROP COLUMN fk_report_entry_id;
