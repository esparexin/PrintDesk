'use client';

import { useState, type FormEvent } from 'react';
import { UpdateShopSchema, type ShopDetailDto, type UpdateShopInput } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';
import { Panel } from '../ui/Panel';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { ShopDangerZone } from './ShopDangerZone';

export interface ShopSettingsPanelProps {
  shop: ShopDetailDto;
  busy: boolean;
  error?: string | null | undefined;
  onClearError?: (() => void) | undefined;
  onSave: (input: UpdateShopInput) => Promise<boolean | void>;
  onDeleteShop?: ((confirmText: string) => Promise<boolean>) | undefined;
}

/**
 * Owner-only operational shop controls and separated Danger Zone (Archive, Restore, Delete).
 */
export function ShopSettingsPanel({
  shop,
  busy,
  error,
  onClearError,
  onSave,
  onDeleteShop,
}: ShopSettingsPanelProps) {
  const [isActive, setIsActive] = useState(shop.isActive);
  const [formError, setFormError] = useState<string | null>(null);

  const isArchived = shop.archivedAt !== null;
  const isOwner = shop.myRole === 'OWNER';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = UpdateShopSchema.safeParse({ isActive });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid shop settings');
      return;
    }
    setFormError(null);
    await onSave(parsed.data);
  }

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
              Shop settings
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Operational storefront availability for /s/{shop.slug}. Business details live under
              Shop Profile.
            </p>
          </div>
          {isArchived && <StatusBadge tone="warning">Archived</StatusBadge>}
        </div>

        {formError && <StatusBanner tone="error" message={formError} />}
        {!isOwner && (
          <StatusBanner
            tone="info"
            message="Operator view only. Owner access is required to change operational settings or lifecycle state."
          />
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
          <CheckboxField
            id="shop-active-toggle"
            label="Storefront link active (customers can upload files via QR link)"
            checked={isActive}
            disabled={!isOwner || isArchived || busy}
            onChange={setIsActive}
          />
          {isOwner && (
            <div>
              <Button type="submit" disabled={busy || isArchived}>
                {busy ? 'Saving...' : 'Save operational settings'}
              </Button>
            </div>
          )}
        </form>
      </Panel>

      {isOwner && (
        <ShopDangerZone
          shop={shop}
          busy={busy}
          error={error}
          onClearError={onClearError}
          onArchiveToggle={onSave}
          onDeleteShop={onDeleteShop ?? (async () => false)}
        />
      )}
    </div>
  );
}
