-- Permanent leave: no end date (ongoing / separation).
-- Safe to re-run if total_days was already dropped.

ALTER TABLE leave_requests MODIFY COLUMN end_date DATE NULL;

ALTER TABLE leave_requests
  MODIFY COLUMN leave_type ENUM(
    'ANNUAL','SICK','PERSONAL','MATERNITY','PATERNITY','BEREAVEMENT',
    'UNPAID','STUDY','OTHER','PERMANENT'
  ) NOT NULL;
