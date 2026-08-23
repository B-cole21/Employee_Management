'use strict';

const { ValidationError } = require('./AppError');

const ETHIOPIA_DIAL_CODE = '+251';
const ETHIOPIA_LOCAL_LENGTH = 9;
const FULL_PHONE_REGEX = /^\+251\d{9}$/;

function parseEthiopiaLocalDigits(phone) {
  if (!phone || typeof phone !== 'string') return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('251') && digits.length >= 12) {
    return digits.slice(3, 12);
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    return digits.slice(1, 10);
  }
  if (digits.length === ETHIOPIA_LOCAL_LENGTH) {
    return digits;
  }
  if (digits.length > ETHIOPIA_LOCAL_LENGTH) {
    return digits.slice(-ETHIOPIA_LOCAL_LENGTH);
  }
  return digits;
}

function formatEthiopiaPhone(localDigits) {
  const local = String(localDigits || '').replace(/\D/g, '').slice(0, ETHIOPIA_LOCAL_LENGTH);
  if (!local) return '';
  return `${ETHIOPIA_DIAL_CODE}${local}`;
}

function normalizeEthiopiaPhone(phone) {
  return formatEthiopiaPhone(parseEthiopiaLocalDigits(phone));
}

function assertRequired(value, fieldName) {
  if (value === undefined || value === null || String(value).trim() === '') {
    throw new ValidationError(`${fieldName} is required`);
  }
}

function assertEthiopiaPhone(phone, fieldName = 'phone') {
  assertRequired(phone, fieldName);
  const local = parseEthiopiaLocalDigits(phone);
  if (local.length !== ETHIOPIA_LOCAL_LENGTH || !/^[79]\d{8}$/.test(local)) {
    throw new ValidationError(
      `${fieldName} must be 9 digits starting with 7 or 9 (${ETHIOPIA_DIAL_CODE}7XXXXXXXX or ${ETHIOPIA_DIAL_CODE}9XXXXXXXX)`
    );
  }
  return formatEthiopiaPhone(local);
}

module.exports = {
  ETHIOPIA_DIAL_CODE,
  ETHIOPIA_LOCAL_LENGTH,
  parseEthiopiaLocalDigits,
  formatEthiopiaPhone,
  normalizeEthiopiaPhone,
  assertEthiopiaPhone,
};