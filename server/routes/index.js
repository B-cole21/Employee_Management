'use strict';

const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { verifyFace } = require('../modules/services/FaceVerifyService');
const { generateCertificate } = require('../modules/services/ApprovalCertificateService');
const { ValidationError } = require('../modules/core/AppError');
const { employeeDisplayName, SQL_NAME_E } = require('../modules/core/employeeName');
const {
  validateEmployeeProfile,
  validateEmployeeUpdate,
  assertUniqueUsername,
  assertEmail,
  assertUniqueEmail,
} = require('../modules/core/employeeValidation');
const {
  normalizeBankName,
  assertAccountNumber,
  assertBankAccountUpdateAllowed,
  isBankAccountLocked,
} = require('../modules/core/ethiopianBanks');
const {
  applyCredentialRedaction,
  stripHrCredentialUpdates,
} = require('../modules/core/accountCredentials');
const {
  duplicateEntryMessage,
  canViewEmployeeBanking,
  formatEmployeeApiRow,
  EMPLOYEE_LIST_SQL,
} = require('../modules/core/employeeApi');
const { dbErrorMessage } = require('../modules/core/dbErrors');
const { leaveErrHandler, withLeavePhotoUpload, createNotifyHrOfNewLeave } = require('../modules/core/leaveRouteHelpers');
const {
  CLOCK_DISABLED_FLAGS,
  SATURDAY_BREAK_FLAGS,
  isSaturdayBreakDay,
  expandAttendanceWithSaturdayBreaks,
  normIn,
  normOut,
  toMinutes,
  computeClockFlags,
  localToday,
  getSettings,
  getEmployeeSalaryPolicy,
} = require('../modules/services/attendanceHelpers');
const {
  authMiddleware,
  roleGuard,
  generateToken,
  ALL_STAFF,
  MGMT,
  ADMIN_HR,
  HR_ONLY,
  PAYROLL_ONLY,
} = require('../modules/middleware/auth');
const { createHrAttendanceMutationGuard } = require('../modules/middleware/hrAttendanceGuard');
const { isProduction } = require('../config');
const logger = require('../modules/core/logger');
const registerAuthRoutes = require('./authRoutes');
const { finalizeLoginResponse } = require('./authRoutes');
const registerMediaRoutes = require('./mediaRoutes');
const registerRoutes = require('./registerRoutes');
const {
  payrollBonusMutationOnly,
  hrBonusApprovalOnly,
  blockPayrollFromBonusApproval,
} = require('../modules/middleware/bonusGuard');
const { employeeAvatarUrl, rowHasAvatar } = require('../modules/core/avatarHelpers');

/**
 * Build route dependency bag and register all HTTP routes.
 */
function mountRoutes(app, ctx) {
  const { pool } = ctx;

  /** Admin / Payroll can view monthly salary report (read-only for officers). */
  const payrollReportGuard = (req, res, next) => {
    if (req.user?.role === 'PAYROLL_OFFICER' || req.user?.role === 'ADMIN') {
      return next();
    }
    return res.status(403).json({ success: false, message: 'Payroll Officer or Admin role required' });
  };

  const payrollExportGuard = (req, res, next) => {
    if (req.user?.role === 'PAYROLL_OFFICER' || req.user?.role === 'ADMIN') return next();
    return res.status(403).json({ success: false, message: 'Payroll Officer or Admin role required' });
  };

  const deps = {
    pool,
    bcrypt,
    path,
    fs,
    authMiddleware,
    roleGuard,
    generateToken,
    ALL_STAFF,
    MGMT,
    ADMIN_HR,
    HR_ONLY,
    PAYROLL_ONLY,
    uploadsRoot: ctx.uploadsRoot,
    hrController: ctx.hrController,
    payrollController: ctx.payrollController,
    payrollService: ctx.payrollService,
    adminPayrollController: ctx.adminPayrollController,
    payrollRulesController: ctx.payrollRulesController,
    payslipAppealController: ctx.payslipAppealController,
    bonusController: ctx.bonusController,
    bonusService: ctx.bonusService,
    payrollBonusMutationOnly,
    hrBonusApprovalOnly,
    blockPayrollFromBonusApproval,
    workflowController: ctx.workflowController,
    leaveService: ctx.leaveService,
    notificationService: ctx.notificationService,
    emailService: ctx.emailService,
    maintenanceController: ctx.maintenanceController,
    maintenanceService: ctx.maintenanceService,
    MaintenanceService: ctx.MaintenanceService,
    chatController: ctx.chatController,
    chatService: ctx.chatService,
    bankAccountChangeController: ctx.bankAccountChangeController,
    payrollExportService: ctx.payrollExportService,
    avatarUpload: ctx.avatarUpload,
    chatAttachUpload: ctx.chatAttachUpload,
    leaveAttachUpload: ctx.leaveAttachUpload,
    hrAttendanceMutationGuard: createHrAttendanceMutationGuard(pool),
    payrollReportGuard,
    payrollExportGuard,
    employeeDisplayName,
    SQL_NAME_E,
    formatEmployeeApiRow,
    EMPLOYEE_LIST_SQL,
    canViewEmployeeBanking,
    duplicateEntryMessage,
    ValidationError,
    validateEmployeeProfile,
    validateEmployeeUpdate,
    assertUniqueUsername,
    assertEmail,
    assertUniqueEmail,
    assertBankAccountUpdateAllowed,
    isBankAccountLocked,
    stripHrCredentialUpdates,
    dbErrorMessage,
    getSettings: () => getSettings(pool),
    getEmployeeSalaryPolicy: (id) => getEmployeeSalaryPolicy(pool, id),
    normIn,
    normOut,
    toMinutes,
    computeClockFlags,
    localToday,
    CLOCK_DISABLED_FLAGS,
    SATURDAY_BREAK_FLAGS,
    isSaturdayBreakDay,
    expandAttendanceWithSaturdayBreaks,
    verifyFace,
    leaveErrHandler,
    withLeavePhotoUpload,
    notifyHrOfNewLeave: createNotifyHrOfNewLeave(ctx.notificationService),
    generateCertificate,
    finalizeLoginResponse,
    isProduction,
    logger,
    employeeAvatarUrl,
    rowHasAvatar,
  };

  registerMediaRoutes(app, deps);
  registerAuthRoutes(app, deps);
  registerRoutes(app, deps);
}

module.exports = { mountRoutes };
