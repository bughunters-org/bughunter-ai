import React from 'react';
import { FileCode2, Copy, Check } from 'lucide-react';
import { DiffLine } from '@/types';
import { cn } from '@/utils/format';

interface CodeDiffViewerProps {
  filePath?: string;
  lines: DiffLine[];
  label?: string;
  className?: string;
}

export const CodeDiffViewer: React.FC<CodeDiffViewerProps> = ({
  filePath = 'src/example.tsx',
  lines,
  label,
  className,
}) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    const patchText = lines
      .map((l) => {
        const prefix = l.type === 'added' ? '+' : l.type === 'removed' ? '-' : ' ';
        return `${prefix} ${l.content}`;
      })
      .join('\n');
    navigator.clipboard?.writeText(patchText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[16px] border border-[#E5EFEB] bg-white shadow-[0_1px_3px_rgba(23,37,34,0.04)]',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EFEB] bg-[#F6FCFA] px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="h-4 w-4 shrink-0 text-[#167F70]" />
          <span className="truncate font-mono text-xs font-medium text-[#172522]">{filePath}</span>
          {label && (
            <span className="rounded-full bg-[#DDF8F1] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#167F70]">
              {label}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E5EFEB] bg-white px-2.5 py-1 text-xs font-medium text-[#687A76] hover:text-[#172522] transition-colors"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#21A67A]" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy diff'}
        </button>
      </div>
      <div className="overflow-x-auto font-mono text-xs leading-6">
        {lines.map((line, index) => {
          const isAdded = line.type === 'added';
          const isRemoved = line.type === 'removed';
          return (
            <div
              key={`${index}-${line.type}`}
              className={cn(
                'flex min-w-max px-2',
                isAdded && 'bg-[#EDF9F4]',
                isRemoved && 'bg-[#FDF1F2]'
              )}
            >
              <span className="w-9 shrink-0 select-none pr-2 text-right text-[11px] text-[#8DA29D]">
                {line.oldLine ?? ''}
              </span>
              <span className="w-9 shrink-0 select-none pr-2 text-right text-[11px] text-[#8DA29D]">
                {line.newLine ?? ''}
              </span>
              <span
                className={cn(
                  'w-5 shrink-0 select-none text-center font-semibold',
                  isAdded ? 'text-[#21A67A]' : isRemoved ? 'text-[#E45C64]' : 'text-[#8DA29D]'
                )}
              >
                {isAdded ? '+' : isRemoved ? '-' : ' '}
              </span>
              <pre
                className={cn(
                  'whitespace-pre pr-4',
                  isAdded ? 'text-[#134E3A]' : isRemoved ? 'text-[#8F2830]' : 'text-[#172522]'
                )}
              >
                {line.content}
              </pre>
            </div>
          );
        })}
      </div>
    </div>
  );
};
