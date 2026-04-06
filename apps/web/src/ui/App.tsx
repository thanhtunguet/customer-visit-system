import React, { Suspense, lazy } from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';
import { ConfigProvider, App as AntApp, Spin } from 'antd';
import { AppLayout } from '../components/Layout';
import { LoginForm } from '../components/LoginForm';
import { TenantProvider } from '../contexts/TenantContext';
import { AuthProvider } from '../contexts/AuthContext';
import {
  SystemAdminRoute,
  TenantManagementRoute,
  SiteManagementRoute,
  TenantAdminRoute,
} from '../components/RoleBasedRoute';
import '../styles.css';

const Dashboard = lazy(() =>
  import('../pages/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const Sites = lazy(() =>
  import('../pages/Sites').then((m) => ({ default: m.Sites }))
);
const Cameras = lazy(() =>
  import('../pages/Cameras').then((m) => ({ default: m.Cameras }))
);
const StaffPage = lazy(() =>
  import('../pages/Staff').then((m) => ({ default: m.StaffPage }))
);
const Customers = lazy(() =>
  import('../pages/Customers').then((m) => ({ default: m.Customers }))
);
const VisitsPage = lazy(() =>
  import('../pages/Visits').then((m) => ({ default: m.VisitsPage }))
);
const Reports = lazy(() =>
  import('../pages/Reports').then((m) => ({ default: m.Reports }))
);
const TenantsPage = lazy(() =>
  import('../pages/Tenants').then((m) => ({ default: m.TenantsPage }))
);
const Users = lazy(() =>
  import('../pages/Users').then((m) => ({ default: m.Users }))
);
const Workers = lazy(() => import('../pages/Workers'));
const ApiKeys = lazy(() => import('../pages/ApiKeys'));

// Protected Route component
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const token = localStorage.getItem('access_token');
  return token ? <>{children}</> : <Navigate to="/login" replace />;
};

// Public Route component (redirect if already logged in)
const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const token = localStorage.getItem('access_token');
  return token ? <Navigate to="/dashboard" replace /> : <>{children}</>;
};

export function App() {
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#2563eb',
        },
      }}
    >
      <AntApp>
        <AuthProvider>
          <TenantProvider>
            <Router>
              <div className="min-h-screen bg-gray-50">
                <Suspense
                  fallback={
                    <div className="min-h-[50vh] flex items-center justify-center">
                      <Spin size="large" />
                    </div>
                  }
                >
                  <Routes>
                    {/* Public Routes */}
                    <Route
                      path="/login"
                      element={
                        <PublicRoute>
                          <LoginForm />
                        </PublicRoute>
                      }
                    />

                    {/* Protected Routes */}
                    <Route
                      path="/"
                      element={
                        <ProtectedRoute>
                          <AppLayout />
                        </ProtectedRoute>
                      }
                    >
                      <Route
                        index
                        element={<Navigate to="/dashboard" replace />}
                      />
                      <Route path="dashboard" element={<Dashboard />} />
                      <Route
                        path="sites"
                        element={
                          <SiteManagementRoute>
                            <Sites />
                          </SiteManagementRoute>
                        }
                      />

                      {/* Implemented pages */}
                      <Route
                        path="cameras"
                        element={
                          <TenantAdminRoute>
                            <Cameras />
                          </TenantAdminRoute>
                        }
                      />
                      <Route
                        path="workers"
                        element={
                          <TenantAdminRoute>
                            <Workers />
                          </TenantAdminRoute>
                        }
                      />
                      <Route
                        path="staff"
                        element={
                          <TenantAdminRoute>
                            <StaffPage />
                          </TenantAdminRoute>
                        }
                      />
                      <Route
                        path="customers"
                        element={
                          <TenantAdminRoute>
                            <Customers />
                          </TenantAdminRoute>
                        }
                      />
                      <Route path="visits" element={<VisitsPage />} />

                      {/* Placeholder routes for other pages */}
                      <Route
                        path="reports"
                        element={
                          <TenantAdminRoute>
                            <Reports />
                          </TenantAdminRoute>
                        }
                      />
                      <Route
                        path="tenants"
                        element={
                          <TenantManagementRoute>
                            <TenantsPage />
                          </TenantManagementRoute>
                        }
                      />
                      <Route
                        path="users"
                        element={
                          <SystemAdminRoute>
                            <Users />
                          </SystemAdminRoute>
                        }
                      />
                      <Route
                        path="api-keys"
                        element={
                          <TenantAdminRoute>
                            <ApiKeys />
                          </TenantAdminRoute>
                        }
                      />
                    </Route>

                    {/* Catch all route */}
                    <Route
                      path="*"
                      element={<Navigate to="/dashboard" replace />}
                    />
                  </Routes>
                </Suspense>
              </div>
            </Router>
          </TenantProvider>
        </AuthProvider>
      </AntApp>
    </ConfigProvider>
  );
}
