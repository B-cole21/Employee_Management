import React, { useState, useEffect, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../hooks/useSession';
import Sidebar from './Sidebar';
import DashboardOverview from './DashboardOverview';
import { updateEmployee, deleteEmployee } from '../../api/client';
import { clearUserSession } from '../../utils/session';
import CredentialsUpdate from './CredentialsUpdate';
import NotificationBell from '../EmployeePortal/NotificationBell';
import {
  LazyEmployeeList,
  LazyEditEmployee,
  LazyEmployeeDetails,
  LazyAttendance,
  LazyAdminSettings,
  LazyEmployeeLeaveForm,
  LazyBonuses,
  LazyPayrollWorkflow,
  LazyPayrollRejectedSalaries,
  LazyPayrollDataExplorer,
  LazyPayrollSalaryArchive,
  LazyPayrollAppealsView,
  LazyPayrollRulesSettings,
  LazyAssignCredentialsView,
  LazyPendingAccountsView,
  LazyMySelfService,
  LazyHrApprovalsHub,
  LazyPayrollOfficerHub,
  LazyChatPage,
  ViewLoading,
} from './lazyViews.jsx';
import {
  HR_APPROVALS_VIEW,
  isHrApprovalTab,
  navigateHrApprovals,
} from '../../constants/hrApprovalViews';
import {
  PAYROLL_OFFICER_HUB_VIEW,
  isPayrollOfficerTab,
  navigatePayrollOfficerHub,
} from '../../constants/payrollOfficerViews';
import './Dashboard.css';

const Lazy = ({ children }) => <Suspense fallback={<ViewLoading />}>{children}</Suspense>;

const Dashboard = () => {
  const navigate = useNavigate();
  const [currentView, setCurrentView] = useState('overview');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const { role: sessionRole } = useSession();
  const [actor, setActor] = useState('ADMIN');

  useEffect(() => {
    setActor(sessionRole || 'ADMIN');

    const pendingView = sessionStorage.getItem('dashboardView');
    if (pendingView) {
      if (isHrApprovalTab(pendingView)) {
        navigateHrApprovals(setCurrentView, pendingView);
      } else if (isPayrollOfficerTab(pendingView)) {
        navigatePayrollOfficerHub(setCurrentView, pendingView);
      } else {
        setCurrentView(pendingView);
      }
      sessionStorage.removeItem('dashboardView');
    }
  }, [navigate, sessionRole]);

  useEffect(() => {
    if (actor === 'HR_MANAGER' && isHrApprovalTab(currentView)) {
      navigateHrApprovals(setCurrentView, currentView);
      return;
    }
    if (actor === 'PAYROLL_OFFICER' && isPayrollOfficerTab(currentView)) {
      navigatePayrollOfficerHub(setCurrentView, currentView);
      return;
    }
    if (actor !== 'HR_MANAGER' && (currentView === HR_APPROVALS_VIEW || isHrApprovalTab(currentView))) {
      setCurrentView('overview');
      return;
    }
    if (actor !== 'PAYROLL_OFFICER' && (currentView === PAYROLL_OFFICER_HUB_VIEW || isPayrollOfficerTab(currentView))) {
      setCurrentView('overview');
    }
  }, [actor, currentView]);

  const handleEditEmployee = async (updatedEmployee) => {
    try {
      // EditEmployee now passes { id, formData } with FormData for avatar support
      if (updatedEmployee.formData instanceof FormData) {
        await updateEmployee(updatedEmployee.id, updatedEmployee.formData);
      } else {
        await updateEmployee(updatedEmployee.id, {
          firstName:  updatedEmployee.firstName,
          lastName:   updatedEmployee.lastName,
          email:      updatedEmployee.email,
          phone:      updatedEmployee.phone,
          salary:     updatedEmployee.salary,
          hireDate:   updatedEmployee.hireDate,
          status:     (updatedEmployee.status || 'Active').toLowerCase(),
        });
      }
      setCurrentView('list');
      setSelectedEmployee(null);
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to update employee');
    }
  };

  const handleDeleteEmployee = async (employeeId) => {
    try {
      await deleteEmployee(employeeId);
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to delete employee');
    }
  };

  const handleViewEmployee = (employee) => {
    setSelectedEmployee(employee);
    setCurrentView('details');
  };

  const handleEditView = (employee) => {
    setSelectedEmployee(employee);
    setCurrentView('edit');
  };

  const renderContent = () => {
    if (actor === 'HR_MANAGER' && currentView === HR_APPROVALS_VIEW) {
      return (
        <Lazy>
          <LazyHrApprovalsHub actor={actor} />
        </Lazy>
      );
    }
    if (actor === 'PAYROLL_OFFICER' && currentView === PAYROLL_OFFICER_HUB_VIEW) {
      return (
        <Lazy>
          <LazyPayrollOfficerHub actor={actor} />
        </Lazy>
      );
    }

    switch (currentView) {
      case 'overview':
        return (
          <DashboardOverview
            onViewChange={setCurrentView}
            actor={actor}
          />
        );
      case 'list':
        return (
          <Lazy>
            <LazyEmployeeList
              onViewEmployee={handleViewEmployee}
              onEditEmployee={handleEditView}
              onViewChange={setCurrentView}
              actor={actor}
            />
          </Lazy>
        );
      case 'attendance':
        if (actor !== 'HR_MANAGER') {
          return <DashboardOverview onViewChange={setCurrentView} actor={actor} />;
        }
        return (
          <Lazy>
            <LazyAttendance actor={actor} />
          </Lazy>
        );
      case 'bonuses':
        return (
          <Lazy>
            <LazyBonuses actor={actor} />
          </Lazy>
        );
      case 'edit':
        if (actor !== 'HR_MANAGER') {
          return (
            <div className="add-employee-container" style={{ padding: '2rem', maxWidth: 560, margin: '2rem auto' }}>
              <h2>View only</h2>
              
              <button type="button" className="btn-secondary" onClick={() => setCurrentView('list')}>
                Back to employee list
              </button>
            </div>
          );
        }
        return (
          <Lazy>
            <LazyEditEmployee
              employee={selectedEmployee}
              onEdit={handleEditEmployee}
              onCancel={() => setCurrentView('list')}
              actor={actor}
            />
          </Lazy>
        );
      case 'details':
        return (
          <Lazy>
            <LazyEmployeeDetails
              employee={selectedEmployee}
              onBack={() => setCurrentView('list')}
              actor={actor}
            />
          </Lazy>
        );
      case 'reports':
        return actor === 'PAYROLL_OFFICER' ? (
          <Lazy><LazyPayrollWorkflow /></Lazy>
        ) : (
          <DashboardOverview onViewChange={setCurrentView} actor={actor} />
        );
      case 'payroll-rejected':
      case 'payslip-appeals':
      case 'payroll-rules':
        if (actor === 'PAYROLL_OFFICER') {
          navigatePayrollOfficerHub(setCurrentView, currentView);
          return null;
        }
        return <DashboardOverview onViewChange={setCurrentView} actor={actor} />;
      case 'payroll-officer-workbench':
        return actor === 'PAYROLL_OFFICER' ? (
          <Lazy><LazyPayrollOfficerHub actor={actor} /></Lazy>
        ) : (
          <DashboardOverview onViewChange={setCurrentView} actor={actor} />
        );
      case 'payroll-data':
        return actor === 'PAYROLL_OFFICER' ? (
          <Lazy><LazyPayrollDataExplorer /></Lazy>
        ) : (
          <DashboardOverview onViewChange={setCurrentView} actor={actor} />
        );
      case 'payroll-archive':
        return actor === 'PAYROLL_OFFICER' ? (
          <Lazy><LazyPayrollSalaryArchive /></Lazy>
        ) : (
          <DashboardOverview onViewChange={setCurrentView} actor={actor} />
        );
      case 'admin-settings':
        return <Lazy><LazyAdminSettings /></Lazy>;
      case 'credentials':
        return <CredentialsUpdate />;
      case 'employee-leave':
        return <Lazy><LazyEmployeeLeaveForm /></Lazy>;
      case 'assign-credentials':
        return <Lazy><LazyAssignCredentialsView /></Lazy>;
      case 'pending-accounts':
        return <Lazy><LazyPendingAccountsView /></Lazy>;
      case 'my-self-service':
        return <Lazy><LazyMySelfService /></Lazy>;
      case 'messages':
        return <Lazy><LazyChatPage /></Lazy>;
      default:
        return <DashboardOverview onViewChange={setCurrentView} actor={actor} />;
    }
  };

  return (
    <div className="dashboard-container">
      <Sidebar 
        currentView={currentView}
        onViewChange={setCurrentView}
        onLogout={() => {
          clearUserSession();
          navigate('/login');
        }}
        actor={actor}
      />
      <main className="dashboard-main">
        <header className="dashboard-header">
          <h1>Employee Management System</h1>
          <div className="dashboard-header-user">
            <span className="dashboard-header-role">
              {actor === 'HR_MANAGER'
                ? 'HR Manager'
                : actor === 'PAYROLL_OFFICER'
                ? 'Payroll Officer'
                : actor === 'EMPLOYEE'
                ? 'Employee'
                : 'Admin'}
            </span>
            <NotificationBell />
            <button
              type="button"
              className="logout-btn"
              onClick={() => { clearUserSession(); navigate('/login'); }}
            >
              Logout
            </button>
          </div>
        </header>
        <div className="dashboard-content">
          {renderContent()}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
