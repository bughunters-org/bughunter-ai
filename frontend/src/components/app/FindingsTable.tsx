import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Finding } from '@/types';
import { SeverityBadge, StatusBadge } from '@/components/ui/Badges';
import { SHORT_CATEGORY_LABELS } from '@/utils/format';

interface FindingsTableProps {
  findings: Finding[];
}

export const FindingsTable: React.FC<FindingsTableProps> = ({ findings }) => {
  const navigate = useNavigate();

  return (
    <div className="overflow-hidden rounded-[18px] border border-[#E5EFEB] bg-white shadow-[0_1px_2px_rgba(23,37,34,0.03)]">
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E5EFEB] bg-[#F6FCFA] text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
              <th className="px-5 py-3.5">Finding</th>
              <th className="px-4 py-3.5">Category</th>
              <th className="px-4 py-3.5">Severity</th>
              <th className="px-4 py-3.5">Page URL</th>
              <th className="px-4 py-3.5">Confidence</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EFEB] text-sm">
            {findings.map((finding) => (
              <tr
                key={finding.id}
                onClick={() => navigate(`/app/findings/${finding.id}`)}
                className="cursor-pointer transition-colors hover:bg-[#F6FCFA]/80"
              >
                <td className="px-5 py-4 max-w-xs">
                  <div className="font-medium text-[#172522] line-clamp-1">{finding.title}</div>
                  <div className="mt-0.5 text-xs text-[#687A76]">
                    {finding.id} · {finding.scanId}
                  </div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-xs font-medium text-[#172522]">
                  {SHORT_CATEGORY_LABELS[finding.category]}
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <SeverityBadge severity={finding.severity} />
                </td>
                <td className="px-4 py-4 max-w-[200px]">
                  <span className="block truncate font-mono text-xs text-[#687A76]">
                    {finding.pageUrl}
                  </span>
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#E5EFEB]">
                      <div
                        className="h-full rounded-full bg-[#5ED6C1]"
                        style={{ width: `${finding.confidence}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-[#172522]">
                      {finding.confidence}%
                    </span>
                  </div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <StatusBadge status={finding.status} />
                </td>
                <td className="px-5 py-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/app/findings/${finding.id}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5EFEB] bg-white px-3 py-1.5 text-xs font-medium text-[#172522] hover:border-[#5ED6C1] hover:bg-[#F6FCFA]"
                  >
                    Inspect
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#167F70]" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-[#E5EFEB] md:hidden">
        {findings.map((finding) => (
          <div
            key={finding.id}
            onClick={() => navigate(`/app/findings/${finding.id}`)}
            className="cursor-pointer p-4 transition-colors hover:bg-[#F6FCFA]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#687A76]">
                {finding.id} · {SHORT_CATEGORY_LABELS[finding.category]}
              </span>
              <SeverityBadge severity={finding.severity} />
            </div>
            <h4 className="mt-2 text-sm font-medium text-[#172522]">{finding.title}</h4>
            <p className="mt-1 truncate font-mono text-xs text-[#687A76]">{finding.pageUrl}</p>
            <div className="mt-3 flex items-center justify-between">
              <StatusBadge status={finding.status} />
              <span className="text-xs font-medium text-[#167F70]">View details →</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
