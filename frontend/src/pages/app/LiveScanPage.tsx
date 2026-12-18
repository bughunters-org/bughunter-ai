import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Globe, Clock, ArrowRight, Info, CheckCircle2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { StatusBadge } from '@/components/ui/Badges';
import { ScanProgressCard } from '@/components/app/ScanProgressCard';
import { ScreenshotPreview } from '@/components/app/ScreenshotPreview';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

export const LiveScanPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { scans } = useApp();

  const requestedId = searchParams.get('scanId');
  const activeScan = scans.find((s) => s.id === requestedId) ?? scans[0];

  if (!activeScan) {
    return (
      <div className="rounded-2xl border border-[#E5EFEB] bg-white p-8 text-center">
        <p className="text-sm text-[#687A76]">No scan selected.</p>
        <Link to="/app/new-scan" className="mt-4 inline-block">
          <PrimaryButton size="sm">Start New Scan</PrimaryButton>
        </Link>
      </div>
    );
  }

  const overallProgress = Math.round(
    activeScan.modules.reduce((acc, m) => acc + m.progress, 0) /
      Math.max(1, activeScan.modules.length)
  );

  const feedEvents = [
    ...activeScan.modules
      .map((module) => ({
        status: module.status,
        label: module.label,
        msg: module.summary,
      })),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
            {activeScan.targetType === 'upload'
              ? activeScan.status === 'completed'
                ? 'Source scan completed.'
                : 'Source analysis in progress.'
              : activeScan.targetType === 'github'
                ? activeScan.status === 'completed'
                  ? 'Repository scan completed.'
                  : 'Repository analysis in progress.'
                : activeScan.status === 'completed'
                  ? 'Website scan completed.'
                  : 'Website audit in progress.'}
          </h1>
          <p className="mt-1 text-sm text-[#687A76]">
            Monitor analysis progress and review any findings detected by the backend.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link to="/app/findings">
            <PrimaryButton size="sm" pill={false}>
              View Findings
              <ArrowRight className="h-3.5 w-3.5" />
            </PrimaryButton>
          </Link>
          <Link to="/app/new-scan">
            <SecondaryButton size="sm" pill={false}>
              New Scan
            </SecondaryButton>
          </Link>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBEFE6] bg-[#F6FCFA] px-4 py-3 text-xs text-[#172522]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#167F70]" />
        <span>
          Scan status and module progress are refreshed from the backend. The scan target is
          <span className="font-mono"> {activeScan.websiteUrl}</span>.
        </span>
      </div>

      {/* Scan Overview Banner */}
      <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <Globe className="h-4 w-4 text-[#167F70]" />
              <span className="font-mono text-sm font-semibold text-[#172522]">
                {activeScan.websiteUrl}
              </span>
              <StatusBadge status={activeScan.status} />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#687A76]">
              <span>
                Scan ID: <strong className="text-[#172522]">{activeScan.id}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Started: {activeScan.date} · {activeScan.startedAt}
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="font-display text-2xl font-bold text-[#172522]">
              {overallProgress}%
            </span>
            <p className="text-xs text-[#687A76]">Overall backend progress</p>
          </div>
        </div>

        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#E5EFEB]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#5ED6C1] to-[#167F70] transition-all duration-500"
            style={{ width: `${overallProgress}%` }}
          />
        </div>
      </div>

      {/* Five Module Progress Cards */}
      <div>
        <h2 className="mb-3 font-display text-base font-semibold text-[#172522]">
          Testing Modules
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeScan.modules.map((mod) => (
            <ScanProgressCard key={mod.category} module={mod} />
          ))}
        </div>
      </div>

      {/* Discovery, Live Feed, Screenshot Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-6">
          {/* Page Discovery */}
          <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5">
            <h3 className="font-display text-base font-semibold text-[#172522]">
              {activeScan.targetType === 'website' ? 'Page Discovery' : 'File Analysis'}
            </h3>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3 text-center">
                <p className="text-xl font-bold text-[#172522]">{activeScan.pagesDiscovered}</p>
                <p className="text-[11px] text-[#687A76]">Discovered</p>
              </div>
              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3 text-center">
                <p className="text-xl font-bold text-[#167F70]">{activeScan.pagesTested}</p>
                <p className="text-[11px] text-[#687A76]">Tested</p>
              </div>
              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3 text-center">
                <p className="text-xl font-bold text-[#687A76]">{activeScan.pagesSkipped}</p>
                <p className="text-[11px] text-[#687A76]">Skipped</p>
              </div>
            </div>
          </div>

          {/* Live Activity Feed */}
          <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5">
            <h3 className="font-display text-base font-semibold text-[#172522]">
              Backend Scan Activity
            </h3>
            <div className="mt-4 space-y-3 max-h-64 overflow-y-auto pr-1">
              {feedEvents.map((event) => (
                <div key={event.label} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#167F70]" />
                  <span className="font-mono text-[11px] capitalize text-[#687A76] shrink-0">
                    {event.status}
                  </span>
                  <span className="text-[#172522]">
                    <strong>{event.label}:</strong> {event.msg}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Screenshot Preview */}
        <div className="lg:col-span-7">
          <ScreenshotPreview
            title={`Captured Viewport Preview — ${activeScan.websiteDomain}`}
            viewport={activeScan.viewports[0] ?? 'desktop'}
            placeholderNote="Live Playwright screenshots render here when the backend capture pipeline is attached."
          />
        </div>
      </div>
    </div>
  );
};
