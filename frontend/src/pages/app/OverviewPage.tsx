import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ScanSearch,
  Globe,
  AlertTriangle,
  ShieldCheck,
  PlusCircle,
  ArrowUpRight,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { useApp } from '@/context/AppContext';
import { DashboardCard } from '@/components/ui/DashboardCard';
import { PrimaryButton } from '@/components/ui/Buttons';
import { StatusBadge } from '@/components/ui/Badges';
import { ActivityTimeline } from '@/components/app/ActivityTimeline';
import { EmptyState } from '@/components/ui/EmptyState';

const CATEGORY_COLORS = ['#167F70', '#5ED6C1', '#E5A545', '#687A76'];

export const OverviewPage: React.FC = () => {
  const { scans, findings, repairs, activities } = useApp();
  const navigate = useNavigate();

  const uniqueDomains = new Set(scans.map((s) => s.websiteDomain)).size;
  const verifiedRepairsCount = repairs.filter((r) => r.status === 'verified').length;

  const chartData = [
    {
      name: 'Functional',
      value: findings.filter((f) => f.category === 'functional').length,
    },
    {
      name: 'UI & Visual',
      value: findings.filter((f) => f.category === 'ui_visual').length,
    },
    {
      name: 'Security',
      value: findings.filter((f) => f.category === 'security').length,
    },
    {
      name: 'Accessibility',
      value: findings.filter((f) => f.category === 'accessibility').length,
    },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
            Good morning, welcome to BugHunter AI.
          </h1>
          <p className="mt-1 text-sm text-[#687A76]">
            Monitor your website audits, findings and repair activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/app/new-scan">
            <PrimaryButton size="md" pill={false}>
              <PlusCircle className="h-4 w-4" />
              New Scan
            </PrimaryButton>
          </Link>
        </div>
      </div>

      {/* Workspace Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard
          title="Total Scans"
          value={scans.length}
          subtitle="Backend scan records"
          icon={ScanSearch}
        />
        <DashboardCard
          title="Websites Tested"
          value={uniqueDomains}
          subtitle="Distinct scanned domains"
          icon={Globe}
        />
        <DashboardCard
          title="Issues Detected"
          value={findings.length}
          subtitle="Returned by the backend"
          icon={AlertTriangle}
        />
        <DashboardCard
          title="Repairs Verified"
          value={verifiedRepairsCount}
          subtitle="Passed post-patch checks"
          icon={ShieldCheck}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Scans Table */}
        <div className="xl:col-span-8 rounded-[20px] border border-[#E5EFEB] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(23,37,34,0.03)]">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5EFEB]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#172522]">Recent Scans</h2>
              <p className="text-xs text-[#687A76]">Latest website scans from the backend</p>
            </div>
            <Link
              to="/app/scans"
              className="text-xs font-semibold text-[#167F70] hover:underline"
            >
              View all scans →
            </Link>
          </div>

          {scans.length === 0 ? (
            <EmptyState
              className="mt-5"
              icon={ScanSearch}
              title="No scans recorded yet"
              description="Start your first website audit to inspect functional, visual, security, and accessibility issues."
              action={
                <Link to="/app/new-scan">
                  <PrimaryButton size="sm">Start Website Audit</PrimaryButton>
                </Link>
              }
            />
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5EFEB] text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
                    <th className="py-3 pr-4">Website</th>
                    <th className="py-3 px-3">Scan Date</th>
                    <th className="py-3 px-3">Pages Tested</th>
                    <th className="py-3 px-3">Issues Found</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EFEB] text-sm">
                  {scans.slice(0, 5).map((scan) => (
                    <tr key={scan.id} className="hover:bg-[#F6FCFA]/60">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-[#172522]">{scan.websiteDomain}</div>
                        <div className="text-xs text-[#687A76]">{scan.id}</div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-[#687A76] whitespace-nowrap">
                        {scan.date}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium text-[#172522]">
                        {scan.pagesTested}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium text-[#172522]">
                        {scan.issuesFound}
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusBadge status={scan.status} />
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              scan.status === 'running' || scan.status === 'queued'
                                ? `/app/live-scan?scanId=${scan.id}`
                                : `/app/findings?scanId=${scan.id}`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5EFEB] bg-white px-2.5 py-1 text-xs font-medium text-[#172522] hover:border-[#5ED6C1]"
                        >
                          Open
                          <ArrowUpRight className="h-3 w-3 text-[#167F70]" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Issues by Category Donut Chart */}
        <div className="xl:col-span-4 rounded-[20px] border border-[#E5EFEB] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(23,37,34,0.03)]">
          <h2 className="font-display text-base font-semibold text-[#172522]">
            Issues by Category
          </h2>
          <p className="text-xs text-[#687A76]">Distribution across backend findings</p>

          {chartData.length === 0 ? (
            <EmptyState
              className="mt-5 py-8"
              icon={AlertTriangle}
              title="No category data"
              description="Run a scan to populate finding distribution."
            />
          ) : (
            <div className="mt-4">
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {chartData.map((_, idx) => (
                        <Cell
                          key={`cell-${idx}`}
                          fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E5EFEB',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                {chartData.map((entry, idx) => (
                  <div
                    key={entry.name}
                    className="flex items-center justify-between rounded-xl border border-[#E5EFEB] bg-[#F6FCFA]/60 px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 text-[#172522]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                        }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-semibold text-[#172522]">{entry.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(23,37,34,0.03)]">
        <div className="mb-5 flex items-center justify-between border-b border-[#E5EFEB] pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#172522]">Recent Activity</h2>
            <p className="text-xs text-[#687A76]">
              Timeline of scans, findings, AI investigations, approvals, and verifications
            </p>
          </div>
        </div>

        {activities.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No recent activity"
            description="The backend does not currently provide an activity history endpoint."
          />
        ) : (
          <ActivityTimeline events={activities} />
        )}
      </div>
    </div>
  );
};
