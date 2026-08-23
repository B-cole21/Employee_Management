-- Performance indexes for common list/filter queries (safe if already exist)

CREATE INDEX idx_attendance_date ON attendance(date);
CREATE INDEX idx_attendance_employee_date ON attendance(employee_id, date);
CREATE INDEX idx_leave_status_created ON leave_requests(status, created_at);
CREATE INDEX idx_leave_employee_created ON leave_requests(employee_id, created_at);
CREATE INDEX idx_employees_status_active ON employees(status, is_active);
CREATE INDEX idx_payroll_run_year_month ON payroll_run(`year_month`);
