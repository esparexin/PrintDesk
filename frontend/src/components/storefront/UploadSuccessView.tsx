'use client';

import type { CSSProperties } from 'react';
import { formatFileSize } from '../../lib/orderFormatting';
import { Button } from '../ui/Button';

export interface UploadSuccessViewProps {
  shopName: string;
  filesCount: number;
  totalBytes: number;
  headingId: string;
  onDone: () => void;
}

const CONFETTI_PIECES: ReadonlyArray<{ x: string; y: string; r: string; colorClass: string }> = [
  { x: '-44px', y: '-34px', r: '-45deg', colorClass: 'bg-[var(--color-success)]' },
  { x: '44px', y: '-32px', r: '50deg', colorClass: 'bg-[var(--color-accent)]' },
  { x: '-58px', y: '4px', r: '-70deg', colorClass: 'bg-[var(--color-accent-light)]' },
  { x: '58px', y: '6px', r: '65deg', colorClass: 'bg-[var(--color-warning)]' },
  { x: '-26px', y: '-48px', r: '30deg', colorClass: 'bg-[var(--color-accent)]' },
  { x: '26px', y: '-46px', r: '-30deg', colorClass: 'bg-[var(--color-success)]' },
];

/**
 * Simplified post-commit confirmation body displayed inside the full-screen dialog after verified 201 creation.
 */
export function UploadSuccessView({
  shopName,
  filesCount,
  totalBytes,
  headingId,
  onDone,
}: UploadSuccessViewProps) {
  const countLabel = `${filesCount} ${filesCount === 1 ? 'file' : 'files'}`;

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-5 py-8 text-center">
      <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
        {CONFETTI_PIECES.map((piece, index) => (
          <span
            key={index}
            aria-hidden="true"
            style={
              {
                '--confetti-x': piece.x,
                '--confetti-y': piece.y,
                '--confetti-r': piece.r,
              } as CSSProperties
            }
            className={`pd-confetti-piece pointer-events-none absolute h-2 w-2 rounded-full ${piece.colorClass}`}
          />
        ))}
        <div className="pd-success-pop flex h-16 w-16 items-center justify-center rounded-full border border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-8 w-8"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </div>
      </div>

      <h1
        id={headingId}
        className="text-xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-2xl"
      >
        Files sent successfully!
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--color-text-secondary)]">
        Your files have been securely sent to {shopName}.
      </p>
      <p className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3.5 py-2 text-sm font-medium text-[var(--color-text-primary)] tabular-nums">
        {countLabel} · {formatFileSize(totalBytes)}
      </p>

      <div className="mt-6 w-full max-w-xs pb-[env(safe-area-inset-bottom,0px)]">
        <Button variant="primary" onClick={onDone} className="w-full">
          Done
        </Button>
      </div>
    </div>
  );
}
