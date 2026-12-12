'use client';

import type { MembershipSummaryDto } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { SelectField } from '../ui/SelectField';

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
    <Panel as="div" className="flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
      <div className="min-w-[220px] flex-1">
        <SelectField
          id="active-shop-select"
          label="Active shop workspace"
          value={activeShopId ?? ''}
          onChange={(e) => onSelectShop(e.target.value)}
          options={memberships.map((m) => ({
            value: m.shopId,
            label: `${m.shopName} (${m.role})`,
          }))}
        />
      </div>
      <Button variant="secondary" onClick={onToggleNewShop}>
        {showNewShopForm ? 'Close new shop form' : 'Register another shop'}
      </Button>
    </Panel>
  );
}
