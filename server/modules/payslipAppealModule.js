'use strict';

const PayslipAppealModel = require('./models/PayslipAppealModel');
const PayslipAppealService = require('./services/PayslipAppealService');
const PayslipAppealController = require('./controllers/PayslipAppealController');

function buildPayslipAppealModule(db, payrollModel, notificationService, mapPayslipRow) {
  const payslipAppealModel = new PayslipAppealModel(db);
  const payslipAppealService = new PayslipAppealService({
    payslipAppealModel,
    payrollModel,
    notificationService,
    mapPayslipRow,
  });
  const payslipAppealController = new PayslipAppealController(payslipAppealService);
  return { payslipAppealModel, payslipAppealService, payslipAppealController };
}

module.exports = { buildPayslipAppealModule };
