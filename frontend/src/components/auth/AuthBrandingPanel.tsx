import React from 'react';
import { Bug, BrainCircuit, Wrench, ShieldCheck, Check } from 'lucide-react';

/**
 * Right-side split-screen branding panel for authentication screens.
 * Uses only illustrative conceptual cards (no fabricated scan results or metrics).
 */
export const AuthBrandingPanel: React.FC = () => {
  return (
    <div className="relative hidden lg:flex flex-col justify-between overflow-hidden border-l border-[#E5EFEB] bg-[#F6FCFA] p-12 xl:p-16">
      {/* Subtle grid background pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'linear-gradient(to right, #E5EFEB 1px, transparent 1px), linear-gradient(to bottom, #E5EFEB 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Soft mint/aqua corner accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#A7E9DC]/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[#5ED6C1]/25 blur-3xl"
      />

      <div className="relative z-10 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#CBEFE6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#167F70] shadow-sm">
          <ShieldCheck className="h-3.5 w-3.5" />
          Developer-Controlled Auditing
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#687A76]">
          Illustrative Preview
        </span>
      </div>

      {/* Illustrative Website Testing & Debugging Diagram */}
      <div className="relative z-10 my-auto py-8">
        <div className="mx-auto max-w-md space-y-4">
          {/* Card 1: Bug Detection */}
          <div className="rounded-2xl border border-[#E5EFEB] bg-white p-4 shadow-card">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DDF8F1] text-[#167F70]">
                <Bug className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#172522]">1. Automated Detection</p>
                <p className="text-[11px] text-[#687A76]">
                  Functional, UI &amp; Visual, Security, and Accessibility checks
                </p>
              </div>
              <span className="rounded-full border border-[#E5EFEB] bg-[#F6FCFA] px-2 py-0.5 text-[10px] font-medium text-[#687A76]">
                Concept
              </span>
            </div>
          </div>

          {/* Connector */}
          <div className="mx-auto h-4 w-[2px] bg-[#A7E9DC]" aria-hidden="true" />

          {/* Card 2: AI Investigation */}
          <div className="rounded-2xl border border-[#A7E9DC] bg-white p-4 shadow-soft">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5ED6C1] text-[#172522]">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#172522]">2. AI Investigation</p>
                <p className="text-[11px] text-[#687A76]">
                  Evidence-based root-cause analysis and clear explanations
                </p>
              </div>
            </div>
          </div>

          {/* Connector */}
          <div className="mx-auto h-4 w-[2px] bg-[#A7E9DC]" aria-hidden="true" />

          {/* Card 3: Illustrative Repair Fragment */}
          <div className="rounded-2xl border border-[#E5EFEB] bg-white p-4 shadow-card">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6FCFA] border border-[#DDF8F1] text-[#167F70]">
                <Wrench className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#172522]">3. Developer-Approved Repair</p>
                <p className="text-[11px] text-[#687A76]">
                  Repair prompt export or isolated GitHub review branch
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-[#E5EFEB] bg-[#FAFDFC] px-3 py-2 font-mono text-[11px] space-y-1">
              <div className="text-[#8F2830]">- aria-label missing on icon button</div>
              <div className="flex items-center gap-1.5 text-[#167F70]">
                <Check className="h-3 w-3 shrink-0" />
                <span>+ aria-label added · awaiting approval</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Headline & Supporting Copy */}
      <div className="relative z-10 max-w-md">
        <h2 className="font-display text-2xl xl:text-3xl font-bold tracking-tight text-[#172522]">
          Build Better Websites. Ship With Confidence.
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#687A76]">
          Detect issues, investigate with AI, and repair your website with confidence.
        </p>
      </div>
    </div>
  );
};
