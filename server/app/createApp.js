'use strict';

const express = require('express');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const path = require('path');
const { createPool } = require('../modules/db/pool');

const { JWT_SECRET, PORT, db: dbConfig } = require('../config');
const { dbErrorMessage } = require('../modules/core/dbErrors');
const { optionalAuthMiddleware } = require('../modules/middleware/auth');
const { applySecurityMiddleware } = require('../modules/middleware/security');
const { createProtectedUploadsMiddleware } = require('../modules/middleware/protectedUploads');
const { uploadsRoot, avatarUpload, chatAttachUpload, leaveAttachUpload } = require('../modules/middleware/uploads');
const { buildHrPayrollModule } = require('../modules/hrPayrollModule');
const { buildPayslipAppealModule } = require('../modules/payslipAppealModule');
const { buildBonusModule } = require('../modules/bonusModule');
const WorkflowService = require('../modules/services/WorkflowService');
const WorkflowController = require('../modules/controllers/WorkflowController');
const LeaveService = require('../modules/services/LeaveService');
const NotificationService = require('../modules/services/NotificationService');
const { buildMaintenanceModule } = require('../modules/maintenanceModule');
const { buildChatModule } = require('../modules/chatModule');
const MaintenanceService = require('../modules/services/MaintenanceService');
const PayrollExportService = require('../modules/services/PayrollExportService');
const PayrollExportModel = require('../modules/models/PayrollExportModel');
const { mountRoutes } = require('../routes');
const { requestLogger } = require('../modules/middleware/requestLogger');

function createApp() {
  const app = express();
  const pool = createPool();

  applySecurityMiddleware(app);

  app.use(compression({ threshold: 1024 }));
  app.use(cookieParser());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  const protectedUploads = createProtectedUploadsMiddleware(uploadsRoot);
  app.use('/uploads/leave_docs', protectedUploads);
  app.use('/uploads/chat_attachments', protectedUploads);
  app.use('/uploads/faces', protectedUploads);

  const notificationService = new NotificationService(pool);
  const emailService = require('../modules/services/EmailService');

  const {
    payrollModel,
    hrController,
    payrollController,
    payrollService,
    adminPayrollController,
    payrollRulesController,
  } = buildHrPayrollModule(pool);

  const { payslipAppealController } = buildPayslipAppealModule(
    pool,
    payrollModel,
    notificationService,
    (row) => payrollService._mapPayslipRow(row)
  );

  const workflowService = new WorkflowService(pool);
  const workflowController = new WorkflowController(workflowService);
  const leaveDocsDir = path.join(uploadsRoot, 'leave_docs');
  const leaveService = new LeaveService(pool, leaveDocsDir);
  const { bonusController, bonusService } = buildBonusModule(pool, notificationService);
  const { maintenanceService, maintenanceController, maintenanceMiddleware } =
    buildMaintenanceModule(pool);
  const { configureAuth } = require('../modules/middleware/auth');
  configureAuth({ pool });
  const { chatService, chatController } = buildChatModule(pool);
  const { buildBankAccountChangeModule } = require('../modules/bankAccountChangeModule');
  const { controller: bankAccountChangeController } = buildBankAccountChangeModule(
    pool,
    notificationService
  );
  const payrollExportModel = new PayrollExportModel(pool);
  const payrollExportService = new PayrollExportService(pool, payrollExportModel);

  app.use(optionalAuthMiddleware);
  app.use(requestLogger);
  app.use(maintenanceMiddleware);

  mountRoutes(app, {
    pool,
    uploadsRoot,
    hrController,
    payrollController,
    payrollService,
    adminPayrollController,
    payrollRulesController,
    payslipAppealController,
    bonusController,
    bonusService,
    workflowController,
    leaveService,
    notificationService,
    emailService,
    maintenanceController,
    maintenanceService,
    MaintenanceService,
    chatService,
    chatController,
    bankAccountChangeController,
    payrollExportService,
    avatarUpload,
    chatAttachUpload,
    leaveAttachUpload,
  });

  return {
    app,
    pool,
    port: PORT,
    jwtSecret: JWT_SECRET,
    maintenanceService,
    chatService,
    dbErrorMessage,
  };
}

module.exports = { createApp, createPool: require('../modules/db/pool').createPool };
