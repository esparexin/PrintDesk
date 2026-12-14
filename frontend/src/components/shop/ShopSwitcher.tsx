'use client';

import { useId } from 'react';
import type { MembershipSummaryDto, ShopDetailDto } from '@printdesk/contracts';
import { SelectField } from '../ui/SelectField';
import { StatusBadge } from '../ui/StatusBadge';

export interface ShopSwitcherProps {
  memberships: MembershipSummaryDto[];
  activeShopId: string | null;
  detail?: ShopDetailDto | null | undefined;
  onSelectShop: (shopId: string) => void;
}

/**
 * Compact header shop control displaying active shop identity or selector for multi-shop users.
 */
export function ShopSwitcher({
  memberships,
  activeShopId,
  detail,
  onSelectShop,
}: ShopSwitcherProps) {
  const selectId = useId();
  if (memberships.length === 0) return null;

  const activeMembership = memberships.find((m) => m.shopId === activeShopId) ?? memberships[0];
  const displayName = detail?.name ?? activeMembership?.shopName ?? 'Print shop';
  const displayRole = detail?.myRole ?? activeMembership?.role ?? '';

  if (memberships.length > 1) {
    return (
      <div className="min-w-0 max-w-[140px] sm:max-w-[230px]">
        <SelectField
          id={selectId}
          label="Active shop workspace"
          labelHidden
          value={activeShopId ?? ''}
          onChange={(e) => onSelectShop(e.target.value)}
          options={memberships.map((m) => ({
            value: m.shopId,
            label: `${m.shopName} (${m.role})`,
          }))}
          className="cursor-pointer truncate font-medium"
        />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 max-w-[140px] items-center gap-1.5 sm:max-w-[250px]">
      <span className="truncate text-xs font-semibold text-[var(--color-text-primary)] sm:text-sm">
        {displayName}
      </span>
      {displayRole && (
        <span className="hidden sm:inline-flex">
          <StatusBadge tone="neutral">{displayRole}</StatusBadge>
        </span>
      )}
    </div>
  );
}
