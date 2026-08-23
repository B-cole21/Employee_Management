import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { fetchCurrentSession } from '../../utils/session';

/**
 * Requires valid server session (httpOnly cookie).
 * @param {object} props
 * @param {React.ReactNode} props.children
 * @param {string[]} [props.roles] - allowed roles; omit to allow any authenticated user
 * @param {string} [props.redirectTo] - where to send employees vs staff (optional override)
 */
const ProtectedRoute = ({ children, roles, redirectTo }) => {
  const location = useLocation();
  const [state, setState] = useState({ loading: true, ok: false, role: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await fetchCurrentSession();
      if (cancelled) return;
      if (!session?.user) {
        setState({ loading: false, ok: false, role: null });
        return;
      }
      const role = session.user.role || session.user.actor || '';
      if (roles?.length && !roles.includes(role)) {
        setState({ loading: false, ok: false, role, forbidden: true });
        return;
      }
      setState({ loading: false, ok: true, role });
    })();
    return () => { cancelled = true; };
  }, [location.pathname, roles?.join(',')]);

  if (state.loading) {
    return (
      <div className="protected-route-loading" role="status" aria-live="polite">
        Loading…
      </div>
    );
  }

  if (!state.ok) {
    if (state.forbidden) {
      const fallback =
        state.role === 'EMPLOYEE' ? ROUTES.EMPLOYEE_PORTAL : ROUTES.DASHBOARD;
      return <Navigate to={redirectTo || fallback} replace />;
    }
    return <Navigate to={ROUTES.LOGIN} replace state={{ from: location }} />;
  }

  return children;
};

export default ProtectedRoute;
