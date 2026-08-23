import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaSignOutAlt, FaChevronDown } from 'react-icons/fa';
import { buildSidebarMenu, PEOPLE_GROUP_ID } from '../../constants/sidebarMenu';
import { getGroupsToExpand } from '../../constants/sidebarUtils';
import './Sidebar.css';

const Sidebar = ({ currentView, onViewChange, onLogout, actor }) => {
  const navigate = useNavigate();
  const [openGroups, setOpenGroups] = useState({});

  const effectiveActor = (actor || 'ADMIN').toUpperCase();
  const menuItems = useMemo(() => buildSidebarMenu(effectiveActor), [effectiveActor]);

  const isGroupActive = (item) => {
    if (!item.children) return false;
    if (item.id === PEOPLE_GROUP_ID && ['edit', 'details'].includes(currentView)) return true;
    return item.children.some((child) => child.id === currentView);
  };

  const isNavActive = (item) => {
    if (currentView === item.id) return true;
    if (item.activeViews?.includes(currentView)) return true;
    return false;
  };

  const isChildActive = (child) => isNavActive(child);

  useEffect(() => {
    const toOpen = getGroupsToExpand(menuItems, currentView, {
      extraViewsByGroupId: {
        [PEOPLE_GROUP_ID]: ['edit', 'details'],
      },
    });
    if (Object.keys(toOpen).length === 0) return;
    setOpenGroups((prev) => {
      const unchanged = Object.entries(toOpen).every(([id, open]) => prev[id] === open);
      return unchanged ? prev : { ...prev, ...toOpen };
    });
  }, [currentView, menuItems]);

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleNav = (item) => {
    if (item.navigateTo) navigate(item.navigateTo);
    else onViewChange(item.id);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h2>EMS</h2>
        <p>Employee Management</p>
        <span className="sidebar-role-badge">{effectiveActor.replace(/_/g, ' ')}</span>
      </div>

      <nav className="sidebar-nav" aria-label="Main navigation">
        <ul className="nav-menu">
          {menuItems.map((item) => {
            if (item.children) {
              const GroupIcon = item.icon;
              const isOpen = !!openGroups[item.id];
              const groupActive = isGroupActive(item);

              return (
                <li key={item.id} className="nav-group">
                  <button
                    type="button"
                    className={`nav-item nav-group-toggle ${groupActive ? 'active' : ''} ${isOpen ? 'open' : ''}`}
                    onClick={() => toggleGroup(item.id)}
                    aria-expanded={isOpen}
                  >
                    <GroupIcon className="nav-icon" aria-hidden />
                    <span className="nav-group-label">
                      <span className="nav-group-title">{item.label}</span>
                    </span>
                    <FaChevronDown className="nav-chevron" aria-hidden />
                  </button>
                  {isOpen && (
                    <ul className="nav-submenu">
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        return (
                          <li key={`${item.id}-${child.id}-${child.label}`}>
                            <button
                              type="button"
                              className={`nav-item nav-subitem ${isChildActive(child) ? 'active' : ''}`}
                              onClick={() => handleNav(child)}
                            >
                              <ChildIcon className="nav-icon" aria-hidden />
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
              <li key={item.id} className="nav-standalone-wrap">
                <button
                  type="button"
                  className={`nav-item nav-standalone ${isNavActive(item) ? 'active' : ''}`}
                  onClick={() => handleNav(item)}
                >
                  <Icon className="nav-icon" aria-hidden />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="sidebar-footer">
        <button type="button" className="nav-item logout" onClick={onLogout}>
          <FaSignOutAlt className="nav-icon" aria-hidden />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
