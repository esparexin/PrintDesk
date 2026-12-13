'use client';

import type { OperatorOrderFileDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { StatusBadge } from '../ui/StatusBadge';

export interface PhotoEditorSourceRailProps {
  files: readonly OperatorOrderFileDto[];
  printInstructions: string;
  expired: boolean;
  onAddFile: (file: OperatorOrderFileDto) => void;
}

/** Left photo source strip allowing adding any clean order image onto the composition sheet. */
export function PhotoEditorSourceRail({
  files,
  printInstructions,
  expired,
  onAddFile,
}: PhotoEditorSourceRailProps) {
  return (
    <aside className="flex min-w-0 flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3 md:col-span-2 lg:col-span-1 lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">Order Images</h3>
        <StatusBadge tone="neutral">{files.length}</StatusBadge>
      </div>
      <p
        className={`text-xs leading-relaxed ${
          printInstructions
            ? 'rounded-r-[var(--radius-sm)] border-l-2 border-l-[var(--color-accent)] bg-[var(--color-surface)] px-2 py-1.5 text-[var(--color-text-primary)]'
            : 'text-[var(--color-text-secondary)]'
        }`}
      >
        {printInstructions || 'No special customer instructions.'}
      </p>
      <ul className="flex gap-2 overflow-x-auto pb-0.5 lg:flex-col lg:overflow-x-visible lg:pb-0">
        {files.map((file) => (
          <li
            key={file.assetId}
            className="flex shrink-0 items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-2.5 py-1.5"
          >
            <span
              title={file.originalFilename}
              className="max-w-[140px] truncate text-xs font-medium text-[var(--color-text-primary)] lg:max-w-full"
            >
              {file.originalFilename}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={expired}
              onClick={() => onAddFile(file)}
              className="shrink-0"
            >
              + Add
            </Button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
