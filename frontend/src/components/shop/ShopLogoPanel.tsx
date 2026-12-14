'use client';

import Image from 'next/image';
import { useState } from 'react';
import { SHOP_LOGO_POLICY, type ShopDetailDto, type ShopLogoMimeType } from '@printdesk/contracts';
import { validateShopLogoFile, getPublicShopLogoUrl } from '../../lib/shopProfileState';
import { Button } from '../ui/Button';
import { FilePickerButton } from '../ui/FilePickerButton';
import { Panel } from '../ui/Panel';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';

export interface ShopLogoPanelProps {
  shop: ShopDetailDto;
  locked: boolean;
  isOwner: boolean;
  onUploadLogo: (file: File, mimeType: ShopLogoMimeType) => Promise<boolean>;
  onRemoveLogo: () => Promise<boolean>;
}

/** Owner shop logo preview, upload, replacement, and removal card. */
export function ShopLogoPanel({
  shop,
  locked,
  isOwner,
  onUploadLogo,
  onRemoveLogo,
}: ShopLogoPanelProps) {
  const [logoError, setLogoError] = useState<string | null>(null);

  function handleLogoPick(file: File) {
    const check = validateShopLogoFile(file);
    if (!check.ok) {
      setLogoError(check.error);
      return;
    }
    setLogoError(null);
    void onUploadLogo(file, check.mimeType);
  }

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Shop Logo</h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            PNG, JPG, or WebP up to 2 MB. Shown on your customer storefront header.
          </p>
        </div>
        {shop.archivedAt && <StatusBadge tone="warning">Archived</StatusBadge>}
      </div>
      {logoError && <StatusBanner tone="error" message={logoError} />}
      <div className="flex flex-wrap items-center gap-4">
        {shop.logo ? (
          <Image
            src={getPublicShopLogoUrl(shop.slug, shop.logo.assetId)}
            alt={`${shop.name} logo`}
            width={64}
            height={64}
            unoptimized
            className="h-16 w-16 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] object-cover"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] text-xs font-medium text-[var(--color-text-secondary)]">
            No logo
          </div>
        )}
        {isOwner && (
          <div className="flex flex-wrap gap-2">
            <FilePickerButton
              label={shop.logo ? 'Replace logo' : 'Upload logo'}
              accept={SHOP_LOGO_POLICY.allowedMimeTypes.join(',')}
              disabled={locked}
              onSelectFile={handleLogoPick}
            />
            {shop.logo && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={locked}
                onClick={() => void onRemoveLogo()}
              >
                Remove logo
              </Button>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
