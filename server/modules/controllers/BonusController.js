'use strict';

const { AppError } = require('../core/AppError');

class BonusController {
  constructor(bonusService) {
    this.bonusService = bonusService;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    console.error('[BonusController]', err);
    const msg =
      process.env.NODE_ENV === 'production'
        ? 'Server error'
        : err.message || 'Server error';
    return res.status(500).json({ success: false, message: msg });
  }

  list = async (req, res) => {
    try {
      const { employeeId, status } = req.query || {};
      const data = await this.bonusService.list(req.user, { employeeId, status });
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  listPending = async (req, res) => {
    try {
      const data = await this.bonusService.listPendingForHr(req.user);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  pendingCount = async (req, res) => {
    try {
      const count = await this.bonusService.getPendingCount(req.user);
      return res.json({ success: true, data: { count } });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  listSelf = async (req, res) => {
    try {
      const data = await this.bonusService.listSelf(req.user.id);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  create = async (req, res) => {
    try {
      const data = await this.bonusService.createRequest(req.user, req.body || {});
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  update = async (req, res) => {
    try {
      const data = await this.bonusService.updatePending(req.user, req.params.id, req.body || {});
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  remove = async (req, res) => {
    try {
      await this.bonusService.deletePending(req.user, req.params.id);
      return res.json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  approve = async (req, res) => {
    try {
      const data = await this.bonusService.approve(req.user, req.params.id);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  reject = async (req, res) => {
    try {
      const { rejectionReason } = req.body || {};
      const data = await this.bonusService.reject(req.user, req.params.id, rejectionReason);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  resubmit = async (req, res) => {
    try {
      const data = await this.bonusService.resubmitRejected(req.user, req.params.id, req.body || {});
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = BonusController;
