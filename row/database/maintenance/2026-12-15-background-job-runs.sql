-- When each background job last ran and whether it worked (Super Admin > Background jobs). One row per job, day and result.
-- Safe to run twice; the API also makes it at start-up. Undo: 2026-12-15-background-job-runs-down.sql.
CREATE TABLE IF NOT EXISTS background_job_runs (
  job_name VARCHAR(80) NOT NULL,
  run_day DATE NOT NULL,
  ok TINYINT(1) NOT NULL,
  runs INT NOT NULL DEFAULT 1,
  every_seconds INT NOT NULL,
  last_at DATETIME NOT NULL,
  last_ms INT NOT NULL,
  detail VARCHAR(400) NULL,
  PRIMARY KEY (job_name, run_day, ok)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
