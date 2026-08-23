'use strict';

/** Account is fully approved by admin (login credentials are locked for HR). */
function isApprovedAccount(row) {
  return String(row?.workflow_status || 'ACTIVE').toUpperCase() === 'ACTIVE';
}

/** HR may not view or change username / password after approval (role & email remain editable). */
function canHrViewCredentials(viewerRole, row) {
  if (viewerRole !== 'HR_MANAGER') return true;
  return !isApprovedAccount(row);
}

function applyCredentialRedaction(row, viewerRole, dbRow) {
  if (!canHrViewCredentials(viewerRole, dbRow)) {
    row.username = null;
  }
  return row;
}

/** Login credentials only — system role is editable by HR on the employee edit form. */
const HR_LOCKED_UPDATE_FIELDS = ['username', 'password'];

function stripHrCredentialUpdates(viewerRole, dbRow, fieldMap) {
  if (viewerRole !== 'HR_MANAGER' || !isApprovedAccount(dbRow)) return fieldMap;
  for (const key of HR_LOCKED_UPDATE_FIELDS) {
    if (fieldMap[key] !== undefined) delete fieldMap[key];
  }
  return fieldMap;
}

module.exports = {
  isApprovedAccount,
  canHrViewCredentials,
  applyCredentialRedaction,
  stripHrCredentialUpdates,
};
