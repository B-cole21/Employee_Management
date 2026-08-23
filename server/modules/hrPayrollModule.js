const EmployeeModel = require('./models/EmployeeModel');
const AttendanceModel = require('./models/AttendanceModel');
const AttendanceWorkflowModel = require('./models/AttendanceWorkflowModel');
const LeaveModel = require('./models/LeaveModel');
const PayrollModel = require('./models/PayrollModel');
const HRManagerService = require('./services/HRManagerService');
const PayrollOfficerService = require('./services/PayrollOfficerService');
const HRManagerController = require('./controllers/HRManagerController');
const PayrollOfficerController = require('./controllers/PayrollOfficerController');
const PayrollConfigService = require('./services/PayrollConfigService');
const PayrollRulesController = require('./controllers/PayrollRulesController');
const NotificationService = require('./services/NotificationService');
const AdminPayrollService = require('./services/AdminPayrollService');
const AdminPayrollController = require('./controllers/AdminPayrollController');

function buildHrPayrollModule(db) {
  const employeeModel = new EmployeeModel(db);
  const attendanceModel = new AttendanceModel(db);
  const attendanceWorkflowModel = new AttendanceWorkflowModel(db);
  const leaveModel = new LeaveModel(db);
  const payrollModel = new PayrollModel(db);

  const hrManagerService = new HRManagerService({
    employeeModel,
    attendanceModel,
    attendanceWorkflowModel,
    leaveModel,
  });

  const notificationService = new NotificationService(db);

  const payrollConfigService = new PayrollConfigService(db, notificationService);

  const payrollOfficerService = new PayrollOfficerService({
    employeeModel,
    attendanceModel,
    attendanceWorkflowModel,
    payrollModel,
    notificationService,
    payrollConfigService,
  });

  const adminPayrollService = new AdminPayrollService({
    payrollModel,
    notificationService,
    payrollConfigService,
  });

  return {
    payrollModel,
    hrService: hrManagerService,
    payrollService: payrollOfficerService,
    adminPayrollService,
    hrController: new HRManagerController(hrManagerService),
    payrollController: new PayrollOfficerController(payrollOfficerService),
    payrollRulesController: new PayrollRulesController(payrollConfigService),
    adminPayrollController: new AdminPayrollController(adminPayrollService),
  };
}

module.exports = { buildHrPayrollModule };
