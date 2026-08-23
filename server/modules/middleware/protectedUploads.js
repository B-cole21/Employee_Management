'use strict';

const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../config');
const { TOKEN_COOKIE } = require('./authCookies');

/**
 * Serve uploaded files only to authenticated users (cookie or Bearer).
 */
function createProtectedUploadsMiddleware(uploadsRoot) {
  const safeRoot = path.resolve(uploadsRoot);

  return function protectedUploads(req, res, next) {
    try {
      let token = null;
      if (req.cookies?.[TOKEN_COOKIE]) token = req.cookies[TOKEN_COOKIE];
      else {
        const header = req.headers.authorization || '';
        if (header.startsWith('Bearer ')) token = header.slice(7);
      }
      if (!token) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
      }
      jwt.verify(token, JWT_SECRET);

      const rel = req.path.replace(/^\/+/, '');
      const abs = path.resolve(safeRoot, rel);
      if (!abs.startsWith(safeRoot)) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }
      if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        return res.status(404).json({ success: false, message: 'File not found' });
      }
      return res.sendFile(abs);
    } catch {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
  };
}

module.exports = { createProtectedUploadsMiddleware };
