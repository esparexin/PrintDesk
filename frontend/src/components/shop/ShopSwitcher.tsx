'use client';

import { useId } from 'react';
import type { MembershipSummaryDto, ShopDetailDto } from '@printdesk/contracts';
import { SelectField } from '../ui/SelectField';
import { StatusBadge } from '../ui/StatusBadge';

export interface ShopSwitcherProps {
  memberships: MembershipSummaryDto[];
  activeShopId: string | null;
  detail: ShopDetailDto | null;
  onSelectShop: (shopId: string) => void;
}

/**
 * Compact sidebar header displaying active shop identity, role badge, storefront path, and shop selector.
 */
export function ShopSwitcher({
  memberships,
  activeShopId,
  detail,
  onSelectShop,
}: ShopSwitcherProps) {
  const selectId = useId();
  const activeMembership = memberships.find((m) => m.shopId === activeShopId) ?? memberships[0];
  const displayName = detail?.name ?? activeMembership?.shopName ?? 'Print shop';
  const displaySlug = detail?.slug ?? activeMembership?.shopSlug ?? '';
  const displayRole = detail?.myRole ?? activeMembership?.role ?? '';

  return (
    <div className="flex flex-col gap-1.5">
      {memberships.length > 1 ? (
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
          className="cursor-pointer font-semibold"
        />
      ) : (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
            {displayName}
          </p>
          {displayRole && <StatusBadge tone="neutral">{displayRole}</StatusBadge>}
        </div>
      )}
      {displaySlug && (
        <p className="truncate font-mono text-xs text-[var(--color-text-secondary)]">
          /s/{displaySlug}
        </p>
      )}
    </div>
  );
}
