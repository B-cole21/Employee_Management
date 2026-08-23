'use strict';

/**
 * Verifies direct messages are visible only to the two participants.
 * Run: node scripts/test-chat-privacy.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mysql = require('mysql2/promise');
const ChatService = require('../modules/services/ChatService');

const USERS = {
  admin: 1,
  hr: 2,
  payroll: 3,
  employee: 4,
};

async function canAccess(service, convId, userId) {
  try {
    await service.getMessages(convId, userId, { limit: 1 });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'employee_management',
  });
  const service = new ChatService(pool);

  const pairs = [
    ['admin', 'employee'],
    ['employee', 'payroll'],
    ['hr', 'payroll'],
    ['admin', 'hr'],
  ];

  let failed = 0;

  for (const [aKey, bKey] of pairs) {
    const a = USERS[aKey];
    const b = USERS[bKey];
    const conv = await service.createDirectConversation(a, b);
    await service.sendMessage(conv.id, a, { body: `private ${aKey} to ${bKey} ${Date.now()}` });

    const members = await service.getDirectMemberIds(conv.id);
    const others = Object.entries(USERS).filter(([, id]) => id !== a && id !== b);

    console.log(`\n${aKey} ↔ ${bKey} (conv ${conv.id}) members: [${members.join(', ')}]`);

    for (const [key, id] of others) {
      const ok = await canAccess(service, conv.id, id);
      const list = await service.listConversations(id, '');
      const listed = list.some((c) => Number(c.id) === Number(conv.id));
      if (ok || listed) {
        console.log(`  FAIL: ${key} can ${ok ? 'read' : ''} ${listed ? 'see in inbox' : ''}`);
        failed += 1;
      } else {
        console.log(`  OK: ${key} blocked`);
      }
    }

    const aOk = await canAccess(service, conv.id, a);
    const bOk = await canAccess(service, conv.id, b);
    if (!aOk || !bOk) {
      console.log(`  FAIL: participants cannot read (a=${aOk}, b=${bOk})`);
      failed += 1;
    }
  }

  await pool.end();
  if (failed) {
    console.error(`\n${failed} privacy check(s) failed`);
    process.exit(1);
  }
  console.log('\nAll direct-message privacy checks passed.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
