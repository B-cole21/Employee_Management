import {
  FaHome,
  FaUsers,
  FaUserPlus,
  FaCog,
  FaComments,
  FaClock,
  FaDollarSign,
  FaUserClock,
  FaIdCard,
  FaFileInvoiceDollar,
  FaUserFriends,
  FaMoneyCheckAlt,
  FaExclamationCircle,
  FaHistory,
  FaSearch,
  FaClipboardCheck,
  FaTasks,
} from 'react-icons/fa';
import { promoteSingleChildGroups } from './sidebarUtils';

/** Group id — People section (employee list, attendance, leave, registration) */
export const PEOPLE_GROUP_ID = 'people-group';
export const PAYROLL_GROUP_ID = 'payroll-group';

/** Sub-views that belong under People but are not direct nav children */
export const PEOPLE_VIEWS = ['list', 'attendance', 'pending-accounts', 'edit', 'details'];

function visible(child, role) {
  if (!child.roles) return true;
  return child.roles.includes(role);
}

function filterGroup(group, role) {
  const children = (group.children || []).filter((c) => visible(c, role));
  if (!children.length) return null;
  return { ...group, children };
}

function filterTopItems(items, role) {
  return items
    .map((item) => {
      if (item.children) return filterGroup(item, role);
      if (item.roles && !item.roles.includes(role)) return null;
      return item;
    })
    .filter(Boolean);
}

function finalizeMenu(items, role) {
  return promoteSingleChildGroups(filterTopItems(items, role));
}

/** Employee list — standalone for Admin/Payroll; grouped under People & HR for HR Manager. */
const employeesItem = {
  id: 'list',
  label: 'Employees',
  icon: FaUsers,
  activeViews: ['edit', 'details'],
};

const peopleGroup = {
  id: PEOPLE_GROUP_ID,
  label: 'People & HR',
  icon: FaUserFriends,
  children: [
    employeesItem,
    { id: 'attendance', label: 'Attendance', icon: FaClock, roles: ['HR_MANAGER'] },
    { id: 'pending-accounts', label: 'Register Employee', icon: FaUserClock, roles: ['HR_MANAGER'] },
  ],
};

const payrollOfficerGroup = {
  id: PAYROLL_GROUP_ID,
  label: 'Payroll',
  icon: FaMoneyCheckAlt,
  children: [
    { id: 'reports', label: 'New Payroll Processing', icon: FaFileInvoiceDollar, roles: ['PAYROLL_OFFICER'] },
    { id: 'payroll-data', label: 'Payroll Data', icon: FaSearch, roles: ['PAYROLL_OFFICER'] },
    { id: 'payroll-officer-workbench', label: 'Payroll Workbench', icon: FaTasks, roles: ['PAYROLL_OFFICER'] },
    { id: 'payroll-archive', label: 'Past Salary Export', icon: FaHistory, roles: ['PAYROLL_OFFICER'] },
  ],
};

const hrApprovalsItem = {
  id: 'hr-approvals',
  label: 'Approvals & Requests',
  icon: FaClipboardCheck,
  roles: ['HR_MANAGER'],
};

const assignCredentialsItem = {
  id: 'assign-credentials',
  label: 'Assign Credentials',
  icon: FaUserPlus,
  roles: ['ADMIN'],
};

const messagesItem = {
  id: 'messages',
  label: 'Messages',
  icon: FaComments,
};

const adminSettingsItem = {
  id: 'admin-settings',
  label: 'Admin Settings',
  icon: FaCog,
  roles: ['ADMIN'],
};

const mySelfServiceItem = {
  id: 'my-self-service',
  label: 'My Self-Service',
  icon: FaIdCard,
  roles: ['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER'],
};

const dashboardItem = { id: 'overview', label: 'Dashboard', icon: FaHome };

/**
 * Sidebar by role — grouped by area; groups with one visible item become standalone links.
 */
export function buildSidebarMenu(actor) {
  const role = String(actor || 'ADMIN').toUpperCase();

  if (role === 'HR_MANAGER') {
    return finalizeMenu(
      [
        dashboardItem,
        peopleGroup,
        hrApprovalsItem,
        messagesItem,
        { ...mySelfServiceItem, roles: undefined },
      ],
      role
    );
  }

  if (role === 'PAYROLL_OFFICER') {
    return finalizeMenu(
      [
        dashboardItem,
        employeesItem,
        payrollOfficerGroup,
        messagesItem,
        { ...mySelfServiceItem, roles: undefined },
      ],
      role
    );
  }

  if (role === 'ADMIN') {
    return finalizeMenu(
      [
        dashboardItem,
        employeesItem,
        assignCredentialsItem,
        messagesItem,
        adminSettingsItem,
        mySelfServiceItem,
      ],
      role
    );
  }

  return finalizeMenu([dashboardItem, peopleGroup, messagesItem], role);
}
