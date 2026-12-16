import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Bug } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { FindingsTable } from '@/components/app/FindingsTable';
import { FilterDropdown } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Severity } from '@/types';

export const FindingsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { findings } = useApp();

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [pageFilter, setPageFilter] = useState('all');
  const [scanFilter, setScanFilter] = useState(searchParams.get('scanId') ?? 'all');
  const [statusFilter, setStatusFilter] = useState('all');

  const uniquePages = useMemo(
    () => Array.from(new Set(findings.map((f) => f.pageUrl))),
    [findings]
  );
  const uniqueScans = useMemo(
    () => Array.from(new Set(findings.map((f) => f.scanId))),
    [findings]
  );

  const severityCounts = useMemo(() => {
    const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    findings.forEach((f) => {
      counts[f.severity] += 1;
    });
    return counts;
  }, [findings]);

  const filtered = useMemo(() => {
    return findings.filter((f) => {
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (pageFilter !== 'all' && f.pageUrl !== pageFilter) return false;
      if (scanFilter !== 'all' && f.scanId !== scanFilter) return false;
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !f.title.toLowerCase().includes(q) &&
          !f.id.toLowerCase().includes(q) &&
          !f.pageUrl.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [findings, severityFilter, categoryFilter, pageFilter, scanFilter, statusFilter, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
          Website findings.
        </h1>
        <p className="mt-1 text-sm text-[#687A76]">
          Review issues discovered during your website audit. Click any finding to inspect
          confirmed evidence and AI analysis.
        </p>
      </div>

      {/* Top Severity Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            { key: 'critical', label: 'Critical', bg: 'bg-[#FDF0F1] border-[#F6CED1] text-[#B4323B]' },
            { key: 'high', label: 'High', bg: 'bg-[#FEF6EC] border-[#F8E0BF] text-[#A46716]' },
            { key: 'medium', label: 'Medium', bg: 'bg-[#F6FCFA] border-[#BCECE1] text-[#167F70]' },
            { key: 'low', label: 'Low', bg: 'bg-white border-[#E5EFEB] text-[#687A76]' },
          ] as const
        ).map((sev) => (
          <button
            key={sev.key}
            type="button"
            onClick={() =>
              setSeverityFilter((curr) => (curr === sev.key ? 'all' : sev.key))
            }
            className={`rounded-2xl border p-4 text-left transition-all ${sev.bg} ${
              severityFilter === sev.key ? 'ring-2 ring-[#167F70]' : ''
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider">{sev.label}</p>
            <p className="mt-1 font-display text-2xl font-bold">{severityCounts[sev.key]}</p>
          </button>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 rounded-[18px] border border-[#E5EFEB] bg-white p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A76]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search finding title, ID, or URL..."
            className="h-9 w-full rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] pl-9 pr-3 text-xs text-[#172522] focus:border-[#5ED6C1] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <FilterDropdown
            label="Severity"
            value={severityFilter}
            onChange={setSeverityFilter}
            options={[
              { label: 'All', value: 'all' },
              { label: 'Critical', value: 'critical' },
              { label: 'High', value: 'high' },
              { label: 'Medium', value: 'medium' },
              { label: 'Low', value: 'low' },
            ]}
          />
          <FilterDropdown
            label="Category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { label: 'All', value: 'all' },
              { label: 'Functional', value: 'functional' },
              { label: 'UI & Visual', value: 'ui_visual' },
              { label: 'Security', value: 'security' },
              { label: 'Accessibility', value: 'accessibility' },
            ]}
          />
          <FilterDropdown
            label="Page"
            value={pageFilter}
            onChange={setPageFilter}
            options={[
              { label: 'All pages', value: 'all' },
              ...uniquePages.map((p) => ({ label: new URL(p).pathname, value: p })),
            ]}
          />
          <FilterDropdown
            label="Scan"
            value={scanFilter}
            onChange={setScanFilter}
            options={[
              { label: 'All scans', value: 'all' },
              ...uniqueScans.map((s) => ({ label: s, value: s })),
            ]}
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'all' },
              { label: 'Open', value: 'open' },
              { label: 'Investigating', value: 'investigating' },
              { label: 'Repair Ready', value: 'repair_ready' },
              { label: 'Verified', value: 'verified' },
            ]}
          />
        </div>
      </div>

      {/* Findings Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Bug}
          title="No findings match your filters"
          description="Adjust your severity, category, or search filters to view discovered issues."
        />
      ) : (
        <FindingsTable findings={filtered} />
      )}
    </div>
  );
};
