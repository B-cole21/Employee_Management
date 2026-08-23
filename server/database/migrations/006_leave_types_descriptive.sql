-- Descriptive leave types (replaces bare PAID/UNPAID/SICK in leave_type column).

UPDATE leave_requests SET leave_type = 'ANNUAL' WHERE UPPER(leave_type) IN ('PAID', 'ANNUAL');
UPDATE leave_requests SET leave_type = 'SICK' WHERE UPPER(leave_type) IN ('SICK');
UPDATE leave_requests SET leave_type = 'UNPAID' WHERE UPPER(leave_type) = 'UNPAID';
UPDATE leave_requests SET leave_type = 'PERSONAL' WHERE leave_type = 'casual';
UPDATE leave_requests SET leave_type = 'MATERNITY' WHERE leave_type = 'maternity';
UPDATE leave_requests SET leave_type = 'PATERNITY' WHERE leave_type = 'paternity';
UPDATE leave_requests SET leave_type = 'OTHER' WHERE leave_type = 'other';

UPDATE leave_requests
SET approved_leave_type = CASE UPPER(leave_type)
  WHEN 'ANNUAL' THEN 'PAID'
  WHEN 'PERSONAL' THEN 'PAID'
  WHEN 'MATERNITY' THEN 'PAID'
  WHEN 'PATERNITY' THEN 'PAID'
  WHEN 'BEREAVEMENT' THEN 'PAID'
  WHEN 'OTHER' THEN 'PAID'
  WHEN 'SICK' THEN 'SICK'
  WHEN 'STUDY' THEN 'UNPAID'
  WHEN 'UNPAID' THEN 'UNPAID'
  ELSE COALESCE(approved_leave_type, 'PAID')
END
WHERE status = 'approved'
  AND (approved_leave_type IS NULL OR UPPER(approved_leave_type) NOT IN ('PAID', 'UNPAID', 'SICK'));

ALTER TABLE leave_requests
  MODIFY COLUMN leave_type ENUM(
    'ANNUAL','SICK','PERSONAL','MATERNITY','PATERNITY','BEREAVEMENT','UNPAID','STUDY','OTHER','PERMANENT'
  ) NOT NULL;
