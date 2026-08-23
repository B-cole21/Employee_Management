-- Admin-defined non-working days (holidays / office closed). All active staff marked Present.

CREATE TABLE IF NOT EXISTS company_closed_days (
  closed_date   DATE NOT NULL PRIMARY KEY,
  title         VARCHAR(200) NOT NULL DEFAULT '',
  notes         VARCHAR(500) NULL,
  created_by    INT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_company_closed_days_created ON company_closed_days(created_at);
