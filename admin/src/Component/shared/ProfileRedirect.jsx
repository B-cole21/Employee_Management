import { Navigate, useSearchParams } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { getStoredUser } from '../../utils/session';

const VALID_VIEWS = new Set([
  'profile',
  'overview',
  'payslips',
  'attendance',
  'leave',
  'bonuses',
  'credentials',
  'messages',
]);

/**
 * Legacy /profile and /employee-profile → role-specific self-service (no duplicate Profile page).
 */
export default function ProfileRedirect() {
  const [searchParams] = useSearchParams();
  const raw = searchParams.get('view') || 'profile';
  const view = VALID_VIEWS.has(raw) ? raw : 'profile';
  const role = String(getStoredUser()?.role || getStoredUser()?.actor || '').toUpperCase();

  if (role === 'EMPLOYEE') {
    sessionStorage.setItem('essView', view === 'overview' ? 'overview' : view);
    return <Navigate to={ROUTES.EMPLOYEE_PORTAL} replace />;
  }

  sessionStorage.setItem('dashboardView', 'my-self-service');
  sessionStorage.setItem('selfServiceView', view === 'overview' ? 'profile' : view);
  return <Navigate to={ROUTES.DASHBOARD} replace />;
}
