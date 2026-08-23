/** Client-side employee form validation (mirrors server rules). */

import { ETHIOPIAN_BANKS } from '../constants/ethiopianBanks';
import { resolvePosition } from './positionField';
import {
  getEmployeeDobGregorianBounds,
  MIN_EMPLOYEE_AGE_YEARS,
} from './dateUtils';
import {
  validateProfilePhotoFile,
  validateProfilePhotoDimensions,
  PROFILE_PHOTO,
} from './profilePhotoValidation';

export { PROFILE_PHOTO };

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
const NAME_REGEX = /^[\p{L}\s'-]+$/u;


const NAME_INPUT_FILTER = /[^\p{L}\s'-]/gu;

export const NAME_FIELDS = ['firstName', 'lastName', 'grandfatherName', 'account_holder_name'];

export function isNameField(field) {
  return NAME_FIELDS.includes(field);
}


export function filterNameInput(value) {
  return String(value ?? '').replace(NAME_INPUT_FILTER, '');
}

const MIN_NAME_LEN = 4;
const MAX_NAME_LEN = 50;
const MAX_EMAIL_LEN = 100;
const MAX_POSITION_LEN = 100;
const MAX_ADDRESS_LEN = 500;
const MAX_HOLDER_LEN = 100;
const MAX_SALARY = 999_999_999.99;
const MIN_EMPLOYEE_AGE = MIN_EMPLOYEE_AGE_YEARS;

function trim(v) {
  return v == null ? '' : String(v).trim();
}

function setErr(errors, field, message) {
  if (message) errors[field] = message;
}

function validateName(value, label, errors, field) {
  const s = trim(value);
  if (s.length < MIN_NAME_LEN) {
    setErr(errors, field, `${label} must be at least ${MIN_NAME_LEN} characters`);
    return;
  }
  if (s.length > MAX_NAME_LEN) {
    setErr(errors, field, `${label} must be at most ${MAX_NAME_LEN} characters`);
    return;
  }
  if (/\d/.test(s)) {
    setErr(errors, field, `${label} cannot contain numbers`);
    return;
  }
  if (!NAME_REGEX.test(s)) {
    setErr(errors, field, `${label} may only contain letters, spaces, hyphens, and apostrophes`);
  }
}

function validateEmail(value, errors, field, { required = true } = {}) {
  const s = trim(value).toLowerCase();
  if (!s) {
    if (required) setErr(errors, field, 'Email is required');
    return;
  }
  if (s.length > MAX_EMAIL_LEN) {
    setErr(errors, field, `Email must be at most ${MAX_EMAIL_LEN} characters`);
    return;
  }
  if (!EMAIL_REGEX.test(s)) {
    setErr(errors, field, 'Please enter a valid email address');
  }
}

function validatePhone(value, errors, field) {
  if (!value) {
    setErr(errors, field, 'Phone number is required');
    return;
  }
  if (!/^[79]\d{8}$/.test(String(value).replace(/\D/g, '').slice(-9))) {
    setErr(errors, field, 'Enter 9 digits starting with 7 or 9');
  }
}

function validateDateOfBirth(value, errors, field, { required = false } = {}) {
  const s = trim(value);
  if (!s) {
    if (required) setErr(errors, field, 'Date of birth is required');
    return;
  }
  const d = new Date(`${s.slice(0, 10)}T12:00:00+03:00`);
  if (Number.isNaN(d.getTime())) {
    setErr(errors, field, 'Date of birth is not a valid date');
    return;
  }
  const { min, max } = getEmployeeDobGregorianBounds();
  if (s > max) {
    setErr(errors, field, `Employee must be at least ${MIN_EMPLOYEE_AGE} years old`);
    return;
  }
  if (min && s < min) {
    setErr(errors, field, 'Date of birth is not valid');
  }
}

function validateHireDate(value, errors, field) {
  const s = trim(value);
  if (!s) {
    setErr(errors, field, 'Hire date is required');
    return;
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    setErr(errors, field, 'Hire date is not a valid date');
    return;
  }
  const maxFuture = new Date();
  maxFuture.setFullYear(maxFuture.getFullYear() + 1);
  if (d > maxFuture) {
    setErr(errors, field, 'Hire date cannot be more than one year in the future');
  }
}

function validateSalary(value, errors, field) {
  if (value === '' || value == null) {
    setErr(errors, field, 'Salary is required');
    return;
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    setErr(errors, field, 'Salary must be a positive number');
    return;
  }
  if (n > MAX_SALARY) {
    setErr(errors, field, `Salary cannot exceed ${MAX_SALARY.toLocaleString()} ETB`);
  }
}

function validatePosition(form, errors, { required = false } = {}) {
  const select = trim(form.position_select);
  const other = trim(form.position_other);
  const resolved = resolvePosition(select, other) || trim(form.position);

  if (required && !select) {
    setErr(errors, 'position_select', 'Please select a position');
    return;
  }
  if (select === 'Other' && !other) {
    setErr(errors, 'position_other', 'Please enter the position title');
    return;
  }
  if (resolved.length > MAX_POSITION_LEN) {
    setErr(errors, 'position_other', `Position must be at most ${MAX_POSITION_LEN} characters`);
  }
}

function validateBanking(form, errors) {
  if (!trim(form.bank_name)) {
    setErr(errors, 'bank_name', 'Please select a bank');
    return;
  }
  if (form.bank_name === 'Other' && !trim(form.bank_name_other)) {
    setErr(errors, 'bank_name_other', 'Please enter the bank name');
    return;
  }
  const bankLabel = form.bank_name === 'Other'
    ? trim(form.bank_name_other)
    : form.bank_name;
  if (bankLabel && !ETHIOPIAN_BANKS.includes(bankLabel) && form.bank_name !== 'Other') {
    setErr(errors, 'bank_name', 'Please select a valid bank');
  }
  const digits = String(form.account_number || '').replace(/\s/g, '');
  if (!/^\d{8,20}$/.test(digits)) {
    setErr(errors, 'account_number', 'Account number must be 8–20 digits');
  }
  const holder = trim(form.account_holder_name);
  if (holder.length < MIN_NAME_LEN) {
    setErr(errors, 'account_holder_name', 'Account holder name is required (at least 2 characters)');
  } else if (holder.length > MAX_HOLDER_LEN) {
    setErr(errors, 'account_holder_name', `Account holder name must be at most ${MAX_HOLDER_LEN} characters`);
  } else if (!NAME_REGEX.test(holder)) {
    setErr(errors, 'account_holder_name', 'Account holder name contains invalid characters');
  }
}

/** Pending account / full profile completion form (sync checks). */
export function validatePendingProfileForm(form, { requireAllFields = true, requireAvatar = true } = {}) {
  const errors = {};

  validateName(form.firstName, 'First name', errors, 'firstName');
  validateName(form.lastName, 'Last name', errors, 'lastName');

  validateEmail(form.email, errors, 'email', { required: true });

  validatePhone(form.phone, errors, 'phone');

  const gender = trim(form.gender).toLowerCase();
  if (!gender) {
    if (requireAllFields) setErr(errors, 'gender', 'Gender is required');
  } else if (!['male', 'female'].includes(gender)) {
    setErr(errors, 'gender', 'Gender must be Male or Female');
  }

  validateDateOfBirth(form.date_of_birth, errors, 'date_of_birth', { required: requireAllFields });

  const address = trim(form.address);
  if (!address && requireAllFields) {
    setErr(errors, 'address', 'Address is required');
  } else if (address.length > MAX_ADDRESS_LEN) {
    setErr(errors, 'address', `Address must be at most ${MAX_ADDRESS_LEN} characters`);
  }

  validatePosition(form, errors, { required: true });

  validateHireDate(form.hireDate, errors, 'hireDate');
  validateSalary(form.base_salary, errors, 'base_salary');

  if (!trim(form.salary_policy)) {
    setErr(errors, 'salary_policy', 'Salary policy is required');
  }

  if (!trim(form.role) && requireAllFields) {
    setErr(errors, 'role', 'Role is required');
  }

  validateBanking(form, errors);

  if (requireAvatar) {
    const photoErr = validateProfilePhotoFile(form.avatar);
    if (photoErr) setErr(errors, 'avatar', photoErr);
  } else if (form.avatar) {
    const photoErr = validateProfilePhotoFile(form.avatar);
    if (photoErr) setErr(errors, 'avatar', photoErr);
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/** Async dimension check — call after sync validation passes. */
export async function validatePendingProfilePhotoAsync(form, { requireAvatar = true } = {}) {
  if (!requireAvatar && !form.avatar) return { valid: true, errors: {} };
  if (!form.avatar) {
    return { valid: false, errors: { avatar: 'Profile photo is required' } };
  }
  const dimErr = await validateProfilePhotoDimensions(form.avatar);
  if (dimErr) return { valid: false, errors: { avatar: dimErr } };
  return { valid: true, errors: {} };
}

/** Edit / add employee form. */
export function validateEmployeeForm(form, { credentialsLocked = false, requireBanking = false } = {}) {
  const errors = {};

  validateName(form.firstName, 'First name', errors, 'firstName');
  validateName(form.lastName, 'Last name', errors, 'lastName');
  if (form.grandfatherName) {
    validateName(form.grandfatherName, 'Grand Father name', errors, 'grandfatherName');
  }

  validateEmail(form.email, errors, 'email', { required: true });

  validatePhone(form.phone, errors, 'phone');

  if (!trim(form.gender)) {
    setErr(errors, 'gender', 'Gender is required');
  } else if (!['male', 'female'].includes(trim(form.gender).toLowerCase())) {
    setErr(errors, 'gender', 'Gender must be Male or Female');
  }

  validateDateOfBirth(form.date_of_birth, errors, 'date_of_birth');

  const address = trim(form.address);
  if (address.length > MAX_ADDRESS_LEN) {
    setErr(errors, 'address', `Address must be at most ${MAX_ADDRESS_LEN} characters`);
  }

  validatePosition(form, errors, { required: true });

  validateHireDate(form.hireDate, errors, 'hireDate');
  validateSalary(form.salary ?? form.base_salary, errors, 'salary');

  if (!trim(form.salary_policy)) {
    setErr(errors, 'salary_policy', 'Salary policy is required');
  }

  if (requireBanking) {
    validateBanking(form, errors);
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

function validateLoginUsername(username, errors, field = 'username') {
  const u = trim(username);
  if (!u) {
    setErr(errors, field, 'Username is required');
    return;
  }
  if (u.length < 3) {
    setErr(errors, field, 'Username must be at least 3 characters');
    return;
  }
  if (u.length > 50) {
    setErr(errors, field, 'Username must be at most 50 characters');
    return;
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(u)) {
    setErr(errors, field, 'Username may only contain letters, numbers, . _ -');
    return;
  }
  if (/^\d+$/.test(u)) {
    setErr(errors, field, 'Username cannot be only numbers');
    return;
  }
  if (!/[a-zA-Z]/.test(u)) {
    setErr(errors, field, 'Username must include at least one letter');
  }
}

function validateLoginPassword(password, errors, field = 'password') {
  const p = String(password ?? '');
  if (!p) {
    setErr(errors, field, 'Password is required');
    return;
  }
  if (p.length < 6) {
    setErr(errors, field, 'Password must be at least 6 characters');
    return;
  }
  if (p.length > 128) {
    setErr(errors, field, 'Password must be at most 128 characters');
  }
}

/** Admin assigns username/password to HR-submitted profile. */
export function validateAssignCredentialsForm(form) {
  const errors = {};
  validateLoginUsername(form.username, errors);
  validateLoginPassword(form.password, errors);
  return { valid: Object.keys(errors).length === 0, errors };
}

/** Admin create account (step 1). */
export function validateCreateAccountForm(form) {
  const errors = {};
  validateLoginUsername(form.username, errors);
  validateLoginPassword(form.password, errors);

  if (!trim(form.role)) {
    setErr(errors, 'role', 'Role is required');
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export { validateBanking };
