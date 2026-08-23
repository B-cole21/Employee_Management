-- Track which employees' HR-finalized salaries were exported per month
-- (custom export marks employees so monthly bulk export skips them).

CREATE TABLE IF NOT EXISTS payroll_salary_exports (
  id            INT PRIMARY KEY AUTO_INCREMENT,
  `year_month`  CHAR(7) NOT NULL,
  export_type   ENUM('custom', 'monthly') NOT NULL,
  exported_by   INT NOT NULL,
  employee_count INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pse_exporter FOREIGN KEY (exported_by) REFERENCES employees(emp_id) ON DELETE CASCADE,
  INDEX idx_pse_month (`year_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payroll_salary_export_lines (
  id                 INT PRIMARY KEY AUTO_INCREMENT,
  export_id          INT NOT NULL,
  `year_month`       CHAR(7) NOT NULL,
  employee_id        INT NOT NULL,
  payroll_detail_id  INT NOT NULL,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_psel_export FOREIGN KEY (export_id) REFERENCES payroll_salary_exports(id) ON DELETE CASCADE,
  CONSTRAINT fk_psel_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE CASCADE,
  CONSTRAINT fk_psel_detail FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE CASCADE,
  UNIQUE KEY uq_psel_employee_month (employee_id, `year_month`),
  INDEX idx_psel_month (`year_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
