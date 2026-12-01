import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ allowedRoles }) {
  const { user, isAuthenticated, authLoading } = useAuth();
  const location = useLocation();
  if (authLoading) return <div className="table-state"><span className="spinner small" /> Validating session…</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user.mustChangePassword && user.role !== 'OWNER' && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/access-denied" replace />;
  }
  return <Outlet />;
}
