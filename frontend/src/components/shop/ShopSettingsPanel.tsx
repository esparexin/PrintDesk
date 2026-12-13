'use client';

import { useRef, useState, type FormEvent } from 'react';
import { UpdateShopSchema, type ShopDetailDto, type UpdateShopInput } from '@printdesk/contracts';
import { validateWithSchema } from '../../lib/validation';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';

export interface ShopSettingsPanelProps {
  shop: ShopDetailDto;
  busy: boolean;
  onSave: (input: UpdateShopInput) => Promise<void>;
}

/**
 * Displays shop identity details and owner-only settings and archive/restore lifecycle controls.
 */
export function ShopSettingsPanel({ shop, busy, onSave }: ShopSettingsPanelProps) {
  const [name, setName] = useState(shop.name);
  const [isActive, setIsActive] = useState(shop.isActive);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const isOwner = shop.myRole === 'OWNER';
  const isArchived = shop.archivedAt !== null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validated = validateWithSchema(UpdateShopSchema, { name, isActive });
    if (!validated.success) {
      setNameError(validated.fieldErrors['name'] ?? validated.message);
      nameRef.current?.focus();
      return;
    }
    setNameError(null);
    await onSave(validated.data);
  }

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Shop settings</h2>
        <span className="text-xs font-medium text-[var(--color-text-secondary)]">
          {isArchived ? 'Archived' : isOwner ? 'Owner controls' : 'Operator view only'}
        </span>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-4" noValidate>
        <FormField
          ref={nameRef}
          id="shop-settings-name"
          label="Display name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameError(null);
          }}
          error={nameError}
          disabled={!isOwner || busy || isArchived}
          required
        />

        <p className="text-xs text-[var(--color-text-secondary)]">
          Permanent slug:{' '}
          <code className="font-mono text-[var(--color-text-primary)]">{shop.slug}</code> (kept
          unchanged when display name updates)
        </p>

        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            disabled={!isOwner || busy || isArchived}
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
          <span>Storefront link active</span>
        </label>

        {isOwner ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button type="submit" disabled={busy || isArchived}>
              {busy ? 'Saving...' : 'Save changes'}
            </Button>
            {isArchived ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void onSave({ archived: false })}
              >
                Restore shop
              </Button>
            ) : (
              <Button variant="danger" disabled={busy} onClick={() => setConfirmArchiveOpen(true)}>
                Archive shop
              </Button>
            )}
          </div>
        ) : (
          <p className="text-xs text-[var(--color-text-secondary)]">
            Shop settings and team membership are managed by shop owners.
          </p>
        )}
      </form>

      <ConfirmDialog
        open={confirmArchiveOpen}
        title="Archive this print shop?"
        description="Customers will not be able to submit new uploads while archived, and settings stay locked until restored. Existing orders and logs remain preserved."
        confirmLabel="Archive shop"
        busy={busy}
        onClose={() => setConfirmArchiveOpen(false)}
        onConfirm={() => {
          void onSave({ archived: true }).then(() => setConfirmArchiveOpen(false));
        }}
      />
    </Panel>
  );
}
