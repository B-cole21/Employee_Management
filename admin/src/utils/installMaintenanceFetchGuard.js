import {
  getCurrentUserRole,
  isFullShutdown,
  isReadOnlyMaintenance,
  isSuperAdminRole,
  normalizeMaintenanceInfo,
  redirectToMaintenance,
} from '../api/client';

let installed = false;

/**
 * Intercepts all fetch calls to API — redirects non–super-admins on HTTP 503 maintenance.
 */
export function installMaintenanceFetchGuard() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    const url = typeof input === 'string' ? input : input?.url || '';

    if (response.status === 503 && url.includes('/api/')) {
      if (
        window.location.pathname === '/login'
        || window.location.pathname.startsWith('/login')
      ) {
        return response;
      }
      try {
        const clone = response.clone();
        const data = await clone.json();
        const code = data?.code;
        if (code === 'MAINTENANCE_MODE' || code === 'MAINTENANCE_READ_ONLY') {
          if (isSuperAdminRole(getCurrentUserRole())) return response;
          const info = normalizeMaintenanceInfo(data);
          if (isReadOnlyMaintenance(info)) return response;
          if (isFullShutdown(info)) {
            redirectToMaintenance(data);
          }
        }
      } catch { /* ignore parse errors */ }
    }

    return response;
  };
}
