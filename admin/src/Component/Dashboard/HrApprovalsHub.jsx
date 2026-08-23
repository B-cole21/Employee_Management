import React, { useState, Suspense } from 'react';
import {
  FaCalendarCheck,
  FaUniversity,
  FaDollarSign,
  FaFileInvoiceDollar,
  FaCog,
  FaExclamationCircle,
  FaCalendarAlt,
} from 'react-icons/fa';
import {
  DEFAULT_HR_APPROVAL_TAB,
  isHrApprovalTab,
  resolveHrApprovalTab,
} from '../../constants/hrApprovalViews';
import {
  LazyLeaveRequests,
  LazyBankAccountRequests,
  LazyBonuses,
  LazyPayrollApprovalView,
  LazyPayrollRulesApprovalView,
  LazyPayslipCorrectionsView,
  LazyClosedDaysManager,
  ViewLoading,
} from './lazyViews';
import './MySelfService.css';
import './HrApprovalsHub.css';

const TABS = [
  { id: 'leave-requests', label: 'Leave', icon: FaCalendarCheck },
  { id: 'bank-change-requests', label: 'Bank Account', icon: FaUniversity },
  { id: 'bonuses', label: 'Bonuses', icon: FaDollarSign },
  { id: 'payroll-approval', label: 'Payroll', icon: FaFileInvoiceDollar },
  { id: 'payroll-rules-approval', label: 'Rules', icon: FaCog },
  { id: 'payslip-corrections', label: 'Payslip Corrections', icon: FaExclamationCircle },
  { id: 'closed-days', label: 'Closed Days', icon: FaCalendarAlt },
];

const TAB_SUBTITLES = {
  'leave-requests': 'Review leave requests, set the final leave type, and approve or reject.',
  'bank-change-requests': 'Approve employee salary bank detail changes before they apply to payroll.',
  bonuses: '',
  'payroll-approval': 'Review monthly payroll calculated by Payroll — approve or reject with a reason.',
  'payroll-rules-approval': 'Review payroll business rules submitted by Payroll — approve or reject.',
  'payslip-corrections': 'Review payslip corrections proposed by Payroll and approve or reject.',
  'closed-days': 'Manage company holidays and office-closed days. Attendance-based employees are auto-marked Present.',
};

function resolveInitialTab() {
  const pending = sessionStorage.getItem('hrApprovalView');
  if (pending) {
    sessionStorage.removeItem('hrApprovalView');
    if (isHrApprovalTab(pending)) return pending;
  }
  return DEFAULT_HR_APPROVAL_TAB;
}

const HrApprovalsHub = ({ actor = 'HR_MANAGER' }) => {
  const [tab, setTab] = useState(resolveInitialTab);

  const renderPanel = () => {
    const wrap = (node) => <div className="hap-embedded-content">{node}</div>;
    switch (tab) {
      case 'leave-requests':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyLeaveRequests actor={actor} />
          </Suspense>
        );
      case 'bank-change-requests':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyBankAccountRequests />
          </Suspense>
        );
      case 'bonuses':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyBonuses actor={actor} />
          </Suspense>
        );
      case 'payroll-approval':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyPayrollApprovalView />
          </Suspense>
        );
      case 'payroll-rules-approval':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyPayrollRulesApprovalView />
          </Suspense>
        );
      case 'payslip-corrections':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyPayslipCorrectionsView />
          </Suspense>
        );
      case 'closed-days':
        return wrap(
          <Suspense fallback={<ViewLoading />}>
            <LazyClosedDaysManager />
          </Suspense>
        );
      default:
        return null;
    }
  };

  return (
    <div className="mss-root">
      <div className="mss-intro">
        <h2 className="mss-title">Approvals &amp; Requests</h2>
        <p className="mss-subtitle">
          {TAB_SUBTITLES[tab] ||
            'Review and approve leave, bank details, bonuses, payroll, rules, and payslip corrections.'}
        </p>
      </div>

      <nav className="mss-tabs" aria-label="Approval sections">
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

export default HrApprovalsHub;
