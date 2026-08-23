import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaSignOutAlt } from 'react-icons/fa';
import ESSSidebar from './ESSSidebar';
import ESSProfile from './ESSProfile';
import ESSBankAccount from './ESSBankAccount';
import ESSAttendance from './ESSAttendance';
import ESSLeave from './ESSLeave';
import ESSPayslips from './ESSPayslips';
import ESSBonuses from './ESSBonuses';
import CredentialsUpdate from '../Dashboard/CredentialsUpdate';
import ChatPage from '../Chat/ChatPage';
import NotificationBell from './NotificationBell';
import { clearUserSession } from '../../utils/session';
import './EmployeePortal.css';

const getDisplayName = () => {
  try {
    const u = JSON.parse(sessionStorage.getItem('userData') || '{}');
    const first = u.firstName || u.first_name || '';
    const grandfather = u.grandfatherName || u.grandfather_name || '';
    const last = u.lastName || u.last_name || '';
    const full = `${first} ${last} ${grandfather}`.trim();
    return full || u.username || 'Employee';
  } catch { return 'Employee'; }
};

const EmployeePortal = () => {
  const navigate = useNavigate();
  const [currentView, setCurrentView] = useState('profile');
  const displayName = getDisplayName();

  useEffect(() => {
    const pending = sessionStorage.getItem('essView');
    if (pending) { setCurrentView(pending); sessionStorage.removeItem('essView'); }
  }, []);

  const renderContent = () => {
    switch (currentView) {
      case 'profile': return <ESSProfile onGoBankChange={() => setCurrentView('bank-account')} />;
      case 'bank-account': return <ESSBankAccount />;
      case 'credentials': return <div className="ess-credentials-wrap"><CredentialsUpdate /></div>;
      case 'attendance': return <ESSAttendance />;
      case 'leave': return <ESSLeave />;
      case 'payslips': return <ESSPayslips />;
      case 'bonuses': return <ESSBonuses />;
      case 'messages': return <ChatPage />;
      default: return <ESSProfile onGoBankChange={() => setCurrentView('bank-account')} />;
    }
  };

  return (
    <div className="ess-portal-container">
      <a href="#ess-main-content" className="ess-skip-link">Skip to main content</a>
      <ESSSidebar currentView={currentView} onNavigate={setCurrentView} />
      <div className="ess-portal-body">
        <header className="ess-portal-header">
          <div className="ess-header-greeting">
            <h1 className="ess-header-title">Employee Self-Service</h1>
            <p className="ess-header-welcome">Welcome, <strong>{displayName}</strong></p>
          </div>
          <div className="ess-header-user">
            <span className="ess-header-role">Employee</span>
            <NotificationBell />
            <div className="ess-header-avatar" aria-hidden="true">{displayName.charAt(0).toUpperCase()}</div>
            <button
              type="button"
              className="ess-logout-btn"
              onClick={() => {
                clearUserSession();
                navigate('/login');
              }}
              aria-label="Sign out and return to login"
            >
              <FaSignOutAlt aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </header>
        <main id="ess-main-content" className="ess-portal-main">
          {renderContent()}
        </main>
      </div>
    </div>
  );
};

export default EmployeePortal;
