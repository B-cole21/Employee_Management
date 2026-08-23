'use strict';

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../config');
const { getTokenFromRequest } = require('./authCookies');

const ALL_STAFF = ['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER', 'EMPLOYEE'];
const MGMT = ['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER'];
const ADMIN_HR = ['ADMIN', 'HR_MANAGER'];
const HR_ONLY = ['HR_MANAGER'];
const PAYROLL_ONLY = ['PAYROLL_OFFICER'];

const ROLE_ALIASES = {
  PAYROLL: 'PAYROLL_OFFICER',
  HR: 'HR_MANAGER',
};

let authPool = null;

function configureAuth({ pool } = {}) {
  authPool = pool || null;
}

/** Map DB/JWT role strings to canonical ENUM values. */
function normalizeStaffRole(role) {
  const raw = String(role || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (!raw) return '';
  if (ALL_STAFF.includes(raw)) return raw;
  if (ROLE_ALIASES[raw]) return ROLE_ALIASES[raw];
  return raw;
}

const generateToken = (payload) => {
  const role = normalizeStaffRole(payload?.role || payload?.actor);
  return jwt.sign(
    { ...payload, id: Number(payload.id), role },
    JWT_SECRET,
    { expiresIn: '1d' }
  );
};

async function resolveUserRole(userId, tokenRole) {
  const fallback = normalizeStaffRole(tokenRole);
  if (!authPool || !userId) return fallback;
  try {
    const [rows] = await authPool.execute(
      'SELECT role FROM employees WHERE emp_id = ? AND is_active = 1 LIMIT 1',
      [userId]
    );
    if (rows[0]?.role) return normalizeStaffRole(rows[0].role);
  } catch (err) {
    console.error('[auth] role lookup:', err.message);
  }
  return fallback;
}

async function attachUserFromToken(req, res, next, required) {
  try {
    const token = getTokenFromRequest(req);
    if (!token) {
      if (required) return res.status(401).json({ success: false, message: 'Unauthorized' });
      return next();
    }
    const payload = jwt.verify(token, JWT_SECRET);
    const id = Number(payload.id);
    const role = await resolveUserRole(id, payload.role || payload.actor);
    req.user = {
      ...payload,
      id,
      role,
    };
    return next();
  } catch {
    if (required) return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    return next();
  }
}

const authMiddleware = (req, res, next) => attachUserFromToken(req, res, next, true);

const optionalAuthMiddleware = (req, res, next) => attachUserFromToken(req, res, next, false);

/** @deprecated Use authMiddleware (role is synced when JWT role is missing/invalid). */
function createSyncUserRoleMiddleware() {
  return (req, _res, next) => next();
}

const roleGuard = (...roles) => (req, res, next) => {
  const allowed = roles.map(normalizeStaffRole);
  const userRole = normalizeStaffRole(req.user?.role);
  if (!req.user || !allowed.includes(userRole)) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  next();
};

module.exports = {
  ALL_STAFF,
  MGMT,
  ADMIN_HR,
  HR_ONLY,
  PAYROLL_ONLY,
  normalizeStaffRole,
  configureAuth,
  createSyncUserRoleMiddleware,
  generateToken,
  authMiddleware,
  optionalAuthMiddleware,
  roleGuard,
};
