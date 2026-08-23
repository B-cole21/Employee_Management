/** Single dashboard view — sidebar opens the approvals hub. */
export const HR_APPROVALS_VIEW = 'hr-approvals';

/** Internal tab ids inside HrApprovalsHub (not sidebar entries). */
export const HR_APPROVAL_TABS = [
  'leave-requests',
  'bank-change-requests',
  'bonuses',
  'payroll-approval',
  'payroll-rules-approval',
  'payslip-corrections',
];

export const DEFAULT_HR_APPROVAL_TAB = 'leave-requests';

export function isHrApprovalTab(tabId) {
  return HR_APPROVAL_TABS.includes(tabId);
}

/** Legacy dashboard view ids still used by quick links — map into the hub. */
export function isHrApprovalView(viewId) {
  return viewId === HR_APPROVALS_VIEW || isHrApprovalTab(viewId);
}

export function resolveHrApprovalTab(viewId) {
  if (isHrApprovalTab(viewId)) return viewId;
  return DEFAULT_HR_APPROVAL_TAB;
}

/** Open hub; optional tab selects section inside the hub. */
export function navigateHrApprovals(setView, tab) {
  if (tab && isHrApprovalTab(tab)) {
    sessionStorage.setItem('hrApprovalView', tab);
  }
  setView(HR_APPROVALS_VIEW);
}
