import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, History, PlusCircle, ArrowUpRight } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { FilterDropdown } from '@/components/ui/LoadingSkeleton';
import { StatusBadge } from '@/components/ui/Badges';
import { PrimaryButton } from '@/components/ui/Buttons';
import { EmptyState } from '@/components/ui/EmptyState';

export const ScanHistoryPage: React.FC = () => {
  const { scans, findings } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [websiteFilter, setWebsiteFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const uniqueWebsites = useMemo(
    () => Array.from(new Set(scans.map((s) => s.websiteDomain))),
    [scans]
  );

  const filteredScans = useMemo(() => {
    return scans.filter((scan) => {
      if (statusFilter !== 'all' && scan.status !== statusFilter) return false;
      if (websiteFilter !== 'all' && scan.websiteDomain !== websiteFilter) return false;
      if (dateFilter !== 'all' && scan.date !== dateFilter) return false;
      if (severityFilter !== 'all') {
        const hasMatch = findings.some(
          (f) => f.scanId === scan.id && f.severity === severityFilter
        );
        if (!hasMatch) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !scan.id.toLowerCase().includes(q) &&
          !scan.websiteDomain.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [scans, findings, statusFilter, websiteFilter, dateFilter, severityFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredScans.length / pageSize));
  const paginated = filteredScans.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172522]">Your scan history.</h1>
          <p className="mt-1 text-sm text-[#687A76]">
            Browse past website audits, inspect discovered issues, and review scan status.
          </p>
        </div>
        <Link to="/app/new-scan">
          <PrimaryButton size="md" pill={false}>
            <PlusCircle className="h-4 w-4" />
            New Scan
          </PrimaryButton>
        </Link>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 rounded-[18px] border border-[#E5EFEB] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A76]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by scan ID or domain..."
            className="h-9 w-full rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] pl-9 pr-3 text-xs text-[#172522] focus:border-[#5ED6C1] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <FilterDropdown
            label="Website"
            value={websiteFilter}
            onChange={(v) => {
              setWebsiteFilter(v);
              setPage(1);
            }}
            options={[
              { label: 'All', value: 'all' },
              ...uniqueWebsites.map((w) => ({ label: w, value: w })),
            ]}
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={[
              { label: 'All', value: 'all' },
              { label: 'Completed', value: 'completed' },
              { label: 'Running', value: 'running' },
              { label: 'Failed', value: 'failed' },
            ]}
          />
          <FilterDropdown
            label="Date"
            value={dateFilter}
            onChange={(v) => {
              setDateFilter(v);
              setPage(1);
            }}
            options={[
              { label: 'All dates', value: 'all' },
              ...Array.from(new Set(scans.map((s) => s.date))).map((d) => ({
                label: d,
                value: d,
              })),
            ]}
          />
          <FilterDropdown
            label="Severity"
            value={severityFilter}
            onChange={(v) => {
              setSeverityFilter(v);
              setPage(1);
            }}
            options={[
              { label: 'All', value: 'all' },
              { label: 'Critical', value: 'critical' },
              { label: 'High', value: 'high' },
              { label: 'Medium', value: 'medium' },
              { label: 'Low', value: 'low' },
            ]}
          />
        </div>
      </div>

      {/* Table */}
      {paginated.length === 0 ? (
        <EmptyState
          icon={History}
          title="No matching scans found"
          description="Try clearing your filters or run a new website scan."
          action={
            <Link to="/app/new-scan">
              <PrimaryButton size="sm">Start New Scan</PrimaryButton>
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[18px] border border-[#E5EFEB] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E5EFEB] bg-[#F6FCFA] text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
                  <th className="px-5 py-3.5">Scan ID</th>
                  <th className="px-4 py-3.5">Website</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Pages Tested</th>
                  <th className="px-4 py-3.5">Issues Found</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">View Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EFEB] text-sm">
                {paginated.map((scan) => (
                  <tr key={scan.id} className="hover:bg-[#F6FCFA]/70">
                    <td className="px-5 py-4 font-mono text-xs font-semibold text-[#172522]">
                      {scan.id}
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-medium text-[#172522]">{scan.websiteDomain}</div>
                      <div className="text-xs text-[#687A76]">{scan.websiteUrl}</div>
                    </td>
                    <td className="px-4 py-4 text-xs text-[#687A76] whitespace-nowrap">
                      {scan.date} · {scan.startedAt}
                    </td>
                    <td className="px-4 py-4 text-xs font-medium text-[#172522]">
                      {scan.pagesTested} / {scan.pagesDiscovered}
                    </td>
                    <td className="px-4 py-4 text-xs font-semibold text-[#172522]">
                      {scan.issuesFound}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={scan.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            scan.status === 'running'
                              ? `/app/live-scan?scanId=${scan.id}`
                              : `/app/findings?scanId=${scan.id}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5EFEB] bg-white px-3 py-1.5 text-xs font-medium text-[#172522] hover:border-[#5ED6C1]"
                      >
                        View Report
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#167F70]" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-[#E5EFEB] px-5 py-3 text-xs text-[#687A76]">
            <span>
              Showing {(page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, filteredScans.length)} of {filteredScans.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-[#E5EFEB] px-2.5 py-1 font-medium text-[#172522] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-[#E5EFEB] px-2.5 py-1 font-medium text-[#172522] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
