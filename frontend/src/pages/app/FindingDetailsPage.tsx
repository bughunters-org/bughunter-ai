import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Terminal,
  Network,
  FileCode2,
  BrainCircuit,
  Wrench,
  GitBranch,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { backendApi } from '@/services/backendApi';
import { SeverityBadge, StatusBadge } from '@/components/ui/Badges';
import { ScreenshotPreview } from '@/components/app/ScreenshotPreview';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';
import { FindingStatus } from '@/types';
import { CATEGORY_LABELS } from '@/utils/format';

export const FindingDetailsPage: React.FC = () => {
  const { findingId } = useParams<{ findingId: string }>();
  const navigate = useNavigate();
  const { findings, createRepairFromFinding, regenerateInvestigation, updateFindingStatus } =
    useApp();
  const [tempScreenshotUrl, setTempScreenshotUrl] = useState<string | null>(null);

  const finding = findings.find((f) => f.id === findingId) ?? findings[0];
  const findingScanId = finding?.scanId;
  const findingViewport = finding?.viewport;

  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;
    if (!findingScanId || !findingViewport) {
      setTempScreenshotUrl(null);
      return;
    }
    backendApi
      .fetchTemporaryScreenshotObjectUrl(findingScanId, findingViewport)
      .then((url) => {
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        currentUrl = url;
        setTempScreenshotUrl(url);
      })
      .catch(() => {
        if (active) setTempScreenshotUrl(null);
      });
    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [findingScanId, findingViewport]);

  if (!finding) {
    return (
      <div className="rounded-2xl border border-[#E5EFEB] bg-white p-8 text-center">
        <p className="text-sm text-[#687A76]">Finding not found.</p>
      </div>
    );
  }

  const handleGeneratePrompt = async () => {
    const repair = await createRepairFromFinding(finding, 'prompt');
    if (repair) navigate(`/app/repair-prompt?findingId=${finding.id}`);
  };

  const handleCreateGitHubRepair = async () => {
    const repair = await createRepairFromFinding(finding, 'github');
    if (repair) navigate(`/app/github-repair?repairId=${repair.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/findings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#687A76] hover:text-[#172522]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Findings
        </Link>
        <div className="flex items-center gap-2 text-xs text-[#687A76]">
          <span className="font-mono">{finding.id}</span>
          <span>·</span>
          <span>Scan {finding.scanId}</span>
        </div>
      </div>

      {/* Spacious Two-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN — Confirmed Evidence */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#EDFBF7] border border-[#CBEFE6] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#167F70]">
                {finding.detectionSource === 'ai_recommendation'
                  ? 'AI UX Recommendation'
                  : 'Confirmed Observed Evidence'}
              </span>
              {finding.viewport && (
                <span className="rounded-full border border-[#E5EFEB] bg-[#F6FCFA] px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#687A76]">
                  {finding.viewport}
                </span>
              )}
              <SeverityBadge severity={finding.severity} />
              <StatusBadge status={finding.status} />
              <select
                aria-label="Update finding status"
                value={finding.status}
                onChange={(e) => updateFindingStatus(finding.id, e.target.value as FindingStatus)}
                className="ml-auto h-7 rounded-lg border border-[#E5EFEB] bg-white px-2 text-xs font-medium text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
              >
                <option value="open">Open</option>
                <option value="investigating">Investigating</option>
                <option value="repair_ready">Repair Ready</option>
                <option value="verified">Verified</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </div>

            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#172522]">
              {finding.title}
            </h1>

            <div className="flex flex-wrap gap-4 text-xs text-[#687A76]">
              <span>
                Category:{' '}
                <strong className="text-[#172522]">{CATEGORY_LABELS[finding.category]}</strong>
              </span>
              <span>
                Affected URL:{' '}
                <strong className="font-mono text-[#172522]">{finding.pageUrl}</strong>
              </span>
            </div>

            <p className="text-sm leading-relaxed text-[#687A76]">{finding.description}</p>

            <div className="rounded-2xl border border-[#E5EFEB] bg-[#F6FCFA] p-4">
              <p className="text-xs font-semibold text-[#172522]">Evidence Summary</p>
              <p className="mt-1 text-xs leading-relaxed text-[#687A76]">
                {finding.confirmedEvidence.summary}
              </p>
            </div>

            {finding.confirmedEvidence.sourceFile && (
              <div className="flex items-center gap-2 rounded-xl border border-[#E5EFEB] px-3.5 py-2.5 font-mono text-xs text-[#172522]">
                <FileCode2 className="h-4 w-4 text-[#167F70]" />
                <span>
                  {finding.confirmedEvidence.sourceFile}
                  {finding.confirmedEvidence.lineNumber
                    ? `:${finding.confirmedEvidence.lineNumber}`
                    : ''}
                </span>
              </div>
            )}
          </div>

          {/* Screenshot */}
          <ScreenshotPreview
            title={finding.confirmedEvidence.screenshotPlaceholderLabel}
            src={tempScreenshotUrl ?? undefined}
            viewport={finding.viewport ?? 'desktop'}
          />

          {/* Browser Console Logs */}
          <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#167F70]" />
              <h2 className="font-display text-sm font-semibold text-[#172522]">
                Browser Console Logs
              </h2>
            </div>
            <div className="rounded-xl border border-[#E5EFEB] bg-[#FAFDFC] p-3.5 font-mono text-xs space-y-1.5 overflow-x-auto">
              {finding.confirmedEvidence.consoleLogs.map((log, i) => (
                <div key={i} className="text-[#172522]">
                  {log}
                </div>
              ))}
            </div>
          </div>

          {/* Network Information */}
          {finding.confirmedEvidence.networkInfo && (
            <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Network className="h-4 w-4 text-[#167F70]" />
                <h2 className="font-display text-sm font-semibold text-[#172522]">
                  Network Information
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-xl bg-[#F6FCFA] p-3">
                  <span className="text-[#687A76]">Method</span>
                  <p className="mt-0.5 font-mono font-semibold text-[#172522]">
                    {finding.confirmedEvidence.networkInfo.method}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6FCFA] p-3">
                  <span className="text-[#687A76]">Status</span>
                  <p className="mt-0.5 font-mono font-semibold text-[#172522]">
                    {finding.confirmedEvidence.networkInfo.status}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F6FCFA] p-3 col-span-2">
                  <span className="text-[#687A76]">Endpoint ({finding.confirmedEvidence.networkInfo.durationMs}ms)</span>
                  <p className="mt-0.5 truncate font-mono font-semibold text-[#172522]">
                    {finding.confirmedEvidence.networkInfo.url}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN — AI-Generated Hypothesis */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-[20px] border border-[#A7E9DC] bg-white p-6 shadow-soft space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DDF8F1] px-3 py-1 text-xs font-semibold text-[#167F70]">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Generated Hypothesis
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#167F70]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {finding.confidence}% confidence
              </span>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#687A76]">
                Probable Cause
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#172522]">
                {finding.aiHypothesis.probableCause}
              </p>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#687A76]">
                Impact
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#687A76]">
                {finding.aiHypothesis.impact}
              </p>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#687A76]">
                Recommended Solution
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#172522]">
                {finding.aiHypothesis.recommendedSolution}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3 text-xs text-[#687A76]">
              {finding.aiHypothesis.confidenceNote}
            </div>

            {/* Repair Options & Actions */}
            <div className="space-y-2.5 border-t border-[#E5EFEB] pt-4">
              <PrimaryButton
                type="button"
                pill={false}
                className="w-full justify-center"
                onClick={handleCreateGitHubRepair}
              >
                <GitBranch className="h-4 w-4" />
                Create GitHub Repair
              </PrimaryButton>

              <SecondaryButton
                type="button"
                pill={false}
                className="w-full justify-center"
                onClick={handleGeneratePrompt}
              >
                <Wrench className="h-4 w-4" />
                Generate Repair Prompt
              </SecondaryButton>

              <div className="grid grid-cols-2 gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  pill={false}
                  onClick={() => regenerateInvestigation(finding.id)}
                >
                  <BrainCircuit className="h-3.5 w-3.5" />
                  Investigate with AI
                </SecondaryButton>
                <Link to={`/app/investigation?findingId=${finding.id}`}>
                  <SecondaryButton type="button" size="sm" pill={false} className="w-full">
                    Open Workspace
                  </SecondaryButton>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
