import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Globe, Clock, ArrowRight, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { backendApi } from '@/services/backendApi';
import { ScanPageRecord, ViewportOption } from '@/types';
import { StatusBadge } from '@/components/ui/Badges';
import { ScanProgressCard } from '@/components/app/ScanProgressCard';
import { ScreenshotPreview } from '@/components/app/ScreenshotPreview';
import { DestructiveButton, PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

export const LiveScanPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { scans, cancelScan } = useApp();
  const [scanPages, setScanPages] = useState<ScanPageRecord[]>([]);
  const [scanPagesError, setScanPagesError] = useState('');
  const [selectedViewport, setSelectedViewport] = useState<ViewportOption>('desktop');
  const [selectedScreenshotPage, setSelectedScreenshotPage] = useState('');
  const [screenshotMode, setScreenshotMode] = useState<'current' | 'baseline' | 'diff'>('current');

  const requestedId = searchParams.get('scanId');
  const activeScan = scans.find((s) => s.id === requestedId) ?? scans[0];
  const activeScanId = activeScan?.id;
  const activeScanStatus = activeScan?.status;
  const activePagesTested = activeScan?.pagesTested ?? 0;

  useEffect(() => {
    setSelectedViewport(activeScan?.viewports[0] ?? 'desktop');
    setSelectedScreenshotPage('');
    setScreenshotMode('current');
  }, [activeScanId]);

  useEffect(() => {
    if (!activeScanId) {
      setScanPages([]);
      setScanPagesError('');
      return;
    }
    let cancelled = false;
    backendApi
      .listScanPages(activeScanId)
      .then((pages) => {
        if (!cancelled) {
          setScanPages(pages);
          setScanPagesError('');
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setScanPagesError(
            error instanceof Error ? error.message : 'Could not load rendered screenshots.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeScanId, activeScanStatus, activePagesTested]);

  const screenshotPages = scanPages.filter((scanPage) =>
    scanPage.screenshots.some((screenshot) => screenshot.viewport === selectedViewport)
  );
  const screenshotPage =
    screenshotPages.find((scanPage) => scanPage.pageUrl === selectedScreenshotPage) ??
    screenshotPages[0];
  const selectedScreenshot = screenshotPage?.screenshots.find(
    (screenshot) => screenshot.viewport === selectedViewport
  );
  const screenshotSrc =
    screenshotMode === 'baseline'
      ? selectedScreenshot?.baselineUrl
      : screenshotMode === 'diff'
        ? selectedScreenshot?.diffUrl
        : selectedScreenshot?.url;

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

  const isCancelled = activeScan.rawStatus === 'cancelled';
  const isFailed = activeScan.status === 'failed' && !isCancelled;

  const pageHeading = (() => {
    const noun =
      activeScan.targetType === 'upload'
        ? 'Source scan'
        : activeScan.targetType === 'github'
          ? 'Repository scan'
          : 'Website scan';
    if (activeScan.status === 'completed') return `${noun} completed.`;
    if (isCancelled) return `${noun} cancelled.`;
    if (isFailed) return `${noun} failed.`;
    return activeScan.targetType === 'upload'
      ? 'Source analysis in progress.'
      : activeScan.targetType === 'github'
        ? 'Repository analysis in progress.'
        : 'Website audit in progress.';
  })();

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
            {pageHeading}
          </h1>
          <p className="mt-1 text-sm text-[#687A76]">
            {isFailed
              ? 'The scan stopped before completion. Review the error details below or retry the scan.'
              : isCancelled
                ? 'This scan was cancelled before completion.'
                : 'Monitor analysis progress and review any findings detected by the backend.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {(activeScan.status === 'queued' || activeScan.status === 'running') && (
            <DestructiveButton
              type="button"
              size="sm"
              onClick={() => void cancelScan(activeScan.id)}
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel Scan
            </DestructiveButton>
          )}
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
            className={
              activeScan.status === 'failed'
                ? 'h-full rounded-full bg-[#E45C64] transition-all duration-500'
                : 'h-full rounded-full bg-gradient-to-r from-[#5ED6C1] to-[#167F70] transition-all duration-500'
            }
            style={{ width: `${overallProgress}%` }}
          />
        </div>

        {(isFailed || isCancelled) && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F6CED1] bg-[#FDF4F5] px-4 py-3 text-xs text-[#9E2A31]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E45C64]" />
            <div>
              <p className="font-semibold">
                {isCancelled ? 'Scan cancelled' : 'Scan failed'}
              </p>
              <p className="mt-0.5 text-[#7A3237]">
                {activeScan.errorMessage ||
                  (isCancelled
                    ? 'The scan was cancelled before completion.'
                    : 'An unexpected error interrupted this scan.')}
              </p>
            </div>
          </div>
        )}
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
                  {event.status === 'failed' ? (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E45C64]" />
                  ) : event.status === 'pending' ? (
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#687A76]" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#167F70]" />
                  )}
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
        <div className="lg:col-span-7 space-y-6">
          {scanPagesError && (
            <div
              role="alert"
              className="rounded-xl border border-[#F2C6C9] bg-[#FFF7F7] px-4 py-3 text-xs text-[#8F242B]"
            >
              Could not load browser captures: {scanPagesError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Screenshot viewport">
              {activeScan.viewports.map((viewport) => (
                <button
                  key={viewport}
                  type="button"
                  aria-pressed={selectedViewport === viewport}
                  onClick={() => {
                    setSelectedViewport(viewport);
                    setScreenshotMode('current');
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    selectedViewport === viewport
                      ? 'border-[#167F70] bg-[#EDFBF7] text-[#167F70]'
                      : 'border-[#E5EFEB] bg-white text-[#687A76] hover:border-[#A7E9DC]'
                  }`}
                >
                  {viewport}
                </button>
              ))}
            </div>
            {screenshotPages.length > 1 && (
              <label className="flex items-center gap-2 text-xs text-[#687A76]">
                Page
                <select
                  value={screenshotPage?.pageUrl ?? ''}
                  onChange={(event) => {
                    setSelectedScreenshotPage(event.target.value);
                    setScreenshotMode('current');
                  }}
                  className="max-w-[260px] rounded-lg border border-[#E5EFEB] bg-white px-2.5 py-1.5 text-xs text-[#172522]"
                >
                  {screenshotPages.map((page) => (
                    <option key={page.id} value={page.pageUrl}>
                      {page.pageTitle || page.pageUrl}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {([
              ['current', 'Current'],
              ['baseline', 'Previous baseline'],
              ['diff', 'Pixel diff'],
            ] as const).map(([mode, label]) => {
              const disabled =
                mode === 'baseline'
                  ? !selectedScreenshot?.baselineUrl
                  : mode === 'diff'
                    ? !selectedScreenshot?.diffUrl
                    : !selectedScreenshot?.url;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  aria-pressed={screenshotMode === mode}
                  onClick={() => setScreenshotMode(mode)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    screenshotMode === mode
                      ? 'bg-[#172522] text-white'
                      : 'border border-[#E5EFEB] bg-white text-[#687A76] hover:border-[#A7E9DC]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
            {selectedScreenshot?.changedPercent !== undefined && (
              <span className="ml-auto text-[11px] text-[#687A76]">
                {selectedScreenshot.changedPercent.toFixed(2)}% pixels changed
              </span>
            )}
          </div>
          <ScreenshotPreview
            title={
              screenshotPage?.pageTitle ||
              screenshotPage?.pageUrl ||
              `Rendered preview — ${activeScan.websiteDomain}`
            }
            src={screenshotSrc}
            viewport={selectedViewport}
            placeholderNote={
              activeScan.targetType !== 'website'
                ? 'Browser captures are available for live website scans; source archives remain static analysis only.'
                : activeScan.status === 'running' || activeScan.status === 'queued'
                  ? 'Waiting for the browser to render this page and viewport.'
                  : 'No screenshot was captured for this page and viewport.'
            }
          />
          <p className="text-[11px] leading-relaxed text-[#687A76]">
            {selectedScreenshot?.baselineScanId
              ? 'Pixel diff compares this capture with the latest completed scan of the same page and viewport. Dynamic content can create expected differences.'
              : selectedScreenshot
                ? 'This is the first saved capture for this page and viewport; it becomes the baseline for later scans.'
                : 'Responsive checks run in Chromium. Screenshots are retained for up to the first 10 crawled pages.'}
          </p>

          {scanPages.length > 0 && (
            <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5">
              <h3 className="font-display text-base font-semibold text-[#172522]">
                {activeScan.targetType === 'website' ? 'Scanned Pages' : 'Analyzed Files'} (
                {scanPages.length})
              </h3>
              <div className="mt-3 max-h-60 overflow-y-auto divide-y divide-[#E5EFEB]">
                {scanPages.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <span className="truncate font-mono text-[#172522]">{p.pageUrl}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {p.httpStatus && (
                        <span className="text-[#687A76]">HTTP {p.httpStatus}</span>
                      )}
                      <span className="text-[#687A76]">{p.issuesCount} issues</span>
                      <StatusBadge status={p.status} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
