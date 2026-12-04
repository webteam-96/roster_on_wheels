-- Password reset tokens are stored as SHA-256 hex (AuthService.SendResetLinkAsync), like auth_magic_links.token_hash.
-- Hashes any open plaintext token in place, so links already emailed keep working after the deploy.
-- A plaintext token is 88 base64 chars; a stored hash is 64 hex chars. Run once, after the API deploy.
SET SQL_SAFE_UPDATES = 0;
UPDATE password_reset_tokens SET Token = SHA2(Token, 256) WHERE CHAR_LENGTH(Token) <> 64;
SET SQL_SAFE_UPDATES = 1;
