'use client';

import { formatRemainingCountdown } from '../../lib/orderFormatting';
import { Button } from '../ui/Button';

export interface PhotoEditorHeaderProps {
  orderNumber: string;
  customerName: string;
  expiresAt: string;
  nowMs: number;
  expired: boolean;
  layoutName: string;
  locked: boolean;
  canUndo: boolean;
  canRedo: boolean;
  beforeMode: boolean;
  onNameChange: (name: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleBefore: () => void;
  onClose: () => void;
}

/** Compact top toolbar with order retention display, layout naming, undo/redo, and before/after toggle. */
export function PhotoEditorHeader(props: PhotoEditorHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-medium text-[var(--color-text-secondary)]">
          {props.orderNumber} · {props.customerName} ·{' '}
          <span className={props.expired ? 'text-[var(--color-danger)]' : ''}>
            {props.expired ? 'Expired' : formatRemainingCountdown(props.expiresAt, props.nowMs)}
          </span>
        </p>
        <input
          type="text"
          aria-label="Layout name"
          disabled={props.locked}
          value={props.layoutName}
          onChange={(e) => props.onNameChange(e.target.value)}
          className="min-h-10 w-60 max-w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm font-semibold text-[var(--color-text-primary)]"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="secondary"
          disabled={props.locked || !props.canUndo}
          onClick={props.onUndo}
        >
          Undo
        </Button>
        <Button
          variant="secondary"
          disabled={props.locked || !props.canRedo}
          onClick={props.onRedo}
        >
          Redo
        </Button>
        <Button variant="secondary" disabled={props.locked} onClick={props.onToggleBefore}>
          {props.beforeMode ? 'After' : 'Before'}
        </Button>
        <Button variant="secondary" onClick={props.onClose}>
          Back to order
        </Button>
      </div>
    </div>
  );
}
