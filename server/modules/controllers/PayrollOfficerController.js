const { AppError } = require('../core/AppError');

class PayrollOfficerController {
  constructor(payrollOfficerService) {
    this.payrollOfficerService = payrollOfficerService;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    console.error('[PayrollOfficerController]', err?.message || err);
    console.error(err?.stack || '');
    return res.status(500).json({ success: false, message: 'Server error' });
  }

  getApprovedAttendance = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const employeeIds =
        req.query && req.query.employeeIds
          ? String(req.query.employeeIds)
              .split(',')
              .map((v) => Number(v.trim()))
              .filter((n) => Number.isInteger(n) && n > 0)
          : null;
      const data = await this.payrollOfficerService.getApprovedAttendance(req.user, month, year, employeeIds);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  calculateSalary = async (req, res) => {
    try {
      const { empId, month, year } = req.query || {};
      const data = await this.payrollOfficerService.calculateSalary(req.user, empId, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  previewPayroll = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const employeeIds =
        req.query && req.query.employeeIds
          ? String(req.query.employeeIds)
              .split(',')
              .map((v) => Number(v.trim()))
              .filter((n) => Number.isInteger(n) && n > 0)
          : null;
      const data = await this.payrollOfficerService.previewPayroll(req.user, month, year, employeeIds);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  generatePayroll = async (req, res) => {
    try {
      const { month, year, employeeIds } = req.body || {};
      const data = await this.payrollOfficerService.generatePayroll(req.user, month, year, employeeIds);
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  generatePayslip = async (req, res) => {
    try {
      const { empId, month, year } = req.query || {};
      const data = await this.payrollOfficerService.generatePayslip(req.user, empId, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getMonthPayrollStatus = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const data = await this.payrollOfficerService.getMonthPayrollStatus(req.user, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  lockPayroll = async (req, res) => {
    try {
      const { month, year, employeeIds } = req.body || {};
      const data = await this.payrollOfficerService.lockPayroll(req.user, month, year, employeeIds);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  listRejectedSalaries = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const data = await this.payrollOfficerService.listRejectedSalaries(req.user, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getRejectedSalary = async (req, res) => {
    try {
      const data = await this.payrollOfficerService.getRejectedSalary(
        req.user,
        req.params.detailId
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  updateRejectedSalary = async (req, res) => {
    try {
      const data = await this.payrollOfficerService.updateRejectedSalary(
        req.user,
        req.params.detailId,
        req.body || {}
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  recalculateRejectedSalary = async (req, res) => {
    try {
      const data = await this.payrollOfficerService.recalculateRejectedSalary(
        req.user,
        req.params.detailId,
        req.body || {}
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  resubmitRejectedSalary = async (req, res) => {
    try {
      const data = await this.payrollOfficerService.resubmitRejectedSalary(
        req.user,
        req.params.detailId
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  resubmitRejectedSalaries = async (req, res) => {
    try {
      const { month, year, detailIds } = req.body || {};
      const data = await this.payrollOfficerService.resubmitRejectedSalaries(
        req.user,
        month,
        year,
        detailIds
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  deleteRejectedSalary = async (req, res) => {
    try {
      const data = await this.payrollOfficerService.deleteRejectedSalary(
        req.user,
        req.params.detailId
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  listPayrollDataRoster = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const data = await this.payrollOfficerService.listPayrollDataRoster(req.user, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getEmployeePayrollContext = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const data = await this.payrollOfficerService.getEmployeePayrollContext(
        req.user,
        req.params.empId,
        month,
        year
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  updateEditablePayrollDetail = async (req, res) => {
    try {
      const data = await this.payrollOfficerService.updateEditablePayrollDetail(
        req.user,
        req.params.detailId,
        req.body || {}
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  generateEmployeePayroll = async (req, res) => {
    try {
      const { month, year } = req.body || {};
      const data = await this.payrollOfficerService.generateEmployeePayroll(
        req.user,
        req.params.empId,
        month,
        year
      );
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = PayrollOfficerController;
