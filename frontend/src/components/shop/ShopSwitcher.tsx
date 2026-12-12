'use client';

import type { MembershipSummaryDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';

export interface ShopSwitcherProps {
  memberships: MembershipSummaryDto[];
  activeShopId: string | null;
  onSelectShop: (shopId: string) => void;
  onToggleNewShop: () => void;
  showNewShopForm: boolean;
}

/**
 * Allows multi-shop owners and operators to switch their active shop context.
 */
export function ShopSwitcher({
  memberships,
  activeShopId,
  onSelectShop,
  onToggleNewShop,
  showNewShopForm,
}: ShopSwitcherProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4">
      <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
        <label
          htmlFor="active-shop-select"
          className="text-sm font-medium text-[var(--color-text-primary)]"
        >
          Active shop workspace
        </label>
        <select
          id="active-shop-select"
          value={activeShopId ?? ''}
          onChange={(e) => onSelectShop(e.target.value)}
          className="min-h-11 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
        >
          {memberships.map((m) => (
            <option key={m.shopId} value={m.shopId}>
              {m.shopName} ({m.role})
            </option>
          ))}
        </select>
      </div>
      <Button variant="secondary" onClick={onToggleNewShop}>
        {showNewShopForm ? 'Close new shop form' : 'Register another shop'}
      </Button>
    </div>
  );
}
