import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { Role } from '../types';
import { useAuth } from '../context/AuthContext';

/** Needs a login, and one of `roles` when given. After login people return to the page they asked for. */
function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { user, token } = useAuth();
  const location = useLocation();

  if (!user || !token) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/home" replace />;
  return <>{children}</>;
}

export default ProtectedRoute;
