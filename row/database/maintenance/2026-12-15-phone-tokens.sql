-- Phone notifications read member_fcm_tokens (one row per phone) instead of member_master_profile.LastDeviceToken.
-- Copies the phones known today, so members need not open the app once before they get notifications again.
-- Members whose last app action was signing out are left out. Safe to run twice. Undo: 2026-12-15-phone-tokens-down.sql.
INSERT IGNORE INTO member_fcm_tokens (fk_member_master_profile_id, FcmToken, DeviceType, DeviceId, IsActive, isdeleted, created_date, last_used_date)
SELECT m.pk_member_master_profile_id, TRIM(m.LastDeviceToken), 'copied', LEFT(NULLIF(TRIM(m.LastImei), ''), 200), 1, 0, UTC_TIMESTAMP(),
       COALESCE(m.LastMobileVisit, UTC_TIMESTAMP())
FROM member_master_profile m
WHERE m.isdeleted = 0 AND TRIM(IFNULL(m.LastDeviceToken, '')) NOT IN ('', '0')
  AND (m.LastMobileLogout IS NULL OR m.LastMobileVisit > m.LastMobileLogout)
ORDER BY m.LastMobileVisit DESC;
