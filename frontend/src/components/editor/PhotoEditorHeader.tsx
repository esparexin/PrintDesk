'use client';

import { useState } from 'react';
import { formatRemainingCountdown } from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusBadge } from '../ui/StatusBadge';

export interface PhotoEditorHeaderProps {
  orderNumber: string;
  customerName: string;
  expiresAt: string;
  nowMs: number;
  expired: boolean;
  layoutName: string;
  hasUnsavedChanges: boolean;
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

/** Compact top toolbar with order retention display, layout naming, undo/redo, and unsaved exit guard. */
export function PhotoEditorHeader(props: PhotoEditorHeaderProps) {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const remainingMs = Date.parse(props.expiresAt) - props.nowMs;
  const expiryTone = props.expired ? 'danger' : remainingMs <= 3600_000 ? 'warning' : 'neutral';

  return (
    <div className="flex flex-wrap items-end justify-between gap-2.5 border-b border-[var(--color-border-subtle)] pb-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
          <span className="font-semibold text-[var(--color-text-primary)]">
            {props.orderNumber}
          </span>
          <span className="truncate">{props.customerName}</span>
          <StatusBadge tone={expiryTone} className="tabular-nums">
            {props.expired ? 'Expired' : formatRemainingCountdown(props.expiresAt, props.nowMs)}
          </StatusBadge>
          {props.hasUnsavedChanges && <StatusBadge tone="warning">Unsaved edits</StatusBadge>}
        </div>
        <input
          type="text"
          aria-label="Layout name"
          placeholder="Sheet name"
          disabled={props.locked}
          value={props.layoutName}
          onChange={(e) => props.onNameChange(e.target.value)}
          className="min-h-11 w-full max-w-xs rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-base font-semibold text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] sm:min-h-9 sm:text-sm"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          title="Undo last edit"
          disabled={props.locked || !props.canUndo}
          onClick={props.onUndo}
        >
          Undo
        </Button>
        <Button
          variant="secondary"
          size="sm"
          title="Redo edit"
          disabled={props.locked || !props.canRedo}
          onClick={props.onRedo}
        >
          Redo
        </Button>
        <Button
          variant={props.beforeMode ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={props.beforeMode}
          title="Compare original image vs. edited sheet"
          disabled={props.locked}
          onClick={props.onToggleBefore}
        >
          {props.beforeMode ? 'Showing Original' : 'Before / After'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => (props.hasUnsavedChanges ? setConfirmLeave(true) : props.onClose())}
        >
          Back to order
        </Button>
      </div>
      <ConfirmDialog
        open={confirmLeave}
        title="Discard unsaved edits?"
        description="This photo layout has unsaved changes. Return to the order without saving?"
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        confirmTone="danger"
        onConfirm={() => (setConfirmLeave(false), props.onClose())}
        onClose={() => setConfirmLeave(false)}
      />
    </div>
  );
}
