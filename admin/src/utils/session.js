import { API_BASE } from '../api/config';
import { parseApiResponse } from '../api/http.js';
import { disconnectChatSocket } from './chatSocket';

/** Store user profile in sessionStorage (JWT is httpOnly cookie only). */
export function persistUserSession(user, extra = {}) {
	if (user) {
		sessionStorage.setItem('userData', JSON.stringify(user));
		sessionStorage.setItem('userRole', user.role || '');
		if (user.actor) sessionStorage.setItem('userActor', user.actor);
		if (user.id != null) sessionStorage.setItem('userId', String(user.id));
		localStorage.setItem('isLoggedIn', 'true');
		localStorage.setItem('userData', JSON.stringify(user));
	}
	if (extra.maintenance) {
		sessionStorage.setItem('maintenanceInfo', JSON.stringify(extra.maintenance));
	}
}

/** Clear session: logout API + local state + disconnect chat. */
export async function clearUserSession() {
	disconnectChatSocket();
	try {
		await fetch(`${API_BASE}/logout`, { method: 'POST', credentials: 'include' });
	} catch {
		/* ignore network errors on logout */
	}
	sessionStorage.clear();
	localStorage.removeItem('userToken');
	localStorage.removeItem('isLoggedIn');
	localStorage.removeItem('userData');
	localStorage.removeItem('userRole');
	localStorage.removeItem('userActor');
	localStorage.removeItem('userId');
}

export function getStoredUser() {
  try {
    return JSON.parse(sessionStorage.getItem('userData') || '{}');
  } catch {
    return {};
  }
}

export function getStoredUserId() {
  const n = Number(sessionStorage.getItem('userId'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Verify httpOnly session with backend. */
export async function fetchCurrentSession() {
	const res = await fetch(`${API_BASE}/auth/me`, {
		credentials: 'include',
		headers: { Accept: 'application/json' },
	});
	try {
		const data = await parseApiResponse(res);
		persistUserSession(data.data?.user);
		return data.data;
	} catch {
		return null;
	}
}
