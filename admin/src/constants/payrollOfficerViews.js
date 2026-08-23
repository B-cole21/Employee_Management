/** Single dashboard view — sidebar opens the payroll officer workbench. */
export const PAYROLL_OFFICER_HUB_VIEW = 'payroll-officer-workbench';

/** Internal tab ids inside PayrollOfficerHub (not sidebar entries). */
export const PAYROLL_OFFICER_TABS = [
  'payroll-rejected',
  'payslip-appeals',
  'payroll-rules',
  'bonuses',
];

export const DEFAULT_PAYROLL_OFFICER_TAB = 'payroll-rejected';

export function isPayrollOfficerTab(tabId) {
  return PAYROLL_OFFICER_TABS.includes(tabId);
}

/** Legacy dashboard ids still used by quick links — map into the hub. */
export function isPayrollOfficerView(viewId) {
  return viewId === PAYROLL_OFFICER_HUB_VIEW || isPayrollOfficerTab(viewId);
}

/** Open hub; optional tab selects section inside the hub. */
export function navigatePayrollOfficerHub(setView, tab) {
  if (tab && isPayrollOfficerTab(tab)) {
    sessionStorage.setItem('payrollOfficerView', tab);
  }
  setView(PAYROLL_OFFICER_HUB_VIEW);
}
