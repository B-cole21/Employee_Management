'use strict';
// restart-trigger: employee active search fix

const http = require('http');
const { Server: SocketServer } = require('socket.io');
const { corsOrigins } = require('./config');
const { createApp } = require('./app/createApp');
const { attachChatSocket } = require('./modules/chatSocket');
const { runMigrations } = require('./database/migrate');
const AutoAbsentService = require('./modules/services/AutoAbsentService');

const {
  app,
  pool,
  port: PORT,
  jwtSecret: JWT_SECRET,
  maintenanceService,
  chatService,
  dbErrorMessage,
} = createApp();

const httpServer = http.createServer(app);
const io = new SocketServer(httpServer, {
  cors: {
    origin: corsOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.locals.emitMaintenanceUpdate = (payload) => {
  io.emit('maintenance:update', payload);
};

const { broadcastNewChatMessage, broadcastConversationPurged } = attachChatSocket(io, {
  chatService,
  jwtSecret: JWT_SECRET,
});
app.locals.broadcastChatMessage = broadcastNewChatMessage;
chatService.setConversationPurgedBroadcaster(broadcastConversationPurged);

io.on('connection', (socket) => {
  maintenanceService
    .getState()
    .then((state) => {
      socket.emit('maintenance:update', maintenanceService.toPublicPayload(state));
    })
    .catch(() => {});
});

httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the other server first:`);
    console.error(`  netstat -ano | findstr :${PORT}`);
    console.error('  taskkill /PID <pid> /F');
    process.exit(1);
  }
  throw err;
});

const autoAbsentService = new AutoAbsentService(pool);

function shutdown() {
  autoAbsentService.stop();
  io.close(() => {
    httpServer.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  });
  setTimeout(() => process.exit(1), 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

httpServer.listen(PORT, async () => {
  console.log(`Server running on port ${PORT} (HTTP + Socket.IO)`);
  try {
    await pool.execute('SELECT 1');
    console.log('Database connected:', process.env.DB_NAME || 'employee_management');
    await runMigrations(pool);
    await maintenanceService.getState(true);
    autoAbsentService.start();
    console.log(' ready');
  } catch (err) {
    const msg = dbErrorMessage(err);
    if (/ER_|SQL|syntax|migration/i.test(String(err.message || msg))) {
      console.error('⚠ Database migration failed:', msg);
      console.error('  → Fix the migration error above, then restart the server.');
    } else {
      console.error('⚠ Database NOT connected:', msg);
     
    }
  }
});
