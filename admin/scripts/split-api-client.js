'use strict';

const fs = require('fs');
const path = require('path');

const srcPath = path.join(__dirname, '../src/api/client.js');
const apiDir = path.join(__dirname, '../src/api');
const lines = fs.readFileSync(srcPath, 'utf8').split(/\r?\n/);

function slice(start, end) {
  return lines.slice(start - 1, end).join('\n');
}

const configBlock = slice(1, 72);
const employeesBlock = slice(91, 162);
const attendanceBlock = slice(164, 308);
const adminBlock = slice(310, 359);
const payrollBlock = slice(362, 678);
const workflowBlock = slice(680, 760);
const essBlock = slice(762, 818);
const notificationsBlock = slice(820, 855);
const chatBlock = slice(857, 991);

fs.writeFileSync(
  path.join(apiDir, 'config.js'),
  `${configBlock.replace(/^const API_BASE/, 'export const API_BASE').replace(/^const SOCKET_URL/, 'export const SOCKET_URL')}\n`
);

const httpContent = `import { API_BASE } from './config.js';

export const authHeaders = () => {
\tconst token = localStorage.getItem('userToken');
\treturn {
\t\t'Content-Type': 'application/json',
\t\tAccept: 'application/json',
\t\t...(token ? { Authorization: \`Bearer \${token}\` } : {}),
\t};
};

export const authHeadersNoJson = () => {
\tconst token = localStorage.getItem('userToken');
\treturn {
\t\tAccept: 'application/json',
\t\t...(token ? { Authorization: \`Bearer \${token}\` } : {}),
\t};
};

export { API_BASE };
`;

fs.writeFileSync(path.join(apiDir, 'http.js'), httpContent);

function wrapModule(name, body, extraImports = '') {
  return `import { API_BASE, authHeaders, authHeadersNoJson } from './http.js';
import { handleMaintenanceResponse } from './config.js';
${extraImports}
${body.replace(/^const /gm, '').replace(/\nconst authHeaders[\s\S]*?};\n\nconst authHeadersNoJson[\s\S]*?};\n\n/, '')}
`;
}

// Simpler: each file gets standard imports and the sliced exports
function writeApiModule(filename, lineStart, lineEnd, extraImports = '') {
  let body = slice(lineStart, lineEnd);
  body = body.replace(/^const authHeaders[\s\S]*?};\n\n/, '');
  body = body.replace(/^const authHeadersNoJson[\s\S]*?};\n\n/, '');
  const content = `${extraImports}import { API_BASE, authHeaders, authHeadersNoJson } from './http.js';
import { handleMaintenanceResponse } from './config.js';

${body}
`;
  fs.writeFileSync(path.join(apiDir, filename), content);
}

writeApiModule('employees.js', 91, 162);
writeApiModule('attendance.js', 164, 308);
writeApiModule('admin.js', 310, 359);
writeApiModule('payroll.js', 362, 678);
writeApiModule('workflow.js', 680, 760);
writeApiModule('ess.js', 762, 818);
writeApiModule('notifications.js', 820, 855);

const chatExtra = `import { SOCKET_URL } from './config.js';\nconst UPLOADS_BASE = SOCKET_URL;\n`;
let chatBody = slice(857, 991);
chatBody = chatBody.replace(/^const UPLOADS_BASE = SOCKET_URL;\n/, '');
fs.writeFileSync(
  path.join(apiDir, 'chat.js'),
  `${chatExtra}import { API_BASE, authHeaders, authHeadersNoJson } from './http.js';

${chatBody}
`
);

// config - fix exports
let cfg = slice(1, 72);
cfg = cfg.replace(/^const API_BASE/, 'export const API_BASE');
cfg = cfg.replace(/^const SOCKET_URL/, 'export const SOCKET_URL');
fs.writeFileSync(path.join(apiDir, 'config.js'), cfg + '\n');

const indexContent = `export * from './config.js';
export * from './http.js';
export * from './employees.js';
export * from './attendance.js';
export * from './admin.js';
export * from './payroll.js';
export * from './workflow.js';
export * from './ess.js';
export * from './notifications.js';
export * from './chat.js';
`;
fs.writeFileSync(path.join(apiDir, 'index.js'), indexContent);

const clientBarrel = `/** @deprecated Import from \`./api/index.js\` or domain modules; this file re-exports for compatibility. */
export * from './index.js';
`;
fs.writeFileSync(srcPath, clientBarrel);

console.log('Split api client into modules');
