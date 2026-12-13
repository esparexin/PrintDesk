'use client';

import type { OperatorOrderFileDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';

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
    <aside className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3">
      <div>
        <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">Order Images</h3>
        <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
          {printInstructions || 'No customer instructions.'}
        </p>
      </div>
      <ul className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-x-visible">
        {files.map((file) => (
          <li
            key={file.assetId}
            className="flex shrink-0 items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-2.5 py-2"
          >
            <span className="max-w-[140px] truncate text-xs font-medium text-[var(--color-text-primary)]">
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
