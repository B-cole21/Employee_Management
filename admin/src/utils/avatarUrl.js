/**
 * Resolve employee avatar for <img src> (cookie auth via same-origin /api proxy).
 */

/** Local placeholder — no external network request. */
export function avatarPlaceholderDataUrl(size = 40) {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40" role="img" aria-label="No photo">
  <rect width="40" height="40" fill="#e2e8f0"/>
  <circle cx="20" cy="14" r="7" fill="#94a3b8"/>
  <path d="M8 34c0-6.6 5.4-12 12-12s12 5.4 12 12" fill="#94a3b8"/>
</svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const DEFAULT_AVATAR_PLACEHOLDER = avatarPlaceholderDataUrl(40);

export function resolveAvatarSrc(employee) {
	if (!employee) return null;
	if (employee.avatarUrl) return employee.avatarUrl;
	if (typeof employee.avatar === 'string' && employee.avatar.startsWith('data:')) {
		return employee.avatar;
	}
	const id = employee.id ?? employee.emp_id;
	if ((employee.hasAvatar || employee.avatar) && id) {
		return `/api/employees/${id}/avatar`;
	}
	return null;
}

export function resolveAvatarSrcOrPlaceholder(employee, placeholder) {
	return resolveAvatarSrc(employee) || placeholder || DEFAULT_AVATAR_PLACEHOLDER;
}

/** Use on <img onError> when /api/employees/:id/avatar fails to load. */
export function handleAvatarImgError(e) {
	if (e?.target) {
		e.target.onerror = null;
		e.target.src = DEFAULT_AVATAR_PLACEHOLDER;
	}
}
