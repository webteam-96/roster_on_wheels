-- Read-only MySQL login for the AI assistant's data tools (ConnectionStrings:AssistantReadOnly).
-- The tools only run fixed SELECTs, but this makes it impossible for any bug to write.
--
-- 1. Replace <DATABASE> with the live schema name and <STRONG_PASSWORD> with a new random password.
--    Never commit the real password - put it only in the server's connection string.
-- 2. Run as an admin user on the DB server.
-- 3. Set on the API server (environment variable, not appsettings.json):
--      ConnectionStrings__AssistantReadOnly = Server=localhost;Database=<DATABASE>;Uid=row_assistant_ro;Pwd=<STRONG_PASSWORD>;...
--
-- SELECT on the whole schema (not table by table): the year-wise project tables are created every
-- rotary year, and YearTableResolver must see both projects + photos tables in information_schema.

CREATE USER IF NOT EXISTS 'row_assistant_ro'@'localhost' IDENTIFIED BY '<STRONG_PASSWORD>';
GRANT SELECT ON `<DATABASE>`.* TO 'row_assistant_ro'@'localhost';
FLUSH PRIVILEGES;
