-- Monthly report: which Club Service entry a recorded meeting was added as (NULL: not added). The API adds the column
-- itself at start-up when it is missing; run this only where it should exist before the new API starts.
ALTER TABLE club_attendance ADD COLUMN fk_report_entry_id INT NULL;
