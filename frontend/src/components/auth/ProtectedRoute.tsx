import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen';
import { sanitizeRedirectPath } from '@/services/authService';

/**
 * Protects private workspace routes (/app/*).
 * Prevents any private content flash while session state resolves.
 */
export const ProtectedRoute: React.FC = () => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen message="Loading your BugHunter AI workspace..." />;
  }

  if (!isAuthenticated) {
    const intended = sanitizeRedirectPath(`${location.pathname}${location.search}`, '/app');
    const loginUrl = `/login?redirect=${encodeURIComponent(intended)}`;
    return <Navigate to={loginUrl} replace state={{ from: intended }} />;
  }

  return <Outlet />;
};

/**
 * Prevents authenticated users from remaining on Sign In / Sign Up pages.
 */
export const PublicAuthRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated) {
    const params = new URLSearchParams(location.search);
    const target = sanitizeRedirectPath(
      params.get('redirect') ?? (location.state as { from?: string } | null)?.from,
      '/app'
    );
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
};
