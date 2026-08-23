import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaSignOutAlt, FaArrowLeft, FaChevronDown } from 'react-icons/fa';
import { ROUTES } from '../../constants/routes';
import { buildEssSidebarMenu } from '../../constants/essSidebarMenu';
import { getGroupsToExpand } from '../../constants/sidebarUtils';
import { clearUserSession } from '../../utils/session';
import './ESSSidebar.css';

const getRole = () => {
  try {
    const u = JSON.parse(sessionStorage.getItem('userData') || '{}');
    return (u.role || u.actor || sessionStorage.getItem('userRole') || 'EMPLOYEE').toUpperCase();
  } catch {
    return 'EMPLOYEE';
  }
};

const ESSSidebar = ({ currentView, onNavigate }) => {
  const navigate = useNavigate();
  const [openGroups, setOpenGroups] = useState({});
  const role = getRole();
  const showBackToDashboard = role === 'HR_MANAGER' || role === 'PAYROLL_OFFICER';
  const menuItems = useMemo(() => buildEssSidebarMenu(), []);

  const isGroupActive = (item) =>
    item.children?.some((child) => child.id === currentView);

  useEffect(() => {
    const toOpen = getGroupsToExpand(menuItems, currentView);
    if (Object.keys(toOpen).length === 0) return;
    setOpenGroups((prev) => {
      const unchanged = Object.entries(toOpen).every(([id, open]) => prev[id] === open);
      return unchanged ? prev : { ...prev, ...toOpen };
    });
  }, [currentView, menuItems]);

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleLogout = () => {
    clearUserSession();
    navigate('/login');
  };

  return (
    <aside className="ess-sidebar" aria-label="Employee Self-Service navigation">
      <div className="ess-sidebar-header">
        <h2>ESS</h2>
        <p>Employee Self-Service</p>
        <span className="ess-role-badge">Employee</span>
      </div>

      {showBackToDashboard && (
        <div className="ess-sidebar-back">
          <button
            type="button"
            className="ess-nav-item ess-back-dashboard"
            onClick={() => navigate(ROUTES.DASHBOARD)}
          >
            <FaArrowLeft className="ess-nav-icon" aria-hidden />
            <span>Back to Dashboard</span>
          </button>
        </div>
      )}

      <nav className="ess-sidebar-nav" aria-label="Main navigation">
        <ul className="ess-nav-menu">
          {menuItems.map((item, index) => {
            const showDivider =
              index > 0 && !item.children && menuItems[index - 1]?.children;

            if (item.children) {
              const GroupIcon = item.icon;
              const isOpen = !!openGroups[item.id];
              const groupActive = isGroupActive(item);

              return (
                <li key={item.id} className="ess-nav-group">
                  <button
                    type="button"
                    className={`ess-nav-item ess-group-toggle ${groupActive ? 'active' : ''} ${isOpen ? 'open' : ''}`}
                    onClick={() => toggleGroup(item.id)}
                    aria-expanded={isOpen}
                  >
                    <GroupIcon className="ess-nav-icon" aria-hidden />
                    <span className="ess-group-title">{item.label}</span>
                    <FaChevronDown className="ess-nav-chevron" aria-hidden />
                  </button>
                  {isOpen && (
                    <ul className="ess-nav-submenu">
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        return (
                          <li key={child.id}>
                            <button
                              type="button"
                              className={`ess-nav-item ess-nav-subitem ${currentView === child.id ? 'active' : ''}`}
                              onClick={() => onNavigate(child.id)}
                              aria-current={currentView === child.id ? 'page' : undefined}
                            >
                              <ChildIcon className="ess-nav-icon" aria-hidden />
                              <span>{child.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            }

            const Icon = item.icon;
            return (
              <li key={item.id} className={showDivider ? 'ess-standalone-wrap' : undefined}>
                {showDivider && <div className="ess-nav-divider" role="presentation" />}
                <button
                  type="button"
                  className={`ess-nav-item ess-nav-standalone ${currentView === item.id ? 'active' : ''}`}
                  onClick={() => onNavigate(item.id)}
                  aria-current={currentView === item.id ? 'page' : undefined}
                >
                  <Icon className="ess-nav-icon" aria-hidden />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="ess-sidebar-footer">
        <button type="button" className="ess-nav-item ess-logout" onClick={handleLogout} aria-label="Logout">
          <FaSignOutAlt className="ess-nav-icon" aria-hidden />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
};

export default ESSSidebar;
