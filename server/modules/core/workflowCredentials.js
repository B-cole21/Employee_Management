'use strict';

const crypto = require('crypto');

/** Placeholder username prefix until admin assigns real login credentials. */
const PENDING_USERNAME_PREFIX = '__pending_';

function isAwaitingCredentials(username) {
  return String(username || '').startsWith(PENDING_USERNAME_PREFIX);
}

function generatePendingUsername() {
  return `${PENDING_USERNAME_PREFIX}${crypto.randomBytes(8).toString('hex')}`;
}

function generateTempPassword() {
  return crypto.randomBytes(32).toString('hex');
}

module.exports = {
  PENDING_USERNAME_PREFIX,
  isAwaitingCredentials,
  generatePendingUsername,
  generateTempPassword,
};
