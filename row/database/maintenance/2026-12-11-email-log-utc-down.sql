-- Undo of 2026-12-11-email-log-utc.sql: puts the same rows forward by 330 minutes again.
-- Use the same @last_id as the forward run, and run once only.
SET @last_id = 0;  -- <-- fill in the value used in the forward script; 0 changes nothing

UPDATE email_log
SET sent_at = sent_at + INTERVAL 330 MINUTE
WHERE pk_id <= @last_id
  AND (email_type IS NULL OR email_type NOT LIKE 'Sync %');

SELECT ROW_COUNT() AS rows_moved_forward_330_minutes;
