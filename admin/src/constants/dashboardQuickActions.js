import {
  FaUserPlus,
  FaUserClock,
  FaUsers,
  FaCog,
  FaComments,
  FaCalendarAlt,
  FaClock,
  FaDollarSign,
  FaIdCard,
  FaFileInvoiceDollar,
  FaExclamationCircle,
  FaClipboardCheck,
  FaTasks,
} from 'react-icons/fa';

/**
 * Quick actions per role — view ids match Dashboard.jsx / Sidebar routes.
 */
const QUICK_ACTIONS_BY_ROLE = {
  ADMIN: [
    {
      id: 'assign-credentials',
      title: 'Assign Credentials',
      icon: FaUserPlus,
      color: '#667eea',
    },
    {
      id: 'list',
      title: 'View Employees',
      icon: FaUsers,
      color: '#3b82f6',
    },
    {
      id: 'admin-settings',
      title: 'Admin Settings',
      icon: FaCog,
      color: '#ef4444',
    },
    {
      id: 'messages',
      title: 'Messages',
      icon: FaComments,
      color: '#8b5cf6',
    },
  ],
  HR_MANAGER: [
    {
      id: 'pending-accounts',
      title: 'Register Employee',
     
      icon: FaUserClock,
      color: '#667eea',
    },
    {
      id: 'hr-approvals',
      title: 'Approvals & Requests',
      
      icon: FaClipboardCheck,
      color: '#6366f1',
    },
    {
      id: 'attendance',
      title: 'Attendance',
     
      icon: FaClock,
      color: '#f59e0b',
    },
    {
      id: 'list',
      title: 'Employee Directory',
     
      icon: FaUsers,
      color: '#10b981',
    },
    {
      id: 'messages',
      title: 'Messages',
      
      icon: FaComments,
      color: '#8b5cf6',
    },
    {
      id: 'my-self-service',
      title: 'My Self-Service',
     
      icon: FaIdCard,
      color: '#06b6d4',
    },
  ],
  PAYROLL_OFFICER: [
    {
      id: 'reports',
      title: 'New Payroll Processing',
     
      icon: FaFileInvoiceDollar,
      color: '#10b981',
    },
    {
      id: 'payroll-officer-workbench',
      title: 'Payroll Workbench',
      
      icon: FaTasks,
      color: '#6366f1',
    },
    {
      id: 'payroll-data',
      title: 'Payroll Data',
     
      icon: FaExclamationCircle,
      color: '#6366f1',
    },
    {
      id: 'list',
      title: 'Employee',
      
      icon: FaUsers,
      color: '#667eea',
    },
    {
      id: 'messages',
      title: 'Messages',
      
      icon: FaComments,
      color: '#8b5cf6',
    },
    {
      id: 'my-self-service',
      title: 'My Self-Service',
     
      icon: FaIdCard,
      color: '#06b6d4',
    },
  ],
};

export function getQuickActions(actor) {
  const role = String(actor || 'ADMIN').toUpperCase();
  return QUICK_ACTIONS_BY_ROLE[role] || QUICK_ACTIONS_BY_ROLE.ADMIN;
}
