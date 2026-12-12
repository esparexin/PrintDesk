'use client';

import { useState, type FormEvent } from 'react';
import { UpdateShopSchema, type ShopDetailDto, type UpdateShopInput } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';

export interface ShopSettingsPanelProps {
  shop: ShopDetailDto;
  busy: boolean;
  onSave: (input: UpdateShopInput) => Promise<void>;
}

/**
 * Displays shop identity details and owner-only settings controls without altering permanent slug.
 */
export function ShopSettingsPanel({ shop, busy, onSave }: ShopSettingsPanelProps) {
  const [name, setName] = useState(shop.name);
  const [isActive, setIsActive] = useState(shop.isActive);
  const [validationError, setValidationError] = useState<string | null>(null);
  const isOwner = shop.myRole === 'OWNER';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = UpdateShopSchema.safeParse({ name, isActive });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Invalid shop settings');
      return;
    }
    setValidationError(null);
    await onSave(parsed.data);
  }

  return (
    <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Shop settings</h2>
        <span className="text-xs font-medium text-[var(--color-text-secondary)]">
          Role: {shop.myRole}
        </span>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-4" noValidate>
        <FormField
          id="shop-settings-name"
          label="Display name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={validationError}
          disabled={!isOwner || busy}
          required
        />

        <div className="text-xs text-[var(--color-text-secondary)]">
          Permanent slug:{' '}
          <code className="font-mono text-[var(--color-text-primary)]">{shop.slug}</code> (preserved
          even if display name changes)
        </div>

        <label className="flex min-h-11 items-center gap-2.5 text-sm text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            disabled={!isOwner || busy}
            className="h-4 w-4"
          />
          <span>Storefront link active</span>
        </label>

        {isOwner ? (
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        ) : (
          <p className="text-xs text-[var(--color-text-secondary)]">
            Only shop owners can modify shop settings.
          </p>
        )}
      </form>
    </section>
  );
}
