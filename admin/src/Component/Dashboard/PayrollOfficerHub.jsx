import React, { Suspense, useState } from 'react';
import { FaCog, FaDollarSign, FaExclamationCircle, FaHistory } from 'react-icons/fa';
import {
  DEFAULT_PAYROLL_OFFICER_TAB,
  isPayrollOfficerTab,
} from '../../constants/payrollOfficerViews';
import {
  LazyBonuses,
  LazyPayrollAppealsView,
  LazyPayrollRejectedSalaries,
  LazyPayrollRulesSettings,
  ViewLoading,
} from './lazyViews';
import './MySelfService.css';
import './PayrollOfficerHub.css';

const TABS = [
  { id: 'payroll-rejected', label: 'Rejected Salaries', icon: FaExclamationCircle },
  { id: 'payslip-appeals', label: 'Payslip Appeals', icon: FaHistory },
  { id: 'payroll-rules', label: 'Payroll Rules', icon: FaCog },
  { id: 'bonuses', label: 'Bonuses', icon: FaDollarSign },
];

const TAB_SUBTITLES = {
  'payroll-rejected': 'Fix rejected salary rows and resubmit to HR approval.',
  'payslip-appeals': 'Review employee payslip reports and prepare corrections for HR.',
  'payroll-rules': 'Manage payroll rules and submit updates for HR approval.',
  bonuses: 'Submit bonus requests for employees before payroll is finalized.',
};

function resolveInitialTab() {
  const pending = sessionStorage.getItem('payrollOfficerView');
  if (pending) {
    sessionStorage.removeItem('payrollOfficerView');
    if (isPayrollOfficerTab(pending)) return pending;
  }
  return DEFAULT_PAYROLL_OFFICER_TAB;
}

const PayrollOfficerHub = ({ actor = 'PAYROLL_OFFICER' }) => {
  const [tab, setTab] = useState(resolveInitialTab);

  const renderPanel = () => {
    const wrap = (node) => <div className="poh-embedded-content">{node}</div>;
    switch (tab) {
      case 'payroll-rejected':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyPayrollRejectedSalaries />
          </Suspense>
        );
      case 'payslip-appeals':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyPayrollAppealsView />
          </Suspense>
        );
      case 'payroll-rules':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyPayrollRulesSettings />
          </Suspense>
        );
      case 'bonuses':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyBonuses actor={actor} />
          </Suspense>
        );
      default:
        return null;
    }
  };

  return (
    <div className="mss-root">
      <div className="mss-intro">
        <h2 className="mss-title">Payroll Workbench</h2>
        <p className="mss-subtitle">
          {TAB_SUBTITLES[tab] || 'Manage rejected salaries, appeals, rules, and bonuses in one place.'}
        </p>
      </div>

      <nav className="mss-tabs" aria-label="Payroll sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`mss-tab${tab === id ? ' active' : ''}`}
            onClick={() => setTab(id)}
            aria-current={tab === id ? 'page' : undefined}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="mss-panel">{renderPanel()}</div>
    </div>
  );
};

export default PayrollOfficerHub;
