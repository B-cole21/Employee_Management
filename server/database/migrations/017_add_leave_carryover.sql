-- 017: Add leave carryover table
CREATE TABLE IF NOT EXISTS leave_carryover (
    id            INT PRIMARY KEY AUTO_INCREMENT,
    employee_id   INT NOT NULL,
    from_year     INT NOT NULL COMMENT 'The year from which days are carried over (e.g. 2025 for 2025→2026)',
    paid_days     DECIMAL(5,1) NOT NULL DEFAULT 0 COMMENT 'Unused PAID days carried forward',
    sick_days     DECIMAL(5,1) NOT NULL DEFAULT 0 COMMENT 'Unused SICK days carried forward',
    notes         TEXT,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_employee_year (employee_id, from_year),
    CONSTRAINT fk_carryover_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Add carryover settings
INSERT IGNORE INTO admin_settings (setting_key, setting_value, description) VALUES
('leave_carryover_max_paid', '14', 'Max PAID leave days that carry over from previous year'),
('leave_carryover_max_sick', '10', 'Max SICK leave days that carry over from previous year');
