'use strict';

const { NODE_ENV } = require('../../config');

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const minLevel = NODE_ENV === 'production' ? LEVELS.info : LEVELS.debug;

function log(level, tag, message, meta) {
  if (LEVELS[level] > minLevel) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    tag,
    message,
    ...(meta && Object.keys(meta).length ? { meta } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

module.exports = {
  error: (tag, message, meta) => log('error', tag, message, meta),
  warn: (tag, message, meta) => log('warn', tag, message, meta),
  info: (tag, message, meta) => log('info', tag, message, meta),
  debug: (tag, message, meta) => log('debug', tag, message, meta),
};
