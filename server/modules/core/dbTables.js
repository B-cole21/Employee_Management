'use strict';

/** SQL table names — use these instead of string literals in queries. */
module.exports = {
  EMPLOYEES: 'employees',
  ATTENDANCE: 'attendance',
  LEAVE_REQUESTS: 'leave_requests',
  /** Legacy name before migration 002 */
  LEAVE_REQUESTS_LEGACY: 'leave_requaste',
  BONUSES: 'bonuses',
  ADMIN_SETTINGS: 'admin_settings',
};
