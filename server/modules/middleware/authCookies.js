'use strict';

const { cookieSecure, isProduction } = require('../../config');

const TOKEN_COOKIE = 'ems_token';

const cookieOptions = {
  httpOnly: true,
  secure: cookieSecure,
  sameSite: isProduction ? 'strict' : 'lax',
  maxAge: 24 * 60 * 60 * 1000,
  path: '/',
};

function setAuthCookie(res, token) {
  res.cookie(TOKEN_COOKIE, token, cookieOptions);
}

function clearAuthCookie(res) {
  res.clearCookie(TOKEN_COOKIE, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: cookieOptions.sameSite,
    path: '/',
  });
}

function getTokenFromRequest(req) {
  if (req.cookies?.[TOKEN_COOKIE]) return req.cookies[TOKEN_COOKIE];
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  return null;
}

module.exports = {
  TOKEN_COOKIE,
  setAuthCookie,
  clearAuthCookie,
  getTokenFromRequest,
};
