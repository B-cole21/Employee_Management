'use strict';

const { AppError } = require('../core/AppError');

class BankAccountChangeController {
  constructor(service) {
    this.service = service;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    console.error('[BankAccountChangeController]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }

  getSelf = async (req, res) => {
    try {
      const data = await this.service.getSelfContext(req.user.id);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  submitSelf = async (req, res) => {
    try {
      const data = await this.service.submitRequest(req.user.id, req.body || {});
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  listHr = async (req, res) => {
    try {
      const status = req.query.status || 'pending';
      const yearMonth = req.query.yearMonth || '';
      const data = await this.service.listForHr(req.user, status, yearMonth);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  approve = async (req, res) => {
    try {
      const data = await this.service.approve(req.user, req.params.id);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  reject = async (req, res) => {
    try {
      const data = await this.service.reject(req.user, req.params.id, req.body?.reason);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = BankAccountChangeController;
