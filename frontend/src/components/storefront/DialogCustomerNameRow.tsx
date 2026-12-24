'use client';

import { useState, type KeyboardEvent } from 'react';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';

export interface DialogCustomerNameRowProps {
  value: string;
  disabled?: boolean;
  error?: string | null | undefined;
  onSave: (nextName: string) => void;
}

/**
 * Compact customer name summary in Step 2 header with inline edit support without returning to Step 1.
 */
export function DialogCustomerNameRow({
  value,
  disabled = false,
  error,
  onSave,
}: DialogCustomerNameRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const showEditor = editing || Boolean(error);

  function startEdit() {
    setDraft(value);
    setEditing(true);
  }

  function commitEdit() {
    onSave(draft);
    setEditing(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setDraft(value);
      setEditing(false);
    }
  }

  if (showEditor) {
    return (
      <div className="flex items-start gap-2 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-4 py-2 sm:px-5">
        <div className="min-w-0 flex-1">
          <FormField
            id="dialog-customer-name"
            name="customerName"
            label="Your name"
            labelHidden
            fieldSize="compact"
            autoComplete="name"
            maxLength={80}
            placeholder="Enter your name"
            value={draft}
            disabled={disabled}
            error={error}
            onChange={(e) => {
              setDraft(e.target.value);
              onSave(e.target.value);
            }}
            onKeyDown={handleKeyDown}
          />
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={commitEdit}
          className="shrink-0"
        >
          Done
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-4 py-1.5 text-sm sm:px-5">
      <p className="min-w-0 truncate text-[var(--color-text-secondary)]">
        Name:{' '}
        <span className="font-medium text-[var(--color-text-primary)]">
          {value.trim() || 'Not entered'}
        </span>
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={startEdit}
        className="shrink-0"
      >
        Edit
      </Button>
    </div>
  );
}
