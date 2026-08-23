import './App.css';
import './styles/dashboard-theme.css';
import './styles/no-motion.css';
import { Navigate } from 'react-router-dom';
import Login from './Component/Login/Login';
import ForgotPassword from './Component/Login/ForgotPassword';
import ResetPassword from './Component/Login/ResetPassword';
import Dashboard from './Component/Dashboard/Dashboard';
import { createBrowserRouter, RouterProvider, Outlet } from 'react-router-dom';
import ProfileRedirect from './Component/shared/ProfileRedirect';
import EmployeePortal from './Component/EmployeePortal/EmployeePortal';
import MaintenancePage from './Component/Maintenance/MaintenancePage';
import AppMaintenanceBootstrap from './Component/Maintenance/AppMaintenanceBootstrap';
import ProtectedRoute from './Component/shared/ProtectedRoute';
import { ROUTES, STAFF_ROLES, ALL_ROLES } from './constants/routes';

const AppShell = () => (
  <AppMaintenanceBootstrap>
    <Outlet />
  </AppMaintenanceBootstrap>
);

const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: ROUTES.HOME, element: <Login /> },
      { path: ROUTES.LOGIN, element: <Login /> },
      { path: ROUTES.FORGOT_PASSWORD, element: <ForgotPassword /> },
      { path: ROUTES.RESET_PASSWORD, element: <ResetPassword /> },
      { path: ROUTES.MAINTENANCE, element: <MaintenancePage /> },
      { path: ROUTES.DASHBOARD_LEGACY, element: <Navigate to={ROUTES.DASHBOARD} replace /> },
      {
        path: ROUTES.DASHBOARD,
        element: (
          <ProtectedRoute roles={STAFF_ROLES}>
            <Dashboard />
          </ProtectedRoute>
        ),
      },
      {
        path: ROUTES.PROFILE,
        element: (
          <ProtectedRoute roles={ALL_ROLES}>
            <ProfileRedirect />
          </ProtectedRoute>
        ),
      },
      {
        path: ROUTES.EMPLOYEE_PROFILE,
        element: (
          <ProtectedRoute roles={ALL_ROLES}>
            <ProfileRedirect />
          </ProtectedRoute>
        ),
      },
      {
        path: ROUTES.EMPLOYEE_PORTAL,
        element: (
          <ProtectedRoute roles={['EMPLOYEE']}>
            <EmployeePortal />
          </ProtectedRoute>
        ),
      },
    ],
  },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
