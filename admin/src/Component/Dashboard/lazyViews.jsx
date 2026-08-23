import { lazy } from 'react';

/** Loaded on demand so the dashboard shell opens faster in dev. */
export const LazyEmployeeList = lazy(() => import('./EmployeeList'));
export const LazyEditEmployee = lazy(() => import('./EditEmployee'));
export const LazyEmployeeDetails = lazy(() => import('./EmployeeDetails'));
export const LazyAttendance = lazy(() => import('./Attendance'));
export const LazyAdminSettings = lazy(() => import('./AdminSettings'));
export const LazySalaryReport = lazy(() => import('./SalaryReport'));
export const LazyLeaveRequests = lazy(() => import('./LeaveRequests'));
export const LazyBankAccountRequests = lazy(() => import('./BankAccountRequests'));
export const LazyEmployeeLeaveForm = lazy(() => import('./EmployeeLeaveForm'));
export const LazyBonuses = lazy(() => import('./Bonuses'));
export const LazyPayrollWorkflow = lazy(() => import('./PayrollWorkflow'));
export const LazyPayrollRejectedSalaries = lazy(() => import('./PayrollRejectedSalaries'));
export const LazyPayrollSalaryArchive = lazy(() => import('./PayrollSalaryArchive'));
export const LazyPayrollAppealsView = lazy(() => import('./PayrollAppealsView'));
export const LazyPayrollDataExplorer = lazy(() => import('./PayrollDataExplorer'));
export const LazyPayslipCorrectionsView = lazy(() => import('./PayslipCorrectionsView'));
export const LazyPayrollApprovalView = lazy(() => import('./PayrollApprovalView'));
export const LazyPayrollRulesSettings = lazy(() => import('./PayrollRulesSettings'));
export const LazyPayrollRulesApprovalView = lazy(() => import('./PayrollRulesApprovalView'));
export const LazyAssignCredentialsView = lazy(() => import('./AssignCredentialsView'));
export const LazyPendingAccountsView = lazy(() => import('./PendingAccountsView'));
export const LazyMySelfService = lazy(() => import('./MySelfService'));
export const LazyHrApprovalsHub = lazy(() => import('./HrApprovalsHub'));
export const LazyClosedDaysManager = lazy(() => import('./ClosedDaysManager'));
export const LazyPayrollOfficerHub = lazy(() => import('./PayrollOfficerHub'));
export const LazyChatPage = lazy(() => import('../Chat/ChatPage'));

export const ViewLoading = () => (
  <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>Loading…</div>
);
