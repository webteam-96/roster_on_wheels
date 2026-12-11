-- One-off correction for email_log.sent_at (qa DEEP-COM-ELG-01). NOT RUN by the fix pass: owner decides.
-- Until 11 Dec 2026 the API wrote sent_at with NOW() on a connection left in the database server's zone (India time
-- on the live server), while every screen reads the column as UTC, so those rows show 5 hours 30 minutes ahead.
-- The API now writes UTC_TIMESTAMP(). This script moves the older API-written rows back by 330 minutes.
-- Rows written by the Rotary.org sync worker (types "Sync ...") were always UTC and are left alone.
--
-- Before running:
--   1. Check the server zone: SELECT @@global.time_zone, TIMEDIFF(NOW(), UTC_TIMESTAMP());  (expect 05:30:00; if it
--      is 00:00:00 the rows are already UTC: do not run.)
--   2. Set @last_id to the last email_log.pk_id written BEFORE the fixed API was deployed
--      (SELECT MAX(pk_id) FROM email_log; taken just before the deploy). Rows after it are already UTC.
--   3. Take a backup of the table.
-- Run once only. Undo: 2026-12-11-email-log-utc-down.sql with the same @last_id.
SET @last_id = 0;  -- <-- fill in; 0 changes nothing

UPDATE email_log
SET sent_at = sent_at - INTERVAL 330 MINUTE
WHERE pk_id <= @last_id
  AND (email_type IS NULL OR email_type NOT LIKE 'Sync %');

SELECT ROW_COUNT() AS rows_moved_back_330_minutes;
