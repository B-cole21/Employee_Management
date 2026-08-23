'use strict';

const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const { corsOrigins, isProduction } = require('../../config');

/**
 * Custom middleware that only counts FAILED login attempts (HTTP 401).
 * Successful logins (200) reset the counter for that IP.
 */
function failedLoginLimiter(windowMs, max) {
  const store = new Map();

  function prune() {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now - entry.start > windowMs) store.delete(key);
    }
  }

  return (req, res, next) => {
    prune();
    const key = req.ip;
    const now = Date.now();
    let entry = store.get(key);

    if (!entry || now - entry.start > windowMs) {
      entry = { start: now, count: 0 };
      store.set(key, entry);
    }

    if (entry.count >= max) {
      const retryAfter = Math.ceil((entry.start + windowMs - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        message: 'Too many login attempts. Try again in 15 minutes.',
      });
    }

    // Wrap res.json to intercept the response
    const originalJson = res.json.bind(res);
    res.json = function (body) {
      if (res.statusCode === 401) {
        entry.count++;
      } else if (res.statusCode === 200 && body?.success === true) {
        // Successful login resets the counter
        store.delete(key);
      }
      return originalJson(body);
    };

    next();
  };
}

function applySecurityMiddleware(app) {
  app.use(
    helmet({
      contentSecurityPolicy: isProduction,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    })
  );

  const loginLimiter = failedLoginLimiter(15 * 60 * 1000, 5);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Try again later.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Slow down.' },
  });

  app.use('/api/login', loginLimiter);
  app.use('/api/login/face', loginLimiter);
  app.use('/api/forgot-password', authLimiter);
  app.use('/api/reset-password', authLimiter);
  app.use('/api', apiLimiter);

  return { loginLimiter, authLimiter, apiLimiter };
}

module.exports = { applySecurityMiddleware };
