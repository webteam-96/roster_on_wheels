-- Undo of 2026-12-15-signed-out-sessions.sql. Put the previous API back first: signed-out tokens work again until they expire.
DROP TABLE IF EXISTS signed_out_sessions;
