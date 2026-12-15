-- Undo of the background job record (the API makes background_job_runs itself at start-up). It holds only run times and
-- results. Put the previous API back first, or the running one creates the table again at its next start.
DROP TABLE IF EXISTS background_job_runs;
