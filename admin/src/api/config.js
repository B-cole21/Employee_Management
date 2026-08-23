/** API base — use Vite proxy in dev (/api → backend). */
export const API_BASE = import.meta.env.VITE_API_BASE || '/api';

/** Socket.IO server — see utils/socketBase.js (dev uses page origin + Vite proxy). */
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || '';

export const UPLOADS_BASE = import.meta.env.VITE_UPLOADS_BASE || '';

/** ADMIN is treated as super-admin (this app has no separate super_admin role). */
export const getCurrentUserRole = () => {
	try {
		const u = JSON.parse(sessionStorage.getItem('userData') || '{}');
		return (u.role || u.actor || '').toUpperCase().trim();
	} catch {
		return '';
	}
};

export const isSuperAdminRole = (role) => {
	const r = String(role ?? getCurrentUserRole()).toUpperCase().trim();
	return r === 'ADMIN' || r === 'SUPER_ADMIN';
};

export const normalizeMaintenanceInfo = (payload) => payload?.maintenance || payload || {};

export const normalizeMaintenanceMode = (raw) => {
	const m = String(raw || 'off').toLowerCase().trim().replace(/-/g, '_');
	if (m === 'readonly') return 'read_only';
	if (m === 'full_shutdown' || m === 'read_only' || m === 'off') return m;
	return 'off';
};

/** True when users must not use the app at all (login blocked). */
export const isFullShutdown = (info) => {
	const m = normalizeMaintenanceInfo(info);
	if (!m.enabled) return false;
	return normalizeMaintenanceMode(m.mode) === 'full_shutdown';
};

/** True when users may sign in and view data (writes blocked). */
export const isReadOnlyMaintenance = (info) => {
	const m = normalizeMaintenanceInfo(info);
	if (!m.enabled) return false;
	const mode = normalizeMaintenanceMode(m.mode);
	return mode === 'read_only' || (mode !== 'full_shutdown' && mode !== 'off');
};

export const redirectToMaintenance = (payload) => {
	const info = normalizeMaintenanceInfo(payload);
	if (info) sessionStorage.setItem('maintenanceInfo', JSON.stringify(info));
	if (!window.location.pathname.startsWith('/maintenance')) {
		window.location.assign('/maintenance');
	}
};

export const handleMaintenanceResponse = (res, data) => {
	if (res.status !== 503) return;
	if (data?.code !== 'MAINTENANCE_MODE' && data?.code !== 'MAINTENANCE_READ_ONLY') return;
	if (isSuperAdminRole(getCurrentUserRole())) return;

	const info = normalizeMaintenanceInfo(data);
	if (isReadOnlyMaintenance(info) || data?.code === 'MAINTENANCE_READ_ONLY') {
		const err = new Error(
			data.message || 'The system is in read-only maintenance. Changes are temporarily disabled.'
		);
		err.code = 'MAINTENANCE_READ_ONLY';
		throw err;
	}

	if (isFullShutdown(info)) {
		redirectToMaintenance(data);
		const err = new Error(data.message || 'System is under maintenance');
		err.code = 'MAINTENANCE_MODE';
		throw err;
	}
};
