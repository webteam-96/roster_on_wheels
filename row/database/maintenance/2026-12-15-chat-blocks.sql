-- Chat: a member can block another member (App Review guideline 1.2, 2026-12-15). Optional: the API makes the same
-- table on first use. Safe to run again. Undo: 2026-12-15-chat-blocks-down.sql
CREATE TABLE IF NOT EXISTS chat_blocks (
    blocker_id INT NOT NULL,
    blocked_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_id, blocked_id),
    KEY ix_chat_blocked (blocked_id)
);
