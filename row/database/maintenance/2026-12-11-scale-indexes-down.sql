-- Undo 2026-12-11-scale-indexes.sql: drops the indexes it added. No data change.

DROP INDEX idx_club_attendance_club_year ON club_attendance;
DROP INDEX idx_trf_club_year ON trf_contributions;
DROP INDEX idx_citation_entry_club_year ON district_citation_club_entry;
DROP INDEX idx_citation_entry_district_year ON district_citation_club_entry;
DROP INDEX idx_membership_dues_club ON membership_dues;
DROP INDEX idx_md_payments_member ON membership_dues_payments;
DROP INDEX idx_club_dues_payments_club ON club_dues_payments;
DROP INDEX idx_club_credits_owner ON club_credits;
DROP INDEX idx_mass_emails_owner ON club_mass_emails;
DROP INDEX idx_dc_member_district_year ON district_committee_member;
DROP INDEX idx_dc_member_member ON district_committee_member;
DROP INDEX idx_district_ag_member ON district_ag;
DROP INDEX idx_ann_district ON announcements;
