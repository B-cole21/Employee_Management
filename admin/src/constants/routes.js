/** Application route paths (single source of truth). */

export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  MAINTENANCE: '/maintenance',
  DASHBOARD: '/dashboard',
  /** @deprecated Use DASHBOARD — kept for bookmarks */
  DASHBOARD_LEGACY: '/dashbord',
  /** Redirects to employee-portal or dashboard self-service (see ProfileRedirect). */
  PROFILE: '/profile',
  /** @deprecated Alias of PROFILE — redirects the same way */
  EMPLOYEE_PROFILE: '/employee-profile',
  EMPLOYEE_PORTAL: '/employee-portal',
};

export const STAFF_ROLES = ['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER'];
export const ALL_ROLES = [...STAFF_ROLES, 'EMPLOYEE'];

export function homeForRole(role) {
  const r = String(role || '').toUpperCase();
  return r === 'EMPLOYEE' ? ROUTES.EMPLOYEE_PORTAL : ROUTES.DASHBOARD;
}
