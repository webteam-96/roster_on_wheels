-- Reverses 2026-12-01-events-webhooks.sql. Clear Events__WebhookSecret first (the endpoint then answers 404) and remove
-- DatabaseInitializer.EventsWebhooks.cs, or startup recreates the tables. Members lose their Events bell rows.
DROP TABLE IF EXISTS events_notifications;
DROP TABLE IF EXISTS events_registration_members;
DROP TABLE IF EXISTS events_webhook_deliveries;
ALTER TABLE events_user_links DROP INDEX ix_events_user_links_events_user;
