import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Globe,
  Clock,
  ArrowRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { backendApi } from '@/services/backendApi';
import { Finding, ScanActivityEvent, ScanPageRecord, ViewportOption } from '@/types';
import { SeverityBadge, StatusBadge } from '@/components/ui/Badges';
import { ScanProgressCard } from '@/components/app/ScanProgressCard';
import { ScreenshotPreview } from '@/components/app/ScreenshotPreview';
import { DestructiveButton, PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

export const LiveScanPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { scans, findings, cancelScan } = useApp();
  const [scanPages, setScanPages] = useState<ScanPageRecord[]>([]);
  const [scanPagesError, setScanPagesError] = useState('');
  const [activityEvents, setActivityEvents] = useState<ScanActivityEvent[]>([]);
  const [activityError, setActivityError] = useState('');
  const [activityClock, setActivityClock] = useState(Date.now());
  const [selectedViewport, setSelectedViewport] = useState<ViewportOption>('desktop');
  const [selectedScreenshotPage, setSelectedScreenshotPage] = useState('');
  const [screenshotMode, setScreenshotMode] = useState<'current' | 'baseline' | 'diff'>('current');
  const activityLogRef = useRef<HTMLDivElement>(null);

  const requestedId = searchParams.get('scanId');
  const activeScan = scans.find((s) => s.id === requestedId) ?? scans[0];
  const activeScanId = activeScan?.id;
  const activeScanStatus = activeScan?.status;
  const activePagesTested = activeScan?.pagesTested ?? 0;
  const activeScanFindings = findings.filter(
    (finding) => finding.scanId === activeScanId
  );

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

  useEffect(() => {
    if (!activeScanId) {
      setActivityEvents([]);
      setActivityError('');
      return;
    }

    let cancelled = false;
    let timer: number | undefined;
    const shouldPoll = activeScanStatus === 'queued' || activeScanStatus === 'running';

    const refreshActivity = async () => {
      try {
        const events = await backendApi.getScanActivity(activeScanId);
        if (!cancelled) {
          setActivityEvents(events);
          setActivityError('');
          setActivityClock(Date.now());
        }
      } catch (error) {
        if (!cancelled) {
          setActivityError(
            error instanceof Error ? error.message : 'Could not load scan activity.'
          );
        }
      }

      if (!cancelled && shouldPoll) {
        timer = window.setTimeout(() => void refreshActivity(), 1000);
      }
    };

    void refreshActivity();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [activeScanId, activeScanStatus]);

  useEffect(() => {
    if (activityLogRef.current) {
      activityLogRef.current.scrollTop = activityLogRef.current.scrollHeight;
    }
  }, [activityEvents]);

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

  const activeModules = activeScan.modules.filter((module) => module.enabled);
  const overallProgress = Math.round(
    activeModules.reduce((acc, module) => acc + module.progress, 0) /
      Math.max(1, activeModules.length)
  );

  const feedEvents = [
    ...activeModules
      .map((module) => ({
        status: module.status,
        label: module.label,
        msg: module.summary,
      })),
  ];
  const latestActivity = activityEvents[activityEvents.length - 1];
  const activityElapsedSeconds =
    latestActivity?.kind === 'started'
      ? Math.max(0, Math.floor((activityClock - Date.parse(latestActivity.createdAt)) / 1000))
      : null;

  const renderFinding = (finding: Finding) => (
    <Link
      key={finding.id}
      to={`/app/findings/${finding.id}`}
      className="block rounded-xl border border-[#E5EFEB] bg-white p-3 transition-colors hover:border-[#A7E9DC]"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-[#172522]">{finding.title}</p>
        <SeverityBadge severity={finding.severity} />
      </div>
      <p className="mt-1 text-xs text-[#687A76]">{finding.pageUrl}</p>
      <p className="mt-2 text-xs leading-relaxed text-[#4D605C]">{finding.description}</p>
    </Link>
  );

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
          <Link to={`/app/findings?scanId=${activeScan.id}`}>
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

      {/* Module Progress Cards */}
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
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-base font-semibold text-[#172522]">
                Live Scan Activity
              </h3>
              {(activeScan.status === 'queued' || activeScan.status === 'running') && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#167F70]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#167F70]" />
                  {activityElapsedSeconds === null
                    ? 'Live · 1s updates'
                    : `Working · ${activityElapsedSeconds}s`}
                </span>
              )}
            </div>
            <div
              ref={activityLogRef}
              aria-live="polite"
              className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1"
            >
              {activityEvents.length > 0 ? (
                activityEvents.map((event) => (
                  <div key={event.id} className="flex items-start gap-2.5 text-xs">
                    {event.kind === 'warning' ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E45C64]" />
                    ) : event.kind === 'completed' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#167F70]" />
                    ) : event.kind === 'started' ? (
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#167F70]" />
                    ) : (
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#687A76]" />
                    )}
                    <time
                      className="font-mono text-[11px] text-[#687A76] shrink-0"
                      dateTime={event.createdAt}
                    >
                      {new Date(event.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </time>
                    <span className="text-[#172522]">{event.message}</span>
                  </div>
                ))
              ) : (
                feedEvents.map((event) => (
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
                ))
              )}
              {activityError && (
                <p role="alert" className="text-xs text-[#9E2A31]">
                  Could not refresh the activity feed: {activityError}
                </p>
              )}
            </div>
          </div>

          <section
            aria-live="polite"
            aria-labelledby="live-findings-heading"
            className="rounded-[20px] border border-[#E5EFEB] bg-white p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="live-findings-heading"
                className="font-display text-base font-semibold text-[#172522]"
              >
                Live Findings
              </h3>
              <span className="rounded-full border border-[#E5EFEB] bg-[#F6FCFA] px-2.5 py-0.5 text-[11px] font-medium text-[#167F70]">
                {activeScanFindings.length}
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {activeScanFindings.length > 0 ? (
                activeScanFindings.map(renderFinding)
              ) : (
                <p className="text-xs text-[#687A76]">
                  {activeScan.status === 'running' || activeScan.status === 'queued'
                    ? 'New findings will appear here as the scan checks each page.'
                    : 'No findings were reported by this scan.'}
                </p>
              )}
            </div>
          </section>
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
