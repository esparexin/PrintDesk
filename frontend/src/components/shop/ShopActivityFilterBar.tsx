'use client';

import { useState, type FormEvent } from 'react';
import type { ActivityFilterCategory } from '@printdesk/contracts';
import {
  ACTIVITY_CATEGORY_OPTIONS,
  DEFAULT_ACTIVITY_FILTERS,
  hasActiveActivityFilters,
  type ShopActivityFilters,
} from '../../lib/shopActivityState';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { SelectField } from '../ui/SelectField';

export interface ShopActivityFilterBarProps {
  filters: ShopActivityFilters;
  loading: boolean;
  onApply?: ((next: ShopActivityFilters) => void) | undefined;
  onReset?: (() => void) | undefined;
}

/** Search, category, actor, request reference, and date-range filter controls for shop activity. */
export function ShopActivityFilterBar({
  filters,
  loading,
  onApply,
  onReset,
}: ShopActivityFilterBarProps) {
  const [draft, setDraft] = useState<ShopActivityFilters>(filters);
  const showReset = hasActiveActivityFilters(filters) || hasActiveActivityFilters(draft);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply?.(draft);
  }

  function handleReset() {
    setDraft(DEFAULT_ACTIVITY_FILTERS);
    onReset?.();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] p-3 sm:grid-cols-2 lg:grid-cols-6"
    >
      <FormField
        id="activity-q"
        label="Search"
        placeholder="Action or summary"
        value={draft.q}
        onChange={(e) => setDraft((p) => ({ ...p, q: e.target.value }))}
      />
      <SelectField
        id="activity-category"
        label="Category"
        value={draft.category}
        options={ACTIVITY_CATEGORY_OPTIONS}
        onChange={(e) =>
          setDraft((p) => ({ ...p, category: e.target.value as ActivityFilterCategory }))
        }
      />
      <FormField
        id="activity-actor"
        label="Performed by"
        placeholder="Email or customer"
        value={draft.performedBy}
        onChange={(e) => setDraft((p) => ({ ...p, performedBy: e.target.value }))}
      />
      <FormField
        id="activity-order"
        label="Request ref"
        placeholder="PD-0001"
        value={draft.orderNumber}
        onChange={(e) => setDraft((p) => ({ ...p, orderNumber: e.target.value }))}
      />
      <FormField
        id="activity-from"
        type="date"
        label="From date"
        value={draft.from}
        onChange={(e) => setDraft((p) => ({ ...p, from: e.target.value }))}
      />
      <FormField
        id="activity-to"
        type="date"
        label="To date"
        value={draft.to}
        onChange={(e) => setDraft((p) => ({ ...p, to: e.target.value }))}
      />
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-6">
        <Button type="submit" size="sm" disabled={loading}>
          Apply filters
        </Button>
        {showReset && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={handleReset}
          >
            Clear filters
          </Button>
        )}
      </div>
    </form>
  );
}
