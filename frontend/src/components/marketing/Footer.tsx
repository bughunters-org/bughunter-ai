import React from 'react';
import { Link } from 'react-router-dom';
import { Github, Mail, BookOpen, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-[#E5EFEB] bg-white">
      <div className="mx-auto max-w-[1240px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4">
            <BrandLogo showTagline />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#687A76]">
              AI-powered autonomous website testing and developer-controlled repair platform.
              Identify hidden bugs, inspect root causes, and verify fixes with confidence.
            </p>
            <div className="mt-5 flex items-center gap-3">
              <a
                href="#documentation"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] text-[#687A76] hover:border-[#5ED6C1] hover:text-[#172522] transition-colors"
                aria-label="Documentation"
              >
                <BookOpen className="h-4 w-4" />
              </a>
              <Link
                to="/app/github"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] text-[#687A76] hover:border-[#5ED6C1] hover:text-[#172522] transition-colors"
                aria-label="GitHub Integration"
              >
                <Github className="h-4 w-4" />
              </Link>
              <a
                href="mailto:hello@bughunter.ai"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] text-[#687A76] hover:border-[#5ED6C1] hover:text-[#172522] transition-colors"
                aria-label="Contact BugHunter AI"
              >
                <Mail className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Product */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172522]">
              Product
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[#687A76]">
              <li><a href="#features" className="hover:text-[#172522]">Overview</a></li>
              <li><a href="#how-it-works" className="hover:text-[#172522]">How It Works</a></li>
              <li><a href="#ai-repair" className="hover:text-[#172522]">AI Repair Modes</a></li>
              <li><Link to="/app" className="hover:text-[#172522]">Workspace App</Link></li>
            </ul>
          </div>

          {/* Testing Modules */}
          <div className="lg:col-span-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172522]">
              Testing Modules
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[#687A76]">
              <li><a href="#testing" className="hover:text-[#172522]">Functional Testing</a></li>
              <li><a href="#testing" className="hover:text-[#172522]">UI & Visual Testing</a></li>
              <li><a href="#testing" className="hover:text-[#172522]">Security Testing</a></li>
              <li><a href="#testing" className="hover:text-[#172522]">Accessibility Testing</a></li>
              <li><a href="#investigation" className="hover:text-[#172522]">AI Investigation</a></li>
            </ul>
          </div>

          {/* Resources & Legal */}
          <div className="lg:col-span-3" id="documentation">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172522]">
              Resources & Legal
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[#687A76]">
              <li><Link to="/app/new-scan" className="hover:text-[#172522]">Documentation</Link></li>
              <li><Link to="/app/github" className="hover:text-[#172522]">GitHub Workflow Guide</Link></li>
              <li><a href="mailto:support@bughunter.ai" className="hover:text-[#172522]">Contact</a></li>
              <li><a href="#privacy" onClick={(e) => e.preventDefault()} className="hover:text-[#172522]">Privacy Policy</a></li>
              <li><a href="#terms" onClick={(e) => e.preventDefault()} className="hover:text-[#172522]">Terms of Service</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#E5EFEB] pt-7 sm:flex-row sm:items-center">
          <p className="text-xs text-[#687A76]">
            © {new Date().getFullYear()} BugHunter AI. All rights reserved.
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs text-[#687A76]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#167F70]" />
            <span>Controlled testing & developer-approved workflows</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
