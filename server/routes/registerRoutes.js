'use strict';

const { normalizeAvatarFromMulterFile } = require('../modules/core/avatarImage');

/** HTTP API routes — registered on the Express app with shared dependencies. */
module.exports = function registerRoutes(app, d) {
  const {
    pool, bcrypt, path, fs,
    authMiddleware, roleGuard, generateToken,
    ALL_STAFF, MGMT, ADMIN_HR, HR_ONLY, PAYROLL_ONLY,
    hrController, payrollController, adminPayrollController, payrollRulesController,
    payslipAppealController,
    bonusController, bonusService,
    payrollBonusMutationOnly, hrBonusApprovalOnly, blockPayrollFromBonusApproval,
    workflowController, leaveService, notificationService, maintenanceController,
    maintenanceService, MaintenanceService, chatController, chatService,
    bankAccountChangeController,
    payrollExportService, payrollService, avatarUpload, chatAttachUpload, leaveAttachUpload,
    hrAttendanceMutationGuard, payrollReportGuard, payrollExportGuard,
    emailService,
    employeeDisplayName, SQL_NAME_E,
    formatEmployeeApiRow, EMPLOYEE_LIST_SQL, canViewEmployeeBanking, duplicateEntryMessage,
    employeeAvatarUrl, rowHasAvatar, logger,
    ValidationError, validateEmployeeProfile, validateEmployeeUpdate,
    assertUniqueUsername, assertEmail, assertUniqueEmail,
    assertBankAccountUpdateAllowed, isBankAccountLocked, stripHrCredentialUpdates,
    dbErrorMessage,
    getSettings, getEmployeeSalaryPolicy,
    normIn, normOut, toMinutes, computeClockFlags, localToday, CLOCK_DISABLED_FLAGS,
    verifyFace, leaveErrHandler, withLeavePhotoUpload, notifyHrOfNewLeave, generateCertificate,
    finalizeLoginResponse, isProduction,
  } = d;

  const crypto = require('crypto');
  const { AppError } = require('../modules/core/AppError');
  const { formatYearMonthEthiopic, gregorianMonthRange } = require('../modules/core/dateUtils');
  const {
    publicClockSettings,
    normClockTime,
    formatTimeEAT,
    sqlDateToEatIso,
    resolveClockInStatus,
    ON_LEAVE_CLOCK_FLAGS,
    eatMinutesNow,
    isEmployeeOnApprovedLeave,
  } = require('../modules/services/attendanceHelpers');

  const CLOCK_SETTING_KEYS = new Set([
    'clock_in_start',
    'clock_in_end',
    'clock_out_start',
    'clock_out_end',
    'late_threshold',
    'early_leave_threshold',
  ]);
  const CLOCK_SETTING_FALLBACKS = {
    clock_in_start: '08:00',
    clock_in_end: '10:00',
    clock_out_start: '17:00',
    clock_out_end: '19:00',
    late_threshold: '09:00',
    early_leave_threshold: '17:00',
  };
  const { parsePagination, paginationMeta } = require('../modules/core/pagination');
  const {
    resolvePayrollCategory,
    getLeaveTypeLabel,
    formatLeavePeriod,

  } = require('../modules/core/leaveTypes');

  function handlePayrollRouteError(res, err, tag) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    logger?.error(tag, err.message);
    return res.status(500).json({ success: false, message: 'Server error' });
  }

// Public health check (no auth) — quick DB connectivity probe
app.get('/api/health', async (_req, res) => {
  try {
    await pool.execute('SELECT 1');
    return res.json({ success: true, data: { database: 'connected' } });
  } catch (err) {
    const { dbErrorMessage, dbErrorStatus } = require('../modules/core/dbErrors');
    console.error('[GET /api/health]', err);
    const status = dbErrorStatus(err);
    return res.status(status).json({ success: false, message: dbErrorMessage(err) });
  }
});

// Public maintenance status (no auth)
app.get('/api/maintenance/status', maintenanceController.getPublicStatus);

// Super-admin maintenance control (ADMIN = super admin in this system)
app.get('/api/admin/maintenance', authMiddleware, roleGuard('ADMIN'), maintenanceController.getAdminConfig);
app.put('/api/admin/maintenance', authMiddleware, roleGuard('ADMIN'), maintenanceController.updateMaintenance);
app.get('/api/admin/maintenance/audit', authMiddleware, roleGuard('ADMIN'), maintenanceController.getAuditLog);

app.post('/api/hr/employees',                authMiddleware, hrController.createEmployee);
app.put('/api/hr/employees/:empId',          authMiddleware, hrController.updateEmployee);
app.post('/api/hr/attendance/record',        authMiddleware, hrAttendanceMutationGuard, hrController.recordAttendance);
app.put('/api/hr/attendance/:attendanceId',  authMiddleware, hrAttendanceMutationGuard, hrController.updateAttendance);
app.post('/api/hr/attendance/submit',        authMiddleware, hrController.submitAttendance);
app.get('/api/hr/attendance/workflow',       authMiddleware, roleGuard(...ADMIN_HR), hrController.getAttendanceWorkflow);
app.get('/api/hr/attendance/review',         authMiddleware, roleGuard(...ADMIN_HR), hrController.getAttendanceReview);
app.get('/api/hr/attendance/review-all',     authMiddleware, roleGuard(...ADMIN_HR), hrController.getAttendanceReviewAll);
app.post('/api/hr/attendance/approve',       authMiddleware, async (req, res) => {
  try {
    await hrController.approveAttendance(req, res);
    // fire-and-forget: notify all Payroll Officers that attendance is approved
    const { month, year } = req.body || {};
    const yearMonth = month && year
      ? `${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}`
      : null;
    const periodLabel = yearMonth ? formatYearMonthEthiopic(yearMonth) : 'the requested month';
    notificationService.notifyRole(
      'PAYROLL_OFFICER', 'ATTENDANCE_APPROVED',
      'Attendance Approved — Ready for Payroll',
      `HR has approved attendance for ${periodLabel}. You can now process payroll.`,
      null, null
    ).catch(err => console.error('[notify] attendance approved:', err));
  } catch { /* controller already sent response */ }
});
app.get('/api/hr/closed-days',                authMiddleware, roleGuard(...ADMIN_HR), hrController.getClosedDays);
app.post('/api/hr/closed-days',               authMiddleware, roleGuard(...ADMIN_HR), hrController.addClosedDay);
app.delete('/api/hr/closed-days/:date',       authMiddleware, roleGuard(...ADMIN_HR), hrController.removeClosedDay);
// Leave approval/rejection is handled via /api/leave-requests/:id/approve and /api/leave-requests/:id/reject


app.get('/api/payroll/attendance/approved',  authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.getApprovedAttendance);
app.get('/api/payroll/salary/calculate',     authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.calculateSalary);
app.get('/api/payroll/preview',              authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.previewPayroll);
app.get('/api/payroll/month-status',         authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.getMonthPayrollStatus);
app.post('/api/payroll/generate',            authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.generatePayroll);
app.get('/api/payroll/payslip',              authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.generatePayslip);

app.get('/api/payroll/rejected', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.listRejectedSalaries);
app.get('/api/payroll/rejected/:detailId', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.getRejectedSalary);
app.put('/api/payroll/rejected/:detailId', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.updateRejectedSalary);
app.post('/api/payroll/rejected/:detailId/recalculate', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.recalculateRejectedSalary);
app.post('/api/payroll/rejected/:detailId/resubmit', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.resubmitRejectedSalary);
app.post('/api/payroll/rejected/resubmit-bulk', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.resubmitRejectedSalaries);
app.delete('/api/payroll/rejected/:detailId', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.deleteRejectedSalary);

app.get('/api/payroll/data/roster', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.listPayrollDataRoster);
app.get('/api/payroll/data/employee/:empId', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.getEmployeePayrollContext);
app.put('/api/payroll/data/detail/:detailId', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.updateEditablePayrollDetail);
app.post('/api/payroll/data/employee/:empId/generate', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollController.generateEmployeePayroll);

app.get('/api/payroll/payslip-appeals', authMiddleware, roleGuard(...PAYROLL_ONLY), payslipAppealController.listPayroll);
app.get('/api/payroll/payslip-appeals/:id', authMiddleware, roleGuard(...PAYROLL_ONLY), payslipAppealController.getPayroll);
// Payroll proposes a correction (stored, not applied — goes to HR for approval)
app.post('/api/payroll/payslip-appeals/:id/propose', authMiddleware, roleGuard(...PAYROLL_ONLY), payslipAppealController.proposeCorrection);
// Payroll dismisses an appeal (no changes needed)
app.post('/api/payroll/payslip-appeals/:id/dismiss', authMiddleware, roleGuard(...PAYROLL_ONLY), payslipAppealController.dismissAppeal);

// HR: review and approve/reject payslip corrections
app.get('/api/hr/payslip-corrections', authMiddleware, roleGuard('HR_MANAGER'), payslipAppealController.listHrPending);
app.get('/api/hr/payslip-corrections/:id', authMiddleware, roleGuard('HR_MANAGER'), payslipAppealController.getHrDetail);
app.post('/api/hr/payslip-corrections/:id/approve', authMiddleware, roleGuard('HR_MANAGER'), payslipAppealController.approveCorrection);
app.post('/api/hr/payslip-corrections/:id/reject', authMiddleware, roleGuard('HR_MANAGER'), payslipAppealController.rejectCorrection);

app.get('/api/payroll/rules', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollRulesController.getRules);
app.put('/api/payroll/rules', authMiddleware, roleGuard(...PAYROLL_ONLY), payrollRulesController.submitRules);

app.get('/api/admin/payroll/pending',  authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.listPending);
app.get('/api/admin/payroll/review',   authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.getReview);
app.post('/api/admin/payroll/approve', authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.approve);
app.post('/api/admin/payroll/approve-employees', authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.approveEmployees);
app.post('/api/admin/payroll/reject',        authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.reject);
app.post('/api/admin/payroll/reject-employees', authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.rejectEmployees);
app.get('/api/admin/payroll/rules/review', authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.getRulesReview);
app.post('/api/admin/payroll/rules/approve', authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.approveRules);
app.post('/api/admin/payroll/rules/reject', authMiddleware, roleGuard('HR_MANAGER'), adminPayrollController.rejectRules);

app.get('/api/salary', authMiddleware, payrollReportGuard, async (req, res) => {
  try {
    const month = (req.query.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'month is required in format YYYY-MM' });
    }
    const report = await payrollExportService.getMonthlySalaryReport(month);
    return res.json({ success: true, data: report });
  } catch (err) {
    return handlePayrollRouteError(res, err, 'GET /api/salary');
  }
});

app.post('/api/salary/generate', authMiddleware, roleGuard(...PAYROLL_ONLY), async (req, res) => {
  try {
    const month = (req.query.month || req.body?.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'month is required in format YYYY-MM' });
    }
    const [year, monthNum] = month.split('-');
    await payrollService.generatePayroll(req.user, monthNum, year, null);
    return res.json({ success: true, message: 'Monthly salaries generated' });
  } catch (err) {
    return handlePayrollRouteError(res, err, 'POST /api/salary/generate');
  }
});

app.get('/api/salary/export/months', authMiddleware, payrollExportGuard, async (req, res) => {
  try {
    const months = await payrollExportService.listArchiveMonths();
    return res.json({ success: true, data: months });
  } catch (err) {
    return handlePayrollRouteError(res, err, 'GET /api/salary/export/months');
  }
});

app.get('/api/salary/export/preview', authMiddleware, payrollExportGuard, async (req, res) => {
  try {
    const month = (req.query.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'month is required in format YYYY-MM' });
    }
    const data = await payrollExportService.previewExport(month, {
      employeeIds: req.query.employeeIds,
      archive: req.query.archive,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handlePayrollRouteError(res, err, 'GET /api/salary/export/preview');
  }
});

app.get('/api/salary/export', authMiddleware, payrollExportGuard, async (req, res) => {
  try {
    const month = (req.query.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'month is required in format YYYY-MM' });
    }
    const { bundle, rows } = await payrollExportService.getExportRows(month, {
      employeeIds: req.query.employeeIds,
      archive: req.query.archive,
    });
    if (!rows?.length) {
      return res.status(400).json({
        success: false,
        message:
          bundle?.message ||
          'No HR-approved salaries ready to export. Preview the export first.',
      });
    }
    const buffer = await payrollExportService.buildExcel(month, rows);
    if (payrollExportService.shouldRecordExport(bundle)) {
      await payrollExportService.recordExport(bundle, req.user.id);
    }
    const suffix =
      bundle.exportType === 'custom' ? '_custom' : bundle.exportType === 'archive' ? '_archive' : '';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="payroll_${month}${suffix}.xlsx"`
    );
    return res.send(Buffer.from(buffer));
  } catch (err) {
    return handlePayrollRouteError(res, err, 'GET /api/salary/export');
  }
});

app.get('/api/salary/export/pdf', authMiddleware, payrollExportGuard, async (req, res) => {
  try {
    const month = (req.query.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'month is required in format YYYY-MM' });
    }
    const { bundle, rows } = await payrollExportService.getExportRows(month, {
      employeeIds: req.query.employeeIds,
      archive: req.query.archive,
    });
    if (!rows?.length) {
      return res.status(400).json({
        success: false,
        message:
          bundle?.message ||
          'No HR-approved salaries ready to export. Preview the export first.',
      });
    }
    const buffer = await payrollExportService.buildPdf(month, rows, {
      exportType: bundle.exportType,
    });
    if (payrollExportService.shouldRecordExport(bundle)) {
      await payrollExportService.recordExport(bundle, req.user.id);
    }
    const suffix =
      bundle.exportType === 'custom' ? '_custom' : bundle.exportType === 'archive' ? '_archive' : '';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="payroll_${month}${suffix}.pdf"`
    );
    return res.send(buffer);
  } catch (err) {
    return handlePayrollRouteError(res, err, 'GET /api/salary/export/pdf');
  }
});

// ── Workflow Routes ───────────────────────────────────────────────────────────
app.post(
  '/api/workflow/accounts/profile-request',
  authMiddleware,
  roleGuard('HR_MANAGER'),
  avatarUpload.single('avatar'),
  async (req, res) => {
    const sendJson = res.json.bind(res);
    res.json = (payload) => {
      if (payload?.success && payload?.data?.id) {
        const empId = payload.data.id;
        pool.execute(`SELECT first_name, last_name, grandfather_name FROM employees WHERE emp_id = ? LIMIT 1`, [empId])
          .then(([rows]) => {
            const name = employeeDisplayName(rows[0]) || 'A new employee';
            notificationService.notifyRole(
              'ADMIN', 'PROFILE_SUBMITTED',
              'New Employee Profile Submitted',
              `${name}'s profile was submitted by HR. Assign username and password.`,
              'employee', empId
            ).catch(err => console.error('[notify] profile request:', err));
          }).catch(() => {});
      }
      return sendJson(payload);
    };
    try {
      await workflowController.submitEmployeeProfile(req, res);
    } catch { /* controller already sent response */ }
  }
);

app.get('/api/workflow/accounts/credentials-queue', authMiddleware, roleGuard('ADMIN'), workflowController.getCredentialsQueue);

app.post('/api/workflow/accounts/:id/credentials', authMiddleware, roleGuard('ADMIN'), (req, res) => {
  workflowController.assignCredentials(req, res).then(() => {
    if (res.statusCode < 200 || res.statusCode >= 300 || !res.headersSent) return;
    const empId = Number(req.params.id);
    pool.execute(
      `SELECT first_name, last_name, grandfather_name, username FROM employees WHERE emp_id = ? LIMIT 1`,
      [empId]
    )
      .then(([rows]) => {
        const name = employeeDisplayName(rows[0]) || rows[0]?.username || 'Employee';
        return notificationService.notifyRole(
          'ADMIN', 'PROFILE_SUBMITTED',
          'Account Activated',
          `Login credentials assigned for ${name}. The account is now active.`,
          'employee', empId
        );
      })
      .catch((err) => console.error('[notify] credentials assigned:', err));
  });
});



// ── DB TEST ───────────────────────────────────────────────────────────────────
app.get('/api/test', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT 1 AS ok');
    const [tables] = await pool.execute(`SHOW TABLES`);
    return res.json({ success: true, db: 'connected', tables: tables.map(t => Object.values(t)[0]) });
  } catch (err) {
    const msg = dbErrorMessage(err);
    console.error('[GET /api/test]', err.code || '', msg);
    return res.status(500).json({ success: false, error: msg });
  }
});

// ── LOGIN ─────────────────────────────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password)
      return res.status(400).json({ success: false, message: 'Username and password are required' });

    const [rows] = await pool.execute(
      `SELECT emp_id, first_name, last_name, grandfather_name, username, password, role, email, salary_policy, base_salary, is_active, workflow_status
       FROM employees WHERE username = ? AND is_active = 1 LIMIT 1`,
      [username]
    );
    const user = rows[0];
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    if (String(user.username).startsWith('__pending_')) {
      return res.status(401).json({
        success: false,
        message: 'Login credentials have not been assigned yet. Please contact your administrator.',
      });
    }

    const bcryptOk = await bcrypt.compare(password, user.password).catch(() => false);
    if (!bcryptOk) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Block rejected accounts even if somehow is_active slipped through
    if (user.workflow_status === 'REJECTED') {
      return res.status(401).json({ success: false, message: 'Your account has been rejected. Please contact your administrator.' });
    }

    if (user.workflow_status === 'PENDING') {
      return res.status(401).json({
        success: false,
        message: 'Your account is not active yet. Please wait for administrator approval.',
      });
    }

    const maint = await maintenanceService.getState();
    // Read-only: staff may log in and use GET APIs; full shutdown blocks login for non–super-admin
    if (
      maint.enabled
      && maint.mode === 'full_shutdown'
      && !MaintenanceService.isSuperAdmin(user.role)
    ) {
      return res.status(503).json({
        success: false,
        code: 'MAINTENANCE_MODE',
        message: maint.message,
        maintenance: maintenanceService.toPublicPayload(maint),
      });
    }

    const token = generateToken({ id: user.emp_id, role: user.role, username: user.username });

    const loginPayload = {
      token,
      user: {
        id:            user.emp_id,
        role:          user.role,
        actor:         user.role,
        username:      user.username,
        name:          employeeDisplayName(user),
        email:         user.email || null,
        salary_policy: user.salary_policy,
      },
    };

    if (!MaintenanceService.isSuperAdmin(user.role)) {
      try {
        const staffNotice = await maintenanceService.getLoginNoticeForStaff();
        loginPayload.maintenance = staffNotice.maintenance;
        if (staffNotice.notice) {
          loginPayload.maintenanceNotice = staffNotice.notice;
          loginPayload.maintenanceEventId = staffNotice.eventId;
        }
      } catch (noticeErr) {
        console.error('[login] maintenance notice:', noticeErr.message);
        loginPayload.maintenance = maintenanceService.toPublicPayload(maint);
      }
    } else {
      loginPayload.maintenance = maintenanceService.toPublicPayload(maint);
    }

    const data = finalizeLoginResponse(res, loginPayload);
    return res.json({ success: true, data });
  } catch (err) {
    const msg = dbErrorMessage(err);
    console.error('Login error:', err.code || '', msg);
    return res.status(503).json({ success: false, message: msg });
  }
});

// ── FACE LOGIN ────────────────────────────────────────────────────────────────

// Face verification endpoint — used for biometric clock-in/out
app.post('/api/face/verify', authMiddleware, async (req, res) => {
  try {
    const { faceImage } = req.body || {};
    if (!faceImage) return res.status(400).json({ success: false, message: 'faceImage is required' });

    // Fetch stored avatar for the authenticated user
    const [rows] = await pool.execute(
      'SELECT avatar, avatar_mime FROM employees WHERE emp_id = ? AND is_active = 1 LIMIT 1',
      [req.user.id]
    );
    if (!rows[0] || !rows[0].avatar) {
      return res.status(404).json({ success: false, message: 'No face image enrolled for this user' });
    }

    // Get configurable threshold
    const s = await getSettings();
    const threshold = s.face_verification_threshold
      ? parseFloat(s.face_verification_threshold)
      : 0.55;

    const result = await verifyFace(
      faceImage,
      rows[0].avatar,
      rows[0].avatar_mime,
      threshold
    );

    if (result.error && !result.verified) {
      // Server-side models not available — return flag so client can fallback
      return res.json({ success: true, verified: false, score: 0, fallback: true, message: result.error });
    }

    return res.json({
      success: true,
      verified: result.verified,
      score: result.score,
      message: result.verified ? undefined : 'Face does not match your enrolled photo. Try again with better lighting.',
    });
  } catch (err) {
    console.error('[face/verify]', err);
    return res.status(500).json({ success: false, message: 'Server error during face verification' });
  }
});
app.post('/api/login/face', async (req, res) => {
  try {
    const { username, faceImage } = req.body || {};
    if (!username) return res.status(400).json({ success: false, message: 'Username is required' });
    if (!faceImage) return res.status(400).json({ success: false, message: 'Face image is required for face login' });

    const [rows] = await pool.execute(
      `SELECT emp_id, username, role, is_active, avatar, avatar_mime FROM employees WHERE username = ? LIMIT 1`,
      [username]
    );
    const emp = rows[0];
    if (!emp || !emp.is_active) return res.status(401).json({ success: false, message: 'Invalid credentials' });
    if (!emp.avatar) return res.status(401).json({ success: false, message: 'No face enrolled. Use password login.' });

    const result = await verifyFace(faceImage, emp.avatar, emp.avatar_mime);
    if (result.fallback) {
      return res.status(503).json({
        success: false,
        message: 'Server-side face verification is unavailable. Use password login.',
      });
    }
    if (!result.verified) {
      return res.status(401).json({
        success: false,
        message: 'Face does not match your enrolled photo. Try again or use password login.',
      });
    }

    const token = generateToken({ id: emp.emp_id, role: emp.role, username: emp.username });
    const data = finalizeLoginResponse(res, {
      token,
      user: { id: emp.emp_id, role: emp.role, actor: emp.role, username: emp.username },
    });
    return res.json({ success: true, data });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── PROFILE ───────────────────────────────────────────────────────────────────
app.get('/api/profile', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `${EMPLOYEE_LIST_SQL} WHERE emp_id = ? LIMIT 1`,
      [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Profile not found' });
    return res.json({
      success: true,
      data: formatEmployeeApiRow(rows[0], { includeBanking: true }),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── EMPLOYEE SELF-SERVICE: PROFILE ───────────────────────────────────────────
// GET /api/employee/self/profile
// Returns the authenticated employee's own profile. ID is always taken from
// req.user — never from a query param — to enforce data isolation.
app.get('/api/employee/self/profile', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `${EMPLOYEE_LIST_SQL} WHERE emp_id = ? LIMIT 1`,
      [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Profile not found' });
    return res.json({
      success: true,
      data: formatEmployeeApiRow(rows[0], { includeBanking: true }),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── Bank account change requests (employee → HR approval) ───────────────────
app.get(
  '/api/employee/self/bank-change',
  authMiddleware,
  roleGuard(...ALL_STAFF),
  bankAccountChangeController.getSelf
);
app.post(
  '/api/employee/self/bank-change',
  authMiddleware,
  roleGuard(...ALL_STAFF),
  bankAccountChangeController.submitSelf
);
app.get(
  '/api/hr/bank-change-requests',
  authMiddleware,
  roleGuard(...ADMIN_HR),
  bankAccountChangeController.listHr
);
app.post(
  '/api/hr/bank-change-requests/:id/approve',
  authMiddleware,
  roleGuard(...ADMIN_HR),
  bankAccountChangeController.approve
);
app.post(
  '/api/hr/bank-change-requests/:id/reject',
  authMiddleware,
  roleGuard(...ADMIN_HR),
  bankAccountChangeController.reject
);

// ── EMPLOYEE SELF-SERVICE: ATTENDANCE ────────────────────────────────────────
// GET /api/employee/self/attendance?month=YYYY-MM
// Returns attendance records and summary for the authenticated employee.
// emp_id is always derived from req.user.id — never from query params.
// Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6
app.get('/api/employee/self/attendance', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    let yearMonth = String(req.query.month || '').trim();
    if (!yearMonth || !/^\d{4}-\d{2}$/.test(yearMonth)) {
      const d = new Date();
      yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    const [rows] = await pool.execute(
      `SELECT date, check_in, check_out, status
       FROM attendance
       WHERE employee_id = ? AND DATE_FORMAT(date, '%Y-%m') = ?
       ORDER BY date ASC`,
      [req.user.id, yearMonth]
    );

    const isVisibleRow = (r) => {
      if (r.check_in || r.check_out) return true;
      const s = (r.status || '').toLowerCase();
      return ['absent', 'late', 'leave', 'leave_approved', 'half_day'].includes(s);
    };
    const visibleRows = rows.filter(isVisibleRow);

    const records = visibleRows.map(r => ({
      date:       sqlDateToEatIso(r.date),
      clockIn:    r.check_in  ? formatTimeEAT(r.check_in)  : null,
      clockOut:   r.check_out ? formatTimeEAT(r.check_out) : null,
      status:     normOut(r.status),
      totalHours: (r.check_in && r.check_out)
        ? Math.max(0, (new Date(r.check_out) - new Date(r.check_in)) / 3600000).toFixed(1)
        : null,
    }));

    let present = 0, absent = 0, late = 0, leave = 0, halfDay = 0;
    for (const r of visibleRows) {
      const s = (r.status || '').toLowerCase();
      if (s === 'present')                          present++;
      else if (s === 'absent')                      absent++;
      else if (s === 'late')                        late++;
      else if (s === 'leave' || s === 'leave_approved') leave++;
      else if (s === 'half_day')                    halfDay++;
    }
    const totalDays = present + absent + late + leave + halfDay;

    return res.json({
      success: true,
      data: {
        records,
        summary: { present, absent, late, leave, halfDay, totalDays },
        period: { yearMonth },
      },
    });
  } catch (err) {
    console.error('[GET /api/employee/self/attendance]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── EMPLOYEES CRUD ────────────────────────────────────────────────────────────
app.get('/api/employees', authMiddleware, roleGuard(...MGMT), async (req, res) => {
  try {
    const pg = parsePagination(req.query, { maxLimit: 200, defaultLimit: 50 });
    const search = String(req.query.search || '').trim();
    const activeOnly = req.query.activeOnly === 'true';

    // activeOnly=true: used by bonus/payroll forms — returns only active accounts,
    // minimal fields, no pagination, max 20 results matching the search term.
    if (activeOnly) {
      const q = String(req.query.q || '').trim();
      // Require at least 1 character to search — return empty if nothing typed
      if (!q) return res.json({ success: true, data: [] });

      const params = [];
      let where = `is_active = 1 AND status = 'active'`;
      if (/^\d+$/.test(q)) {
        // Exact ID lookup
        where += ` AND emp_id = ?`;
        params.push(Number(q));
      } else {
        // Prefix match on username, exact prefix on first/last/grandfather name
        where += ` AND (username LIKE ? OR first_name LIKE ? OR last_name LIKE ? OR grandfather_name LIKE ? OR CONCAT(first_name, ' ', COALESCE(last_name,''), ' ', COALESCE(grandfather_name,'')) LIKE ?)`;
        const like = `${q}%`;          // prefix match — not %q% — so "sol" only matches names starting with "sol"
        const anyLike = `%${q}%`;      // username can be anywhere
        params.push(anyLike, like, like, like, anyLike);
      }
      const [rows] = await pool.execute(
        `SELECT emp_id AS id, first_name, last_name, grandfather_name, username, position
         FROM employees WHERE ${where} ORDER BY first_name ASC, last_name ASC LIMIT 20`,
        params
      );
      const data = rows.map((r) => ({
        id: r.id,
        name: employeeDisplayName(r),
        username: r.username,
        position: r.position || null,
      }));
      return res.json({ success: true, data });
    }

    let where = `status != 'terminated'`;
    const params = [];
    if (search) {
      where += ` AND (first_name LIKE ? OR last_name LIKE ? OR grandfather_name LIKE ? OR email LIKE ? OR username LIKE ? OR position LIKE ?)`;
      const q = `%${search}%`;
      params.push(q, q, q, q, q, q);
    }

    const includeBanking = canViewEmployeeBanking(req.user.role, null, req.user.id);
    const mapRow = (e) =>
      formatEmployeeApiRow(e, {
        includeBanking: includeBanking && canViewEmployeeBanking(req.user.role, e.emp_id, req.user.id),
        viewerRole: req.user.role,
      });

    if (pg.paginate) {
      const [[countRow]] = await pool.execute(
        `SELECT COUNT(*) AS total FROM employees WHERE ${where}`,
        params
      );
      const total = Number(countRow.total || 0);
      const [rows] = await pool.execute(
        `${EMPLOYEE_LIST_SQL} WHERE ${where} ORDER BY emp_id DESC LIMIT ${pg.limit} OFFSET ${pg.offset}`,
        params
      );
      return res.json({
        success: true,
        data: { items: rows.map(mapRow), ...paginationMeta(total, pg.page, pg.limit) },
      });
    }

    const [rows] = await pool.execute(
      `${EMPLOYEE_LIST_SQL} WHERE ${where} ORDER BY emp_id DESC`,
      params
    );
    return res.json({ success: true, data: rows.map(mapRow) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

app.post('/api/employees', authMiddleware, roleGuard(...HR_ONLY), avatarUpload.single('avatar'), async (req, res) => {
  try {
    const b = req.body || {};
    const validated = await validateEmployeeProfile(pool, b, {
      requireBanking: false,
      requireEmail: true,
    });

    let username = String(b.username || '').trim();
    if (!username) {
      username = `${validated.firstName}.${validated.lastName}`.toLowerCase().replace(/\s+/g, '.');
    }
    if (!username) username = `user${Date.now()}`;
    await assertUniqueUsername(pool, username);

    const hashedPw = b.password ? await bcrypt.hash(b.password, 10) : await bcrypt.hash('password', 10);
    const attendanceRequired = validated.salary_policy !== 'FIXED_STAFF';
    const avatar = req.file ? await normalizeAvatarFromMulterFile(req.file) : null;

    const [result] = await pool.execute(
      `INSERT INTO employees
       (first_name, last_name, grandfather_name, gender, date_of_birth,
        username, password, role, salary_policy, base_salary,
        email, phone, address, position, bank_name, account_number, account_holder_name,
        hire_date, status, attendance_required, avatar, avatar_mime)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        validated.firstName, validated.lastName, validated.grandfatherName,
        validated.gender, validated.date_of_birth,
        username, hashedPw,
        b.role || 'EMPLOYEE',
        validated.salary_policy,
        validated.base_salary,
        validated.email, validated.phone, validated.address,
        validated.position,
        validated.bank_name, validated.account_number,
        validated.account_holder_name,
        validated.hireDate,
        (b.status || 'active').toLowerCase(),
        attendanceRequired ? 1 : 0,
        avatar?.buffer ?? null,
        avatar?.mime ?? null,
      ]
    );
    return res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (err) {
    if (err instanceof ValidationError) return res.status(400).json({ success: false, message: err.message });
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: duplicateEntryMessage(err) });
    }
    if (err.code === 'ER_NET_PACKET_TOO_LARGE') {
      return res.status(413).json({
        success: false,
        message: 'Profile photo is too large for the database. Use a smaller image (under 2 MB).',
      });
    }
    console.error(err);
    return res.status(500).json({ success: false, message: dbErrorMessage(err) });
  }
});

app.get('/api/employees/:id', authMiddleware, roleGuard(...ADMIN_HR), async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `${EMPLOYEE_LIST_SQL} WHERE emp_id = ? LIMIT 1`,
      [Number(req.params.id)]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Not found' });
    const targetId = Number(req.params.id);
    const includeBanking = canViewEmployeeBanking(req.user.role, targetId, req.user.id);
    return res.json({
      success: true,
      data: formatEmployeeApiRow(rows[0], { includeBanking, viewerRole: req.user.role }),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

app.put('/api/employees/:id', authMiddleware, roleGuard(...HR_ONLY), avatarUpload.single('avatar'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const b  = req.body || {};

    const [existingRows] = await pool.execute(
      'SELECT bank_name, account_number, account_holder_name, workflow_status FROM employees WHERE emp_id = ? LIMIT 1',
      [id]
    );
    if (!existingRows[0]) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    assertBankAccountUpdateAllowed(existingRows[0], b);

    const validated = await validateEmployeeUpdate(pool, b, id);

    const map = {};
    if (validated.firstName !== undefined) map.first_name = validated.firstName;
    if (validated.lastName !== undefined) map.last_name = validated.lastName;
    if (validated.grandfatherName !== undefined) map.grandfather_name = validated.grandfatherName;
    if (validated.gender !== undefined) map.gender = validated.gender;
    if (validated.date_of_birth !== undefined) map.date_of_birth = validated.date_of_birth;
    if (validated.address !== undefined) map.address = validated.address;
    if (validated.email !== undefined) map.email = validated.email;
    if (validated.phone !== undefined) map.phone = validated.phone;
    if (validated.hireDate !== undefined) map.hire_date = validated.hireDate;
    if (validated.base_salary !== undefined) map.base_salary = validated.base_salary;
    if (validated.salary_policy !== undefined) map.salary_policy = validated.salary_policy;
    if (validated.status !== undefined) map.status = validated.status;
    if (validated.role !== undefined) {
      if (req.user?.role === 'HR_MANAGER' && Number(req.user.id) === id) {
        return res.status(400).json({
          success: false,
          message: 'You cannot change your own system role. Ask another administrator.',
        });
      }
      map.role = validated.role;
    }
    if (validated.position !== undefined) map.position = validated.position;
    if (b.attendance_required !== undefined) {
      map.attendance_required = b.attendance_required === false || b.attendance_required === 'false' ? 0 : 1;
    }

    if (!isBankAccountLocked(existingRows[0])) {
      if (validated.account_holder_name !== undefined) {
        map.account_holder_name = validated.account_holder_name;
      }
      if (validated.bank_name !== undefined) {
        map.bank_name = validated.bank_name;
        map.account_number = validated.account_number;
      }
    }

    stripHrCredentialUpdates(req.user.role, existingRows[0], map);

    const sets = [], vals = [];
    for (const [col, val] of Object.entries(map)) {
      if (val !== undefined) { sets.push(`${col} = ?`); vals.push(val); }
    }
    if (req.file) {
      const avatar = await normalizeAvatarFromMulterFile(req.file);
      if (avatar) {
        sets.push('avatar = ?');
        vals.push(avatar.buffer);
        sets.push('avatar_mime = ?');
        vals.push(avatar.mime);
      }
    }
    if (!sets.length) return res.status(400).json({ success: false, message: 'No fields to update' });
    vals.push(id);
    await pool.execute(`UPDATE employees SET ${sets.join(', ')} WHERE emp_id = ?`, vals);
    return res.json({ success: true });
  } catch (err) {
    if (err instanceof ValidationError) return res.status(400).json({ success: false, message: err.message });
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: duplicateEntryMessage(err) });
    }
    if (err.code === 'ER_NET_PACKET_TOO_LARGE') {
      return res.status(413).json({
        success: false,
        message: 'Profile photo is too large for the database. Use a smaller image (under 2 MB).',
      });
    }
    console.error(err);
    return res.status(500).json({ success: false, message: dbErrorMessage(err) });
  }
});

// Delete is disabled — use deactivate instead to preserve history
// app.delete('/api/employees/:id', ...) — removed

// HR: deactivate employee (soft delete)
app.put('/api/employees/:id/deactivate', authMiddleware, roleGuard(...HR_ONLY), async (req, res) => {
  try {
    await pool.execute(
      `UPDATE employees SET is_active = FALSE, status = 'inactive' WHERE emp_id = ?`,
      [Number(req.params.id)]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// HR: reactivate employee
app.put('/api/employees/:id/reactivate', authMiddleware, roleGuard(...HR_ONLY), async (req, res) => {
  try {
    await pool.execute(
      `UPDATE employees SET is_active = TRUE, status = 'active', workflow_status = 'ACTIVE' WHERE emp_id = ?`,
      [Number(req.params.id)]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// HR: terminate employee (permanent — hidden from all lists)
app.put('/api/employees/:id/terminate', authMiddleware, roleGuard(...HR_ONLY), async (req, res) => {
  try {
    await pool.execute(
      `UPDATE employees SET is_active = FALSE, status = 'terminated', workflow_status = 'ACTIVE' WHERE emp_id = ?`,
      [Number(req.params.id)]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── ATTENDANCE ────────────────────────────────────────────────────────────────
app.get('/api/attendance', authMiddleware, roleGuard(...MGMT), async (req, res) => {
  try {
    const { date, employeeId } = req.query;
    const pg = parsePagination(req.query, { maxLimit: 500, defaultLimit: 100 });
    const baseFrom = `FROM attendance a JOIN employees e ON e.emp_id = a.employee_id`;
    let where = '';
    const params = [];
    if (employeeId) {
      where = ' WHERE a.employee_id = ?';
      params.push(employeeId);
      if (date) {
        where += ' AND a.date = ?';
        params.push(date);
      }
    } else if (date) {
      where = ' WHERE a.date = ?';
      params.push(date);
    }

    const mapRow = (r) => ({
      id: r.id, employeeId: r.employee_id,
      name: r.name,
      hasAvatar: rowHasAvatar(r),
      avatarUrl: rowHasAvatar(r) ? employeeAvatarUrl(r.employee_id) : null,
      date: sqlDateToEatIso(r.date),
      clockIn:    r.check_in  ? formatTimeEAT(r.check_in)  : null,
      clockOut:   r.check_out ? formatTimeEAT(r.check_out) : null,
      status:     normOut(r.status), notes: r.notes || '',
      totalHours: (r.check_in && r.check_out) ? Math.max(0,(new Date(r.check_out)-new Date(r.check_in))/3600000).toFixed(1) : 0,
    });

    const selectCols = `SELECT a.id, a.employee_id, a.date, a.check_in, a.check_out, a.status, a.notes,
                      ${SQL_NAME_E} AS name, (e.avatar IS NOT NULL) AS has_avatar`;

    if (pg.paginate) {
      const [[countRow]] = await pool.execute(
        `SELECT COUNT(*) AS total ${baseFrom}${where}`,
        params
      );
      const total = Number(countRow.total || 0);
      const [rows] = await pool.execute(
        `${selectCols} ${baseFrom}${where} ORDER BY a.date DESC, a.id DESC LIMIT ${pg.limit} OFFSET ${pg.offset}`,
        params
      );
      return res.json({
        success: true,
        data: { items: rows.map(mapRow), ...paginationMeta(total, pg.page, pg.limit) },
      });
    }

    let sql = `${selectCols} ${baseFrom}${where} ORDER BY a.date DESC, a.id DESC`;
    if (!date && !employeeId) sql += ' LIMIT 500';
    const [rows] = await pool.execute(sql, params);
    return res.json({ success: true, data: rows.map(mapRow) });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

app.post('/api/attendance', authMiddleware, roleGuard(...HR_ONLY), hrAttendanceMutationGuard, async (req, res) => {
  try {
    const { employeeId, date, clockIn, clockOut, status, notes } = req.body || {};
    if (!employeeId || !date) return res.status(400).json({ success: false, message: 'employeeId and date are required' });
    const [empRows] = await pool.execute(
      'SELECT salary_policy FROM employees WHERE emp_id = ? AND is_active = 1 LIMIT 1',
      [Number(employeeId)]
    );
    if (!empRows[0]) return res.status(404).json({ success: false, message: 'Employee not found' });
    if (empRows[0].salary_policy === 'FIXED_STAFF') {
      return res.status(400).json({
        success: false,
        message: 'Fixed-salary employees do not require attendance records.',
      });
    }
    const st  = normIn(status);
    const ci  = clockIn  ? new Date(`${date}T${clockIn}:00`)  : null;
    const co  = clockOut ? new Date(`${date}T${clockOut}:00`) : null;
    await pool.execute(
      `INSERT INTO attendance (employee_id, date, check_in, check_out, status, notes) VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE check_in=VALUES(check_in), check_out=VALUES(check_out), status=VALUES(status), notes=VALUES(notes)`,
      [employeeId, date, ci, co, st, notes || null]
    );
    return res.status(201).json({ success: true });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

app.put('/api/attendance/:id', authMiddleware, roleGuard(...HR_ONLY), hrAttendanceMutationGuard, async (req, res) => {
  try {
    const { date, clockIn, clockOut, status, notes } = req.body || {};
    const [existing] = await pool.execute(
      'SELECT employee_id, date FROM attendance WHERE id = ? LIMIT 1',
      [Number(req.params.id)]
    );
    if (!existing[0]) return res.status(404).json({ success: false, message: 'Attendance record not found' });
    const editDate = date || existing[0].date;
    const editDateStr = typeof editDate === 'string' ? editDate.slice(0, 10) : editDate instanceof Date ? editDate.toISOString().slice(0, 10) : String(editDate).slice(0, 10);
    const sets = [], vals = [];
    if (date)              { sets.push('date = ?');      vals.push(date); }
    if (clockIn  !== undefined) { sets.push('check_in = ?');  vals.push(clockIn  ? new Date(`${editDateStr}T${clockIn}:00`)  : null); }
    if (clockOut !== undefined) { sets.push('check_out = ?'); vals.push(clockOut ? new Date(`${editDateStr}T${clockOut}:00`) : null); }
    if (status)            { sets.push('status = ?');    vals.push(normIn(status)); }
    if (notes !== undefined)    { sets.push('notes = ?');     vals.push(notes || null); }
    if (!sets.length) return res.status(400).json({ success: false, message: 'No fields to update' });
    vals.push(Number(req.params.id));
    await pool.execute(`UPDATE attendance SET ${sets.join(', ')} WHERE id = ?`, vals);
    return res.json({ success: true });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

app.delete('/api/attendance/:id', authMiddleware, roleGuard(...HR_ONLY), hrAttendanceMutationGuard, hrController.deleteAttendance);

// Self attendance (all roles can clock in/out)
app.get('/api/attendance/self/today', authMiddleware, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    const today = localToday();
    const now = new Date();
    const salaryPolicy = await getEmployeeSalaryPolicy(req.user.id);
    const s = await getSettings();
    const clockSettings = publicClockSettings(s);

    const leaveInfo = await isEmployeeOnApprovedLeave(pool, req.user.id, today);
    if (leaveInfo.onLeave) {
      const [rows] = await pool.execute(
        'SELECT id, date, check_in, check_out, status FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1',
        [req.user.id, today]
      );
      const r = rows[0];
      return res.json({
        success: true,
        data: {
          id: r?.id ?? null,
          date: today,
          clockIn: r?.check_in ? formatTimeEAT(r.check_in) : null,
          clockOut: r?.check_out ? formatTimeEAT(r.check_out) : null,
          status: 'Leave',
          salary_policy: salaryPolicy,
          clockSettings,
          leaveMessage: 'You are on approved leave today. Clock-in and clock-out are disabled.',
          ...ON_LEAVE_CLOCK_FLAGS,
        },
      });
    }

    const [rows] = await pool.execute(
      'SELECT id, date, check_in, check_out, status FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1',
      [req.user.id, today]
    );
    const r = rows[0];
    const st = (r?.status || '').toLowerCase();
    if (st === 'leave_approved' || st === 'leave') {
      return res.json({
        success: true,
        data: {
          id: r.id,
          date: r.date,
          clockIn: r.check_in ? formatTimeEAT(r.check_in) : null,
          clockOut: r.check_out ? formatTimeEAT(r.check_out) : null,
          status: 'Leave',
          salary_policy: salaryPolicy,
          clockSettings,
          leaveMessage: 'You are on approved leave today. Clock-in and clock-out are disabled.',
          ...ON_LEAVE_CLOCK_FLAGS,
        },
      });
    }

    const flags = salaryPolicy === 'FIXED_STAFF'
      ? CLOCK_DISABLED_FLAGS
      : computeClockFlags(s, now, r || null);
    if (!r) {
      return res.json({
        success: true,
        data: {
          id: null,
          date: today,
          clockIn: null,
          clockOut: null,
          status: null,
          salary_policy: salaryPolicy,
          clockSettings,
          ...flags,
        },
      });
    }
    const clockIn  = r.check_in  ? formatTimeEAT(r.check_in)  : null;
    const clockOut = r.check_out ? formatTimeEAT(r.check_out) : null;
    return res.json({
      success: true,
      data: {
        id: r.id,
        date: r.date,
        clockIn,
        clockOut,
        status: normOut(r.status),
        salary_policy: salaryPolicy,
        clockSettings,
        ...flags,
      },
    });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

// Public endpoint — employees can fetch clock settings
app.get('/api/attendance/settings', authMiddleware, async (req, res) => {
  try {
    const s = await getSettings();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.json({ success: true, data: publicClockSettings(s) });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

app.post('/api/attendance/self/clock-in', authMiddleware, async (req, res) => {
  try {
    if (await getEmployeeSalaryPolicy(req.user.id) === 'FIXED_STAFF') {
      return res.status(403).json({
        success: false,
        message: 'Clock-in is not available for fixed staff salary policy.',
      });
    }
    const now  = new Date();
    const today = localToday(now);
    const leaveInfo = await isEmployeeOnApprovedLeave(pool, req.user.id, today);
    if (leaveInfo.onLeave) {
      return res.status(403).json({
        success: false,
        message: 'You are on approved leave today. Clock-in is not allowed.',
      });
    }
    const s    = await getSettings();
    const currentMinutes = eatMinutesNow(now);

    const restrictionsEnabled = s.enable_time_restrictions !== 'false';

    if (restrictionsEnabled) {
      const start = toMinutes(s.clock_in_start || '08:00');
      const end   = toMinutes(s.clock_in_end   || '10:00');
      if (currentMinutes < start || currentMinutes > end) {
        return res.status(400).json({
          success: false,
          message: `Clock-in is only allowed between ${s.clock_in_start || '08:00'} and ${s.clock_in_end || '10:00'} (Ethiopia time).`,
        });
      }
    }

    const [existing] = await pool.execute(
      'SELECT id, check_in FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1',
      [req.user.id, today]
    );
    if (existing[0]?.check_in) {
      return res.status(400).json({
        success: false,
        message: 'You have already clocked in today.',
      });
    }

    const status = resolveClockInStatus(s, currentMinutes, restrictionsEnabled);

    const [empRows] = await pool.execute(
      'SELECT attendance_required FROM employees WHERE emp_id = ? LIMIT 1',
      [req.user.id]
    );
    if (empRows[0] && empRows[0].attendance_required === 0) {
      return res.status(403).json({ success: false, message: 'Attendance tracking is not required for your account.' });
    }

    await pool.execute(
      `INSERT INTO attendance (employee_id, date, check_in, status) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE check_in = VALUES(check_in), status = VALUES(status)`,
      [req.user.id, today, now, status]
    );
    await pool.execute('UPDATE employees SET last_clock_in = ? WHERE emp_id = ?', [now, req.user.id]);
    return res.json({
      success: true,
      data: { status, clockIn: formatTimeEAT(now) },
    });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

app.post('/api/attendance/self/clock-out', authMiddleware, async (req, res) => {
  try {
    if (await getEmployeeSalaryPolicy(req.user.id) === 'FIXED_STAFF') {
      return res.status(403).json({
        success: false,
        message: 'Clock-out is not available for fixed staff salary policy.',
      });
    }
    const now  = new Date();
    const today = localToday(now);
    const leaveInfo = await isEmployeeOnApprovedLeave(pool, req.user.id, today);
    if (leaveInfo.onLeave) {
      return res.status(403).json({
        success: false,
        message: 'You are on approved leave today. Clock-out is not allowed.',
      });
    }
    const s    = await getSettings();
    const currentMinutes = eatMinutesNow(now);

    const [rows] = await pool.execute(
      'SELECT id, check_in, check_out, status FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1',
      [req.user.id, today]
    );
    const todayRow = rows[0];
    const rowSt = (todayRow?.status || '').toLowerCase();
    if (rowSt === 'leave_approved' || rowSt === 'leave') {
      return res.status(403).json({
        success: false,
        message: 'You are on approved leave today. Clock-out is not allowed.',
      });
    }
    if (todayRow?.check_out) {
      return res.status(400).json({
        success: false,
        message: 'You have already clocked out for today.',
      });
    }

    const restrictionsEnabled = s.enable_time_restrictions !== 'false';
    const outStart = toMinutes(s.clock_out_start || '17:00');
    const outEnd   = toMinutes(s.clock_out_end   || '19:00');
    const inOutWindow = currentMinutes >= outStart && currentMinutes <= outEnd;

    if (restrictionsEnabled && !inOutWindow) {
      return res.status(400).json({
        success: false,
        message: `Clock-out is only allowed between ${s.clock_out_start || '17:00'} and ${s.clock_out_end || '19:00'}.`,
      });
    }

    // Must clock in first
    if (!todayRow?.check_in) {
      return res.status(400).json({
        success: false,
        message: 'Please clock in first before clocking out.',
      });
    }

    await pool.execute(
      `UPDATE attendance SET check_out = ? WHERE employee_id = ? AND date = ?`,
      [now, req.user.id, today]
    );
    await pool.execute('UPDATE employees SET last_clock_out = ? WHERE emp_id = ?', [now, req.user.id]);
    return res.json({ success: true });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

// ── EMPLOYEE SELF-SERVICE ─────────────────────────────────────────────────────

// GET /api/employee/self/dashboard — aggregated summary for the ESS overview cards
// Requirements: 9.1, 9.2, 9.3, 9.4, 9.5
app.get('/api/employee/self/dashboard', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const empId = req.user.id;
    const today = localToday();
    const currentYear = new Date().getFullYear();

    // 1. Today's attendance
    const [attRows] = await pool.execute(
      'SELECT check_in, check_out, status FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1',
      [empId, today]
    );
    const att = attRows[0];
    const sClock = publicClockSettings(await getSettings());
    const todayAttendance = att ? {
      status:   normOut(att.status),
      clockIn:  att.check_in  ? formatTimeEAT(att.check_in)  : null,
      clockOut: att.check_out ? formatTimeEAT(att.check_out) : null,
    } : null;

    // 2. Latest payslip (admin-approved / finalized only)
    const [payRows] = await pool.execute(
      `SELECT pr.year_month, pr.status AS payroll_status, pd.net_salary
       FROM payroll_run pr
       JOIN payroll_detail pd ON pd.payroll_run_id = pr.id
       WHERE pd.employee_id = ? AND pd.status = 'finalized' AND pr.status IN ('draft', 'finalized')
       ORDER BY pr.year_month DESC
       LIMIT 1`,
      [empId]
    );
    const latestPayslip = payRows[0]
      ? {
          yearMonth: payRows[0].year_month,
          netSalary: Number(payRows[0].net_salary),
          status: payRows[0].payroll_status,
        }
      : null;

    // 4. Count of pending leave requests
    const [[{ pendingCount }]] = await pool.execute(
      `SELECT COUNT(*) AS pendingCount FROM leave_requests WHERE employee_id = ? AND status = 'pending'`,
      [empId]
    );

    return res.json({
      success: true,
      data: {
        todayAttendance,
        clockSettings: sClock,
        latestPayslip,
        pendingLeaveCount: Number(pendingCount),
      },
    });
  } catch (err) {
    console.error('[self/dashboard]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── LEAVE REQUESTS (enhanced) ─────────────────────────────────────────────────

// Leave photos: optional, 1–6 images (JPG, PNG, WebP, GIF)
const collectLeaveUploadFiles = (req) => (Array.isArray(req.files) ? req.files : []);

// Employee: submit leave request
app.post('/api/leave-requests', authMiddleware, withLeavePhotoUpload(leaveAttachUpload.array('attachments', 6), async (req, res) => {
  try {
    const data = await leaveService.createLeaveRequest(req.user, req.body || {}, collectLeaveUploadFiles(req));
    notifyHrOfNewLeave(req.user, data?.id || null)
      .catch(err => console.error('[notify] leave submitted:', err));
    return res.status(201).json({ success: true, data });
  } catch (err) { return leaveErrHandler(res, err); }
}));

// Employee: view own requests
app.get('/api/leave-requests/self', authMiddleware, async (req, res) => {
  try {
    const data = await leaveService.getSelfLeaveRequests(req.user);
    return res.json({ success: true, data });
  } catch (err) { return leaveErrHandler(res, err); }
});

// ── EMPLOYEE SELF-SERVICE: LEAVE ─────────────────────────────────────────────
// GET /api/employee/self/leave
// Returns the authenticated employee's own leave request history.
// emp_id is always derived from req.user.id — never from query params.
// Requirements: 6.1, 6.2, 6.3, 6.4, 6.5
app.get('/api/employee/self/leave', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const data = await leaveService.getSelfLeaveRequests(req.user);
    return res.json({ success: true, data });
  } catch (err) { return leaveErrHandler(res, err); }
});

// POST /api/employee/self/leave
// Submits a new leave request for the authenticated employee.
// Accepts multipart/form-data: leaveType, startDate, endDate?, reason, attachments[] (optional photos, max 6).
app.post('/api/employee/self/leave', authMiddleware, roleGuard(...ALL_STAFF), withLeavePhotoUpload(leaveAttachUpload.array('attachments', 6), async (req, res) => {
  try {
    const data = await leaveService.createLeaveRequest(req.user, req.body || {}, collectLeaveUploadFiles(req));
    notifyHrOfNewLeave(req.user, data?.id || null)
      .catch(err => console.error('[notify] leave submitted (ESS):', err));
    return res.status(201).json({ success: true, data });
  } catch (err) { return leaveErrHandler(res, err); }
}));

// HR: view all requests
app.get('/api/leave-requests', authMiddleware, roleGuard(...HR_ONLY), async (req, res) => {
  try {
    const pg = parsePagination(req.query, { maxLimit: 200, defaultLimit: 50 });
    const data = await leaveService.getAllLeaveRequests(req.user, req.query.status, pg);
    return res.json({ success: true, data });
  } catch (err) { return leaveErrHandler(res, err); }
});

// HR only: approve (Admin cannot approve)
app.post('/api/leave-requests/:id/approve', authMiddleware, roleGuard('HR_MANAGER'), async (req, res) => {
  try {
    const { approvedLeaveType } = req.body || {};
    await leaveService.approveLeave(req.user, req.params.id, approvedLeaveType, req.ip);
    // fire-and-forget: notify the employee
    pool.execute(
      'SELECT id, employee_id, leave_type, start_date, end_date FROM leave_requests WHERE id = ? LIMIT 1',
      [Number(req.params.id)]
    ).then(([rows]) => {
      const leave = rows[0];
      if (leave) notificationService.createNotification(
        leave.employee_id, 'LEAVE_APPROVED', 'Leave Request Approved',
        `Your ${getLeaveTypeLabel(leave.leave_type)} (${formatLeavePeriod(leave.start_date, leave.end_date, leave.leave_type)}) has been approved.`,
        'leave_request', leave.id
      ).catch(err => console.error('[notify] leave approved:', err));
    }).catch(() => {});
    return res.json({ success: true });
  } catch (err) { return leaveErrHandler(res, err); }
});

// HR only: reject (Admin cannot reject)
app.post('/api/leave-requests/:id/reject', authMiddleware, roleGuard('HR_MANAGER'), async (req, res) => {
  try {
    const { rejectionReason } = req.body || {};
    await leaveService.rejectLeave(req.user, req.params.id, rejectionReason, req.ip);
    // fire-and-forget: notify the employee
    pool.execute(
      'SELECT id, employee_id, leave_type, start_date, end_date FROM leave_requests WHERE id = ? LIMIT 1',
      [Number(req.params.id)]
    ).then(([rows]) => {
      const leave = rows[0];
      if (leave) notificationService.createNotification(
        leave.employee_id, 'LEAVE_REJECTED', 'Leave Request Rejected',
        `Your ${leave.leave_type} leave from ${leave.start_date} to ${leave.end_date} has been rejected.`,
        'leave_request', leave.id
      ).catch(err => console.error('[notify] leave rejected:', err));
    }).catch(() => {});
    return res.json({ success: true });
  } catch (err) { return leaveErrHandler(res, err); }
});

// HR/Admin: get document info + signature for a leave request
app.get('/api/leave-requests/:id/document', authMiddleware, roleGuard(...HR_ONLY), async (req, res) => {
  try {
    const info = await leaveService.getDocumentInfo(req.user, req.params.id);
    return res.json({ success: true, data: info });
  } catch (err) { return leaveErrHandler(res, err); }
});

// HR/Admin: get audit trail for a leave request
app.get('/api/leave-requests/:id/audit', authMiddleware, roleGuard(...HR_ONLY), async (req, res) => {
  try {
    const trail = await leaveService.getAuditTrail(req.user, req.params.id);
    return res.json({ success: true, data: trail });
  } catch (err) { return leaveErrHandler(res, err); }
});

// HR/Admin or employee owner: download leave photo by index (default 0)
app.get('/api/leave-requests/:id/download', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const index = req.query.index != null ? Number(req.query.index) : 0;
    const file = await leaveService.getAttachmentFile(req.user, req.params.id, index);
    res.setHeader('Content-Disposition', `inline; filename="${file.fileName}"`);
    res.sendFile(file.absPath);
  } catch (err) { return leaveErrHandler(res, err); }
});

// Employee: download their own approved leave certificate (PNG with approval stamp)
app.get('/api/leave-requests/:id/certificate', authMiddleware, async (req, res) => {
  try {
    const leaveId = Number(req.params.id);

    // Fetch the leave request — must belong to the requesting employee
    const [rows] = await pool.execute(
      `SELECT lr.id, lr.employee_id, lr.leave_type, lr.start_date, lr.end_date,
              lr.total_days, lr.reason, lr.status, lr.approved_at,
              IFNULL(lr.approval_signature, NULL) AS approval_signature,
              IFNULL(lr.approved_leave_type, lr.leave_type) AS effective_leave_type,
              ${SQL_NAME_E} AS employee_name
       FROM leave_requests lr
       JOIN employees e ON e.emp_id = lr.employee_id
       WHERE lr.id = ? LIMIT 1`,
      [leaveId]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Leave request not found' });
    const leave = rows[0];

    // Only the owner can download their own certificate
    if (leave.employee_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    if (leave.status !== 'approved' && leave.status !== 'rejected') {
      return res.status(400).json({ success: false, message: 'Certificate only available for processed requests' });
    }

    let sig = null;
    try { sig = leave.approval_signature ? JSON.parse(leave.approval_signature) : null; } catch {}

    const pngBuffer = generateCertificate({
      employeeName: leave.employee_name,
      employeeId:   leave.employee_id,
      leaveType:    (leave.effective_leave_type || leave.leave_type || '').toUpperCase(),
      startDate:    leave.start_date,
      endDate:      leave.end_date || 'Ongoing (permanent)',
      totalDays:    leave.total_days ?? 'Permanent',
      reason:       leave.reason,
      status:       leave.status,
      signature:    sig,
      approvedAt:   leave.approved_at,
    });

    const filename = `leave_certificate_${leave.employee_name.replace(/\s+/g, '_')}_${leave.id}.png`;
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pngBuffer.length);
    return res.end(pngBuffer);
  } catch (err) {
    console.error('[certificate]', err);
    return res.status(500).json({ success: false, message: 'Failed to generate certificate' });
  }
});

// ── BONUSES (approval workflow) ─────────────────────────────────────────────
app.get('/api/bonuses', authMiddleware, roleGuard(...MGMT), bonusController.list);
app.get('/api/bonuses/pending', authMiddleware, hrBonusApprovalOnly, bonusController.listPending);
app.get('/api/bonuses/pending/count', authMiddleware, hrBonusApprovalOnly, bonusController.pendingCount);
app.get('/api/bonuses/self', authMiddleware, roleGuard(...ALL_STAFF), bonusController.listSelf);
app.post('/api/bonuses', authMiddleware, payrollBonusMutationOnly, bonusController.create);
app.put('/api/bonuses/:id', authMiddleware, payrollBonusMutationOnly, bonusController.update);
app.post('/api/bonuses/:id/resubmit', authMiddleware, payrollBonusMutationOnly, bonusController.resubmit);
app.delete('/api/bonuses/:id', authMiddleware, payrollBonusMutationOnly, bonusController.remove);
app.post(
  '/api/bonuses/:id/approve',
  authMiddleware,
  roleGuard('HR_MANAGER'),
  blockPayrollFromBonusApproval,
  bonusController.approve
);
app.post(
  '/api/bonuses/:id/reject',
  authMiddleware,
  roleGuard('HR_MANAGER'),
  blockPayrollFromBonusApproval,
  bonusController.reject
);

// ── ADMIN SETTINGS ────────────────────────────────────────────────────────────
app.get('/api/admin/settings', authMiddleware, roleGuard('ADMIN'), async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT setting_key, setting_value, description FROM admin_settings ORDER BY id');
    return res.json({ success: true, data: rows });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

app.put('/api/admin/settings', authMiddleware, roleGuard('ADMIN'), async (req, res) => {
  try {
    const { settings } = req.body || {};
    if (!Array.isArray(settings)) return res.status(400).json({ success: false, message: 'settings array required' });
    for (const s of settings) {
      const key = String(s.setting_key || '').trim();
      if (!key) continue;
      let value = String(s.setting_value ?? '');
      if (CLOCK_SETTING_KEYS.has(key)) {
        value = normClockTime(value, CLOCK_SETTING_FALLBACKS[key]);
      }
      await pool.execute(
        `INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, value]
      );
    }
    const clockSettings = publicClockSettings(await getSettings());
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.json({ success: true, data: { clockSettings } });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

// ── CREDENTIALS UPDATE ────────────────────────────────────────────────────────
app.put('/api/self/credentials', authMiddleware, async (req, res) => {
  try {
    const { username, email, currentPassword, newPassword } = req.body || {};
    const [rows] = await pool.execute('SELECT emp_id, password FROM employees WHERE emp_id = ? LIMIT 1', [req.user.id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'User not found' });

    // Only verify current password when changing password
    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ success: false, message: 'Current password is required to set a new password' });
      const storedHash = rows[0].password;
      const bcryptOk = await bcrypt.compare(currentPassword, storedHash).catch(() => false);
      if (!bcryptOk) return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    const sets = [], vals = [];
    if (username) { sets.push('username = ?'); vals.push(username); }
    if (email !== undefined && email !== null && String(email).trim() !== '') {
      const normalizedEmail = assertEmail(email, { required: true });
      await assertUniqueEmail(pool, normalizedEmail, req.user.id);
      sets.push('email = ?');
      vals.push(normalizedEmail);
    }
    if (newPassword) { sets.push('password = ?'); vals.push(await bcrypt.hash(newPassword, 10)); }
    if (!sets.length) return res.status(400).json({ success: false, message: 'Nothing to update' });
    vals.push(req.user.id);
    await pool.execute(`UPDATE employees SET ${sets.join(', ')} WHERE emp_id = ?`, vals);

    const [updated] = await pool.execute(
      'SELECT username, email FROM employees WHERE emp_id = ? LIMIT 1',
      [req.user.id]
    );
    return res.json({
      success: true,
      data: {
        username: updated[0]?.username || req.user.username,
        email: updated[0]?.email || null,
      },
    });
  } catch (err) {
    if (err instanceof ValidationError) {
      return res.status(400).json({ success: false, message: err.message });
    }
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: duplicateEntryMessage(err) });
    }
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── FORGOT PASSWORD (OTP flow) ─────────────────────────────────────────────────
app.post('/api/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    const [rows] = await pool.execute('SELECT emp_id, username FROM employees WHERE email = ? AND is_active = 1 LIMIT 1', [email]);
    if (!rows[0]) {
      return res.json({ success: true, message: 'If an account exists with this email, an OTP has been sent.' });
    }

    // Generate 6-digit OTP using crypto
    const otp = crypto.randomInt(100000, 999999).toString();
    const otpKey = `password_otp_${rows[0].emp_id}`;
    const expiry = new Date(Date.now() + 600000); // 10 minutes

    await pool.execute(
      `INSERT INTO admin_settings (setting_key, setting_value, description)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [otpKey, JSON.stringify({ otp, expiry: expiry.toISOString(), email }), 'Password reset OTP']
    );

    await emailService.sendOtpEmail(email, otp);

    return res.json({ success: true, message: 'If an account exists with this email, an OTP has been sent.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── VERIFY OTP ────────────────────────────────────────────────────────────────
app.post('/api/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    if (!email || !otp) return res.status(400).json({ success: false, message: 'Email and OTP are required' });

    const [rows] = await pool.execute('SELECT emp_id FROM employees WHERE email = ? AND is_active = 1 LIMIT 1', [email]);
    if (!rows[0]) return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });

    const otpKey = `password_otp_${rows[0].emp_id}`;
    const [settings] = await pool.execute('SELECT setting_value FROM admin_settings WHERE setting_key = ?', [otpKey]);
    if (!settings[0]) return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });

    const data = JSON.parse(settings[0].setting_value);
    if (data.otp !== otp) return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
    if (new Date(data.expiry) < new Date()) return res.status(400).json({ success: false, message: 'OTP has expired' });

    // Generate a verification token (strong, single-use)
    const verificationToken = crypto.randomBytes(48).toString('hex');
    const vtKey = `password_vtoken_${rows[0].emp_id}`;
    const vtExpiry = new Date(Date.now() + 600000); // 10 minutes

    await pool.execute(
      `INSERT INTO admin_settings (setting_key, setting_value, description)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [vtKey, JSON.stringify({ verificationToken, empId: rows[0].emp_id, expiry: vtExpiry.toISOString() }), 'Password reset verification token']
    );

    // Clean up the OTP
    await pool.execute('DELETE FROM admin_settings WHERE setting_key = ?', [otpKey]);

    return res.json({ success: true, verificationToken, message: 'OTP verified. You can now reset your password.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── RESET PASSWORD ─────────────────────────────────────────────────────────────
app.post('/api/reset-password', async (req, res) => {
  try {
    const { verificationToken, password } = req.body || {};
    if (!verificationToken || !password) return res.status(400).json({ success: false, message: 'Verification token and password are required' });
    if (password.length < 6) return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });

    // Find the verification token
    const [settings] = await pool.execute(
      "SELECT setting_key, setting_value FROM admin_settings WHERE setting_key LIKE 'password_vtoken_%'"
    );

    let empId = null;
    let vtKey = null;
    for (const setting of settings) {
      const data = JSON.parse(setting.setting_value);
      if (data.verificationToken === verificationToken) {
        vtKey = setting.setting_key;
        empId = data.empId;
        if (new Date(data.expiry) < new Date()) {
          return res.status(400).json({ success: false, message: 'Verification token has expired. Please request a new OTP.' });
        }
        break;
      }
    }

    if (!empId) return res.status(400).json({ success: false, message: 'Invalid or expired verification token. Please request a new OTP.' });

    // Update password
    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.execute('UPDATE employees SET password = ? WHERE emp_id = ?', [hashedPassword, empId]);

    // Clean up the verification token
    await pool.execute('DELETE FROM admin_settings WHERE setting_key = ?', [vtKey]);

    return res.json({ success: true, message: 'Password has been reset successfully.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── DASHBOARD STATS ───────────────────────────────────────────────────────────
app.get('/api/dashboard/stats', authMiddleware, roleGuard(...MGMT), async (req, res) => {
  try {
    const [[{ total }]]  = await pool.execute('SELECT COUNT(*) AS total FROM employees WHERE is_active = 1');
    const [[{ active }]] = await pool.execute(`SELECT COUNT(*) AS active FROM employees WHERE status='active' AND is_active=1`);
    const [[{ avgSalary }]] = await pool.execute('SELECT AVG(base_salary) AS avgSalary FROM employees WHERE is_active=1');
    let pendingBonuses = 0;
    if (req.user?.role === 'HR_MANAGER' && bonusService) {
      pendingBonuses = await bonusService.getPendingCount(req.user);
    }
    return res.json({
      success: true,
      data: {
        total,
        active,
        avgSalary: Number(avgSalary || 0).toFixed(2),
        pendingBonuses,
      },
    });
  } catch (err) { console.error(err); return res.status(500).json({ success: false, message: 'Server error' }); }
});

// ── EMPLOYEE SELF-SERVICE: PAYSLIPS ──────────────────────────────────────────
// GET /api/employee/self/payslips
// Returns payslips for the authenticated employee (draft, finalized, or rejected).
// emp_id is derived exclusively from req.user.id (JWT payload) — never from
// query params or request body, enforcing strict data isolation.
app.get(
  '/api/employee/self/payslips',
  authMiddleware,
  roleGuard(...ALL_STAFF),
  async (req, res) => {
    try {
      const empId = req.user.id;

      const [rows] = await pool.execute(
        `SELECT pd.id AS payroll_detail_id,
                pr.year_month,
                pr.status AS payroll_status,
                pd.status AS detail_status,
                pd.salary_policy,
                pd.base_salary,
                pd.paid_days,
                pd.present_days,
                pd.late_days,
                pd.half_days,
                pd.leave_approved_days,
                pd.absent_days,
                pd.gross,
                pd.pension_employee,
                pd.pension_employer,
                pd.taxable_income,
                pd.income_tax,
                pd.absence_deduction,
                pd.late_penalty,
                pd.early_penalty,
                pd.bonus,
                pd.deductions,
                pd.net_salary,
                pd.unpaid_leave_days,
                pd.unpaid_leave_deduction
         FROM payroll_run pr
         JOIN payroll_detail pd ON pd.payroll_run_id = pr.id
         WHERE pd.employee_id = ?
         ORDER BY pr.year_month DESC`,
        [empId]
      );

      const num = (v) => (v != null && v !== '' ? Number(v) : null);
      const data = rows.map((r) => ({
        payrollDetailId:      r.payroll_detail_id,
        yearMonth:            r.year_month,
        status:               r.detail_status || r.payroll_status,
        payrollStatus:        r.payroll_status,
        detailStatus:         r.detail_status,
        salaryPolicy:         r.salary_policy,
        baseSalary:           num(r.base_salary),
        paidDays:             num(r.paid_days),
        presentDays:          num(r.present_days),
        lateDays:             num(r.late_days),
        halfDays:             num(r.half_days),
        leaveApprovedDays:    num(r.leave_approved_days),
        absentDays:           num(r.absent_days),
        gross:                num(r.gross),
        pensionEmployee:      num(r.pension_employee),
        pensionEmployer:      num(r.pension_employer),
        taxableIncome:        num(r.taxable_income),
        incomeTax:            num(r.income_tax),
        absenceDeduction:     num(r.absence_deduction),
        latePenalty:          num(r.late_penalty),
        earlyPenalty:         num(r.early_penalty),
        bonus:                num(r.bonus),
        deductions:           num(r.deductions),
        netSalary:            num(r.net_salary),
        unpaidLeaveDays:      num(r.unpaid_leave_days),
        unpaidLeaveDeduction: num(r.unpaid_leave_deduction),
      }));

      return res.json({ success: true, data });
    } catch (err) {
      console.error('[self/payslips]', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  }
);

app.post(
  '/api/employee/self/payslip-appeals',
  authMiddleware,
  roleGuard(...ALL_STAFF),
  payslipAppealController.submitSelf
);
app.get(
  '/api/employee/self/payslip-appeals',
  authMiddleware,
  roleGuard(...ALL_STAFF),
  payslipAppealController.listSelf
);

// ── NOTIFICATIONS ─────────────────────────────────────────────────────────────

// GET /api/notifications/unread-count — must be registered before any :id route
app.get('/api/notifications/unread-count', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const [[row]] = await pool.execute(
      'SELECT COUNT(*) AS count FROM notifications WHERE recipient_id = ? AND is_read = FALSE',
      [req.user.id]
    );
    return res.json({ success: true, data: { count: Number(row.count) } });
  } catch (err) {
    console.error('[GET /api/notifications/unread-count]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/notifications — up to 50 rows for the authenticated user
app.get('/api/notifications', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, type, title, message, is_read, ref_type, ref_id, created_at
       FROM notifications
       WHERE recipient_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error('[GET /api/notifications]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PATCH /api/notifications/read-all — must be registered before :id route
app.patch('/api/notifications/read-all', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    await pool.execute(
      'UPDATE notifications SET is_read = TRUE WHERE recipient_id = ? AND is_read = FALSE',
      [req.user.id]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error('[PATCH /api/notifications/read-all]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PATCH /api/notifications/:id/read
app.patch('/api/notifications/:id/read', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const [result] = await pool.execute(
      'UPDATE notifications SET is_read = TRUE WHERE id = ? AND recipient_id = ?',
      [Number(req.params.id), req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    return res.json({ success: true });
  } catch (err) {
    console.error('[PATCH /api/notifications/:id/read]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── Internal messaging (chat) ────────────────────────────────────────────────
app.get('/api/chat/conversations', authMiddleware, roleGuard(...ALL_STAFF), chatController.listConversations);
app.get('/api/chat/conversations/unread', authMiddleware, roleGuard(...ALL_STAFF), chatController.unreadTotal);
app.post('/api/chat/conversations/direct', authMiddleware, roleGuard(...ALL_STAFF), chatController.createDirect);
app.get('/api/chat/conversations/:id', authMiddleware, roleGuard(...ALL_STAFF), chatController.getConversation);
app.get('/api/chat/conversations/:id/messages', authMiddleware, roleGuard(...ALL_STAFF), chatController.getMessages);
app.post('/api/chat/conversations/:id/messages', authMiddleware, roleGuard(...ALL_STAFF), chatController.sendMessage);
app.patch('/api/chat/conversations/:id/read', authMiddleware, roleGuard(...ALL_STAFF), chatController.markRead);
app.delete('/api/chat/messages/:messageId', authMiddleware, roleGuard(...ALL_STAFF), chatController.deleteMessage);
app.delete('/api/chat/conversations/:id', authMiddleware, roleGuard(...ALL_STAFF), chatController.deleteConversation);
app.get('/api/chat/users/search', authMiddleware, roleGuard(...ALL_STAFF), chatController.searchUsers);
app.post(
  '/api/chat/conversations/:id/attachments',
  authMiddleware,
  roleGuard(...ALL_STAFF),
  chatAttachUpload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'No file uploaded' });
      }
      const convId = Number(req.params.id);
      await chatService.getConversationDetail(convId, req.user.id);
      const relPath = path.join('chat_attachments', req.file.filename).replace(/\\/g, '/');
      return res.json({
        success: true,
        data: {
          attachmentPath: relPath,
          attachmentName: req.file.originalname,
          attachmentMime: req.file.mimetype,
          url: `/uploads/${relPath}`,
        },
      });
    } catch (err) {
      console.error('[POST /api/chat/attachments]', err);
      return res.status(err.statusCode || 500).json({
        success: false,
        message: err.message || 'Upload failed',
      });
    }
  }
);

// DELETE /api/notifications/:id — remove a notification after viewing
app.delete('/api/notifications/:id', authMiddleware, roleGuard(...ALL_STAFF), async (req, res) => {
  try {
    const [result] = await pool.execute(
      'DELETE FROM notifications WHERE id = ? AND recipient_id = ?',
      [Number(req.params.id), req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    return res.json({ success: true });
  } catch (err) {
    console.error('[DELETE /api/notifications/:id]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

};
