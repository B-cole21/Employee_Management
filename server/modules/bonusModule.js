'use strict';

const BonusModel = require('./models/BonusModel');
const BonusService = require('./services/BonusService');
const BonusController = require('./controllers/BonusController');
const { getSettings } = require('./services/attendanceHelpers');

function buildBonusModule(db, notificationService = null) {
  const bonusModel = new BonusModel(db);
  const bonusService = new BonusService(bonusModel, notificationService, () => getSettings(db));
  const bonusController = new BonusController(bonusService);
  return { bonusModel, bonusService, bonusController };
}

module.exports = { buildBonusModule };
