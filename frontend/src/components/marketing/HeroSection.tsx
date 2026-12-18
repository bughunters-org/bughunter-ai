import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles, ShieldCheck, GitPullRequest } from 'lucide-react';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';
import { LaptopMockup, MobileMockup } from '@/components/mockups/DeviceMockups';
import { useAuth } from '@/context/AuthContext';
import laptopScreenshot from './laptop.jpg';
import phoneScreenshot from './phone.jpg';

export const HeroSection: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const scrollToFeatures = () => {
    document.querySelector('#features')?.scrollIntoView({ behavior: 'smooth' });
  };
  const startTestingTo = isAuthenticated
    ? '/app/new-scan'
    : '/login?redirect=%2Fapp%2Fnew-scan';

  return (
    <section
      id="home"
      className="relative overflow-hidden bg-white pt-12 pb-20 sm:pt-16 sm:pb-28 lg:pt-20"
    >
      {/* Subtle mint/aqua atmospheric glow inspired by Reference Image 2 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[220px] h-[540px] bg-hero-glow"
      />

      <div className="relative mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        {/* Centered Hero Copy */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="mx-auto max-w-3xl text-center"
        >
          {/* Announcement Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[#CBEFE6] bg-[#F6FCFA] px-3.5 py-1.5 shadow-sm">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF8F1] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#167F70]">
              <Sparkles className="h-3 w-3" />
              AI
            </span>
            <span className="text-[11px] font-semibold tracking-wider text-[#172522]">
              AI-POWERED WEBSITE TESTING &amp; REPAIR
            </span>
          </div>

          {/* Main Headline */}
          <h1 className="mt-6 font-display text-4xl font-bold tracking-tight text-[#172522] sm:text-5xl lg:text-[62px] lg:leading-[1.08]">
            Find Website Bugs.
            <br />
            <span className="bg-gradient-to-r from-[#167F70] via-[#26A792] to-[#5ED6C1] bg-clip-text text-transparent">
              Fix Them With AI.
            </span>
          </h1>

          {/* Supporting Description */}
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#687A76] sm:text-[18px]">
            Automatically test your website, uncover hidden issues, investigate their root causes,
            and generate developer-approved repairs — all from one platform.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <Link to={startTestingTo} className="w-full sm:w-auto">
              <PrimaryButton size="lg" className="w-full sm:w-auto">
                Start Testing
                <ArrowRight className="h-4 w-4" />
              </PrimaryButton>
            </Link>
            <SecondaryButton
              type="button"
              size="lg"
              onClick={scrollToFeatures}
              className="w-full sm:w-auto"
            >
              Explore Features
            </SecondaryButton>
          </div>

          {/* Trust Statement */}
          <p className="mt-4 text-xs font-medium tracking-wide text-[#687A76]">
            One platform. Five testing categories. Smarter repairs.
          </p>
        </motion.div>

        {/* Hero Device Mockups — Blank Replaceable Screens */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.12, ease: 'easeOut' }}
          className="relative mx-auto mt-14 max-w-[980px] sm:mt-16"
        >
          {/* Flanking subtle floating info cards outside device screens (Ref Image 2 style) */}
          <div className="hidden xl:flex absolute -left-10 top-14 z-20 items-center gap-3 rounded-2xl border border-[#E5EFEB] bg-white/95 px-4 py-3 shadow-card backdrop-blur-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DDF8F1] text-[#167F70]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-[#172522]">5 Testing Modules</p>
              <p className="text-[11px] text-[#687A76]">Functional, UI, Security, A11y &amp; AI</p>
            </div>
          </div>

          <div className="hidden xl:flex absolute -right-10 top-10 z-20 items-center gap-3 rounded-2xl border border-[#E5EFEB] bg-white/95 px-4 py-3 shadow-card backdrop-blur-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6FCFA] border border-[#DDF8F1] text-[#167F70]">
              <GitPullRequest className="h-4 w-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-[#172522]">Developer-Controlled</p>
              <p className="text-[11px] text-[#687A76]">Branch review before merge</p>
            </div>
          </div>

          {/* Main Centered Laptop + Overlapping Right Mobile */}
          <div className="relative mx-auto w-full max-w-[820px] pr-4 sm:pr-10 md:pr-14">
            <LaptopMockup screenshotSrc={laptopScreenshot} className="w-full" />

            {/* Overlapping Mobile Mockup on Right */}
            <div className="absolute -bottom-3 right-0 sm:right-1 md:-right-4 z-10 w-[26%] max-w-[205px] min-w-[100px]">
              <MobileMockup screenshotSrc={phoneScreenshot} className="w-full" />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
