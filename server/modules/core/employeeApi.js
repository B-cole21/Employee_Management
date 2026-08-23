'use strict';

const { employeeDisplayName } = require('./employeeName');
const { applyCredentialRedaction } = require('./accountCredentials');
const { employeeAvatarUrl, rowHasAvatar, avatarToDataUrl } = require('./avatarHelpers');

function duplicateEntryMessage(err) {
  const msg = String(err?.sqlMessage || err?.message || '');
  if (/email/i.test(msg)) return 'This email is already registered to another employee';
  if (/username/i.test(msg)) return 'Username already exists';
  return 'A duplicate value was entered';
}

/** Only the employee may view their own banking via API (payroll export uses DB directly). */
function canViewEmployeeBanking(_viewerRole, targetEmpId, viewerEmpId) {
  return Number(targetEmpId) === Number(viewerEmpId);
}

/** Map DB employee row to API shape (avatars as URL by default, not base64). */
function formatEmployeeApiRow(e, options = {}) {
  const { includeBanking = true, includeAvatarData = false } = options;
  const displayName = employeeDisplayName(e);
  const hasAvatar = rowHasAvatar(e);
  const row = {
    id: e.emp_id,
    firstName: e.first_name || '',
    lastName: e.last_name || '',
    grandfatherName: e.grandfather_name || '',
    name: displayName,
    gender: e.gender || null,
    date_of_birth: e.date_of_birth || null,
    email: e.email,
    phone: e.phone,
    address: e.address || null,
    position: e.position,
    hireDate: e.hire_date,
    hire_date: e.hire_date,
    salary: e.base_salary != null ? Number(e.base_salary) : null,
    base_salary: e.base_salary != null ? Number(e.base_salary) : null,
    salary_policy: e.salary_policy,
    role: e.role,
    status: e.status || 'active',
    attendance_required: e.attendance_required !== 0 && e.attendance_required !== false,
    workflow_status: e.workflow_status || 'ACTIVE',
    profile_completed: !!e.profile_completed,
    username: e.username,
    hasAvatar,
    avatarUrl: hasAvatar ? employeeAvatarUrl(e.emp_id, e.avatar_version) : null,
  };
  if (includeAvatarData && e.avatar) {
    row.avatar = avatarToDataUrl(e.avatar, e.avatar_mime);
  }
  if (includeBanking) {
    row.bank_name = e.bank_name;
    row.account_number = e.account_number;
    row.account_holder_name = e.account_holder_name || null;
  }
  if (options.viewerRole) {
    applyCredentialRedaction(row, options.viewerRole, e);
  }
  return row;
}

/** List/detail queries without avatar BLOB (use avatarUrl). */
const EMPLOYEE_LIST_SQL = `SELECT emp_id, first_name, last_name, grandfather_name, gender, date_of_birth,
  username, role, salary_policy, base_salary, email, phone, address, position,
  bank_name, account_number, account_holder_name, hire_date, status,
  (avatar IS NOT NULL) AS has_avatar,
  LENGTH(avatar) AS avatar_version,
  attendance_required, workflow_status, profile_completed
  FROM employees`;

/** Full row including avatar BLOB (face verify, uploads only). */
const EMPLOYEE_WITH_AVATAR_SQL = `SELECT emp_id, first_name, last_name, grandfather_name, gender, date_of_birth,
  username, role, salary_policy, base_salary, email, phone, address, position,
  bank_name, account_number, account_holder_name, hire_date, status, avatar, avatar_mime,
  LENGTH(avatar) AS avatar_version,
  attendance_required, workflow_status, profile_completed
  FROM employees`;

module.exports = {
  duplicateEntryMessage,
  canViewEmployeeBanking,
  formatEmployeeApiRow,
  EMPLOYEE_LIST_SQL,
  EMPLOYEE_WITH_AVATAR_SQL,
};
