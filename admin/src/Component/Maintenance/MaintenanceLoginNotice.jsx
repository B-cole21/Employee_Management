import React, { useEffect, useState } from 'react';
import { FaCheckCircle, FaEye, FaTimes } from 'react-icons/fa';
import { isReadOnlyMaintenance } from '../../api/client';
import './MaintenanceLoginNotice.css';

const STORAGE_NOTICE = 'postLoginMaintenanceNotice';
const STORAGE_INFO = 'postLoginMaintenance';
const STORAGE_SHOWN_EVENT = 'maintenanceNoticeShownEventId';

const readNotice = () => {
  try {
    const notice = sessionStorage.getItem(STORAGE_NOTICE);
    const info = sessionStorage.getItem(STORAGE_INFO);
    const eventId = sessionStorage.getItem('postLoginMaintenanceEventId');
    if (!notice) return null;
    const shown = sessionStorage.getItem(STORAGE_SHOWN_EVENT);
    if (notice === 'system_ready' && eventId && shown === eventId) return null;
    return {
      notice,
      info: info ? JSON.parse(info) : null,
      eventId: eventId || null,
    };
  } catch {
    return null;
  }
};

const MaintenanceLoginNotice = () => {
  const [active, setActive] = useState(null);

  useEffect(() => {
    setActive(readNotice());

    const onSystemReady = (e) => {
      const detail = e.detail || {};
      sessionStorage.setItem(STORAGE_NOTICE, 'system_ready');
      sessionStorage.setItem(STORAGE_INFO, JSON.stringify(detail.maintenance || { enabled: false }));
      if (detail.eventId) sessionStorage.setItem('postLoginMaintenanceEventId', String(detail.eventId));
      sessionStorage.removeItem(STORAGE_SHOWN_EVENT);
      setActive(readNotice());
    };

    window.addEventListener('maintenance:system-ready', onSystemReady);
    return () => window.removeEventListener('maintenance:system-ready', onSystemReady);
  }, []);

  if (!active?.notice) return null;

  const dismiss = () => {
    if (active.notice === 'system_ready' && active.eventId) {
      sessionStorage.setItem(STORAGE_SHOWN_EVENT, String(active.eventId));
    }
    sessionStorage.removeItem(STORAGE_NOTICE);
    setActive(null);
  };

  const readOnly = active.notice === 'read_only' || isReadOnlyMaintenance(active.info);
  const systemReady = active.notice === 'system_ready';

  return (
    <div
      className={`mln-banner ${readOnly ? 'mln-readonly' : ''} ${systemReady ? 'mln-ready' : ''}`}
      role="alert"
    >
      <div className="mln-icon" aria-hidden="true">
        {systemReady ? <FaCheckCircle /> : <FaEye />}
      </div>
      <div className="mln-body">
        {systemReady ? (
          <>
            <strong>System is ready</strong>
            <p>
              Maintenance has ended. All features are available again — you can create and update
              records as usual.
            </p>
          </>
        ) : (
          <>
            <strong>Read-only maintenance</strong>
            <p>
              {active.info?.message ||
                'The system is under maintenance. You can view information, but saving changes is temporarily disabled.'}
            </p>
          </>
        )}
      </div>
      <button type="button" className="mln-dismiss" onClick={dismiss} aria-label="Dismiss notice">
        <FaTimes />
      </button>
    </div>
  );
};

export const storePostLoginMaintenanceNotice = (data) => {
  if (!data) return;
  sessionStorage.setItem(STORAGE_INFO, JSON.stringify(data.maintenance || {}));
  if (data.maintenanceNotice) {
    sessionStorage.setItem(STORAGE_NOTICE, data.maintenanceNotice);
    if (data.maintenanceEventId != null) {
      sessionStorage.setItem('postLoginMaintenanceEventId', String(data.maintenanceEventId));
    } else {
      sessionStorage.removeItem('postLoginMaintenanceEventId');
    }
    sessionStorage.removeItem(STORAGE_SHOWN_EVENT);
  } else {
    sessionStorage.removeItem(STORAGE_NOTICE);
    sessionStorage.removeItem('postLoginMaintenanceEventId');
  }
};

export default MaintenanceLoginNotice;
