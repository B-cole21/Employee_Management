import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FaBell, FaCheckDouble, FaGift,
  FaCalendarCheck, FaCalendarTimes, FaMoneyCheckAlt,
  FaUserPlus, FaUserCheck, FaClipboardList, FaClipboardCheck,
  FaExclamationCircle,
} from 'react-icons/fa';
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  deleteNotification,
} from '../../api/client';
import './NotificationBell.css';

// ── Type config ───────────────────────────────────────────────────────────────

const TYPE_CONFIG = {
  LEAVE_APPROVED:       { icon: <FaCalendarCheck />,   color: '#10b981' },
  LEAVE_REJECTED:       { icon: <FaCalendarTimes />,   color: '#ef4444' },
  PAYROLL_FINALIZED:    { icon: <FaMoneyCheckAlt />,   color: '#6366f1' },
  BONUS_ADDED:          { icon: <FaGift />,             color: '#f59e0b' },
  ACCOUNT_CREATED:      { icon: <FaUserPlus />,         color: '#3b82f6' },
  PROFILE_SUBMITTED:    { icon: <FaUserCheck />,        color: '#8b5cf6' },
  LEAVE_SUBMITTED:      { icon: <FaClipboardList />,    color: '#0ea5e9' },
  ATTENDANCE_APPROVED:  { icon: <FaClipboardCheck />,  color: '#10b981' },
  PAYROLL_REJECTED:       { icon: <FaCalendarTimes />,   color: '#ef4444' },
  PAYROLL_EMPLOYEE_REJECTED: { icon: <FaCalendarTimes />, color: '#ef4444' },
  PAYSLIP_APPEAL:         { icon: <FaExclamationCircle />, color: '#e11d48' },
  PAYSLIP_APPEAL_RESOLVED: { icon: <FaCheckDouble />,       color: '#10b981' },
  PAYSLIP_CORRECTION_PENDING:  { icon: <FaClipboardList />, color: '#f59e0b' },
  PAYSLIP_CORRECTION_APPROVED: { icon: <FaCheckDouble />,   color: '#10b981' },
  PAYSLIP_CORRECTION_REJECTED: { icon: <FaCalendarTimes />, color: '#ef4444' },
  BONUS_PENDING:          { icon: <FaGift />,             color: '#f59e0b' },
  BONUS_APPROVED:         { icon: <FaGift />,             color: '#10b981' },
  BONUS_REJECTED:         { icon: <FaGift />,             color: '#ef4444' },
};

const getCfg = (type) =>
  TYPE_CONFIG[type] || { icon: <FaBell />, color: '#94a3b8' };

const relativeTime = (dateStr) => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

// ── Component ─────────────────────────────────────────────────────────────────

const NotificationBell = () => {
  const [unreadCount,   setUnreadCount]   = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [isOpen,        setIsOpen]        = useState(false);
  const [loadingPanel,  setLoadingPanel]  = useState(false);
  const wrapperRef = useRef(null);

  // ── Poll unread count every 30s ───────────────────────────────────────────
  const fetchCount = useCallback(async () => {
    try {
      const count = await getUnreadNotificationCount();
      setUnreadCount(count);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchCount();
    const id = setInterval(fetchCount, 30000);
    return () => clearInterval(id);
  }, [fetchCount]);

  // ── Close on outside click ────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  // ── Toggle panel ──────────────────────────────────────────────────────────
  const handleBellClick = async () => {
    if (isOpen) { setIsOpen(false); return; }
    setIsOpen(true);
    setLoadingPanel(true);
    try {
      const data = await getNotifications();
      setNotifications((data || []).slice(0, 20));
    } catch {
      setNotifications([]);
    } finally {
      setLoadingPanel(false);
    }
  };

  // ── Click notification → delete it (removes from list + decrements count) ─
  const handleDismiss = async (notif) => {
    // Optimistic: remove from list immediately
    setNotifications(prev => prev.filter(n => n.id !== notif.id));
    if (!notif.is_read) setUnreadCount(prev => Math.max(0, prev - 1));
    try {
      await deleteNotification(notif.id);
    } catch {
      // Revert on failure
      setNotifications(prev => [notif, ...prev]);
      if (!notif.is_read) setUnreadCount(prev => prev + 1);
    }
  };

  // ── Mark all read (keeps items in list, just marks them read) ─────────────
  const handleMarkAllRead = async () => {
    const prev = notifications;
    const prevCount = unreadCount;
    setNotifications(p => p.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsRead();
    } catch {
      setNotifications(prev);
      setUnreadCount(prevCount);
    }
  };

  const hasUnread = unreadCount > 0;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="nb-wrapper" ref={wrapperRef}>
      {/* Bell button — glows when there are unread notifications */}
      <button
        className={`nb-bell-btn${hasUnread ? ' nb-bell-btn--active' : ''}`}
        onClick={handleBellClick}
        aria-label={`Notifications${hasUnread ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <FaBell className={`nb-bell-icon${hasUnread ? ' nb-bell-icon--ring' : ''}`} aria-hidden="true" />
        {hasUnread && (
          <span className="nb-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {isOpen && (
        <div className="nb-panel" role="dialog" aria-label="Notifications">
          <div className="nb-panel-header">
            <span className="nb-panel-title">Notifications</span>
            {hasUnread && (
              <button
                className="nb-mark-all-btn"
                onClick={handleMarkAllRead}
                aria-label="Mark all as read"
              >
                <FaCheckDouble aria-hidden="true" /> Mark all read
              </button>
            )}
          </div>

          <div className="nb-panel-body">
            {loadingPanel ? (
              <div className="nb-loading">
                <div className="nb-spinner" aria-hidden="true" />
                <span>Loading…</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="nb-empty">
                <FaBell className="nb-empty-icon" aria-hidden="true" />
                <p>No notifications</p>
              </div>
            ) : (
              <ul className="nb-list" role="list">
                {notifications.map((notif) => {
                  const cfg = getCfg(notif.type);
                  return (
                    <li
                      key={notif.id}
                      className={`nb-item${notif.is_read ? '' : ' nb-item--unread'}`}
                      onClick={() => handleDismiss(notif)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && handleDismiss(notif)}
                      aria-label={`${notif.title} — click to dismiss`}
                      title="Click to dismiss"
                    >
                      <div
                        className="nb-item-icon"
                        style={{ background: `${cfg.color}18`, color: cfg.color }}
                        aria-hidden="true"
                      >
                        {cfg.icon}
                      </div>
                      <div className="nb-item-body">
                        <p className="nb-item-title">{notif.title}</p>
                        <p className="nb-item-msg">{notif.message}</p>
                        <span className="nb-item-time">{relativeTime(notif.created_at)}</span>
                      </div>
                      {!notif.is_read && <span className="nb-unread-dot" aria-hidden="true" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
