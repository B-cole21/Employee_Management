import { API_BASE, handleMaintenanceResponse } from './config.js';
import { formatMessageYearMonths } from '../utils/dateUtils.js';

const defaultFetchOptions = {
	credentials: 'include',
};

export const NETWORK_ERROR_MESSAGE =
	'Could not reach the server. Ensure the API is running (npm run dev in the server folder), then refresh the page.';

export const isTransientNetworkError = (err) => {
	const msg = String(err?.message || err || '').toLowerCase();
	return (
		err?.name === 'TypeError' ||
		msg.includes('failed to fetch') ||
		msg.includes('networkerror') ||
		msg.includes('network changed') ||
		msg.includes('econnrefused') ||
		msg.includes('econnreset') ||
		msg.includes('load failed')
	);
};

export const apiFetch = (url, options = {}) =>
	fetch(url, { ...defaultFetchOptions, ...options });

/** Retry brief network/proxy failures (common when nodemon restarts the API). */
export const apiFetchWithRetry = async (url, options = {}, retries = 2) => {
	let lastErr;
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			return await apiFetch(url, options);
		} catch (err) {
			lastErr = err;
			if (!isTransientNetworkError(err) || attempt >= retries) break;
			await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
		}
	}
	const wrapped = new Error(
		isTransientNetworkError(lastErr) ? NETWORK_ERROR_MESSAGE : lastErr?.message || 'Request failed'
	);
	wrapped.cause = lastErr;
	throw wrapped;
};

export const authHeaders = () => ({
	'Content-Type': 'application/json',
	Accept: 'application/json',
});

export const authHeadersNoJson = () => ({
	Accept: 'application/json',
});

/**
 * Parse JSON API responses with consistent maintenance, auth, and error handling.
 */
export async function parseApiResponse(res) {
	const text = await res.text();
	let data = {};
	if (text) {
		try {
			data = JSON.parse(text);
		} catch {
			const err = new Error(
				res.ok
					? 'Server returned an invalid response. Check that the API server is running (port 8000).'
					: `Request failed (${res.status}). The server did not return JSON.`
			);
			err.status = res.status;
			throw err;
		}
	} else if (res.ok) {
		const err = new Error(
			'Server returned an empty response. Start the backend (npm run dev in the server folder) and try again.'
		);
		err.status = res.status;
		throw err;
	}
	handleMaintenanceResponse(res, data);

	if (res.status === 401) {
		const err = new Error(
			formatMessageYearMonths(data.message) || 'Your session has expired. Please sign out and sign in again.'
		);
		err.status = 401;
		err.code = 'SESSION_EXPIRED';
		throw err;
	}

	if (res.status === 403) {
		const err = new Error(formatMessageYearMonths(data.message) || 'You do not have permission for this action.');
		err.status = 403;
		throw err;
	}

	if (!res.ok || data.success === false) {
		const err = new Error(formatMessageYearMonths(data.message) || `Request failed (${res.status})`);
		err.status = res.status;
		throw err;
	}

	return data;
}

export { API_BASE, defaultFetchOptions };
