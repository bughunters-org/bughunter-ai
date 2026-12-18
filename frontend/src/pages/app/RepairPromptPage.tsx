import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy, Check, RefreshCw, Info, Code2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

export const RepairPromptPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { findings, repairs, addToast } = useApp();

  const initialId = searchParams.get('findingId') ?? findings[0]?.id ?? '';
  const [selectedId, setSelectedId] = useState(initialId);
  const [promptSeed, setPromptSeed] = useState(1);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const finding = findings.find((f) => f.id === selectedId) ?? findings[0];
  const repair = finding
    ? repairs.find((item) => item.findingId === finding.id && item.mode === 'prompt')
    : undefined;
  const sourceGroundedPatch = repair?.sourceContextAvailable ? repair.patchDiff : undefined;

  const promptText = useMemo(() => {
    if (!finding) return '';
    const diffSnippet = sourceGroundedPatch
      ? sourceGroundedPatch
      : finding.aiHypothesis.diffLines
      ? finding.aiHypothesis.diffLines
          .map((l) => `${l.type === 'added' ? '+' : l.type === 'removed' ? '-' : ' '} ${l.content}`)
          .join('\n')
      : '// No source-grounded patch is available. Connect the repository containing the affected source file to generate one.';

    return [
      `# BugHunter AI — Proposed Repair Prompt (v${promptSeed})`,
      ``,
      `## Target Finding`,
      `- ID: ${finding.id} (Scan ${finding.scanId})`,
      `- Title: ${finding.title}`,
      `- Affected URL: ${finding.pageUrl}`,
      finding.confirmedEvidence.sourceFile
        ? `- Observed File: ${finding.confirmedEvidence.sourceFile}:${finding.confirmedEvidence.lineNumber ?? ''}`
        : `- Observed File: Not linked (inspect route handler / UI component)`,
      ``,
      `## Confirmed Evidence`,
      `${finding.confirmedEvidence.summary}`,
      ``,
      `## Probable Cause (AI Hypothesis)`,
      finding.aiHypothesis.status === 'completed'
        ? finding.aiHypothesis.probableCause
        : 'No separate AI investigation has been generated for this finding.',
      ``,
      `## Requested Fix`,
      repair?.promptText ?? finding.aiHypothesis.recommendedSolution,
      ``,
      `## AI Repair Explanation`,
      repair?.promptText ?? 'Generate a repair to receive a source-specific explanation.',
      ``,
      `## Illustrative Code Context`,
      '```diff',
      diffSnippet,
      '```',
      ``,
      `## Verification`,
      `After applying the repair, re-run relevant functional, visual, security, or accessibility checks against ${finding.pageUrl}.`,
    ].join('\n');
  }, [finding, promptSeed, repair, sourceGroundedPatch]);

  const suggestedCodeText = useMemo(() => {
    if (!finding) return '';
    if (sourceGroundedPatch) return sourceGroundedPatch;
    if (finding.aiHypothesis.suggestedCode) return finding.aiHypothesis.suggestedCode;
    if (finding.aiHypothesis.diffLines) {
      return finding.aiHypothesis.diffLines
        .filter((l) => l.type !== 'removed')
        .map((l) => l.content)
        .join('\n');
    }
    return '// No direct source snippet available without connected repository access.';
  }, [finding, sourceGroundedPatch]);

  if (!finding) return null;

  const handleCopyPrompt = () => {
    navigator.clipboard?.writeText(promptText);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
    addToast({ title: 'Repair prompt copied', variant: 'success' });
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(suggestedCodeText);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
    addToast({ title: 'Suggested code copied', variant: 'success' });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
            Generate your repair prompt.
          </h1>
          <p className="mt-1 text-sm text-[#687A76]">
            Export a structured, copyable prompt for your coding assistant without requiring GitHub
            integration.
          </p>
        </div>

        <select
          aria-label="Select finding"
          value={finding.id}
          onChange={(e) => setSelectedId(e.target.value)}
          className="h-10 max-w-xs rounded-xl border border-[#E5EFEB] bg-white px-3 text-xs font-medium text-[#172522]"
        >
          {findings.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id} — {f.title.slice(0, 44)}
            </option>
          ))}
        </select>
      </div>

      {/* Summary Details */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#687A76]">
            Problem Description
          </p>
          <h2 className="mt-1.5 text-sm font-semibold text-[#172522]">{finding.title}</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#687A76]">{finding.description}</p>
        </div>

        <div className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#687A76]">
            Probable Cause &amp; Suggested Fix
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#172522]">
            {finding.aiHypothesis.status === 'completed'
              ? finding.aiHypothesis.probableCause
              : 'No separate AI investigation has been generated for this finding.'}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#167F70]">
            Fix: {repair?.promptText ?? finding.aiHypothesis.recommendedSolution}
          </p>
        </div>
      </div>

      {repair && (
        <section className="rounded-[18px] border border-[#E5EFEB] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#687A76]">
            Generated Repair
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#172522]">
            {repair.promptText || 'No repair explanation was returned.'}
          </p>
          {sourceGroundedPatch ? (
            <pre className="mt-4 overflow-x-auto rounded-xl bg-[#172522] p-4 text-xs leading-relaxed text-[#E5EFEB]">
              {sourceGroundedPatch}
            </pre>
          ) : repair.sourceContextAvailable ? (
            <p className="mt-3 text-xs text-[#687A76]">
              The relevant source excerpt was provided to the AI, but it did not return a valid
              patch for that file.
            </p>
          ) : (
            <p className="mt-3 text-xs text-[#687A76]">
              No source-grounded patch was generated. Connect the repository containing the
              affected source file to request a specific code change.
            </p>
          )}
          {repair.sourceContextAvailable && (
            <p className="mt-3 text-xs text-[#687A76]">
              A bounded, credential-redacted source excerpt was sent to the configured AI provider
              for this repair.
            </p>
          )}
        </section>
      )}

      {/* Large Copyable Prompt Area */}
      <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#172522]">
            Copyable Repair Prompt
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <PrimaryButton type="button" size="sm" pill={false} onClick={handleCopyPrompt}>
              {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedPrompt ? 'Copied Prompt' : 'Copy Prompt'}
            </PrimaryButton>
            <SecondaryButton type="button" size="sm" pill={false} onClick={handleCopyCode}>
              {copiedCode ? <Check className="h-3.5 w-3.5 text-[#21A67A]" /> : <Code2 className="h-3.5 w-3.5" />}
              {copiedCode ? 'Copied Code' : 'Copy Suggested Code'}
            </SecondaryButton>
            <SecondaryButton
              type="button"
              size="sm"
              pill={false}
              onClick={() => {
                setPromptSeed((s) => s + 1);
                addToast({ title: 'Repair prompt refreshed', variant: 'info' });
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Prompt
            </SecondaryButton>
          </div>
        </div>

        <textarea
          readOnly
          aria-label="Generated repair prompt"
          value={promptText}
          rows={15}
          className="w-full rounded-2xl border border-[#E5EFEB] bg-[#FAFDFC] p-4 font-mono text-xs leading-6 text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
        />

        <div className="flex items-start gap-2.5 rounded-xl border border-[#CBEFE6] bg-[#F6FCFA] px-4 py-3 text-xs text-[#172522]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#167F70]" />
          <span>
            This is a proposed repair. Apply it in your coding environment and rerun the relevant
            tests to verify the result.
          </span>
        </div>
      </div>
    </div>
  );
};
