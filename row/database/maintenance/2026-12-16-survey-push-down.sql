-- Undo of 2026-12-16-survey-push.sql. Put the previous API back first.
DROP TABLE IF EXISTS survey_push_log;
ALTER TABLE surveys DROP COLUMN push_sent_at;
