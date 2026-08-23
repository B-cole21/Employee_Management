-- Restore company_closed_days table (dropped in 012, now wired for payroll).
-- HR adds holidays / office-closed days; attendance-based staff are auto-marked Present.

CREATE TABLE IF NOT EXISTS company_closed_days (
  closed_date   DATE NOT NULL PRIMARY KEY,
  title         VARCHAR(200) NOT NULL DEFAULT '',
  notes         VARCHAR(500) NULL,
  created_by    INT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_closed_days_date (closed_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
