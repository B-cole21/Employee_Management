const { ValidationError } = require('./AppError');

function assertRequired(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    throw new ValidationError(`${fieldName} is required`);
  }
}

function assertRole(user, allowedRoles) {
  if (!user || !allowedRoles.includes(user.role)) {
    throw new ValidationError(`Role must be one of: ${allowedRoles.join(', ')}`);
  }
}

function assertMonthYear(month, year) {
  const m = Number(month);
  const y = Number(year);
  if (!Number.isInteger(m) || m < 1 || m > 12) {
    throw new ValidationError('month must be an integer between 1 and 12');
  }
  if (!Number.isInteger(y) || y < 2000 || y > 2100) {
    throw new ValidationError('year must be a valid integer');
  }
}

function normalizeYearMonth(month, year) {
  assertMonthYear(month, year);
  return `${String(year)}-${String(month).padStart(2, '0')}`;
}

module.exports = {
  assertRequired,
  assertRole,
  assertMonthYear,
  normalizeYearMonth,
};
