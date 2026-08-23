'use strict';

const { getEmployeeSalaryPolicy } = require('../services/attendanceHelpers');

function createHrAttendanceMutationGuard(pool) {
  return async function hrAttendanceMutationGuard(req, res, next) {
    try {
      if (req.user.role !== 'HR_MANAGER') return next();
      const policy = await getEmployeeSalaryPolicy(pool, req.user.id);
      if (policy === 'ATTENDANCE_BASED') {
        return res.status(403).json({
          success: false,
          message:
            'As attendance-based staff, you cannot manually add or edit attendance. Use My Self-Service to clock in and out.',
        });
      }
      return next();
    } catch (err) {
      console.error(err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  };
}

module.exports = { createHrAttendanceMutationGuard };
