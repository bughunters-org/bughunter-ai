import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  RefreshCw,
  Copy,
  Check,
  Wrench,
  Sparkles,
  FileSearch,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';
import { SeverityBadge } from '@/components/ui/Badges';
import { CodeDiffViewer } from '@/components/app/CodeDiffViewer';
import { CATEGORY_LABELS } from '@/utils/format';

export const InvestigationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { findings, regenerateInvestigation, addToast } = useApp();

  const initialId = searchParams.get('findingId') ?? findings[0]?.id ?? '';
  const [selectedId, setSelectedId] = useState(initialId);
  const [copiedExp, setCopiedExp] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const finding = findings.find((f) => f.id === selectedId) ?? findings[0];

  if (!finding) {
    return (
      <div className="rounded-2xl border border-[#E5EFEB] bg-white p-8 text-center text-sm text-[#687A76]">
        No findings available to investigate.
      </div>
    );
  }

  const handleCopyExplanation = () => {
    const text = [
      `Finding: ${finding.title} (${finding.id})`,
      `Probable Root Cause: ${finding.aiHypothesis.probableCause}`,
      `Impact: ${finding.aiHypothesis.impact}`,
      `Recommended Solution: ${finding.aiHypothesis.recommendedSolution}`,
    ].join('\n\n');
    navigator.clipboard?.writeText(text);
    setCopiedExp(true);
    setTimeout(() => setCopiedExp(false), 1800);
    addToast({ title: 'Explanation copied to clipboard', variant: 'success' });
  };

  const handleCopyPrompt = () => {
    const prompt = `Investigate and fix ${finding.id}: "${finding.title}" on ${finding.pageUrl}.\n\nConfirmed evidence: ${finding.confirmedEvidence.summary}\nSuggested fix: ${finding.aiHypothesis.recommendedSolution}`;
    navigator.clipboard?.writeText(prompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
    addToast({ title: 'Repair prompt copied to clipboard', variant: 'success' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
            AI investigation.
          </h1>
          <p className="mt-1 text-sm text-[#687A76]">
            Structured analysis separating confirmed audit evidence from AI root-cause hypotheses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select finding to investigate"
            value={finding.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-10 max-w-xs rounded-xl border border-[#E5EFEB] bg-white px-3 text-xs font-medium text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
          >
            {findings.map((f) => (
              <option key={f.id} value={f.id}>
                {f.id} — {f.title.slice(0, 48)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-[18px] border border-[#E5EFEB] bg-white p-4">
        <SecondaryButton
          type="button"
          size="sm"
          pill={false}
          onClick={() => regenerateInvestigation(finding.id)}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Generate Again
        </SecondaryButton>
        <SecondaryButton type="button" size="sm" pill={false} onClick={handleCopyExplanation}>
          {copiedExp ? <Check className="h-3.5 w-3.5 text-[#21A67A]" /> : <Copy className="h-3.5 w-3.5" />}
          Copy Explanation
        </SecondaryButton>
        <SecondaryButton type="button" size="sm" pill={false} onClick={handleCopyPrompt}>
          {copiedPrompt ? <Check className="h-3.5 w-3.5 text-[#21A67A]" /> : <Copy className="h-3.5 w-3.5" />}
          Copy Repair Prompt
        </SecondaryButton>
        <div className="sm:ml-auto">
          <PrimaryButton
            type="button"
            size="sm"
            pill={false}
            onClick={() => navigate(`/app/repair-prompt?findingId=${finding.id}`)}
          >
            <Wrench className="h-3.5 w-3.5" />
            Open AI Repair
          </PrimaryButton>
        </div>
      </div>

      {/* 7 Structured Investigation Sections + Code Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Original Finding */}
          <section className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
                1. Original Finding
              </span>
              <SeverityBadge severity={finding.severity} />
            </div>
            <h2 className="mt-2 font-display text-lg font-semibold text-[#172522]">
              {finding.title}
            </h2>
            <p className="mt-1 text-xs text-[#687A76]">
              {CATEGORY_LABELS[finding.category]} · <span className="font-mono">{finding.pageUrl}</span>
            </p>
          </section>

          {/* 2. Collected Evidence */}
          <section className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
              2. Collected Evidence (Confirmed)
            </span>
            <p className="mt-2 text-sm text-[#172522]">{finding.confirmedEvidence.summary}</p>
            <div className="mt-3 rounded-xl border border-[#E5EFEB] bg-[#FAFDFC] p-3 font-mono text-xs text-[#172522] space-y-1">
              {finding.confirmedEvidence.consoleLogs.map((log, idx) => (
                <div key={idx}>{log}</div>
              ))}
            </div>
          </section>

          {/* 3. Investigation Process */}
          <section className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
              3. Investigation Process
            </span>
            <ul className="mt-2.5 space-y-2">
              {finding.aiHypothesis.investigationSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-[#172522]">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DDF8F1] text-[11px] font-bold text-[#167F70]">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 4. Probable Root Cause */}
          <section className="rounded-[18px] border border-[#CBEFE6] bg-[#F6FCFA] p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#167F70]" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#167F70]">
                4. Probable Root Cause (AI Hypothesis)
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#172522]">
              {finding.aiHypothesis.probableCause}
            </p>
          </section>

          {/* 5. Impact Assessment */}
          <section className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
              5. Impact Assessment
            </span>
            <p className="mt-2 text-sm leading-relaxed text-[#172522]">
              {finding.aiHypothesis.impact}
            </p>
          </section>

          {/* 6. Recommended Solution */}
          <section className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
              6. Recommended Solution
            </span>
            <p className="mt-2 text-sm leading-relaxed text-[#172522]">
              {finding.aiHypothesis.recommendedSolution}
            </p>
          </section>
        </div>

        {/* Right Column: Confidence + Code Preview Panel */}
        <div className="lg:col-span-5 space-y-5">
          {/* 7. Confidence Level */}
          <section className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
              7. Confidence Level
            </span>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-display text-3xl font-bold text-[#172522]">
                {finding.confidence}%
              </span>
              <span className="text-xs font-medium text-[#167F70]">
                {finding.confirmedEvidence.sourceFile
                  ? 'With sample source context'
                  : 'DOM & network evidence only'}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5EFEB]">
              <div
                className="h-full rounded-full bg-[#5ED6C1]"
                style={{ width: `${finding.confidence}%` }}
              />
            </div>
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[#687A76]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#167F70]" />
              <span>{finding.aiHypothesis.confidenceNote}</span>
            </p>
          </section>

          {/* Code Preview Panel */}
          {finding.aiHypothesis.diffLines ? (
            <CodeDiffViewer
              filePath={finding.aiHypothesis.filePath}
              lines={finding.aiHypothesis.diffLines}
              label="Proposed Change"
            />
          ) : (
            <div className="rounded-[18px] border border-dashed border-[#CBEFE6] bg-[#F6FCFA] p-6 text-center">
              <FileSearch className="mx-auto h-8 w-8 text-[#167F70]" />
              <h3 className="mt-3 text-sm font-semibold text-[#172522]">
                Source Repository Not Attached
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#687A76]">
                BugHunter AI will not fabricate source code without repository access. Connect a
                GitHub repository to inspect exact file context and generate code diffs.
              </p>
              <Link to="/app/github" className="mt-4 inline-block">
                <SecondaryButton size="sm" pill={false}>
                  Configure GitHub Repository
                </SecondaryButton>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
