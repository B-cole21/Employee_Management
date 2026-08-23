'use strict';

require('dotenv').config();
const http = require('http');

const PORT = process.env.PORT || 8000;
const USER = process.argv[2] || 'employee';
const PASS = process.argv[3] || 'password';

function request(method, path, body, cookie) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(cookie ? { Cookie: cookie } : {}),
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => { raw += c; });
        res.on('end', () => {
          const setCookie = res.headers['set-cookie'];
          resolve({ status: res.statusCode, setCookie, body: raw ? JSON.parse(raw) : {} });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function cookieFromSet(setCookie) {
  if (!setCookie) return '';
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie];
  return arr.map((c) => c.split(';')[0]).join('; ');
}

(async () => {
  const login = await request('POST', '/api/login', { username: USER, password: PASS });
  console.log('login', login.status, login.body?.success, login.body?.message);
  const cookie = cookieFromSet(login.setCookie);
  if (!cookie) {
    console.error('No auth cookie — use valid employee username/password');
    process.exit(1);
  }

  const settings = await request('GET', '/api/attendance/settings', null, cookie);
  console.log('settings', settings.status, settings.body?.data);

  const today = await request('GET', '/api/attendance/self/today', null, cookie);
  console.log('today clockSettings', today.body?.data?.clockSettings);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
