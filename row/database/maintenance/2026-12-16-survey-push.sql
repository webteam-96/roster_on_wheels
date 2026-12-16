-- Phone push for surveys. Safe to run twice. Run BEFORE the new API starts. Undo: 2026-12-16-survey-push-down.sql.
-- Surveys already published count as sent, so nobody gets a push for an old survey.
SET @new := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'push_sent_at');
SET @q := IF(@new, 'ALTER TABLE surveys ADD COLUMN push_sent_at DATETIME NULL', 'DO 0');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;
SET @q := IF(@new, 'UPDATE surveys SET push_sent_at = UTC_TIMESTAMP() WHERE status <> ''draft''', 'DO 0');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

CREATE TABLE IF NOT EXISTS survey_push_log (
  pk_id INT AUTO_INCREMENT PRIMARY KEY,
  fk_survey_id INT NOT NULL,
  fk_member_master_profile_id INT NOT NULL,
  FcmToken VARCHAR(500) NULL,
  Status VARCHAR(20) NOT NULL,
  FirebaseMessageId VARCHAR(200) NULL,
  ErrorMessage VARCHAR(1000) NULL,
  SentAt DATETIME NULL,
  created_date DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_survey (fk_survey_id),
  KEY idx_member_status (fk_member_master_profile_id, Status)
);
