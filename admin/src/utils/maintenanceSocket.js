import { io } from 'socket.io-client';
import {
  getCurrentUserRole,
  isFullShutdown,
  isSuperAdminRole,
  redirectToMaintenance,
} from '../api/client';
import {
  cancelScheduledSocketDisconnect,
  getSocketServerUrl,
  isBackendReachable,
  scheduleSocketDisconnect,
} from './socketBase';

let socket = null;
const teardownTimer = { current: null };
const retryTimer = { current: null };
let listenersAttached = false;

const RETRY_WHEN_DOWN_MS = 8000;

function clearRetryTimer() {
  if (retryTimer.current) {
    clearTimeout(retryTimer.current);
    retryTimer.current = null;
  }
}

function scheduleRetryWhenDown() {
  if (retryTimer.current) return;
  retryTimer.current = setTimeout(() => {
    retryTimer.current = null;
    void connectMaintenanceSocket();
  }, RETRY_WHEN_DOWN_MS);
}

function attachMaintenanceListeners() {
  if (!socket || listenersAttached) return;
  listenersAttached = true;

  socket.on('maintenance:update', (payload) => {
    if (!payload?.enabled) {
      sessionStorage.removeItem('maintenanceInfo');
      if (!isSuperAdminRole(getCurrentUserRole())) {
        window.dispatchEvent(new CustomEvent('maintenance:system-ready', {
          detail: { maintenance: payload, eventId: Date.now() },
        }));
      }
      return;
    }

    sessionStorage.setItem('maintenanceInfo', JSON.stringify(payload));

    if (
      isFullShutdown(payload)
      && !isSuperAdminRole(getCurrentUserRole())
      && !window.location.pathname.startsWith('/maintenance')
      && !window.location.pathname.startsWith('/login')
    ) {
      redirectToMaintenance({ maintenance: payload });
    }
  });
}

function createSocket() {
  const origin = getSocketServerUrl();
  const instance = io(origin, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    withCredentials: true,
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
  });

  instance.on('connect_error', () => {
    /* silent — server may be starting; health probe limits noise before connect */
  });

  return instance;
}

export async function connectMaintenanceSocket() {
  cancelScheduledSocketDisconnect(teardownTimer);
  clearRetryTimer();

  if (socket?.connected) return socket;

  const reachable = await isBackendReachable();
  if (!reachable) {
    scheduleRetryWhenDown();
    return null;
  }

  if (!socket) {
    socket = createSocket();
    attachMaintenanceListeners();
  }

  if (!socket.connected) {
    socket.connect();
  }

  return socket;
}

export function disconnectMaintenanceSocket() {
  clearRetryTimer();
  listenersAttached = false;
  scheduleSocketDisconnect(
    () => socket,
    (v) => { socket = v; },
    teardownTimer
  );
}
