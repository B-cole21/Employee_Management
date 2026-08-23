import React, { useState, useEffect } from 'react';
import {
  FaUsers, FaUserPlus, FaDollarSign, FaCalendarAlt, FaArrowUp, FaArrowDown,
   FaUserClock, FaKey, FaUserSlash, FaShieldAlt,
} from 'react-icons/fa';
import { navigateHrApprovals } from '../../constants/hrApprovalViews';
import { getEmployees, getDashboardStats } from '../../api/client';
import { getQuickActions } from '../../constants/dashboardQuickActions';
import { SALARY_DISTRIBUTION_RANGES, formatEtb } from '../../utils/currency';
import './DashboardOverview.css';

const DashboardOverview = ({ onViewChange, actor = 'ADMIN' }) => {
  const [employees, setEmployees] = useState([]);
  const [pendingBonuses, setPendingBonuses] = useState(0);
  const [loadingEmployees, setLoadingEmployees] = useState(true);

  useEffect(() => {
    setLoadingEmployees(true);
    getEmployees()
      .then(setEmployees)
      .catch(console.error)
      .finally(() => setLoadingEmployees(false));
  }, []);

  useEffect(() => {
    if (actor !== 'HR_MANAGER') return;
    getDashboardStats()
      .then((stats) => setPendingBonuses(Number(stats?.pendingBonuses ?? 0)))
      .catch(console.error);
  }, [actor]);

  const isActiveEmployee = (emp) => String(emp.status || '').toLowerCase() === 'active';
  const totalEmployees = employees.length;
  const activeEmployees = employees.filter(isActiveEmployee).length;
  const totalSalary = employees.reduce((sum, emp) => sum + (typeof emp.salary === 'number' ? emp.salary : 0), 0);
  const avgSalary = totalEmployees > 0 ? totalSalary / totalEmployees : 0;

  // Calculate recent hires (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const recentHires = employees.filter(emp => new Date(emp.hireDate) >= thirtyDaysAgo).length;
  const pendingProfiles = employees.filter(
    (emp) => String(emp.workflow_status || '').toUpperCase() === 'PENDING'
  ).length;
  const awaitingCredentials = employees.filter(
    (emp) =>
      String(emp.workflow_status || '').toUpperCase() === 'PENDING'
      && emp.profile_completed
      && String(emp.username || '').startsWith('__pending_')
  ).length;
  const inactiveEmployees = employees.filter((emp) => !isActiveEmployee(emp)).length;
  const pendingHrProfiles = employees.filter(
    (emp) =>
      String(emp.workflow_status || '').toUpperCase() === 'PENDING' && !emp.profile_completed
  ).length;

  const countByRole = (role) =>
    employees.filter((emp) => String(emp.role || '').toUpperCase() === role).length;

  const quickActions = getQuickActions(actor);

  const salaryDistribution = SALARY_DISTRIBUTION_RANGES.map((range) => {
    const count = employees.filter(emp => typeof emp.salary === 'number' && emp.salary >= range.min && emp.salary < range.max).length;
    return {
      ...range,
      count,
      percentage: totalEmployees > 0 ? ((count / totalEmployees) * 100).toFixed(1) : '0.0'
    };
  });

  const StatCard = ({ title, value, icon, change, changeType, color, subtitle }) => (
    <div className="overview-stat-card">
      <div className="overview-stat-icon" style={{ background: color }}>
        {icon}
      </div>
      <div className="overview-stat-content">
        <h3>{title}</h3>
        <div className="overview-stat-value">{value}</div>
        {subtitle && <p className="overview-stat-subtitle">{subtitle}</p>}
        {change && (
          <div className={`overview-stat-change ${changeType}`}>
            {changeType === 'positive' ? <FaArrowUp /> : <FaArrowDown />}
            {change}
          </div>
        )}
      </div>
    </div>
  );

  const QuickActionCard = ({ title, description, icon, onClick, color }) => (
    <div className="quick-action-card" onClick={onClick}>
      <div className="action-icon" style={{ backgroundColor: color }}>
        {icon}
      </div>
      <div className="action-content">
        <h4>{title}</h4>
        <p>{description}</p>
      </div>
    </div>
  );

  const renderQuickActionsSection = (heading = 'Quick Actions') => (
    <div className="overview-section">
      <h3>{heading}</h3>
      <div className="quick-actions">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <QuickActionCard
              key={action.id}
              title={action.title}
              description={action.description}
              icon={<Icon />}
              onClick={() => onViewChange(action.id)}
              color={action.color}
            />
          );
        })}
      </div>
    </div>
  );

  const renderAdminOverview = () => (
    <>   

      {awaitingCredentials > 0 && (
        <div className="overview-alert overview-alert--credentials" role="status">
          <strong>{awaitingCredentials}</strong>
          {' '}
          employee{awaitingCredentials === 1 ? '' : 's'}
          {' '}
          {awaitingCredentials === 1 ? 'is' : 'are'} waiting for login credentials.{' '}
          <button type="button" className="overview-alert-link" onClick={() => onViewChange('assign-credentials')}>
            Assign now
          </button>
        </div>
      )}

      <div className="stats-grid">
        <StatCard
          title="Total Employees"
          value={totalEmployees}
          icon={<FaUsers />}
          color="#667eea"
         
        />
        <StatCard
          title="Active Employees"
          value={activeEmployees}
          icon={<FaUserPlus />}
         
          changeType="positive"
          color="#10b981"
        
        />
        <StatCard
          title="Awaiting Credentials"
          value={awaitingCredentials}
          icon={<FaKey />}
          color="#8b5cf6"
          
        />
        <StatCard
          title="Recent Hires (30d)"
          value={recentHires}
          icon={<FaCalendarAlt />}
          color="#5938b4"
         
        />
        <StatCard
          title="Inactive / Other"
          value={inactiveEmployees}
          icon={<FaUserSlash />}
          color="#64748b"
          
        />
        <StatCard
          title="HR Profiles In Progress"
          value={pendingHrProfiles}
          icon={<FaUserClock />}
          color="#3b82f6"
          
        />
      </div>

      <div className="overview-grid overview-grid--admin">
        <div className="overview-section">
          <h3>Workforce snapshot</h3>
          <div className="recent-activity">
            <div className="activity-item">
              <div className="activity-icon">
                <FaUsers />
              </div>
              <div className="activity-content">
                <h4>Staff by role</h4>
                <p>
                  {countByRole('EMPLOYEE')} employees · {countByRole('HR_MANAGER')} HR ·{' '}
                  {countByRole('PAYROLL_OFFICER')} payroll · {countByRole('ADMIN')} admin
                </p>
              </div>
            </div>
            <div className="activity-item">
              <div className="activity-icon">
                <FaUserPlus />
              </div>
              <div className="activity-content">
                <h4>Recent hires</h4>
                <p>
                  {recentHires === 0
                    ? 'No new hires recorded in the last 30 days.'
                    : `${recentHires} new employee${recentHires === 1 ? '' : 's'} joined in the last 30 days.`}
                </p>
              </div>
            </div>
            <div className="activity-item">
              <div className="activity-icon">
                <FaShieldAlt />
              </div>
              <div className="activity-content">
                <h4>Onboarding pipeline</h4>
                <p>
                  {pendingHrProfiles} profile{pendingHrProfiles === 1 ? '' : 's'} with HR ·{' '}
                  {awaitingCredentials} ready for credential assignment
                </p>
              </div>
            </div>
          </div>
        </div>

        {renderQuickActionsSection('Shortcuts')}
      </div>
    </>
  );

  const renderHrOverview = () => (
    <>
      <div className="overview-header">
        <h2>HR Manager Dashboard</h2>
      
      </div>

      <div className="stats-grid">
        <StatCard
          title="Total Employees"
          value={totalEmployees}
          icon={<FaUsers />}
          color="#667eea"
        />
        <StatCard
          title="Active Employees"
          value={activeEmployees}
          icon={<FaUserPlus />}
          change={
            totalEmployees > 0
              ? `${((activeEmployees / totalEmployees) * 100).toFixed(1)}%`
              : undefined
          }
          changeType="positive"
          color="#10b981"
        />
        <StatCard
          title="Recent Hires (30d)"
          value={recentHires}
          icon={<FaCalendarAlt />}
          color="#f59e0b"
        />
        <StatCard
          title="Pending Profiles"
          value={pendingProfiles}
          icon={<FaUserClock />}
          color="#3b82f6"
        />
        <StatCard
          title="Pending Bonuses"
          value={pendingBonuses}
          icon={<FaDollarSign />}
          color="#eab308"
        />
      </div>

      {pendingBonuses > 0 && (
        <div className="overview-alert overview-alert--bonus" role="status">
          <strong>{pendingBonuses}</strong> bonus request{pendingBonuses === 1 ? '' : 's'} awaiting your approval.{' '}
          <button
            type="button"
            className="overview-alert-link"
            onClick={() => navigateHrApprovals(onViewChange, 'bonuses')}
          >
            Review now
          </button>
        </div>
      )}

      <div className="overview-grid">
        {renderQuickActionsSection('HR Quick Actions')}
      </div>
    </>
  );

  const renderPayrollOverview = () => (
    <>
      <div className="overview-header">
        <h2>Payroll Officer Dashboard</h2>
        <p>Track salaries, bonuses, and payroll reports</p>
      </div>

      <div className="stats-grid">
        <StatCard
          title="Total Employees"
          value={totalEmployees}
          icon={<FaUsers />}
          color="#667eea"
        />
        <StatCard
          title="Annual Payroll"
          value={formatEtb(totalSalary)}
          icon={<FaDollarSign />}
          color="#10b981"
        />
        <StatCard
          title="Average Salary"
          value={formatEtb(avgSalary)}
          icon={<FaDollarSign />}
          color="#ef4444"
        />
        <StatCard
          title="Recent Hires (30d)"
          value={recentHires}
          icon={<FaCalendarAlt />}
          color="#f59e0b"
        />
      </div>

      <div className="overview-grid">
        {renderQuickActionsSection('Payroll Quick Actions')}

        <div className="overview-section">
          <h3>Salary Distribution</h3>
          <div className="salary-chart">
            {salaryDistribution.map((range) => (
              <div key={range.range} className="salary-item">
                <div className="salary-info">
                  <span className="salary-range">{range.range}</span>
                  <span className="salary-count">{range.count} employees</span>
                </div>
                <div className="salary-bar">
                  <div
                    className="salary-fill"
                    style={{
                      width: `${range.percentage}%`,
                      backgroundColor: range.color
                    }}
                  ></div>
                </div>
                <span className="salary-percentage">{range.percentage}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );

  if (loadingEmployees) {
    return (
      <div className="dashboard-overview">
        <div className="overview-header">
          <h2>Loading dashboard…</h2>
          <p>Fetching employee summary</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-overview">
      {actor === 'HR_MANAGER'
        ? renderHrOverview()
        : actor === 'PAYROLL_OFFICER'
        ? renderPayrollOverview()
        : renderAdminOverview()}
    </div>
  );
};

export default DashboardOverview;
