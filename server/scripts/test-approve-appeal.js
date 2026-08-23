'use strict';
require('dotenv').config();

// Simulate the full approve flow using the actual service
const { createPool } = require('../modules/db/pool');
const PayslipAppealModel = require('../modules/models/PayslipAppealModel');
const PayslipAppealService = require('../modules/services/PayslipAppealService');
const PayrollModel = require('../modules/models/PayrollModel');
const PayrollOfficerService = require('../modules/services/PayrollOfficerService');

async function run() {
  const pool = createPool();

  const payrollModel = new PayrollModel(pool);
  const payrollService = new PayrollOfficerService({ payrollModel, attendanceModel: null, attendanceWorkflowModel: null, notificationService: null, payrollConfigService: null });
  const appealModel = new PayslipAppealModel(pool);
  const service = new PayslipAppealService({
    payslipAppealModel: appealModel,
    payrollModel,
    notificationService: null, // skip notifications for test
    mapPayslipRow: (row) => payrollService._mapPayslipRow(row),
  });

  // HR manager actor
  const actor = { id: 2, role: 'HR_MANAGER', username: 'solomon' };
  const appealId = 4;

  try {
    console.log('Calling approveCorrection...');

    // Debug: check what findPendingCorrection returns
    const raw = await appealModel.findPendingCorrection(appealId);
    console.log('Raw correction row:', raw);

    const result = await service.approveCorrection(actor, appealId, { hrResponse: 'Bonus corrected to 200 ETB as requested.' });
    console.log('SUCCESS:', result);
  } catch (err) {
    console.error('ERROR:', err.constructor.name, '-', err.message);
    console.error('STACK:', err.stack);
  }

  await pool.end();
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
