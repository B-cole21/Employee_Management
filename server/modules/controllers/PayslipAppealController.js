'use strict';

const { AppError } = require('../core/AppError');

class PayslipAppealController {
  constructor(payslipAppealService) {
    this.service = payslipAppealService;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    console.error('[PayslipAppealController]', err);
    // Return actual error message in dev so we can diagnose
    return res.status(500).json({
      success: false,
      message: err.message || 'Server error',
      detail: err.code || null,
    });
  }

  // ── Employee ───────────────────────────────────────────────────────────────

  submitSelf = async (req, res) => {
    try {
      const data = await this.service.submitAppeal(req.user, req.body || {});
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  listSelf = async (req, res) => {
    try {
      const data = await this.service.listSelfAppeals(req.user);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  // ── Payroll Officer ────────────────────────────────────────────────────────

  listPayroll = async (req, res) => {
    try {
      const { status } = req.query || {};
      const data = await this.service.listPayrollAppeals(req.user, { status });
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getPayroll = async (req, res) => {
    try {
      const data = await this.service.getAppealForPayroll(req.user, req.params.id);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  /** Payroll proposes a correction — stored but NOT applied until HR approves. */
  proposeCorrection = async (req, res) => {
    try {
      const data = await this.service.proposeCorrection(
        req.user,
        req.params.id,
        req.body || {}
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  /** Payroll dismisses an appeal (no changes needed). */
  dismissAppeal = async (req, res) => {
    try {
      const data = await this.service.dismissAppeal(req.user, req.params.id, req.body || {});
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  // ── HR Manager ─────────────────────────────────────────────────────────────

  listHrPending = async (req, res) => {
    try {
      const data = await this.service.listHrPendingCorrections(req.user);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getHrDetail = async (req, res) => {
    try {
      const data = await this.service.getHrCorrectionDetail(req.user, req.params.id);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  /** HR approves correction → payroll_detail updated + employee notified. */
  approveCorrection = async (req, res) => {
    try {
      const data = await this.service.approveCorrection(req.user, req.params.id, req.body || {});
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  /** HR rejects correction → appeal goes back to payroll for revision. */
  rejectCorrection = async (req, res) => {
    try {
      const data = await this.service.rejectCorrection(req.user, req.params.id, req.body || {});
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = PayslipAppealController;
