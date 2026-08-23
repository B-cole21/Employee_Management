import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  getCurrentUserRole,
  getMaintenanceStatus,
  isFullShutdown,
  isSuperAdminRole,
} from '../../api/client';
import { installMaintenanceFetchGuard } from '../../utils/installMaintenanceFetchGuard';
import { connectMaintenanceSocket, disconnectMaintenanceSocket } from '../../utils/maintenanceSocket';
import ChatGlobalNotifier from '../Chat/ChatGlobalNotifier';

/**
 * Global guards: fetch interceptor, Socket.IO alerts, initial status check.
 */
const AppMaintenanceBootstrap = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    installMaintenanceFetchGuard();
    let cancelled = false;
    const run = async () => {
      if (!cancelled) await connectMaintenanceSocket();
    };
    run();
    return () => {
      cancelled = true;
      disconnectMaintenanceSocket();
    };
  }, []);

  useEffect(() => {
    if (location.pathname === '/maintenance' || location.pathname === '/login') return;

    if (!sessionStorage.getItem('userData')) return;

    if (isSuperAdminRole(getCurrentUserRole())) return;

    getMaintenanceStatus()
      .then((status) => {
        if (isFullShutdown(status)) {
          sessionStorage.setItem('maintenanceInfo', JSON.stringify(status));
          navigate('/maintenance', { replace: true });
          return;
        }
        sessionStorage.removeItem('maintenanceInfo');
      })
      .catch(() => {});
  }, [location.pathname, navigate]);

  return (
    <>
      {children}
      <ChatGlobalNotifier />
    </>
  );
};

export default AppMaintenanceBootstrap;
