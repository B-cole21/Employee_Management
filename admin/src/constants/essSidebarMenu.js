import {
  FaUser,
  FaIdCard,
  FaClock,
  FaCalendarAlt,
  FaFileInvoiceDollar,
  FaGift,
  FaComments,
  FaKey,
  FaUniversity,
  FaBriefcase,
  FaMoneyCheckAlt,
} from 'react-icons/fa';
import { promoteSingleChildGroups } from './sidebarUtils';

export const ESS_PROFILE_GROUP_ID = 'ess-profile-group';
export const ESS_WORK_GROUP_ID = 'ess-work-group';
export const ESS_PAY_GROUP_ID = 'ess-pay-group';

/**
 * Employee self-service sidebar — grouped by area; single-item groups become standalone links.
 */
export function buildEssSidebarMenu() {
  const items = [
    {
      id: ESS_PROFILE_GROUP_ID,
      label: 'My Profile',
      icon: FaIdCard,
      children: [
        { id: 'profile', label: 'Personal Info', icon: FaUser },
        { id: 'bank-account', label: 'Bank Account', icon: FaUniversity },
        { id: 'credentials', label: 'Login & Password', icon: FaKey },
      ],
    },
    {
      id: ESS_WORK_GROUP_ID,
      label: 'Work',
      icon: FaBriefcase,
      children: [
        { id: 'attendance', label: 'My Attendance', icon: FaClock },
        { id: 'leave', label: 'My Leave', icon: FaCalendarAlt },
      ],
    },
    {
      id: ESS_PAY_GROUP_ID,
      label: 'Pay & Benefits',
      icon: FaMoneyCheckAlt,
      children: [
        { id: 'payslips', label: 'My Payslips', icon: FaFileInvoiceDollar },
        { id: 'bonuses', label: 'My Bonuses', icon: FaGift },
      ],
    },
    { id: 'messages', label: 'Messages', icon: FaComments },
  ];

  return promoteSingleChildGroups(items);
}
