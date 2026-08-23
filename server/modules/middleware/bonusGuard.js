'use strict';

const { AuthorizationError } = require('../core/AppError');

/**
 * Blocks Payroll Officers from approve/reject endpoints (defense in depth; service also enforces).
 */
function blockPayrollFromBonusApproval(req, res, next) {
  if (req.user?.role === 'PAYROLL_OFFICER') {
    return res.status(403).json({
      success: false,
      message: 'Payroll Officers can only create bonus requests. HR must approve or reject.',
    });
  }
  return next();
}

/**
 * Only Payroll Officer may create/update/delete bonus requests.
 */
function payrollBonusMutationOnly(req, res, next) {
  if (req.user?.role !== 'PAYROLL_OFFICER') {
    return res.status(403).json({
      success: false,
      message: 'Only Payroll Officers can submit or edit bonus requests',
    });
  }
  return next();
}

/**
 * Only HR Manager may access pending approval queues.
 */
function hrBonusApprovalOnly(req, res, next) {
  if (req.user?.role !== 'HR_MANAGER') {
    return res.status(403).json({
      success: false,
      message: 'Only HR Manager can access bonus approvals',
    });
  }
  return next();
}

/** @deprecated Use hrBonusApprovalOnly */
const adminBonusApprovalOnly = hrBonusApprovalOnly;

module.exports = {
  blockPayrollFromBonusApproval,
  payrollBonusMutationOnly,
  hrBonusApprovalOnly,
  adminBonusApprovalOnly,
};
