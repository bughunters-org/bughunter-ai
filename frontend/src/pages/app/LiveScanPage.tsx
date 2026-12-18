import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Globe, Clock, ArrowRight, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { backendApi, ScanStreamEvent } from '@/services/backendApi';
import { ScanPageRecord, ViewportOption } from '@/types';
import { StatusBadge } from '@/components/ui/Badges';
import { ScanProgressCard } from '@/components/app/ScanProgressCard';
import { ScreenshotPreview } from '@/components/app/ScreenshotPreview';
import { DestructiveButton, PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

interface LivePreviewFrame {
  dataUrl: string;
  pageUrl: string;
  annotated: boolean;
  findingsCount: number;
}

interface LiveFeedEntry {
  key: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  label: string;
  msg: string;
}

export const LiveScanPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { scans, cancelScan, refreshBackendData } = useApp();
  const [scanPages, setScanPages] = useState<ScanPageRecord[]>([]);
  const [liveStatusMessage, setLiveStatusMessage] = useState<string | null>(null);
  const [liveViewport, setLiveViewport] = useState<ViewportOption | null>(null);
  const [selectedViewport, setSelectedViewport] = useState<ViewportOption>('desktop');
  const [liveProgress, setLiveProgress] = useState<{
    progress?: number;
    pagesTested?: number;
    pagesDiscovered?: number;
    pagesSkipped?: number;
  } | null>(null);
  const [streamEvents, setStreamEvents] = useState<LiveFeedEntry[]>([]);
  const [previews, setPreviews] = useState<Partial<Record<ViewportOption, LivePreviewFrame>>>({});
  const objectUrlsRef = useRef<string[]>([]);

  const requestedId = searchParams.get('scanId');
  const activeScan = scans.find((s) => s.id === requestedId) ?? scans[0];
  const activeScanId = activeScan?.id;
  const activeScanStatus = activeScan?.status;
  const activePagesTested = activeScan?.pagesTested ?? 0;
  const defaultViewport = activeScan?.viewports[0] ?? 'desktop';

  useEffect(() => {
    setLiveStatusMessage(null);
    setLiveViewport(null);
    setSelectedViewport(defaultViewport);
    setLiveProgress(null);
    setStreamEvents([]);
    setPreviews({});
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current = [];
  }, [activeScanId, defaultViewport]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!activeScanId) {
      setScanPages([]);
      return;
    }
    let cancelled = false;
    backendApi
      .listScanPages(activeScanId)
      .then((pages) => {
        if (!cancelled) setScanPages(pages);
      })
      .catch(() => {
        if (!cancelled) setScanPages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeScanId, activeScanStatus, activePagesTested]);

  useEffect(() => {
    if (!activeScanId) return;
    const controller = new AbortController();

    const pushEvent = (entry: LiveFeedEntry) => {
      setStreamEvents((prev) => {
        const next = [entry, ...prev.filter((item) => item.key !== entry.key)];
        return next.slice(0, 20);
      });
    };

    const handleEvent = (event: ScanStreamEvent) => {
      const data = event.data ?? {};
      if (event.type === 'scan_started') {
        setLiveStatusMessage('Scan initialized. Preparing browser audit...');
        pushEvent({
          key: `sse-${event.id}`,
          status: 'running',
          label: 'Scan Initialized',
          msg: `Target ${String(data.website_url ?? '')}`,
        });
      } else if (event.type === 'browser_status') {
        const msg = String(data.message ?? '');
        const vp = data.viewport as ViewportOption | undefined;
        if (msg) setLiveStatusMessage(msg);
        if (vp) setLiveViewport(vp);
        pushEvent({
          key: `sse-${event.id}`,
          status: 'running',
          label: vp ? `Browser (${vp})` : 'Browser',
          msg,
        });
      } else if (event.type === 'viewport_started') {
        const vp = data.viewport as ViewportOption | undefined;
        if (vp) {
          setLiveViewport(vp);
          setSelectedViewport(vp);
        }
      } else if (event.type === 'screenshot_preview') {
        const vp = data.viewport as ViewportOption | undefined;
        const dataUrl = typeof data.image_data_url === 'string' ? data.image_data_url : null;
        if (vp && dataUrl) {
          setPreviews((prev) => ({
            ...prev,
            [vp]: {
              dataUrl,
              pageUrl: String(data.page_url ?? ''),
              annotated: Boolean(data.annotated),
              findingsCount: Number(data.findings_count ?? 0),
            },
          }));
          setSelectedViewport(vp);
        }
      } else if (event.type === 'finding_detected') {
        const title = String(data.title ?? 'Issue detected');
        const vp = data.viewport ? ` [${String(data.viewport)}]` : '';
        pushEvent({
          key: `sse-${event.id}`,
          status: 'completed',
          label: `${String(data.severity ?? 'issue').toUpperCase()}${vp}`,
          msg: title,
        });
        void refreshBackendData();
      } else if (event.type === 'scan_progress') {
        setLiveProgress({
          progress: typeof data.progress === 'number' ? data.progress : undefined,
          pagesTested: typeof data.pages_tested === 'number' ? data.pages_tested : undefined,
          pagesDiscovered:
            typeof data.pages_discovered === 'number' ? data.pages_discovered : undefined,
          pagesSkipped: typeof data.pages_skipped === 'number' ? data.pages_skipped : undefined,
        });
      } else if (
        event.type === 'scan_completed' ||
        event.type === 'scan_failed' ||
        event.type === 'scan_cancelled'
      ) {
        setLiveStatusMessage(null);
        setLiveViewport(null);
        setLiveProgress({
          progress: typeof data.progress === 'number' ? data.progress : undefined,
          pagesTested: typeof data.pages_tested === 'number' ? data.pages_tested : undefined,
          pagesDiscovered:
            typeof data.pages_discovered === 'number' ? data.pages_discovered : undefined,
          pagesSkipped: typeof data.pages_skipped === 'number' ? data.pages_skipped : undefined,
        });
        pushEvent({
          key: `sse-${event.id}`,
          status: event.type === 'scan_completed' ? 'completed' : 'failed',
          label: 'Scan Status',
          msg:
            event.type === 'scan_completed'
              ? 'Audit completed cleanly.'
              : String(data.error_message ?? data.message ?? 'Scan stopped.'),
        });
        void refreshBackendData();
      }
    };

    void backendApi.subscribeScanEvents(activeScanId, handleEvent, controller.signal, () => {
      void refreshBackendData();
    });

    return () => {
      controller.abort();
    };
  }, [activeScanId, refreshBackendData]);

  useEffect(() => {
    if (!activeScanId || previews[selectedViewport]) return;
    let cancelled = false;
    backendApi
      .fetchTemporaryScreenshotObjectUrl(activeScanId, selectedViewport)
      .then((objectUrl) => {
        if (!objectUrl) return;
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        objectUrlsRef.current.push(objectUrl);
        setPreviews((prev) => ({
          ...prev,
          [selectedViewport]: {
            dataUrl: objectUrl,
            pageUrl: activeScan?.websiteUrl ?? '',
            annotated: true,
            findingsCount: activeScan?.issuesFound ?? 0,
          },
        }));
      })
      .catch(() => {
        // Temporary capture unavailable/expired; keep blank placeholder
      });
    return () => {
      cancelled = true;
    };
  }, [activeScanId, selectedViewport, previews, activeScan?.websiteUrl, activeScan?.issuesFound]);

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

  const moduleProgress = Math.round(
    activeScan.modules.reduce((acc, m) => acc + m.progress, 0) /
      Math.max(1, activeScan.modules.length)
  );
  const overallProgress =
    activeScan.status === 'completed'
      ? 100
      : (liveProgress?.progress ?? moduleProgress);
  const displayPagesDiscovered = liveProgress?.pagesDiscovered ?? activeScan.pagesDiscovered;
  const displayPagesTested = liveProgress?.pagesTested ?? activeScan.pagesTested;
  const displayPagesSkipped = liveProgress?.pagesSkipped ?? activeScan.pagesSkipped;
  const activePreview = previews[selectedViewport];

  const feedEvents: LiveFeedEntry[] = [
    ...streamEvents,
    ...activeScan.modules.map((module) => ({
      key: `mod-${module.category}`,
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
              {liveStatusMessage && (activeScan.status === 'queued' || activeScan.status === 'running') && (
                <span className="inline-flex items-center gap-1.5 text-[#167F70] font-medium">
                  {liveViewport ? `[${liveViewport}] ` : ''}
                  {liveStatusMessage}
                </span>
              )}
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
                <p className="text-xl font-bold text-[#172522]">{displayPagesDiscovered}</p>
                <p className="text-[11px] text-[#687A76]">Discovered</p>
              </div>
              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3 text-center">
                <p className="text-xl font-bold text-[#167F70]">{displayPagesTested}</p>
                <p className="text-[11px] text-[#687A76]">Tested</p>
              </div>
              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3 text-center">
                <p className="text-xl font-bold text-[#687A76]">{displayPagesSkipped}</p>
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
                <div key={event.key} className="flex items-start gap-2.5 text-xs">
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
          {activeScan.viewports.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeScan.viewports.map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setSelectedViewport(vp)}
                  className={
                    selectedViewport === vp
                      ? 'rounded-full border border-[#167F70] bg-[#DDF8F1] px-3 py-1 text-xs font-semibold capitalize text-[#167F70]'
                      : 'rounded-full border border-[#E5EFEB] bg-white px-3 py-1 text-xs font-medium capitalize text-[#687A76] hover:text-[#172522]'
                  }
                >
                  {vp}
                  {previews[vp] ? ` (${previews[vp]?.findingsCount ?? 0})` : ''}
                </button>
              ))}
            </div>
          )}

          <ScreenshotPreview
            title={`Captured Viewport Preview — ${activeScan.websiteDomain}`}
            src={activePreview?.dataUrl}
            viewport={selectedViewport}
            placeholderNote="Live Playwright screenshots stream here temporarily during website visual audits."
          />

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
