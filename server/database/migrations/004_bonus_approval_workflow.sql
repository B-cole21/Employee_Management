-- Bonus approval workflow (extends existing bonuses table, no new table)
ALTER TABLE bonuses
  ADD COLUMN bonus_status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING' AFTER bonus_date,
  ADD COLUMN rejection_reason TEXT NULL AFTER bonus_status,
  ADD COLUMN approved_by INT NULL AFTER rejection_reason,
  ADD COLUMN approved_at DATETIME NULL AFTER approved_by,
  ADD COLUMN rejected_by INT NULL AFTER approved_at,
  ADD COLUMN rejected_at DATETIME NULL AFTER rejected_by;

ALTER TABLE bonuses
  ADD CONSTRAINT fk_bonus_approved_by FOREIGN KEY (approved_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_bonus_rejected_by FOREIGN KEY (rejected_by) REFERENCES employees(emp_id) ON DELETE SET NULL;

UPDATE bonuses SET bonus_status = 'APPROVED' WHERE bonus_status = 'PENDING';

CREATE INDEX idx_bonus_status ON bonuses(bonus_status);
