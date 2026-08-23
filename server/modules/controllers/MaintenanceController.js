'use strict';

const MaintenanceService = require('../services/MaintenanceService');
const { dbErrorMessage, dbErrorStatus } = require('../core/dbErrors');

class MaintenanceController {
  constructor(maintenanceService) {
    this.maintenanceService = maintenanceService;
  }

  getPublicStatus = async (_req, res) => {
    try {
      const state = await this.maintenanceService.getState();
      return res.json({
        success: true,
        data: this.maintenanceService.toPublicPayload(state),
      });
    } catch (err) {
      console.error('[GET /api/maintenance/status]', err);
      const status = dbErrorStatus(err);
      return res.status(status).json({
        success: false,
        message: status === 503 ? dbErrorMessage(err) : 'Server error',
      });
    }
  };

  getAdminConfig = async (req, res) => {
    try {
      const state = await this.maintenanceService.getState(true);
      const audit = await this.maintenanceService.getAuditLog(30);
      return res.json({
        success: true,
        data: { ...state, audit },
      });
    } catch (err) {
      console.error('[GET /api/admin/maintenance]', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  };

  updateMaintenance = async (req, res) => {
    try {
      const state = await this.maintenanceService.updateMaintenance(req.user, req.body || {}, {
        ip: req.ip || req.headers['x-forwarded-for'],
        userAgent: req.headers['user-agent'],
      });
      const payload = this.maintenanceService.toPublicPayload(state);
      if (req.app.locals.emitMaintenanceUpdate) {
        req.app.locals.emitMaintenanceUpdate(payload);
      }
      return res.json({ success: true, data: payload });
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error('[PUT /api/admin/maintenance]', err);
      return res.status(status).json({
        success: false,
        message: err.message || 'Failed to update maintenance settings',
      });
    }
  };

  getAuditLog = async (req, res) => {
    try {
      const limit = req.query.limit;
      const audit = await this.maintenanceService.getAuditLog(limit);
      return res.json({ success: true, data: audit });
    } catch (err) {
      console.error('[GET /api/admin/maintenance/audit]', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  };
}

module.exports = MaintenanceController;
