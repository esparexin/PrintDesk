'use client';

import type { MembershipSummaryDto, ShopDetailDto } from '@printdesk/contracts';
import { SelectField } from '../ui/SelectField';
import { StatusBadge } from '../ui/StatusBadge';
import { TabList } from '../ui/TabList';

export interface ShopSwitcherProps {
  memberships: MembershipSummaryDto[];
  activeShopId: string | null;
  detail: ShopDetailDto | null;
  activeTab: 'orders' | 'shop';
  onSelectShop: (shopId: string) => void;
  onSelectTab: (tab: 'orders' | 'shop') => void;
}

/**
 * Single compact workspace bar uniting active shop selection, metadata, and Print Requests / Shop & QR tabs.
 */
export function ShopSwitcher({
  memberships,
  activeShopId,
  detail,
  activeTab,
  onSelectShop,
  onSelectTab,
}: ShopSwitcherProps) {
  const activeMembership = memberships.find((m) => m.shopId === activeShopId) ?? memberships[0];
  const displayName = detail?.name ?? activeMembership?.shopName ?? 'Print shop';
  const displaySlug = detail?.slug ?? activeMembership?.shopSlug ?? '';
  const displayRole = detail?.myRole ?? activeMembership?.role ?? '';

  return (
    <div className="flex flex-col gap-2 border-b border-[var(--color-border-subtle)] pb-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-2">
        {memberships.length > 1 ? (
          <div className="min-w-0 flex-1 sm:flex-none">
            <h1 className="sr-only">Shop workspace</h1>
            <SelectField
              id="active-shop-select"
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
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-base font-semibold text-[var(--color-text-primary)]">
              {displayName}
            </h1>
            {displayRole && <StatusBadge tone="neutral">{displayRole}</StatusBadge>}
          </div>
        )}
        {displaySlug && (
          <span className="hidden truncate font-mono text-xs text-[var(--color-text-secondary)] md:inline">
            /s/{displaySlug}
          </span>
        )}
      </div>

      <TabList
        label="Workspace sections"
        variant="solid"
        size="sm"
        value={activeTab}
        onChange={onSelectTab}
        items={[
          { value: 'orders', label: 'Print Requests' },
          { value: 'shop', label: 'Shop & QR' },
        ]}
        className="grid grid-cols-2 sm:inline-flex"
      />
    </div>
  );
}
