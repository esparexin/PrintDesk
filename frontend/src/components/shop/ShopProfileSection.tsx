'use client';

import type { ShopDetailDto } from '@printdesk/contracts';
import { Panel } from '../ui/Panel';

export interface ShopProfileSectionProps {
  shop: ShopDetailDto;
}

/** Displays shop business identity summary (extended with full profile & logo management in Phase 03). */
export function ShopProfileSection({ shop }: ShopProfileSectionProps) {
  return (
    <Panel className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Shop Profile</h2>
      <p className="text-sm font-medium text-[var(--color-text-primary)]">{shop.name}</p>
      <p className="font-mono text-xs text-[var(--color-text-secondary)]">/s/{shop.slug}</p>
    </Panel>
  );
}
