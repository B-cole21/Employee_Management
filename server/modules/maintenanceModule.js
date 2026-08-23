'use strict';

const MaintenanceService = require('./services/MaintenanceService');
const MaintenanceController = require('./controllers/MaintenanceController');
const { buildMaintenanceMiddleware } = require('./middleware/maintenanceMiddleware');

function buildMaintenanceModule(pool) {
  const maintenanceService = new MaintenanceService(pool);
  const maintenanceController = new MaintenanceController(maintenanceService);
  const maintenanceMiddleware = buildMaintenanceMiddleware(maintenanceService);

  return {
    maintenanceService,
    maintenanceController,
    maintenanceMiddleware,
  };
}

module.exports = { buildMaintenanceModule };
