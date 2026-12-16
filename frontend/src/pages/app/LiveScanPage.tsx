import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Globe, Clock, ArrowRight, Info, CheckCircle2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { StatusBadge } from '@/components/ui/Badges';
import { ScanProgressCard } from '@/components/app/ScanProgressCard';
import { ScreenshotPreview } from '@/components/app/ScreenshotPreview';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

export const LiveScanPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { scans, updateScan } = useApp();

  const requestedId = searchParams.get('scanId');
  const activeScan = scans.find((s) => s.id === requestedId) ?? scans[0];

  const [simTick, setSimTick] = useState(0);

  // Advance simulated demo scan smoothly if it is currently 'running'
  useEffect(() => {
    if (!activeScan || activeScan.status !== 'running') return;

    const timer = setInterval(() => {
      setSimTick((t) => t + 1);
    }, 1400);

    return () => clearInterval(timer);
  }, [activeScan]);

  useEffect(() => {
    if (!activeScan || activeScan.status !== 'running' || simTick === 0) return;

    updateScan(activeScan.id, (scan) => {
      const nextModules = scan.modules.map((m) => ({ ...m }));
      const runningIdx = nextModules.findIndex((m) => m.status === 'running');

      if (runningIdx === -1) {
        return {
          ...scan,
          status: 'completed',
          pagesTested: scan.pagesDiscovered,
          issuesFound: 4,
        };
      }

      const current = nextModules[runningIdx];
      const nextProg = Math.min(100, current.progress + 35);
      current.progress = nextProg;

      if (nextProg >= 100) {
        current.status = 'completed';
        current.summary = 'Simulated module checks finished';
        if (runningIdx + 1 < nextModules.length) {
          nextModules[runningIdx + 1].status = 'running';
          nextModules[runningIdx + 1].progress = 20;
          nextModules[runningIdx + 1].summary = 'Running simulated checks...';
        }
      }

      const allDone = nextModules.every((m) => m.status === 'completed');
      return {
        ...scan,
        modules: nextModules,
        pagesTested: Math.min(scan.pagesDiscovered, scan.pagesTested + 2),
        status: allDone ? 'completed' : 'running',
        issuesFound: allDone ? 4 : scan.issuesFound,
      };
    });
  }, [simTick, activeScan?.id]);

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
    { time: activeScan.startedAt, msg: `Initialized simulated audit session ${activeScan.id}` },
    { time: '+00:04', msg: `Discovered ${activeScan.pagesDiscovered} candidate routes on ${activeScan.websiteDomain}` },
    ...activeScan.modules
      .filter((m) => m.status !== 'pending')
      .map((m, idx) => ({
        time: `+00:${10 + idx * 6}`,
        msg: `${m.label}: ${m.status === 'completed' ? 'Completed simulated checks' : m.summary}`,
      })),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
            {activeScan.status === 'completed'
              ? 'Website audit preview ready.'
              : 'Website audit in progress.'}
          </h1>
          <p className="mt-1 text-sm text-[#687A76]">
            Monitor module execution, page discovery, and captured viewport previews.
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

      {/* Explicit Mock Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBEFE6] bg-[#F6FCFA] px-4 py-3 text-xs text-[#172522]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#167F70]" />
        <span>
          <strong>Simulated Demo Scan:</strong> Progress and events shown here are mocked on the
          frontend to demonstrate the Live Scan experience. No live crawl is occurring against{' '}
          <span className="font-mono">{activeScan.websiteUrl}</span>.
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
            <p className="text-xs text-[#687A76]">Overall simulated progress</p>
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
            <h3 className="font-display text-base font-semibold text-[#172522]">Page Discovery</h3>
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
              Live Activity Feed (Simulated)
            </h3>
            <div className="mt-4 space-y-3 max-h-64 overflow-y-auto pr-1">
              {feedEvents.map((ev, i) => (
                <div key={i} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#167F70]" />
                  <span className="font-mono text-[11px] text-[#687A76] shrink-0">{ev.time}</span>
                  <span className="text-[#172522]">{ev.msg}</span>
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
