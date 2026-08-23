'use strict';

const { NotFoundError } = require('../core/AppError');
const { employeeDisplayName, SQL_NAME } = require('../core/employeeName');
const { assertBankAccountUpdateAllowed, isBankAccountLocked } = require('../core/ethiopianBanks');
const { stripHrCredentialUpdates } = require('../core/accountCredentials');
const { validateEmployeeUpdate } = require('../core/employeeValidation');

class EmployeeModel {
  constructor(db) {
    this.db = db;
  }

  async createEmployee(payload) {
    const {
      name,
      firstName,
      lastName,
      grandfatherName,
      username,
      password,
      role          = 'EMPLOYEE',
      salary_policy = 'ATTENDANCE_BASED',
      base_salary   = 0,
      email         = null,
      phone         = null,
      address       = null,
      gender        = null,
      date_of_birth = null,
      position      = null,
      hireDate      = null,
      status        = 'active',
      bank_name     = null,
      account_number = null,
      account_holder_name = null,
      attendance_required = true,
    } = payload;

    const first_name = firstName || payload.first_name || null;
    const last_name  = lastName  || payload.last_name  || null;
    const grandfather_name = grandfatherName || payload.grandfather_name || null;

    const [result] = await this.db.execute(
      `INSERT INTO employees
       (first_name, last_name, grandfather_name, name, gender, date_of_birth,
        username, password, role, salary_policy, base_salary,
        email, phone, address, position, hire_date, status,
        bank_name, account_number, account_holder_name, attendance_required)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        first_name, last_name, grandfather_name, name, gender, date_of_birth,
        username, password, role, salary_policy, base_salary,
        email, phone, address, position, hireDate, status,
        bank_name, account_number, account_holder_name, attendance_required ? 1 : 0,
      ]
    );
    return { id: result.insertId };
  }

  async updateEmployee(id, payload, viewerRole = null) {
    const [existingRows] = await this.db.execute(
      'SELECT bank_name, account_number, account_holder_name, workflow_status FROM employees WHERE emp_id = ? LIMIT 1',
      [id]
    );
    if (!existingRows[0]) throw new NotFoundError('Employee not found');
    assertBankAccountUpdateAllowed(existingRows[0], payload);

    const validated = await validateEmployeeUpdate(this.db, payload, id);

    const map = {};
    if (validated.firstName !== undefined) map.first_name = validated.firstName;
    if (validated.lastName !== undefined) map.last_name = validated.lastName;
    if (validated.grandfatherName !== undefined) map.grandfather_name = validated.grandfatherName;
    if (validated.gender !== undefined) map.gender = validated.gender;
    if (validated.date_of_birth !== undefined) map.date_of_birth = validated.date_of_birth;
    if (validated.address !== undefined) map.address = validated.address;
    if (validated.email !== undefined) map.email = validated.email;
    if (validated.phone !== undefined) map.phone = validated.phone;
    if (validated.hireDate !== undefined) map.hire_date = validated.hireDate;
    if (validated.base_salary !== undefined) map.base_salary = validated.base_salary;
    if (validated.salary_policy !== undefined) map.salary_policy = validated.salary_policy;
    if (validated.status !== undefined) map.status = validated.status;
    if (payload.role !== undefined) map.role = payload.role;
    if (validated.position !== undefined) map.position = validated.position;
    if (payload.attendance_required !== undefined) {
      map.attendance_required = payload.attendance_required ? 1 : 0;
    }

    if (!isBankAccountLocked(existingRows[0])) {
      if (validated.account_holder_name !== undefined) {
        map.account_holder_name = validated.account_holder_name;
      }
      if (validated.bank_name !== undefined) {
        map.bank_name = validated.bank_name;
        map.account_number = validated.account_number;
      }
    }

    if (viewerRole) stripHrCredentialUpdates(viewerRole, existingRows[0], map);

    const fields = [];
    const values = [];
    for (const [column, value] of Object.entries(map)) {
      if (value !== undefined) {
        fields.push(`${column} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return false;

    values.push(id);
    const [result] = await this.db.execute(
      `UPDATE employees SET ${fields.join(', ')} WHERE emp_id = ?`,
      values
    );

    if (!result.affectedRows) throw new NotFoundError('Employee not found');
    return true;
  }

  async getEmployeeById(id) {
    const [rows] = await this.db.execute(
      `SELECT emp_id AS id, first_name, last_name, gender, date_of_birth,
              username, role, salary_policy, base_salary AS salary, base_salary,
              email, phone, address, position, hire_date, status, is_active,
              bank_name, account_number, account_holder_name, attendance_required
       FROM employees WHERE emp_id = ? LIMIT 1`,
      [id]
    );
    if (!rows[0]) throw new NotFoundError('Employee not found');
    return { ...rows[0], name: employeeDisplayName(rows[0]) };
  }

  async getActiveEmployees() {
    const [rows] = await this.db.execute(
      `SELECT emp_id AS id, first_name, last_name, username, role, salary_policy, base_salary AS salary, base_salary,
              is_active
       FROM employees WHERE is_active = 1 ORDER BY first_name ASC, last_name ASC`
    );
    return rows.map((r) => ({ ...r, name: employeeDisplayName(r) }));
  }

  /** Active employees who require attendance (excludes fixed-salary staff). */
  async getAttendanceEligibleEmployees() {
    const [rows] = await this.db.execute(
      `SELECT emp_id AS id, first_name, last_name, username, role, salary_policy, base_salary AS salary, base_salary,
              is_active
       FROM employees
       WHERE is_active = 1
         AND COALESCE(salary_policy, 'ATTENDANCE_BASED') != 'FIXED_STAFF'
       ORDER BY first_name ASC, last_name ASC`
    );
    return rows.map((r) => ({ ...r, name: employeeDisplayName(r) }));
  }

  async getEmployeesByIds(employeeIds) {
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) return [];
    const placeholders = employeeIds.map(() => '?').join(', ');
    const [rows] = await this.db.execute(
      `SELECT emp_id AS id, first_name, last_name, username, role, salary_policy, base_salary AS salary, base_salary, is_active
       FROM employees WHERE emp_id IN (${placeholders}) ORDER BY emp_id ASC`,
      employeeIds
    );
    return rows.map((r) => ({ ...r, name: employeeDisplayName(r) }));
  }

  async getEmployeesByRole(role) {
    const [rows] = await this.db.execute(
      `SELECT emp_id AS id, first_name, last_name, username, role, salary_policy, base_salary AS salary, base_salary, is_active
       FROM employees WHERE role = ? AND is_active = 1 ORDER BY first_name ASC, last_name ASC`,
      [role]
    );
    return rows.map((r) => ({ ...r, name: employeeDisplayName(r) }));
  }
}

module.exports = EmployeeModel;
