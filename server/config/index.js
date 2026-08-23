'use strict';

const dotenv = require('dotenv');

dotenv.config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
const WEAK_SECRETS = new Set(['dev_secret_change_me', 'change_this_in_production', 'your-secret-key']);

if (isProduction && (!JWT_SECRET || WEAK_SECRETS.has(JWT_SECRET) || JWT_SECRET.length < 32)) {
  throw new Error(
    'JWT_SECRET must be set to a strong random value (32+ chars) in production. Update server/.env'
  );
}

if (!isProduction && WEAK_SECRETS.has(JWT_SECRET)) {
  console.warn('[security] Using default JWT_SECRET — set JWT_SECRET in server/.env before deploying.');
}

const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const serverFaceVerify = process.env.SERVER_FACE_VERIFY !== 'false';

module.exports = {
  NODE_ENV,
  isProduction,
  JWT_SECRET,
  PORT: Number(process.env.PORT) || 8000,
  corsOrigins,
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
  serverFaceVerify,
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: process.env.SMTP_PORT || '587',
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || '',
  db: {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'employee_management',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  },
};
