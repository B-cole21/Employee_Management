'use strict';

const MaintenanceService = require('../services/MaintenanceService');

// Routes that must run before auth (login decides who is super-admin / ADMIN)
const BYPASS = [
  { method: 'GET', path: '/api/health' },
  { method: 'GET', path: '/api/maintenance/status' },
  { method: 'POST', path: '/api/login' },
  { method: 'POST', path: '/api/forgot-password' },
  { method: 'POST', path: '/api/reset-password' },
  { method: 'GET', path: '/api/admin/maintenance' },
  { method: 'PUT', path: '/api/admin/maintenance' },
  { method: 'GET', path: '/api/admin/maintenance/audit' },
];

function pathMatches(req, rule) {
  if (req.method !== rule.method) return false;
  const p = req.path || req.url?.split('?')[0] || '';
  return p === rule.path || (rule.path instanceof RegExp && rule.path.test(p));
}

function isBypassed(req) {
  return BYPASS.some((rule) => pathMatches(req, rule));
}

function buildMaintenanceMiddleware(maintenanceService) {
  return async function maintenanceMiddleware(req, res, next) {
    try {
      if (!req.path?.startsWith('/api')) return next();
      if (isBypassed(req)) return next();

      const state = await maintenanceService.getState();
      if (!state.enabled) return next();

      if (MaintenanceService.isSuperAdmin(req.user?.role)) return next();

      const isFullShutdown = state.mode === 'full_shutdown';
      const isReadOnly = !isFullShutdown;

      if (isReadOnly && req.method === 'GET') {
        return next();
      }

      const isReadOnlyBlock = isReadOnly && req.method !== 'GET';

      return res.status(503).json({
        success: false,
        code: isReadOnlyBlock ? 'MAINTENANCE_READ_ONLY' : 'MAINTENANCE_MODE',
        message: isReadOnlyBlock
          ? 'The system is in read-only maintenance. Changes are temporarily disabled.'
          : state.message,
        maintenance: maintenanceService.toPublicPayload(state),
      });
    } catch (err) {
      console.error('[maintenanceMiddleware]', err);
      return next();
    }
  };
}

module.exports = { buildMaintenanceMiddleware, isBypassed };
