'use strict';

const logger = require('../core/logger');

/** Polling endpoints — never log even when HTTP_LOG=true. */
const SILENT_PATHS = [
  '/api/maintenance/status',
  '/api/chat/conversations',
  '/api/notifications/unread-count',
];

function shouldSkipLog(path) {
  return SILENT_PATHS.some((p) => path === p || path.startsWith(`${p}?`));
}

/** Log API requests only when HTTP_LOG=true in server/.env. */
function requestLogger(req, res, next) {
  if (process.env.HTTP_LOG !== 'true') return next();

  const start = Date.now();
  const path = req.originalUrl || req.url;

  res.on('finish', () => {
    if (!path.startsWith('/api')) return;
    if (shouldSkipLog(path.split('?')[0])) return;
    const ms = Date.now() - start;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('http', `${req.method} ${path} ${res.statusCode} ${ms}ms`, {
      userId: req.user?.id,
      role: req.user?.role,
    });
  });

  next();
}

module.exports = { requestLogger };
