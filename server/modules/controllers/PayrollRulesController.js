'use strict';

const { AppError, AuthorizationError } = require('../core/AppError');

class PayrollRulesController {
  constructor(payrollConfigService) {
    this.payrollConfigService = payrollConfigService;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    return res.status(500).json({ success: false, message: 'Server error' });
  }

  getRules = async (req, res) => {
    try {
      if (!req.user || req.user.role !== 'PAYROLL_OFFICER') {
        throw new AuthorizationError('Payroll Officer role required');
      }
      const data = await this.payrollConfigService.getOfficerRulesView();
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  submitRules = async (req, res) => {
    try {
      if (!req.user || req.user.role !== 'PAYROLL_OFFICER') {
        throw new AuthorizationError('Payroll Officer role required');
      }
      const data = await this.payrollConfigService.submitPendingRules(req.body || {}, req.user.id);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = PayrollRulesController;
