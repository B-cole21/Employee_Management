'use strict';

const { ValidationError } = require('./AppError');
const { assertEthiopiaPhone } = require('./ethiopiaPhone');
const {
  normalizeBankName,
  assertAccountNumber,
} = require('./ethiopianBanks');

const VALID_GENDERS = ['male', 'female'];
const VALID_SALARY_POLICIES = ['ATTENDANCE_BASED', 'FIXED_STAFF'];
const VALID_ROLES = ['ADMIN', 'EMPLOYEE', 'HR_MANAGER', 'PAYROLL_OFFICER'];
const VALID_STATUSES = ['active', 'inactive', 'on_leave', 'suspended', 'terminated'];

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
const NAME_REGEX = /^[\p{L}\s'-]+$/u;
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,50}$/;

const MIN_NAME_LEN = 2;
const MAX_NAME_LEN = 50;
const MAX_EMAIL_LEN = 100;
const MAX_POSITION_LEN = 100;
const MAX_ADDRESS_LEN = 500;
const MAX_HOLDER_LEN = 100;
const MIN_PASSWORD_LEN = 6;
const MAX_SALARY = 999_999_999.99;
const MIN_EMPLOYEE_AGE = 18;

function trimStr(v) {
  return v == null ? '' : String(v).trim();
}

function assertName(value, fieldLabel) {
  const s = trimStr(value);
  if (s.length < MIN_NAME_LEN) {
    throw new ValidationError(`${fieldLabel} must be at least ${MIN_NAME_LEN} characters`);
  }
  if (s.length > MAX_NAME_LEN) {
    throw new ValidationError(`${fieldLabel} must be at most ${MAX_NAME_LEN} characters`);
  }
  if (/\d/.test(s)) {
    throw new ValidationError(`${fieldLabel} cannot contain numbers`);
  }
  if (!NAME_REGEX.test(s)) {
    throw new ValidationError(`${fieldLabel} may only contain letters, spaces, hyphens, and apostrophes`);
  }
  return s;
}

function assertEmail(value, { required = true } = {}) {
  const s = trimStr(value).toLowerCase();
  if (!s) {
    if (required) throw new ValidationError('Email is required');
    return null;
  }
  if (s.length > MAX_EMAIL_LEN) {
    throw new ValidationError(`Email must be at most ${MAX_EMAIL_LEN} characters`);
  }
  if (!EMAIL_REGEX.test(s)) {
    throw new ValidationError('Please enter a valid email address');
  }
  return s;
}

function assertGender(value, { required = false } = {}) {
  const s = trimStr(value);
  if (!s) {
    if (required) throw new ValidationError('Gender is required');
    return null;
  }
  const g = s.toLowerCase();
  if (!VALID_GENDERS.includes(g)) {
    throw new ValidationError('Gender must be Male or Female');
  }
  return g;
}

function assertDateOfBirth(value, { required = false } = {}) {
  const s = trimStr(value);
  if (!s) {
    if (required) throw new ValidationError('Date of birth is required');
    return null;
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new ValidationError('Date of birth is not a valid date');
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (d > today) {
    throw new ValidationError('Date of birth cannot be in the future');
  }
  const ageCutoff = new Date();
  ageCutoff.setFullYear(ageCutoff.getFullYear() - MIN_EMPLOYEE_AGE);
  if (d > ageCutoff) {
    throw new ValidationError(`Employee must be at least ${MIN_EMPLOYEE_AGE} years old`);
  }
  const oldest = new Date();
  oldest.setFullYear(oldest.getFullYear() - 100);
  if (d < oldest) {
    throw new ValidationError('Date of birth is not valid');
  }
  return s.slice(0, 10);
}

function assertAddress(value, { required = false } = {}) {
  const s = trimStr(value);
  if (!s) {
    if (required) throw new ValidationError('Address is required');
    return null;
  }
  if (s.length > MAX_ADDRESS_LEN) {
    throw new ValidationError(`Address must be at most ${MAX_ADDRESS_LEN} characters`);
  }
  return s;
}

function assertPosition(value, { required = false } = {}) {
  const s = trimStr(value);
  if (!s) {
    if (required) throw new ValidationError('Position is required');
    return null;
  }
  if (s.length > MAX_POSITION_LEN) {
    throw new ValidationError(`Position must be at most ${MAX_POSITION_LEN} characters`);
  }
  return s;
}

function assertHireDate(value) {
  const s = trimStr(value);
  if (!s) throw new ValidationError('Hire date is required');
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new ValidationError('Hire date is not a valid date');
  }
  const maxFuture = new Date();
  maxFuture.setFullYear(maxFuture.getFullYear() + 1);
  if (d > maxFuture) {
    throw new ValidationError('Hire date cannot be more than one year in the future');
  }
  const minPast = new Date('1950-01-01');
  if (d < minPast) {
    throw new ValidationError('Hire date is not valid');
  }
  return s.slice(0, 10);
}

function assertBaseSalary(value) {
  if (value === undefined || value === null || value === '') {
    throw new ValidationError('Base salary is required');
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    throw new ValidationError('Base salary must be a positive number');
  }
  if (n > MAX_SALARY) {
    throw new ValidationError(`Base salary cannot exceed ${MAX_SALARY.toLocaleString()} ETB`);
  }
  return Math.round(n * 100) / 100;
}

function assertSalaryPolicy(value) {
  const s = trimStr(value).toUpperCase().replace(/-/g, '_') || 'ATTENDANCE_BASED';
  if (!VALID_SALARY_POLICIES.includes(s)) {
    throw new ValidationError('Please select a valid salary policy');
  }
  return s;
}

function assertEmploymentStatus(value) {
  const s = trimStr(value).toLowerCase() || 'active';
  if (!VALID_STATUSES.includes(s)) {
    throw new ValidationError('Invalid employment status');
  }
  return s;
}

function assertAccountHolderName(value, { required = false } = {}) {
  const s = trimStr(value);
  if (!s) {
    if (required) throw new ValidationError('Account holder name is required');
    return null;
  }
  if (s.length < MIN_NAME_LEN) {
    throw new ValidationError(`Account holder name must be at least ${MIN_NAME_LEN} characters`);
  }
  if (s.length > MAX_HOLDER_LEN) {
    throw new ValidationError(`Account holder name must be at most ${MAX_HOLDER_LEN} characters`);
  }
  if (/\d/.test(s)) {
    throw new ValidationError('Account holder name cannot contain numbers');
  }
  if (!NAME_REGEX.test(s)) {
    throw new ValidationError('Account holder name may only contain letters, spaces, hyphens, and apostrophes');
  }
  return s;
}

function assertBankingFields(data, { required = false } = {}) {
  const hasBank = trimStr(data.bank_name);
  const hasAcct = trimStr(data.account_number);

  if (!required && !hasBank && !hasAcct) {
    return { bankName: null, accountNumber: null };
  }

  if (required && (!hasBank || !hasAcct)) {
    throw new ValidationError('Bank and account number are required');
  }

  const bankName = normalizeBankName(data.bank_name, data.bank_name_other);
  const accountNumber = assertAccountNumber(data.account_number);
  return { bankName, accountNumber };
}

function assertUsername(value) {
  const s = trimStr(value);
  if (!s) throw new ValidationError('Username is required');
  if (!USERNAME_REGEX.test(s)) {
    throw new ValidationError('Username must be 3–50 characters (letters, numbers, . _ - only)');
  }
  if (/^\d+$/.test(s)) {
    throw new ValidationError('Username cannot be only numbers');
  }
  if (!/[a-zA-Z]/.test(s)) {
    throw new ValidationError('Username must include at least one letter');
  }
  return s;
}

function assertPassword(value) {
  const s = String(value ?? '');
  if (!s) throw new ValidationError('Password is required');
  if (s.length < MIN_PASSWORD_LEN) {
    throw new ValidationError(`Password must be at least ${MIN_PASSWORD_LEN} characters`);
  }
  if (s.length > 128) {
    throw new ValidationError('Password must be at most 128 characters');
  }
  return s;
}

function assertRole(value) {
  const s = trimStr(value).toUpperCase();
  if (!s) throw new ValidationError('Role is required');
  if (!VALID_ROLES.includes(s)) {
    throw new ValidationError(`Role must be one of: ${VALID_ROLES.join(', ')}`);
  }
  return s;
}

async function assertUniqueEmail(pool, email, excludeEmpId = null) {
  if (!email) return;
  const normalized = email.toLowerCase();
  const sql = excludeEmpId != null
    ? 'SELECT emp_id FROM employees WHERE LOWER(TRIM(email)) = ? AND emp_id != ? LIMIT 1'
    : 'SELECT emp_id FROM employees WHERE LOWER(TRIM(email)) = ? LIMIT 1';
  const params = excludeEmpId != null ? [normalized, Number(excludeEmpId)] : [normalized];
  const [rows] = await pool.execute(sql, params);
  if (rows.length > 0) {
    throw new ValidationError('This email is already registered to another employee');
  }
}

async function assertUniqueUsername(pool, username, excludeEmpId = null) {
  const sql = excludeEmpId != null
    ? 'SELECT emp_id FROM employees WHERE username = ? AND emp_id != ? LIMIT 1'
    : 'SELECT emp_id FROM employees WHERE username = ? LIMIT 1';
  const params = excludeEmpId != null ? [username, Number(excludeEmpId)] : [username];
  const [rows] = await pool.execute(sql, params);
  if (rows.length > 0) {
    throw new ValidationError('Username already exists');
  }
}

/**
 * Full HR profile completion / employee create payload.
 */
async function validateEmployeeProfile(pool, data, options = {}) {
  const {
    excludeEmpId = null,
    requireBanking = false,
    requireEmail = true,
    requireAllFields = false,
  } = options;

  const req = requireAllFields;

  const firstName = assertName(data.firstName ?? data.first_name, 'First name');
  const lastName = assertName(data.lastName ?? data.last_name, 'Last name');
  const grandfatherName = assertName(data.grandfatherName ?? data.grandfather_name, 'Grand Father name');
  const email = assertEmail(data.email, { required: requireEmail });
  if (email) await assertUniqueEmail(pool, email, excludeEmpId);

  const phone = assertEthiopiaPhone(data.phone, 'phone');
  const gender = assertGender(data.gender, { required: req });
  const date_of_birth = assertDateOfBirth(data.date_of_birth ?? data.dateOfBirth, { required: req });
  const address = assertAddress(data.address, { required: req });
  const position = assertPosition(data.position, { required: req });
  const hireDate = assertHireDate(data.hireDate ?? data.hire_date);
  const base_salary = assertBaseSalary(data.base_salary ?? data.salary);
  const salary_policy = assertSalaryPolicy(data.salary_policy);
  const account_holder_name = assertAccountHolderName(
    data.account_holder_name,
    { required: requireBanking }
  );
  const { bankName, accountNumber } = assertBankingFields(data, { required: requireBanking });

  return {
    firstName,
    lastName,
    grandfatherName,
    email,
    phone,
    gender,
    date_of_birth,
    address,
    position,
    hireDate,
    base_salary,
    salary_policy,
    account_holder_name,
    bank_name: bankName,
    account_number: accountNumber,
  };
}

/**
 * HR/Admin edit employee (banking optional unless provided).
 */
async function validateEmployeeUpdate(pool, data, excludeEmpId, options = {}) {
  const { skipEmail = false } = options;

  const out = {};

  if (data.firstName !== undefined || data.first_name !== undefined) {
    out.firstName = assertName(data.firstName ?? data.first_name, 'First name');
  }
  if (data.lastName !== undefined || data.last_name !== undefined) {
    out.lastName = assertName(data.lastName ?? data.last_name, 'Last name');
  }
  if (data.grandfatherName !== undefined || data.grandfather_name !== undefined) {
    const gf = trimStr(data.grandfatherName ?? data.grandfather_name);
    out.grandfatherName = gf ? assertName(gf, 'Grand Father name') : null;
  }
  if (!skipEmail && (data.email !== undefined)) {
    out.email = assertEmail(data.email, { required: true });
    await assertUniqueEmail(pool, out.email, excludeEmpId);
  }
  if (data.phone !== undefined && data.phone !== '') {
    out.phone = assertEthiopiaPhone(data.phone, 'phone');
  }
  if (data.gender !== undefined) {
    out.gender = assertGender(data.gender);
  }
  if (data.date_of_birth !== undefined || data.dateOfBirth !== undefined) {
    out.date_of_birth = assertDateOfBirth(data.date_of_birth ?? data.dateOfBirth);
  }
  if (data.address !== undefined) {
    out.address = assertAddress(data.address);
  }
  if (data.position !== undefined) {
    out.position = assertPosition(data.position);
  }
  if (data.hireDate !== undefined || data.hire_date !== undefined) {
    out.hireDate = assertHireDate(data.hireDate ?? data.hire_date);
  }
  if (data.salary !== undefined || data.base_salary !== undefined) {
    out.base_salary = assertBaseSalary(data.salary ?? data.base_salary);
  }
  if (data.salary_policy !== undefined) {
    out.salary_policy = assertSalaryPolicy(data.salary_policy);
  }
  if (data.status !== undefined) {
    out.status = assertEmploymentStatus(data.status);
  }
  if (data.role !== undefined && String(data.role).trim() !== '') {
    out.role = assertRole(data.role);
  }
  if (data.account_holder_name !== undefined) {
    out.account_holder_name = assertAccountHolderName(data.account_holder_name, { required: false });
  }
  if (data.bank_name || data.account_number) {
    const banking = assertBankingFields(data, { required: false });
    out.bank_name = banking.bankName;
    out.account_number = banking.accountNumber;
  }

  return out;
}

function validateBankChangeRequest(data) {
  const account_holder_name = assertAccountHolderName(data.account_holder_name, { required: true });
  const { bankName, accountNumber } = assertBankingFields(data, { required: true });
  const noteRaw = trimStr(data.note);
  if (noteRaw.length > 500) {
    throw new ValidationError('Note must be at most 500 characters');
  }
  return {
    bank_name: bankName,
    account_number: accountNumber,
    account_holder_name,
    note: noteRaw || null,
  };
}

async function validateBasicAccount(pool, { username, password, role }) {
  const u = assertUsername(username);
  await assertUniqueUsername(pool, u);
  const p = assertPassword(password);
  const r = assertRole(role);
  return { username: u, password: p, role: r };
}

module.exports = {
  validateEmployeeProfile,
  validateEmployeeUpdate,
  validateBankChangeRequest,
  validateBasicAccount,
  assertUsername,
  assertPassword,
  assertUniqueEmail,
  assertUniqueUsername,
  assertEmail,
  EMAIL_REGEX,
};
