import { useEffect, useState } from 'react';
import { fetchCurrentSession, getStoredUser } from '../utils/session';

/**
 * Load authenticated user from sessionStorage, optionally refresh from API.
 * @param {{ refresh?: boolean }} [options]
 */
export function useSession({ refresh = false } = {}) {
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(refresh);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!refresh) return;
    let cancelled = false;
    setLoading(true);
    fetchCurrentSession()
      .then((data) => {
        if (cancelled) return;
        setUser(data?.user || null);
        setError(data ? null : new Error('Not authenticated'));
      })
      .catch((err) => {
        if (!cancelled) {
          setUser(null);
          setError(err);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [refresh]);

  const role = String(user?.role || user?.actor || '').toUpperCase();

  return { user, role, loading, error, setUser };
}
