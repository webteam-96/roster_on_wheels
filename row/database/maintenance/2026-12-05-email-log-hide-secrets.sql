-- Hide secrets already stored in email_log.body_html (pen test 5 Dec): temporary passwords, one-time codes and live
-- password-reset / magic sign-in links. New rows are masked by the API (EmailSecret.Redact); this masks the old ones.
-- One way only: the masked values cannot be restored (they were never meant to be kept). Back up email_log first:
--   CREATE TABLE email_log_bak_20261205 AS SELECT * FROM email_log;
-- Needs MySQL 8 (REGEXP_REPLACE). Safe to run again.
SET SQL_SAFE_UPDATES = 0;

-- Reset and magic-link tokens in links.
UPDATE email_log
SET body_html = REGEXP_REPLACE(body_html, '(reset-password\\?token=|login\\?magic=)[^"''&<[:space:]]+', '$1[hidden]')
WHERE body_html REGEXP 'reset-password\\?token=|login\\?magic=';

-- Temporary passwords (English label; other languages are caught by the code rule below when the value is one word).
UPDATE email_log
SET body_html = REGEXP_REPLACE(body_html, '(Temporary Password:</strong>[[:space:]]*)[^<[:space:]]+', '$1[hidden]')
WHERE body_html LIKE '%Temporary Password:%';

-- One-time codes and app sign-in codes, shown in large spaced type (letter-spacing) in every OTP template.
UPDATE email_log
SET body_html = REGEXP_REPLACE(body_html, '(letter-spacing:[^>]*>)[[:space:]]*[A-Za-z0-9-]{4,12}[[:space:]]*(<)', '$1[hidden]$2')
WHERE body_html LIKE '%letter-spacing%';

SET SQL_SAFE_UPDATES = 1;
