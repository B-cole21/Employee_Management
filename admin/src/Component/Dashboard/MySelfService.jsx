import React, { useState, useEffect, useMemo } from 'react';
import {
  FaUser,
  FaFileInvoiceDollar,
  FaClock,
  FaCalendarAlt,
  FaGift,
  FaKey,
  FaUniversity,
} from 'react-icons/fa';
import ESSProfile from '../EmployeePortal/ESSProfile';
import ESSPayslips from '../EmployeePortal/ESSPayslips';
import ESSAttendance from '../EmployeePortal/ESSAttendance';
import ESSLeave from '../EmployeePortal/ESSLeave';
import ESSBonuses from '../EmployeePortal/ESSBonuses';
import ESSBankAccount from '../EmployeePortal/ESSBankAccount';
import CredentialsUpdate from './CredentialsUpdate';
import { getSelfProfile } from '../../api/client';
import { isAttendanceBasedPolicy, getSalaryPolicyFromSession } from '../../utils/salaryPolicy';
import './MySelfService.css';

const ALL_TABS = [
  { id: 'profile', label: 'My Profile', icon: FaUser },
  { id: 'bank-account', label: 'Bank Account', icon: FaUniversity },
  { id: 'payslips', label: 'My Payslips', icon: FaFileInvoiceDollar },
  { id: 'attendance', label: 'My Attendance', icon: FaClock, attendanceOnly: true },
  { id: 'leave', label: 'My Leave', icon: FaCalendarAlt },
  { id: 'bonuses', label: 'My Bonuses', icon: FaGift },
  { id: 'credentials', label: 'My Credentials', icon: FaKey },
];

const DEFAULT_VIEW = 'profile';

const MySelfService = () => {
  const [view, setView] = useState(() => {
    const pending = sessionStorage.getItem('selfServiceView');
    if (pending) {
      sessionStorage.removeItem('selfServiceView');
      return pending;
    }
    return DEFAULT_VIEW;
  });
  const [salaryPolicy, setSalaryPolicy] = useState(null);
  const [policyLoading, setPolicyLoading] = useState(true);

  const isAttendanceBased = isAttendanceBasedPolicy(salaryPolicy);

  const visibleTabs = useMemo(
    () => ALL_TABS.filter((tab) => !tab.attendanceOnly || isAttendanceBased),
    [isAttendanceBased]
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const sessionPolicy = getSalaryPolicyFromSession();
      if (sessionPolicy) setSalaryPolicy(sessionPolicy);
      try {
        const profile = await getSelfProfile();
        if (!cancelled && profile?.salary_policy) {
          setSalaryPolicy(profile.salary_policy);
        }
      } catch {
        if (!cancelled && !sessionPolicy) {
          setSalaryPolicy('ATTENDANCE_BASED');
        }
      } finally {
        if (!cancelled) setPolicyLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!policyLoading && view === 'attendance' && !isAttendanceBased) {
      setView(DEFAULT_VIEW);
    }
    if (view === 'overview') {
      setView(DEFAULT_VIEW);
    }
  }, [policyLoading, view, isAttendanceBased]);

  const renderPanel = () => {
    switch (view) {
      case 'profile':
        return <ESSProfile />;
      case 'bank-account':
        return <ESSBankAccount />;
      case 'payslips':
        return <ESSPayslips />;
      case 'attendance':
        return <ESSAttendance />;
      case 'leave':
        return <ESSLeave />;
      case 'bonuses':
        return <ESSBonuses />;
      case 'credentials':
        return (
          <div className="mss-credentials-wrap">
            <CredentialsUpdate />
          </div>
        );
      default:
        return <ESSProfile />;
    }
  };

  return (
    <div className="mss-root">
      <div className="mss-intro">
        <h2 className="mss-title">My Self-Service</h2>
       
      </div>

      <nav className="mss-tabs" aria-label="Self-service sections">
        {visibleTabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`mss-tab${view === id ? ' active' : ''}`}
            onClick={() => setView(id)}
            aria-current={view === id ? 'page' : undefined}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="mss-panel">
        {policyLoading && view === 'attendance' ? (
          <p className="mss-loading">Loading…</p>
        ) : (
          renderPanel()
        )}
      </div>
    </div>
  );
};

export default MySelfService;
