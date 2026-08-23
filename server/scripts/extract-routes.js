'use strict';

const fs = require('fs');
const path = require('path');

const serverPath = path.join(__dirname, '../server.js');
const outPath = path.join(__dirname, '../routes/registerRoutes.js');

const src = fs.readFileSync(serverPath, 'utf8');
const lines = src.split(/\r?\n/);

const start = lines.findIndex((l) => l.includes('// Public maintenance status'));
const end = lines.findIndex((l) => l.includes('// ── START (HTTP + Socket.IO)'));
if (start < 0 || end < 0) {
  console.error('Could not find route boundaries', { start, end });
  process.exit(1);
}

let body = lines.slice(start, end).join('\n');

body = body.replace(/const leaveAttachUpload = multer\([\s\S]*?\}\);\n\n/g, '');
body = body.replace(/const \{ AppError: AppErr \}[\s\S]*?const leaveErrHandler[\s\S]*?\};\n\n/g, '');
body = body.replace(/const notifyHrOfNewLeave[\s\S]*?\};\n\n/g, '');
body = body.replace(/const \{ generateCertificate \}[^\n]*\n/g, '');
body = body.replace(/const \{ verifyFace \}[^\n]*\n/g, '');
body = body.replace(/const normIn[\s\S]*?const normOut[\s\S]*?\n\n/g, '');
body = body.replace(/\/\/ Helper: get admin settings[\s\S]*?return `\$\{y\}-\$\{m\}-\$\{day\}`;\n\};\n\n/g, '');
body = body.replace(/const payrollExportGuard[\s\S]*?\};\n\n/g, '');

const header = `'use strict';

/** HTTP API routes — registered on the Express app with shared dependencies. */
module.exports = function registerRoutes(app, d) {
  const {
    pool, bcrypt, path, fs,
    authMiddleware, roleGuard, generateToken,
    ALL_STAFF, MGMT, ADMIN_HR, HR_ONLY, PAYROLL_ONLY,
    hrController, payrollController, adminPayrollController, payrollRulesController,
    workflowController, leaveService, notificationService, maintenanceController,
    maintenanceService, MaintenanceService, chatController, chatService,
    payrollExportService, avatarUpload, chatAttachUpload, leaveAttachUpload,
    hrAttendanceMutationGuard, payrollExportGuard,
    employeeDisplayName, SQL_NAME_E,
    formatEmployeeApiRow, EMPLOYEE_LIST_SQL, canViewEmployeeBanking, duplicateEntryMessage,
    ValidationError, validateEmployeeProfile, validateEmployeeUpdate,
    assertUniqueUsername, assertEmail, assertUniqueEmail,
    assertBankAccountUpdateAllowed, isBankAccountLocked, stripHrCredentialUpdates,
    dbErrorMessage,
    getSettings, getEmployeeSalaryPolicy, isAttendanceMonthLocked,
    normIn, normOut, toMinutes, computeClockFlags, localToday, CLOCK_DISABLED_FLAGS,
    verifyFace, leaveErrHandler, notifyHrOfNewLeave, generateCertificate,
  } = d;

`;

const footer = '\n};\n';

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, header + body + footer);
console.log('Wrote', outPath);
