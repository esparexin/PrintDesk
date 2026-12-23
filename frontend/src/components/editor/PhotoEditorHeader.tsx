'use client';

import { useId, useState } from 'react';
import { formatRemainingCountdown } from '../../lib/orderFormatting';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FormField } from '../ui/FormField';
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
  beforeMode: boolean;
  busyAction: 'saving' | 'printing' | null;
  saveDisabled: boolean;
  hasLayoutId: boolean;
  onNameChange: (name: string) => void;
  onToggleBefore: () => void;
  onSaveAndPrint: () => void;
  onSaveAndClose: () => void;
  onSaveAsNew: () => void;
  onClose: () => void;
}

/** Compact sticky editor header with retention timer, layout naming, comparison, and save/print actions. */
export function PhotoEditorHeader(props: PhotoEditorHeaderProps) {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const nameInputId = useId();
  const remainingMs = Date.parse(props.expiresAt) - props.nowMs;
  const expiryTone = props.expired ? 'danger' : remainingMs <= 3600_000 ? 'warning' : 'neutral';

  return (
    <header
      data-editor-sticky-header="true"
      className="sticky top-0 z-[var(--z-sticky-header)] -mx-3 -mt-3 flex shrink-0 flex-col gap-2 rounded-t-[var(--radius-lg)] border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]/95 px-3 py-2 backdrop-blur-sm sm:-mx-4 sm:-mt-4 sm:px-4 md:static lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
          <span className="font-semibold text-[var(--color-text-primary)]">
            {props.orderNumber}
          </span>
          <span className="max-w-[140px] truncate">{props.customerName}</span>
          <StatusBadge tone={expiryTone} className="tabular-nums">
            {props.expired ? 'Expired' : formatRemainingCountdown(props.expiresAt, props.nowMs)}
          </StatusBadge>
          {props.hasUnsavedChanges && <StatusBadge tone="warning">Unsaved edits</StatusBadge>}
        </div>
        <div className="w-full max-w-xs sm:max-w-[220px]">
          <FormField
            id={nameInputId}
            label="Layout name"
            labelHidden
            fieldSize="compact"
            type="text"
            placeholder="Sheet name"
            disabled={props.locked}
            value={props.layoutName}
            onChange={(e) => props.onNameChange(e.target.value)}
            className="font-semibold"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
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
        {props.hasLayoutId && (
          <Button
            variant="secondary"
            size="sm"
            disabled={props.saveDisabled}
            onClick={props.onSaveAsNew}
          >
            Save as New
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          disabled={props.saveDisabled}
          onClick={props.onSaveAndClose}
        >
          {props.busyAction === 'saving' ? 'Saving…' : 'Save & Close'}
        </Button>
        <Button
          variant="primary"
          size="sm"
          disabled={props.saveDisabled}
          onClick={props.onSaveAndPrint}
        >
          {props.busyAction === 'printing' ? 'Preparing print…' : 'Save & Print'}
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
    </header>
  );
}
