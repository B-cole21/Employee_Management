'use strict';

const bcrypt = require('bcryptjs');
const { employeeDisplayName } = require('../core/employeeName');
const {
  ValidationError,
  AuthorizationError,
  NotFoundError,
  InvalidOperationError,
} = require('../core/AppError');
const { assertRequired } = require('../core/validators');
const { resolveBankAccountUpdate } = require('../core/ethiopianBanks');
const {
  validateEmployeeProfile,
  assertUsername,
  assertPassword,
  assertUniqueUsername,
} = require('../core/employeeValidation');
const {
  isAwaitingCredentials,
  generatePendingUsername,
  generateTempPassword,
} = require('../core/workflowCredentials');
const { assertProfilePhoto } = require('../core/profilePhoto');

const VALID_ROLES = ['ADMIN', 'EMPLOYEE', 'HR_MANAGER', 'PAYROLL_OFFICER'];

class WorkflowService {
  constructor(pool) {
    this.pool = pool;
  }

  // ── Role assertions ──────────────────────────────────────────────────────

  _assertAdmin(actor) {
    if (!actor || actor.role !== 'ADMIN') {
      throw new AuthorizationError('Admin role required');
    }
  }

  _assertHr(actor) {
    if (!actor || actor.role !== 'HR_MANAGER') {
      throw new AuthorizationError('HR Manager role required');
    }
  }

  _mapEmployeeRow(e, extra = {}) {
    return {
      id:               Number(e.emp_id),
      name:             employeeDisplayName(e),
      firstName:        e.first_name || '',
      lastName:         e.last_name || '',
      grandfatherName:  e.grandfather_name || '',
      gender:           e.gender || '',
      date_of_birth:    e.date_of_birth || '',
      address:          e.address || '',
      username:         e.username,
      role:             e.role,
      email:            e.email,
      phone:            e.phone,
      position:         e.position,
      bank_name:        e.bank_name,
      account_number:   e.account_number,
      account_holder_name: e.account_holder_name || '',
      hireDate:         e.hire_date,
      base_salary:      e.base_salary != null ? Number(e.base_salary) : null,
      salary_policy:    e.salary_policy,
      status:           e.status,
      workflow_status:  e.workflow_status,
      profile_completed: !!e.profile_completed,
      rejection_reason: e.rejection_reason || null,
      created_at:       e.created_at,
      awaiting_credentials: isAwaitingCredentials(e.username),
      ...extra,
    };
  }

  // ── HR submits a new employee profile (no login yet) ─────────────────────

  async submitEmployeeProfile(actor, profileData) {
    this._assertHr(actor);

    assertProfilePhoto(profileData.avatar, profileData.avatar_mime);

    const validated = await validateEmployeeProfile(this.pool, profileData, {
      requireBanking: true,
      requireEmail: true,
      requireAllFields: true,
    });

    const role = String(profileData.role || 'EMPLOYEE').trim().toUpperCase();
    if (!VALID_ROLES.includes(role)) {
      throw new ValidationError('Role must be one of: ' + VALID_ROLES.join(', '));
    }

    const { bankName, accountNumber } = resolveBankAccountUpdate(
      {},
      {
        ...profileData,
        bank_name: validated.bank_name,
        bank_name_other: profileData.bank_name_other,
        account_number: validated.account_number,
      }
    );

    const salaryPolicy = validated.salary_policy;
    const attendanceRequired = salaryPolicy !== 'FIXED_STAFF';
    const pendingUsername = generatePendingUsername();
    const hashedPassword = await bcrypt.hash(generateTempPassword(), 10);

    const cols = [
      'username', 'password', 'role', 'is_active', 'workflow_status', 'profile_completed',
      'first_name', 'last_name', 'grandfather_name', 'gender', 'date_of_birth', 'address',
      'email', 'phone', 'position', 'hire_date', 'base_salary',
      'bank_name', 'account_number', 'account_holder_name',
      'salary_policy', 'attendance_required',
    ];
    const vals = [
      pendingUsername, hashedPassword, role, false, 'PENDING', true,
      validated.firstName, validated.lastName, validated.grandfatherName, validated.gender, validated.date_of_birth,
      validated.address, validated.email, validated.phone, validated.position,
      validated.hireDate, validated.base_salary, bankName, accountNumber,
      validated.account_holder_name, salaryPolicy, attendanceRequired ? 1 : 0,
    ];

    if (profileData.avatar) {
      cols.push('avatar', 'avatar_mime');
      vals.push(profileData.avatar, profileData.avatar_mime || null);
    }

    const placeholders = cols.map(() => '?').join(', ');
    const [result] = await this.pool.execute(
      `INSERT INTO employees (${cols.join(', ')}) VALUES (${placeholders})`,
      vals
    );

    return { id: result.insertId };
  }

  // ── Admin assigns username/password to HR-submitted profile ─────────────

  async assignCredentials(actor, empId, { username, password }) {
    this._assertAdmin(actor);
    assertRequired(empId, 'empId');

    const u = assertUsername(username);
    await assertUniqueUsername(this.pool, u, Number(empId));
    const p = assertPassword(password);
    const hashedPassword = await bcrypt.hash(p, 10);

    const [rows] = await this.pool.execute(
      `SELECT emp_id, username, workflow_status, profile_completed, role
       FROM employees WHERE emp_id = ? LIMIT 1`,
      [Number(empId)]
    );

    if (!rows[0]) {
      throw new NotFoundError('Employee not found');
    }

    const emp = rows[0];
    if (emp.workflow_status !== 'PENDING' || !emp.profile_completed) {
      throw new InvalidOperationError('Account is not awaiting credentials');
    }
    if (!isAwaitingCredentials(emp.username)) {
      throw new InvalidOperationError('Login credentials have already been assigned for this account');
    }

    await this.pool.execute(
      `UPDATE employees
       SET username = ?, password = ?, is_active = TRUE, workflow_status = 'ACTIVE', status = 'active'
       WHERE emp_id = ?`,
      [u, hashedPassword, Number(empId)]
    );

    return { id: Number(empId), username: u, role: emp.role };
  }

  async getCredentialsQueue(actor) {
    this._assertAdmin(actor);

    const prefix = '__pending_%';
    const [rows] = await this.pool.execute(
      `SELECT emp_id, first_name, last_name, grandfather_name, gender, date_of_birth, address,
              username, role, email, phone, position,
              bank_name, account_number, account_holder_name,
              hire_date, base_salary, salary_policy, status,
              workflow_status, profile_completed, rejection_reason, created_at
       FROM employees
       WHERE workflow_status = 'PENDING'
         AND profile_completed = TRUE
         AND username LIKE ?
       ORDER BY emp_id DESC`,
      [prefix]
    );

    return rows.map((e) => this._mapEmployeeRow(e));
  }

}

module.exports = WorkflowService;
