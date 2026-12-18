import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '@/context/AuthContext';
import { AppProvider } from '@/context/AppContext';
import { ToastNotification } from '@/components/ui/ToastNotification';
import { ProtectedRoute, PublicAuthRoute } from '@/components/auth/ProtectedRoute';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { SignupPage } from '@/pages/auth/SignupPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage';
import { AuthCallbackPage } from '@/pages/auth/AuthCallbackPage';
import { AppLayout } from '@/layouts/AppLayout';
import { OverviewPage } from '@/pages/app/OverviewPage';
import { NewScanPage } from '@/pages/app/NewScanPage';
import { LiveScanPage } from '@/pages/app/LiveScanPage';
import { ScanHistoryPage } from '@/pages/app/ScanHistoryPage';
import { FindingsPage } from '@/pages/app/FindingsPage';
import { FindingDetailsPage } from '@/pages/app/FindingDetailsPage';
import { InvestigationPage } from '@/pages/app/InvestigationPage';
import { RepairPromptPage } from '@/pages/app/RepairPromptPage';
import { GitHubIntegrationPage } from '@/pages/app/GitHubIntegrationPage';
import { GitHubRepairPreviewPage } from '@/pages/app/GitHubRepairPreviewPage';
import { RepairHistoryPage, RepairDetailsPage } from '@/pages/app/RepairHistoryPage';
import { SettingsPage } from '@/pages/app/SettingsPage';

export const App: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Website */}
              <Route path="/" element={<LandingPage />} />

              {/* Public Authentication Pages */}
              <Route
                path="/login"
                element={
                  <PublicAuthRoute>
                    <LoginPage />
                  </PublicAuthRoute>
                }
              />
              <Route path="/signin" element={<Navigate to="/login" replace />} />
              <Route
                path="/signup"
                element={
                  <PublicAuthRoute>
                    <SignupPage />
                  </PublicAuthRoute>
                }
              />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              <Route path="/auth/confirm" element={<AuthCallbackPage />} />

              {/* Protected Application Workspace */}
              <Route element={<ProtectedRoute />}>
                <Route path="/app" element={<AppLayout />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="new-scan" element={<NewScanPage />} />
                  <Route path="live-scan" element={<LiveScanPage />} />
                  <Route path="scans" element={<ScanHistoryPage />} />
                  <Route path="findings" element={<FindingsPage />} />
                  <Route path="findings/:findingId" element={<FindingDetailsPage />} />
                  <Route path="investigation" element={<InvestigationPage />} />
                  <Route path="repair-prompt" element={<RepairPromptPage />} />
                  <Route path="github" element={<GitHubIntegrationPage />} />
                  <Route path="github-repair" element={<GitHubRepairPreviewPage />} />
                  <Route path="repairs" element={<RepairHistoryPage />} />
                  <Route path="repairs/:repairId" element={<RepairDetailsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <ToastNotification />
        </AppProvider>
      </AuthProvider>
    </MotionConfig>
  );
};

export default App;
