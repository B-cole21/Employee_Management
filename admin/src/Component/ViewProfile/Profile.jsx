/**
 * @deprecated Not mounted in the router. Use EmployeePortal (EMPLOYEE) or Dashboard → My Self-Service (staff).
 * /profile and /employee-profile redirect via ProfileRedirect.jsx.
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaHome, FaUser, FaCalendarAlt, FaFileAlt, FaDollarSign,
  FaKey, FaSignOutAlt, FaClock, FaBuilding, FaEnvelope,
  FaPhone, FaUserTie, FaIdCard, FaExclamationTriangle, FaCircle, FaUniversity
} from 'react-icons/fa';
import { API_BASE } from '../../api/config';
import { apiFetch } from '../../api/http';
import { getSelfTodayAttendance, clockInSelf, clockOutSelf, getSelfBonuses } from '../../api/client';
import { clearUserSession } from '../../utils/session';
import EmployeeLeaveForm from '../Dashboard/EmployeeLeaveForm';
import CredentialsUpdate from '../Dashboard/CredentialsUpdate';
import FaceClockWidget from './FaceClockWidget';
import { resolveAvatarSrcOrPlaceholder, handleAvatarImgError } from '../../utils/avatarUrl';
import {
  formatEthDate,
  formatEthDateWithWeekday,
  formatEthClockTime,
  formatClockWindowPlain,
  formatEthTimeFromDate,
} from '../../utils/dateUtils';
import './Profile.css';

const NAV_ITEMS = [
  { id: 'overview',     label: 'Overview',          icon: FaHome },
  { id: 'attendance',   label: 'Attendance',         icon: FaClock },
  { id: 'leave',        label: 'Leave Request',      icon: FaCalendarAlt },
  { id: 'bonuses',      label: 'My Bonuses',         icon: FaDollarSign },
  { id: 'credentials',  label: 'Update Credentials', icon: FaKey },
];

const Profile = () => {
  const navigate   = useNavigate();
  const [view, setView]               = useState('overview');
  const [employee, setEmployee]       = useState(null);
  const [isLoading, setIsLoading]     = useState(true);
  const [todayAtt, setTodayAtt]       = useState(null);
  const [attLoading, setAttLoading]   = useState(false);
  const [attError, setAttError]       = useState('');
  const [clockSettings, setClockSettings] = useState(null);
  const [bonuses, setBonuses]         = useState([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    fetchProfile();
    const t = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(t);
  }, [navigate]);

  const fetchProfile = async () => {
    try {
      const res = await apiFetch(`${API_BASE}/profile`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      setEmployee(data.data);
      const [att, bonus] = await Promise.allSettled([
        getSelfTodayAttendance(),
        getSelfBonuses(),
      ]);
      if (att.status === 'fulfilled') {
        setTodayAtt(att.value);
        if (att.value?.clockSettings) setClockSettings(att.value.clockSettings);
      }
      if (bonus.status === 'fulfilled') setBonuses(bonus.value || []);
    } catch {
      await clearUserSession();
      navigate('/login');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => { localStorage.clear(); navigate('/'); };

  const handleClockIn = async () => {
    try {
      setAttLoading(true);
      setAttError('');
      await clockInSelf();
      const att = await getSelfTodayAttendance();
      setTodayAtt(att);
      if (att?.clockSettings) setClockSettings(att.clockSettings);
    } catch (e) { setAttError(e.message || 'Clock-in failed'); }
    finally { setAttLoading(false); }
  };

  const handleClockOut = async () => {
    try {
      setAttLoading(true);
      setAttError('');
      await clockOutSelf();
      const att = await getSelfTodayAttendance();
      setTodayAtt(att);
      if (att?.clockSettings) setClockSettings(att.clockSettings);
    } catch (e) { setAttError(e.message || 'Clock-out failed'); }
    finally { setAttLoading(false); }
  };

  const statusColor = s => ({ active: '#10b981', inactive: '#ef4444', on_leave: '#f59e0b' }[s?.toLowerCase()] || '#6b7280');

  const tenure = hd => {
    if (!hd) return 'N/A';
    const d = Math.ceil(Math.abs(new Date() - new Date(hd)) / 86400000);
    const y = Math.floor(d / 365), m = Math.floor((d % 365) / 30);
    return y > 0 ? `${y}y ${m}m` : `${m} months`;
  };

  if (isLoading) return (
    <div className="ep-loading">
      <div className="ep-spinner" />
      <span>Loading profile...</span>
    </div>
  );

  if (!employee) return (
    <div className="ep-loading">
      <p>Profile not found.</p>
      <button onClick={() => navigate('/')} className="ep-btn-primary">Go to Login</button>
    </div>
  );

  const renderOverview = () => (
    <div className="ep-overview">
      {/* Hero card */}
      <div className="ep-hero-card">
        <div className="ep-hero-bg" />
        <div className="ep-hero-content">
          <div className="ep-avatar-wrap">
            <img
              src={resolveAvatarSrcOrPlaceholder(employee)}
              alt={employee.name}
              className="ep-avatar"
              onError={handleAvatarImgError}
            />
            <span className="ep-status-dot" style={{ background: statusColor(employee.status) }} />
          </div>
          <div className="ep-hero-info">
            <h2>{employee.name}</h2>
            {employee.position && <p className="ep-position"><FaUserTie /> {employee.position}</p>}
            <span className="ep-badge" style={{ background: statusColor(employee.status) }}>{employee.status}</span>
          </div>
        </div>
        {/* Clock bar */}
        <div className="ep-clock-bar">
          <div className="ep-clock-time">
            <FaClock />
            <span>{formatEthTimeFromDate(currentTime)} (EAT)</span>
          </div>
          <div className="ep-clock-status">
            {todayAtt?.clockIn
              ? (
                <span className="ep-clocked-in">
                  Clocked in {formatEthClockTime(todayAtt.clockIn)}
                  {todayAtt.clockOut ? ` · Out ${formatEthClockTime(todayAtt.clockOut)}` : ''}
                </span>
              )
              : <span className="ep-not-clocked">Not clocked in today</span>}
            {clockSettings && (
              <span className="ep-clock-hint">
                &nbsp;· Clock-in: {formatClockWindowPlain(clockSettings.clock_in_start, clockSettings.clock_in_end)} (EAT)
                &nbsp;|&nbsp; Clock-out: {formatClockWindowPlain(clockSettings.clock_out_start, clockSettings.clock_out_end)} (EAT)
              </span>
            )}
            {attError && <span className="ep-clock-error">&nbsp;⚠ {attError}</span>}
          </div>
          <div className="ep-clock-actions">
            <FaceClockWidget
              todayAtt={todayAtt}
              clockSettings={clockSettings}
              hasAvatar={!!(employee.hasAvatar || employee.avatarUrl || employee.avatar)}
              onAttUpdated={async () => {
                const att = await getSelfTodayAttendance();
                setTodayAtt(att);
                if (att?.clockSettings) setClockSettings(att.clockSettings);
              }}
              attLoading={attLoading}
            />
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="ep-stats-row">
        {[
          { icon: <FaIdCard />, label: 'Employee ID', value: `#${employee.id}` },
          { icon: <FaCalendarAlt />, label: 'Tenure', value: tenure(employee.hire_date) },
          { icon: <FaDollarSign />, label: 'Base Salary', value: employee.salary ? `${Number(employee.salary).toLocaleString()} ETB` : 'N/A' },
        ].map((s, i) => (
          <div className="ep-stat-card" key={i}>
            <div className="ep-stat-icon">{s.icon}</div>
            <div>
              <p className="ep-stat-label">{s.label}</p>
              <p className="ep-stat-value">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Info grid */}
      <div className="ep-info-grid">
        <div className="ep-info-card">
          <h3>Contact Information</h3>
          <div className="ep-info-list">
            <div className="ep-info-row"><FaEnvelope /><div><label>Email</label><p>{employee.email || 'N/A'}</p></div></div>
            <div className="ep-info-row"><FaPhone /><div><label>Phone</label><p>{employee.phone || 'N/A'}</p></div></div>
          </div>
        </div>
        <div className="ep-info-card">
          <h3>Employment Details</h3>
          <div className="ep-info-list">
            <div className="ep-info-row"><FaUserTie /><div><label>Position</label><p>{employee.position || 'N/A'}</p></div></div>
            <div className="ep-info-row"><FaCalendarAlt /><div><label>Hire Date</label><p>{employee.hire_date ? formatEthDate(employee.hire_date) : 'N/A'}</p></div></div>
            <div className="ep-info-row"><FaDollarSign /><div><label>Salary Policy</label><p>{employee.salary_policy || 'N/A'}</p></div></div>
          </div>
        </div>
        <div className="ep-info-card">
          <h3>My banking (payroll)</h3>
          <p className="ep-info-hint">Private to you — other employees cannot see this.</p>
          <div className="ep-info-list">
            <div className="ep-info-row"><FaUniversity /><div><label>Bank</label><p>{employee.bank_name || '—'}</p></div></div>
            <div className="ep-info-row"><FaIdCard /><div><label>Account number</label><p>{employee.account_number || '—'}</p></div></div>
            <div className="ep-info-row"><FaUserTie /><div><label>Account holder</label><p>{employee.account_holder_name || '—'}</p></div></div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderAttendance = () => (
    <div className="ep-section-card">
      <h3>Today's Attendance</h3>
      <div className="ep-att-card">
        <div className="ep-att-row">
          <span>Date</span><strong>{formatEthDateWithWeekday(new Date())}</strong>
        </div>
        <div className="ep-att-row">
          <span>Clock In</span><strong>{formatEthClockTime(todayAtt?.clockIn)}</strong>
        </div>
        <div className="ep-att-row">
          <span>Clock Out</span><strong>{formatEthClockTime(todayAtt?.clockOut)}</strong>
        </div>
        <div className="ep-att-row">
          <span>Status</span>
          <strong className={`ep-att-status ${todayAtt?.status?.toLowerCase() || 'absent'}`}>{todayAtt?.status || 'Absent'}</strong>
        </div>
      </div>
      <div className="ep-clock-btns">
        <FaceClockWidget
          todayAtt={todayAtt}
          clockSettings={clockSettings}
          hasAvatar={!!(employee.hasAvatar || employee.avatarUrl || employee.avatar)}
          onAttUpdated={async () => {
            const att = await getSelfTodayAttendance();
            setTodayAtt(att);
            if (att?.clockSettings) setClockSettings(att.clockSettings);
          }}
          attLoading={attLoading}
        />
      </div>
    </div>
  );

  const renderBonuses = () => (
    <div className="ep-section-card">
      <h3>My Bonuses</h3>
      {bonuses.length === 0 ? (
        <div className="ep-empty"><span>💰</span><p>No bonuses yet. Keep up the great work!</p></div>
      ) : (
        <>
          <div className="ep-bonus-total">
            <span>Total Bonuses</span>
            <strong>{bonuses.reduce((s, b) => s + Number(b.amount), 0).toLocaleString()} ETB</strong>
          </div>
          <div className="ep-table-wrap">
            <table className="ep-table">
              <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Description</th></tr></thead>
              <tbody>
                {bonuses.map(b => (
                  <tr key={b.id}>
                    <td>{b.bonus_date}</td>
                    <td><span className={`ep-type-badge ${b.bonus_type}`}>{b.bonus_type}</span></td>
                    <td className="ep-amount">{Number(b.amount).toLocaleString()} ETB</td>
                    <td>{b.description || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );

  const renderContent = () => {
    switch (view) {
      case 'overview':     return renderOverview();
      case 'attendance':   return renderAttendance();
      case 'leave':        return <div className="ep-section-card"><h3>Leave Request</h3><EmployeeLeaveForm /></div>;
      case 'bonuses':      return renderBonuses();
      case 'credentials':  return <div className="ep-section-card"><h3>Update Credentials</h3><CredentialsUpdate /></div>;
      default:             return renderOverview();
    }
  };

  return (
    <div className="ep-root">
      {/* Sidebar — always open, no toggle */}
      <aside className="ep-sidebar">
        <div className="ep-sidebar-header">
          <h2>EMS</h2>
          <p>Employee Portal</p>
        </div>

        <nav className="ep-nav">
          <ul className="ep-nav-menu">
            {NAV_ITEMS.map(item => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <button
                    className={`ep-nav-item ${view === item.id ? 'active' : ''}`}
                    onClick={() => setView(item.id)}
                  >
                    <Icon className="ep-nav-icon" />
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ep-sidebar-footer">
          <button className="ep-logout-btn" onClick={handleLogout}>
            <FaSignOutAlt className="ep-nav-icon" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="ep-main">
        <header className="ep-topbar">
          <div>
            <h1 className="ep-page-title">{NAV_ITEMS.find(n => n.id === view)?.label || 'Overview'}</h1>
            <p className="ep-page-sub">Welcome back, {employee.name?.split(' ')[0]}</p>
          </div>
          <div className="ep-topbar-right">
            <span className="ep-topbar-time"><FaClock /> {formatEthTimeFromDate(currentTime)} (EAT)</span>
          </div>
        </header>
        <div className="ep-content">
          {renderContent()}
        </div>
      </main>
    </div>
  );
};

export default Profile;
