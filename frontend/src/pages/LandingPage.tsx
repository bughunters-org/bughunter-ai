import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  LayoutGrid,
  ShieldAlert,
  EyeOff,
  Globe,
  ScanSearch,
  BrainCircuit,
  CheckCircle2,
  MousePointerClick,
  PanelsTopLeft,
  ShieldCheck,
  Accessibility,
  Terminal,
  GitBranch,
  ArrowRight,
  Lock,
  GitPullRequest,
  Box,
  History,
  Check,
  FileCode2,
  Sparkles,
} from 'lucide-react';
import { Navbar } from '@/components/marketing/Navbar';
import { Footer } from '@/components/marketing/Footer';
import { HeroSection } from '@/components/marketing/HeroSection';
import { FeatureCard } from '@/components/ui/Cards';
import { StepTimeline, TimelineStep } from '@/components/ui/StepTimeline';
import { LaptopMockup, MobileMockup } from '@/components/mockups/DeviceMockups';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';
import { useAuth } from '@/context/AuthContext';

const TECH_STACK = [
  { name: 'Playwright', desc: 'Browser automation' },
  { name: 'GitHub', desc: 'Branch & PR workflows' },
  { name: 'Gemini', desc: 'AI investigation' },
  { name: 'OWASP', desc: 'Security standards' },
  { name: 'Lighthouse', desc: 'Web quality audits' },
  { name: 'axe-core', desc: 'Accessibility engine' },
];

const HOW_IT_WORKS_STEPS: TimelineStep[] = [
  {
    stepNumber: '1',
    title: 'Submit Website',
    description: 'Enter your website URL and optionally connect your GitHub repository.',
    icon: Globe,
  },
  {
    stepNumber: '2',
    title: 'Automated Testing',
    description: 'BugHunter AI scans eligible pages across five testing categories.',
    icon: ScanSearch,
  },
  {
    stepNumber: '3',
    title: 'AI Investigation',
    description: 'AI analyzes collected evidence and identifies probable causes.',
    icon: BrainCircuit,
  },
  {
    stepNumber: '4',
    title: 'Repair & Verify',
    description: 'Generate repair suggestions or approve a GitHub patch and rerun relevant tests.',
    icon: CheckCircle2,
  },
];

const GITHUB_WORKFLOW_STAGES = [
  'Detect issue',
  'Generate proposed code patch',
  'Create separate repair branch',
  'Review and approve changes',
  'Run tests and create pull request',
];

export const LandingPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const firstScanTo = isAuthenticated
    ? '/app/new-scan'
    : '/signup?redirect=%2Fapp%2Fnew-scan';
  const explorePlatformTo = isAuthenticated ? '/app' : '/login';

  return (
    <div className="min-h-screen bg-white text-[#172522]">
      <Navbar />

      <main>
        {/* SECTION 2 — Hero */}
        <HeroSection />

        {/* SECTION 3 — Trust / Technology Strip */}
        <section className="border-y border-[#E5EFEB] bg-white py-12">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <p className="text-center text-xs font-semibold uppercase tracking-[0.16em] text-[#687A76]">
              Built for modern web development.
            </p>
            <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {TECH_STACK.map((tech) => (
                <div
                  key={tech.name}
                  className="flex flex-col items-center justify-center rounded-2xl border border-[#E5EFEB] bg-[#F6FCFA]/40 px-4 py-4 text-center transition-colors hover:border-[#CBEFE6]"
                >
                  <span className="font-display text-sm font-semibold tracking-tight text-[#435450]">
                    {tech.name}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#7D8F8B]">{tech.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 4 — Problem Statement */}
        <section id="features" className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full border border-[#DDF8F1] bg-[#F6FCFA] px-3 py-1 text-xs font-semibold text-[#167F70]">
                Why Automated Auditing Matters
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                Your website can look perfect and still be broken.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#687A76]">
                Hidden functional issues, visual inconsistencies, security risks and accessibility
                problems can affect your users without being immediately visible.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <FeatureCard
                title="Broken Functionality"
                description="Buttons, navigation, forms and interactions may fail."
                icon={AlertCircle}
              />
              <FeatureCard
                title="Visual Issues"
                description="Layout problems, overflow, overlapping elements and inconsistent styling."
                icon={LayoutGrid}
              />
              <FeatureCard
                title="Security Risks"
                description="Misconfigurations, exposed secrets and vulnerable dependencies."
                icon={ShieldAlert}
              />
              <FeatureCard
                title="Accessibility Gaps"
                description="Missing labels, contrast issues and keyboard navigation problems."
                icon={EyeOff}
              />
            </div>
          </div>
        </section>

        {/* SECTION 5 — How BugHunter AI Works */}
        <section id="how-it-works" className="border-y border-[#E5EFEB] bg-[#F6FCFA]/65 py-20 sm:py-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full border border-[#CBEFE6] bg-white px-3 py-1 text-xs font-semibold text-[#167F70]">
                Workflow
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                From website URL to verified repair.
              </h2>
            </div>

            <div className="mt-14">
              <StepTimeline steps={HOW_IT_WORKS_STEPS} />
            </div>
          </div>
        </section>

        {/* SECTION 6 — Five Testing Categories */}
        <section id="testing" className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full border border-[#DDF8F1] bg-[#F6FCFA] px-3 py-1 text-xs font-semibold text-[#167F70]">
                Five Testing Categories
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                Everything your website needs to be checked.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-6">
              <FeatureCard
                className="lg:col-span-2"
                accent="mint"
                title="Functional Testing"
                description="Discover broken links, failed interactions, form issues, JavaScript errors and failed network requests."
                icon={MousePointerClick}
              />
              <FeatureCard
                className="lg:col-span-2"
                accent="white"
                title="UI & Visual Testing"
                description="Identify layout problems, text clipping, overlapping elements, responsive issues and visual inconsistencies."
                icon={PanelsTopLeft}
              />
              <FeatureCard
                className="lg:col-span-2"
                accent="mint"
                title="Security Testing"
                description="Check security headers, configuration issues, exposed secrets and vulnerable dependencies where source access is available."
                icon={ShieldCheck}
              />
              <FeatureCard
                className="lg:col-span-3"
                accent="white"
                title="Accessibility Testing"
                description="Detect missing labels, missing alternative text, contrast issues and accessibility violations."
                icon={Accessibility}
              />
              <FeatureCard
                className="lg:col-span-3"
                accent="mint"
                title="AI Investigation"
                description="Turn collected findings into understandable explanations, probable root causes and actionable repair suggestions."
                icon={BrainCircuit}
              />
            </div>
          </div>
        </section>

        {/* SECTION 7 — AI Investigation */}
        <section id="investigation" className="border-y border-[#E5EFEB] bg-[#F6FCFA]/55 py-20 sm:py-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBEFE6] bg-white px-3 py-1 text-xs font-semibold text-[#167F70]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Evidence-Driven AI Analysis
                </span>
                <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                  Not just detecting bugs. Understanding them.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-[#687A76]">
                  BugHunter AI uses collected test evidence to investigate issues, explain probable
                  causes, identify affected files when repository access is available, and suggest
                  possible fixes.
                </p>

                <ul className="mt-7 space-y-3">
                  {[
                    'Evidence-based investigation',
                    'Severity classification',
                    'Probable root-cause analysis',
                    'Developer-friendly explanations',
                    'Suggested code changes',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-3 text-sm font-medium text-[#172522]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#DDF8F1] text-[#167F70]">
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Abstract AI Investigation Workflow Illustration */}
              <div className="lg:col-span-6">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45 }}
                  className="rounded-[22px] border border-[#CBEFE6] bg-white p-6 shadow-card"
                >
                  <div className="flex items-center justify-between border-b border-[#E5EFEB] pb-3.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#167F70]">
                      Conceptual Investigation Flow
                    </span>
                    <span className="rounded-full bg-[#F6FCFA] border border-[#E5EFEB] px-2.5 py-0.5 text-[11px] font-medium text-[#687A76]">
                      Illustrative Workflow
                    </span>
                  </div>

                  {/* Connected Nodes */}
                  <div className="mt-5 space-y-3.5">
                    <div className="flex items-center gap-3 rounded-2xl border border-[#E5EFEB] bg-[#F6FCFA] p-3.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E5EFEB] text-[#167F70]">
                        <ScanSearch className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#172522]">1. Collected Evidence Node</p>
                        <p className="text-[11px] text-[#687A76]">
                          DOM state, console trace, network status &amp; viewport snapshot
                        </p>
                      </div>
                    </div>

                    <div className="mx-auto h-4 w-[2px] bg-[#A7E9DC]" />

                    <div className="flex items-center gap-3 rounded-2xl border border-[#A7E9DC] bg-[#EDFBF7] p-3.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#5ED6C1] text-[#172522]">
                        <BrainCircuit className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#172522]">2. AI Root-Cause Hypothesis</p>
                        <p className="text-[11px] text-[#687A76]">
                          Correlates runtime failure with component or header configuration
                        </p>
                      </div>
                    </div>

                    <div className="mx-auto h-4 w-[2px] bg-[#A7E9DC]" />

                    {/* Abstract Code-Diff Fragment */}
                    <div className="rounded-2xl border border-[#E5EFEB] bg-[#FAFDFC] p-3.5">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[#687A76]">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[#172522]">
                          <FileCode2 className="h-3.5 w-3.5 text-[#167F70]" />
                          Illustrative patch fragment
                        </span>
                        <span>Pending review</span>
                      </div>
                      <div className="space-y-1 font-mono text-[11px]">
                        <div className="rounded bg-[#FDF1F2] px-2 py-0.5 text-[#8F2830]">
                          - const value = payload.discount.amount;
                        </div>
                        <div className="rounded bg-[#EDF9F4] px-2 py-0.5 text-[#134E3A]">
                          + const value = payload.discount?.amount ?? 0;
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 8 — AI Repair Modes */}
        <section id="ai-repair" className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full border border-[#DDF8F1] bg-[#F6FCFA] px-3 py-1 text-xs font-semibold text-[#167F70]">
                Two Flexible Repair Workflows
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                Choose how you want to fix it.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-7 lg:grid-cols-2">
              {/* Card A */}
              <div className="flex flex-col justify-between rounded-[22px] border border-[#E5EFEB] bg-white p-7 sm:p-8 shadow-card">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6FCFA] border border-[#DDF8F1] text-[#167F70]">
                    <Terminal className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-bold text-[#172522]">
                    AI Repair Prompt
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#687A76]">
                    Get a detailed, ready-to-use repair prompt for your preferred coding assistant.
                  </p>
                  <ul className="mt-6 space-y-3">
                    {[
                      'Root-cause explanation',
                      'Suggested solution',
                      'Code examples where possible',
                      'Copyable repair prompt',
                      'Works without GitHub integration',
                    ].map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5 text-sm text-[#172522]">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#21A67A]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Link to="/app/repair-prompt">
                    <SecondaryButton className="w-full sm:w-auto">
                      Explore Prompt Repair
                      <ArrowRight className="h-4 w-4" />
                    </SecondaryButton>
                  </Link>
                </div>
              </div>

              {/* Card B — Subtly Highlighted */}
              <div className="relative flex flex-col justify-between rounded-[22px] border-2 border-[#5ED6C1] bg-gradient-to-b from-[#F6FCFA] to-white p-7 sm:p-8 shadow-soft">
                <span className="absolute right-6 top-6 rounded-full bg-[#DDF8F1] px-3 py-1 text-xs font-semibold text-[#167F70]">
                  Branch-Safe Automation
                </span>
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5ED6C1] text-[#172522]">
                    <GitBranch className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-bold text-[#172522]">
                    Automatic GitHub Repair
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#687A76]">
                    Generate code changes on a separate branch and review them before approval.
                  </p>
                  <ul className="mt-6 space-y-3">
                    {[
                      'GitHub repository integration',
                      'Separate repair branch',
                      'Code diff preview',
                      'Developer approval',
                      'Isolated testing',
                      'Pull request workflow',
                      'Repair history',
                    ].map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5 text-sm text-[#172522]">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#167F70]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Link to="/app/github-repair">
                    <PrimaryButton className="w-full sm:w-auto">
                      Explore GitHub Repair
                      <ArrowRight className="h-4 w-4" />
                    </PrimaryButton>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 9 — GitHub Repair Workflow */}
        <section className="border-y border-[#E5EFEB] bg-[#F6FCFA]/60 py-20 sm:py-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                Your code. Your approval. Your control.
              </h2>
              <p className="mt-3 text-sm font-medium text-[#167F70]">
                BugHunter AI never needs to push unapproved repairs directly to your production branch.
              </p>
            </div>

            {/* 5-Stage Visual Timeline */}
            <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {GITHUB_WORKFLOW_STAGES.map((stage, idx) => (
                <div
                  key={stage}
                  className="relative flex flex-col rounded-2xl border border-[#E5EFEB] bg-white p-5 shadow-[0_2px_8px_rgba(23,37,34,0.03)]"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#DDF8F1] text-xs font-bold text-[#167F70]">
                    {idx + 1}
                  </span>
                  <p className="mt-3 text-sm font-semibold text-[#172522]">{stage}</p>
                </div>
              ))}
            </div>

            {/* Illustrative Code Diff */}
            <div className="mx-auto mt-10 max-w-3xl overflow-hidden rounded-[18px] border border-[#CBEFE6] bg-white shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EFEB] bg-[#F6FCFA] px-4 py-3">
                <div className="flex items-center gap-2 font-mono text-xs text-[#172522]">
                  <GitPullRequest className="h-4 w-4 text-[#167F70]" />
                  <span>branch: bughunter/illustrative-repair-example</span>
                </div>
                <span className="rounded-full border border-[#CBEFE6] bg-[#DDF8F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#167F70]">
                  Illustrative Example
                </span>
              </div>
              <div className="overflow-x-auto p-4 font-mono text-xs leading-6">
                <div className="px-2 text-[#687A76]">
                  {'  <button type="button" onClick={openSearchModal}'}
                </div>
                <div className="rounded bg-[#FDF1F2] px-2 text-[#8F2830]">
                  {'-   className="icon-btn">'}
                </div>
                <div className="rounded bg-[#EDF9F4] px-2 text-[#134E3A]">
                  {'+   aria-label="Search site" className="icon-btn">'}
                </div>
                <div className="px-2 text-[#687A76]">
                  {'    <SearchIcon aria-hidden="true" />'}
                </div>
                <div className="px-2 text-[#687A76]">{'  </button>'}</div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 10 — Product Preview (Blank Replaceable Device Screens) */}
        <section className="relative overflow-hidden bg-[#F6FCFA] py-20 sm:py-28">
          {/* Subtle decorative mint shapes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 top-12 h-72 w-72 rounded-full bg-[#A7E9DC]/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-[#5ED6C1]/20 blur-3xl"
          />

          <div className="relative mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full border border-[#CBEFE6] bg-white px-3 py-1 text-xs font-semibold text-[#167F70]">
                Workspace Preview
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                Your entire website audit in one workspace.
              </h2>
            </div>

            <div className="relative mx-auto mt-14 max-w-[840px] pr-4 sm:pr-10 md:pr-14">
              <LaptopMockup className="w-full" />
              <div className="absolute -bottom-3 right-0 sm:right-1 md:-right-4 z-10 w-[26%] max-w-[205px] min-w-[100px]">
                <MobileMockup className="w-full" />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 11 — Security & Developer Control */}
        <section className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                Automation with developer control.
              </h2>
              <p className="mt-3 text-base text-[#687A76]">
                Designed around controlled testing, explicit approvals and transparent repair
                workflows.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <FeatureCard
                title="Authorized Testing"
                description="Scans begin only after explicit ownership or authorization confirmation for the target website."
                icon={Lock}
              />
              <FeatureCard
                title="Protected GitHub Workflow"
                description="Proposed patches target dedicated repair branches rather than pushing unreviewed edits to production."
                icon={GitPullRequest}
              />
              <FeatureCard
                title="Isolated Code Execution"
                description="Verification runs stay scoped to isolated review environments and targeted test checks."
                icon={Box}
              />
              <FeatureCard
                title="Evidence & Repair History"
                description="Every finding, hypothesis, diff preview and verification run remains traceable in one audit log."
                icon={History}
              />
            </div>
          </div>
        </section>

        {/* SECTION 12 — Final CTA */}
        <section className="bg-white pb-20 sm:pb-24">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-[28px] bg-mint-gradient px-6 py-14 text-center sm:px-12 sm:py-16 shadow-soft">
              <div className="relative z-10 mx-auto max-w-2xl">
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#172522] sm:text-4xl">
                  Ready to hunt down website bugs?
                </h2>
                <p className="mt-4 text-base text-[#172522]/80">
                  Start with a website URL. Discover what needs attention. Let AI help you
                  investigate and repair.
                </p>
                <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
                  <Link to={firstScanTo} className="w-full sm:w-auto">
                    <PrimaryButton
                      size="lg"
                      className="w-full sm:w-auto bg-[#172522] text-white hover:bg-[#243834] active:bg-[#101A18] shadow-md"
                    >
                      Start Your First Scan
                      <ArrowRight className="h-4 w-4" />
                    </PrimaryButton>
                  </Link>
                  <Link to={explorePlatformTo} className="w-full sm:w-auto">
                    <SecondaryButton size="lg" className="w-full sm:w-auto bg-white/95">
                      Explore the Platform
                    </SecondaryButton>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};
