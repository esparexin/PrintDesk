'use client';

import Image from 'next/image';
import type { OperatorOrderFileDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { StatusBadge } from '../ui/StatusBadge';

export interface PhotoEditorSourceRailProps {
  files: readonly OperatorOrderFileDto[];
  printInstructions: string;
  expired: boolean;
  getThumbnailUrl?: ((assetId: string) => string | undefined) | undefined;
  onAddFile: (file: OperatorOrderFileDto) => void;
}

/** Left photo source strip displaying compact image thumbnails to add onto the sheet. */
export function PhotoEditorSourceRail({
  files,
  printInstructions,
  expired,
  getThumbnailUrl,
  onAddFile,
}: PhotoEditorSourceRailProps) {
  return (
    <aside className="flex min-w-0 flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-2 md:col-span-2 lg:col-span-1 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">Order Images</h3>
        <StatusBadge tone="neutral">{files.length}</StatusBadge>
      </div>
      {printInstructions.trim() && (
        <p className="rounded-r-[var(--radius-sm)] border-l-2 border-l-[var(--color-accent)] bg-[var(--color-surface)] px-2 py-1 text-xs leading-snug text-[var(--color-text-primary)]">
          {printInstructions}
        </p>
      )}
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-2 lg:overflow-x-visible lg:pb-0">
        {files.map((file) => {
          const thumbUrl = getThumbnailUrl?.(file.assetId);
          return (
            <li
              key={file.assetId}
              className="flex w-20 shrink-0 flex-col gap-1 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-1 lg:w-full"
            >
              <div
                title={file.originalFilename}
                className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-subtle)]"
              >
                {thumbUrl ? (
                  <Image
                    src={thumbUrl}
                    alt={file.originalFilename}
                    width={80}
                    height={80}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-5 w-5 text-[var(--color-text-secondary)]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    >
                      <rect x="3" y="4" width="18" height="16" rx="2" />
                      <circle cx="8.5" cy="9.5" r="1.5" />
                      <path d="M21 15l-4.5-4.5L7 20" />
                    </svg>
                    <span className="sr-only">{file.originalFilename}</span>
                  </>
                )}
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={expired}
                onClick={() => onAddFile(file)}
                className="w-full"
              >
                + Add
              </Button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
