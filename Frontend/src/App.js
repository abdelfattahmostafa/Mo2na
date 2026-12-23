import { Suspense, lazy, useEffect } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import RouteProgressBar from './components/RouteProgressBar';
import WorkspaceLoader from './components/WorkspaceLoader';
import './App.css';

const DashboardLayout = lazy(() => import('./layouts/DashboardLayout'));
const AccountsPage = lazy(() => import('./pages/AccountsPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const ForcePasswordChangePage = lazy(() => import('./pages/ForcePasswordChangePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));

const privilegedRoles = ['OWNER', 'MANAGER'];

function AccessDeniedPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (user?.role === 'OWNER' || user?.role === 'MANAGER') navigate('/accounts', { replace: true });
  }, [user, navigate]);
  return (
    <div className="access-denied">
      <section className="access-denied-card">
        <div className="access-denied-symbol" aria-hidden="true">
          <ShieldAlert size={22} />
        </div>
        <span className="eyebrow">PERMISSION REQUIRED · 403</span>
        <h1>This workspace isn’t available yet</h1>
        <p>Your {user?.role?.toLowerCase()} account does not have access to staff management or audit history. Ask an Owner or Manager for help.</p>
        <button className="button button-primary" type="button" onClick={async () => { await logout(); navigate('/login'); }}>
          <LogOut size={15} aria-hidden="true" /> Sign out
        </button>
      </section>
    </div>
  );
}

function AppRoutes() {
  return (
    <>
      <RouteProgressBar />
      <Suspense fallback={<WorkspaceLoader />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/change-password" element={<ForcePasswordChangePage />} />
            <Route element={<DashboardLayout />}>
              <Route index element={<Navigate to="/accounts" replace />} />
              <Route element={<ProtectedRoute allowedRoles={privilegedRoles} />}>
                <Route path="/accounts" element={<AccountsPage />} />
                <Route path="/audit-logs" element={<AuditLogsPage />} />
              </Route>
              <Route path="/access-denied" element={<AccessDeniedPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

function RoutedApp() {
  const location = useLocation();
  return (
    <ErrorBoundary resetKey={location.pathname}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <RoutedApp />
    </ThemeProvider>
  );
}
