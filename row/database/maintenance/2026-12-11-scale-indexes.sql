-- qa/scale-review.md PERF-016: indexes on the club / district / year columns the dashboards and lists filter by.
-- Additive, no data change. Tables are small today, each statement takes well under a second and does not block writes.
-- Tried on the local copy (row_prod_copy) only, 11 Dec. NOT run on the live database: owner decision.
-- MySQL has no CREATE INDEX IF NOT EXISTS: before running, check each table with SHOW INDEX and skip a line whose
-- index name is already there (the statement fails with 'Duplicate key name', nothing is harmed).
-- Undo: 2026-12-11-scale-indexes-down.sql.

CREATE INDEX idx_club_attendance_club_year ON club_attendance (fk_club_id, fk_year_id, isdeleted) ALGORITHM=INPLACE LOCK=NONE;  -- dashboards count meetings per club and year
CREATE INDEX idx_trf_club_year ON trf_contributions (fk_club_id, fk_year_id, isdeleted) ALGORITHM=INPLACE LOCK=NONE;  -- club overview and foundation sums per club and year
CREATE INDEX idx_citation_entry_club_year ON district_citation_club_entry (fk_club_id, fk_year_id) ALGORITHM=INPLACE LOCK=NONE;  -- read on every club overview
CREATE INDEX idx_citation_entry_district_year ON district_citation_club_entry (fk_district_id, fk_year_id) ALGORITHM=INPLACE LOCK=NONE;  -- district award matrix
CREATE INDEX idx_membership_dues_club ON membership_dues (fk_club_id, fk_district_id) ALGORITHM=INPLACE LOCK=NONE;  -- dues screens and available-years
CREATE INDEX idx_md_payments_member ON membership_dues_payments (fk_member_profile_id) ALGORITHM=INPLACE LOCK=NONE;  -- a member's dues payments
CREATE INDEX idx_club_dues_payments_club ON club_dues_payments (fk_club_id) ALGORITHM=INPLACE LOCK=NONE;  -- a club's district dues payments
CREATE INDEX idx_club_credits_owner ON club_credits (fk_district_id, fk_club_id) ALGORITHM=INPLACE LOCK=NONE;  -- credit balance in the district top bar
CREATE INDEX idx_mass_emails_owner ON club_mass_emails (fk_club_id, fk_district_id, isdeleted) ALGORITHM=INPLACE LOCK=NONE;  -- mass email lists per club or district
CREATE INDEX idx_dc_member_district_year ON district_committee_member (fk_district_id, fk_year_id) ALGORITHM=INPLACE LOCK=NONE;  -- committee screens
CREATE INDEX idx_dc_member_member ON district_committee_member (fk_member_id) ALGORITHM=INPLACE LOCK=NONE;  -- one member's committee roles
CREATE INDEX idx_district_ag_member ON district_ag (fk_member_id, is_active, isdeleted) ALGORITHM=INPLACE LOCK=NONE;  -- AG scope check on every club request
CREATE INDEX idx_ann_district ON announcements (fk_district_id, isdeleted) ALGORITHM=INPLACE LOCK=NONE;  -- district announcement lists
