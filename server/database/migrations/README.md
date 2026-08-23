# Database migrations

- **Fresh install:** use `server/database/schema.sql` (full reset — all tables, indexes, seed settings).
- **Existing DB:** start the server — `migrate.js` applies legacy patches and new `.sql` files in sorted order.

Add new changes as `NNN_description.sql`. Each file is recorded in `schema_migrations` and runs once.

## Tables in use (do not drop)

| Area | Tables |
|------|--------|
| Core | `employees`, `admin_settings`, `schema_migrations` |
| Attendance | `attendance`, `attendance_monthly_approval` |
| Leave | `leave_requests`, `leave_document_audit` |
| Payroll | `payroll_run`, `payroll_detail`, `payroll_salary_exports`, `payroll_salary_export_lines` |
| Payslip appeals | `payslip_appeals`, `payslip_appeal_corrections` |
| Bonuses | `bonuses` |
| Notifications | `notifications` |
| Chat | `chat_conversations`, `chat_participants`, `chat_messages` |
| Maintenance | `maintenance_audit_log` |

## Removed / unused (migration 012)

- `company_closed_days` — never wired in application code
- `employees.face_descriptor` — face login uses `avatar` only
- Legacy `departments`, `positions` — removed from schema earlier

Do not put destructive `DROP DATABASE` scripts in this folder.
