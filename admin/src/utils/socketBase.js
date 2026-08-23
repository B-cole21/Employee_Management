/**

 * Socket.IO server URL and safe teardown (avoids Strict Mode disconnect warnings in dev).

 */



/**

 * Socket.IO base URL. Use the page origin in dev so cookies set on :5173

 * are sent through Vite's /socket.io proxy (direct :8000 breaks httpOnly auth).

 */

export function getSocketServerUrl() {

  if (import.meta.env.VITE_SOCKET_URL) {

    return String(import.meta.env.VITE_SOCKET_URL).replace(/\/$/, '');

  }

  if (typeof window !== 'undefined') {

    return window.location.origin;

  }

  return '';

}



const TEARDOWN_MS = 200;

const HEALTH_TIMEOUT_MS = 2500;



/**

 * Quick probe — avoids Socket.IO retry spam when the API server is not running.

 */

export async function isBackendReachable() {

  if (typeof window === 'undefined') return false;

  try {

    const controller = new AbortController();

    const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);

    const res = await fetch(`${window.location.origin}/api/health`, {

      credentials: 'include',

      signal: controller.signal,

    });

    clearTimeout(timer);

    return res.ok;

  } catch {

    return false;

  }

}



/**

 * Schedule socket disconnect; cancelled if connect runs again (React Strict Mode).

 */

export function scheduleSocketDisconnect(getSocket, setSocket, timerRef) {

  if (timerRef.current) clearTimeout(timerRef.current);

  timerRef.current = setTimeout(() => {

    timerRef.current = null;

    const s = getSocket();

    if (!s) return;

    setSocket(null);

    try {

      s.removeAllListeners();

      if (s.connected) s.disconnect();

      else s.close();

    } catch {

      /* ignore */

    }

  }, TEARDOWN_MS);

}



export function cancelScheduledSocketDisconnect(timerRef) {

  if (timerRef.current) {

    clearTimeout(timerRef.current);

    timerRef.current = null;

  }

}


