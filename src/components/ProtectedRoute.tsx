import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { clearPendingAuthDestination, pendingAuthDestination } from '@/lib/authDestination';
import { SuspenseFallback } from '@/components/SuspenseFallback';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  const destination = !loading && isAuthenticated && location.pathname === '/app' && !location.search && !location.hash
    ? pendingAuthDestination() : null;

  useEffect(() => {
    if (!loading && isAuthenticated) clearPendingAuthDestination();
  }, [loading, isAuthenticated, location.key]);

  if (loading) return <SuspenseFallback fullScreen />;
  if (!isAuthenticated) {
    const params = new URLSearchParams({ mode: 'login', returnTo: location.pathname + location.search + location.hash });
    return <Navigate to={`/login?${params}`} replace />;
  }
  if (destination && destination !== '/app') return <Navigate to={destination} replace />;
  return <>{children}</>;
}
