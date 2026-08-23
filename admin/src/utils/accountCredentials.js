/** True after admin approves the account (workflow_status ACTIVE). */
export const isApprovedAccount = (employee) =>
  String(employee?.workflow_status || 'ACTIVE').toUpperCase() === 'ACTIVE';

/** HR must not view or edit username on approved accounts (email remains visible & editable). */
export const areCredentialsLockedForHr = (employee, actor) =>
  !!employee &&
  String(actor || '').toUpperCase() === 'HR_MANAGER' &&
  isApprovedAccount(employee);

/** Bank details are locked after admin approval (workflow_status ACTIVE). */
export const isBankAccountLocked = isApprovedAccount;

/** HR/Admin employee screens never show another user's banking; only self-service profile does. */
export const canMgmtViewEmployeeBanking = () => false;
