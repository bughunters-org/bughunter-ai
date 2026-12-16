import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AppProvider } from '@/context/AppContext';
import { ToastNotification } from '@/components/ui/ToastNotification';
import { LandingPage } from '@/pages/LandingPage';
import { SignInPage, SignUpPage, ForgotPasswordPage } from '@/pages/AuthPages';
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
      <AppProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Website */}
            <Route path="/" element={<LandingPage />} />

            {/* Auth Pages */}
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/signup" element={<SignUpPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Main Application Workspace */}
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

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <ToastNotification />
      </AppProvider>
    </MotionConfig>
  );
};

export default App;
