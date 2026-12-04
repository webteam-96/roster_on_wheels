-- Reverses 2026-12-04-reset-token-hash.sql as far as possible: a hash cannot be turned back into its token, so open
-- reset links are closed instead (members ask for a new link). Deploy the previous API first.
SET SQL_SAFE_UPDATES = 0;
UPDATE password_reset_tokens SET IsUsed = 1, UsedDate = NOW() WHERE IsUsed = 0 AND CHAR_LENGTH(Token) = 64;
SET SQL_SAFE_UPDATES = 1;
