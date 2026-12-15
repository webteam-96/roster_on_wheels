-- Signing out ends that sign-in on the server (BUG-054). Holds a SHA-256 of each signed-out session until it would have
-- expired anyway. Safe to run twice. Run BEFORE the new API starts. Undo: 2026-12-15-signed-out-sessions-down.sql.
CREATE TABLE IF NOT EXISTS signed_out_sessions (
  session_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  expires_at   DATETIME NOT NULL,
  KEY ix_signed_out_sessions_expires (expires_at)
) ENGINE=InnoDB;
