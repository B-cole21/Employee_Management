'use strict';

const { ValidationError } = require('./AppError');

/** Major banks operating in Ethiopia (display names for payroll / HR forms). */
const ETHIOPIAN_BANKS = [
  'Commercial Bank of Ethiopia (CBE)',
  'Awash Bank',
  'Bank of Abyssinia',
  'Dashen Bank',
  'Nib International Bank',
  'Abay Bank',
  'Cooperative Bank of Oromia',
  'United Bank',
  'Zemen Bank',
  'Bunna International Bank',
  'Berhan Bank',
  'Lion International Bank',
  'Oromia International Bank',
  'Addis International Bank',
  'Hibret Bank',
  'Enat Bank',
  'Gadaa Bank',
  'ZamZam Bank',
  'Wegagen Bank',
  'Siinqee Bank',
  'Other',
];

function normalizeBankName(value, otherName) {
  const raw = (value || '').trim();
  if (!raw) {
    throw new ValidationError('Bank name is required');
  }
  if (raw === 'Other') {
    const custom = (otherName || '').trim();
    if (!custom || custom.length < 2) {
      throw new ValidationError('Please enter the bank name when Other is selected');
    }
    return custom.slice(0, 100);
  }
  if (!ETHIOPIAN_BANKS.includes(raw)) {
    throw new ValidationError('Please select a valid bank');
  }
  return raw;
}

function assertAccountNumber(value) {
  const digits = String(value || '').replace(/\s+/g, '');
  if (!/^\d{8,20}$/.test(digits)) {
    throw new ValidationError('Account number must be 8–20 digits (numbers only)');
  }
  return digits;
}

function normalizeStoredAccountNumber(value) {
  const digits = String(value || '').replace(/\s+/g, '');
  return digits || null;
}

/** Bank/account are locked only after admin approves the employee (ACTIVE). */
function isBankAccountLocked(row) {
  return String(row?.workflow_status || '').toUpperCase() === 'ACTIVE';
}

/**
 * HR profile completion / resubmit: editable until approved; locked when ACTIVE.
 */
function resolveBankAccountUpdate(existingRow, profileData) {
  const existingAccount = normalizeStoredAccountNumber(existingRow?.account_number);
  const existingBank = (existingRow?.bank_name || '').trim() || null;

  if (isBankAccountLocked(existingRow)) {
    const incomingAccount = profileData.account_number != null
      ? normalizeStoredAccountNumber(profileData.account_number)
      : null;
    if (incomingAccount && existingAccount && incomingAccount !== existingAccount) {
      throw new ValidationError('Account number cannot be changed after the employee is approved');
    }
    if (existingAccount) {
      return {
        bankName: existingBank,
        accountNumber: existingAccount,
        locked: true,
      };
    }
  }

  const bankName = normalizeBankName(profileData.bank_name, profileData.bank_name_other);
  const accountNumber = assertAccountNumber(profileData.account_number);
  return { bankName, accountNumber, locked: false };
}

function assertBankAccountUpdateAllowed(existingRow, body) {
  if (!isBankAccountLocked(existingRow)) return;

  const existingAccount = normalizeStoredAccountNumber(existingRow?.account_number);
  const existingBank = (existingRow.bank_name || '').trim();
  const existingHolder = (existingRow.account_holder_name || '').trim();
  if (!existingAccount && !existingBank) return;

  const touchesBanking =
    body.bank_name !== undefined
    || body.bank_name_other !== undefined
    || body.account_number !== undefined
    || body.account_holder_name !== undefined;
  if (!touchesBanking) return;

  const incomingAccount = body.account_number != null
    ? normalizeStoredAccountNumber(body.account_number)
    : null;
  if (incomingAccount && incomingAccount !== existingAccount) {
    throw new ValidationError('Bank details cannot be changed after the employee is approved');
  }

  if (body.bank_name !== undefined || body.bank_name_other !== undefined) {
    const incomingBank = body.bank_name
      ? normalizeBankName(body.bank_name, body.bank_name_other)
      : null;
    if (incomingBank && existingBank && incomingBank !== existingBank) {
      throw new ValidationError('Bank details cannot be changed after the employee is approved');
    }
    if (body.bank_name !== undefined && !existingBank) {
      throw new ValidationError('Bank details cannot be changed after the employee is approved');
    }
  }

  if (body.account_holder_name !== undefined) {
    const incomingHolder = ((body.account_holder_name || '').trim() || '');
    if (incomingHolder !== existingHolder) {
      throw new ValidationError('Account holder name cannot be changed after the employee is approved');
    }
  }
}

module.exports = {
  ETHIOPIAN_BANKS,
  normalizeBankName,
  assertAccountNumber,
  normalizeStoredAccountNumber,
  isBankAccountLocked,
  resolveBankAccountUpdate,
  assertBankAccountUpdateAllowed,
};
