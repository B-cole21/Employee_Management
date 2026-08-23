'use strict';

const BankAccountChangeModel = require('./models/BankAccountChangeModel');
const BankAccountChangeService = require('./services/BankAccountChangeService');
const BankAccountChangeController = require('./controllers/BankAccountChangeController');

function buildBankAccountChangeModule(pool, notificationService = null) {
  const model = new BankAccountChangeModel(pool);
  const service = new BankAccountChangeService(model, notificationService);
  const controller = new BankAccountChangeController(service);
  return { model, service, controller };
}

module.exports = { buildBankAccountChangeModule };
