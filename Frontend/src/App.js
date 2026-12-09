import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import AccountsPage from './pages/AccountsPage';
import AuditLogsPage from './pages/AuditLogsPage';
import ForcePasswordChangePage from './pages/ForcePasswordChangePage';
import LoginPage from './pages/LoginPage';
import { ThemeProvider } from './context/ThemeContext';
import RouteProgressBar from './components/RouteProgressBar';
import './App.css';

const privilegedRoles = ['OWNER', 'MANAGER'];

function AccessDeniedPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (user?.role === 'OWNER' || user?.role === 'MANAGER') navigate('/accounts', { replace: true });
  }, [user, navigate]);
  return (
    <div className="access-denied">
      <div className="access-denied-symbol">403</div>
      <span className="eyebrow">PERMISSION REQUIRED</span>
      <h1>This workspace isn’t available yet</h1>
      <p>Your {user?.role?.toLowerCase()} account does not have access to staff management or audit history. Ask an Owner or Manager for help.</p>
      <button className="button button-primary" onClick={async () => { await logout(); navigate('/login'); }}>Sign out</button>
    </div>
  );
}

function AppRoutes() {
  return (
    <>
      <RouteProgressBar />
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
    </>
  );
}

export default function App() {
  return <ThemeProvider><AuthProvider><AppRoutes /></AuthProvider></ThemeProvider>;
}
