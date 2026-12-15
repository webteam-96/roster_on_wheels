-- Undo of 2026-12-15-phone-tokens.sql: removes only the copied rows. LastDeviceToken was never changed.
DELETE FROM member_fcm_tokens WHERE DeviceType = 'copied';
