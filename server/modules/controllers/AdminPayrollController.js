const { AppError } = require('../core/AppError');

class AdminPayrollController {
  constructor(adminPayrollService) {
    this.adminPayrollService = adminPayrollService;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    return res.status(500).json({ success: false, message: 'Server error' });
  }

  listPending = async (req, res) => {
    try {
      const data = await this.adminPayrollService.listPendingPayrolls(req.user);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getReview = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const data = await this.adminPayrollService.getPayrollReview(req.user, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  approve = async (req, res) => {
    try {
      const { month, year } = req.body || {};
      const data = await this.adminPayrollService.approvePayroll(req.user, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  reject = async (req, res) => {
    try {
      const { month, year, rejectionReason } = req.body || {};
      const data = await this.adminPayrollService.rejectPayroll(req.user, month, year, rejectionReason);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  rejectEmployees = async (req, res) => {
    try {
      const { month, year, employeeIds, rejectionReason } = req.body || {};
      const data = await this.adminPayrollService.rejectEmployeePayrolls(req.user, month, year, employeeIds, rejectionReason);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  approveEmployees = async (req, res) => {
    try {
      const { month, year, employeeIds } = req.body || {};
      const data = await this.adminPayrollService.approveEmployeePayrolls(
        req.user,
        month,
        year,
        employeeIds
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getRulesReview = async (req, res) => {
    try {
      const data = await this.adminPayrollService.getRulesReview(req.user);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  approveRules = async (req, res) => {
    try {
      const data = await this.adminPayrollService.approveRules(req.user);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  rejectRules = async (req, res) => {
    try {
      const { rejectionReason } = req.body || {};
      const data = await this.adminPayrollService.rejectRules(req.user, rejectionReason);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = AdminPayrollController;
