'use client';

import Image from 'next/image';
import { formatShopAddressSummary, type PublicShopDto } from '@printdesk/contracts';
import { getPublicShopLogoUrl } from '../../lib/shopProfileState';
import { Panel } from '../ui/Panel';

/** Compact customer-facing shop branding, contact, and address banner on storefront upload views. */
export function ShopStorefrontHeader({ shop }: { shop: PublicShopDto }) {
  const addressText = formatShopAddressSummary(shop.address);
  const hasExtras = Boolean(
    shop.logo || shop.contactPhone || shop.whatsappNumber || shop.businessEmail || addressText,
  );
  if (!hasExtras) return null;

  return (
    <Panel className="mb-3 flex items-start gap-3">
      {shop.logo && (
        <Image
          src={getPublicShopLogoUrl(shop.slug, shop.logo.assetId)}
          alt={`${shop.name} logo`}
          width={48}
          height={48}
          unoptimized
          className="h-12 w-12 shrink-0 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] object-cover"
        />
      )}
      <div className="min-w-0 flex-1 text-xs text-[var(--color-text-secondary)]">
        <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
          {shop.name}
        </p>
        {addressText && <p className="mt-0.5 leading-relaxed">{addressText}</p>}
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
          {shop.contactPhone && <span>Phone: {shop.contactPhone}</span>}
          {shop.whatsappNumber && <span>WhatsApp: {shop.whatsappNumber}</span>}
          {shop.businessEmail && <span>Email: {shop.businessEmail}</span>}
        </div>
      </div>
    </Panel>
  );
}
