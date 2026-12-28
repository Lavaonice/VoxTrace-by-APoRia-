import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isDemoMode, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface font-mono text-mono-sm uppercase">
        Checking session...
      </div>
    );
  }

  if (!isAuthenticated && !isDemoMode) {
    return <Navigate to="/sign-in" replace />;
  }

  return <>{children}</>;
}
