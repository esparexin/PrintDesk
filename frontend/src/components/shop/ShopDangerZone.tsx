'use client';

import { useState } from 'react';
import type { ShopDetailDto, UpdateShopInput } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';

export interface ShopDangerZoneProps {
  shop: ShopDetailDto;
  busy: boolean;
  error?: string | null | undefined;
  onClearError?: (() => void) | undefined;
  onArchiveToggle: (input: UpdateShopInput) => Promise<boolean | void>;
  onDeleteShop: (confirmText: string) => Promise<boolean>;
}

/** Separated owner-only Danger Zone for pausing/archiving or permanently deleting a shop. */
export function ShopDangerZone({
  shop,
  busy,
  error,
  onClearError,
  onArchiveToggle,
  onDeleteShop,
}: ShopDangerZoneProps) {
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const isArchived = shop.archivedAt !== null;
  const trimmed = confirmText.trim();
  const matchesShop =
    trimmed.toLowerCase() === shop.slug.toLowerCase() || trimmed === shop.name.trim();

  async function handleConfirmDelete() {
    if (!matchesShop || busy) return;
    const ok = await onDeleteShop(trimmed);
    if (ok) {
      setDeleteDialogOpen(false);
      setConfirmText('');
    }
  }

  return (
    <Panel className="flex flex-col gap-4 border-[var(--color-danger-border)]">
      <div>
        <h3 className="text-base font-semibold text-[var(--color-danger)]">Danger zone</h3>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Irreversible or customer-impacting lifecycle actions. Restricted to shop owners.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3">
        <div>
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            {isArchived ? 'Restore archived shop' : 'Archive shop'}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {isArchived
              ? 'Re-enables storefront management and lets you resume customer QR uploads.'
              : 'Immediately pauses the customer QR storefront link while preserving history.'}
          </p>
        </div>
        <Button
          type="button"
          variant={isArchived ? 'secondary' : 'danger'}
          size="sm"
          disabled={busy}
          onClick={() => {
            onClearError?.();
            setArchiveConfirmOpen(true);
          }}
        >
          {isArchived ? 'Restore shop' : 'Archive shop'}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3">
        <div>
          <p className="text-sm font-medium text-[var(--color-text-primary)]">Delete shop</p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Permanently retires the QR storefront, revokes staff access, and schedules file cleanup.
            Blocked if active print requests remain.
          </p>
        </div>
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={busy}
          onClick={() => {
            onClearError?.();
            setConfirmText('');
            setDeleteDialogOpen(true);
          }}
        >
          Delete shop
        </Button>
      </div>

      <ConfirmDialog
        open={archiveConfirmOpen}
        title={isArchived ? 'Restore this shop?' : 'Archive this shop?'}
        description={
          isArchived
            ? 'Customer storefront availability will follow your active toggle after restoration.'
            : 'Archiving immediately pauses your customer QR upload link until you restore the shop.'
        }
        confirmLabel={isArchived ? 'Restore shop' : 'Archive shop'}
        confirmTone={isArchived ? 'primary' : 'danger'}
        busy={busy}
        error={archiveConfirmOpen ? error : null}
        onClose={() => setArchiveConfirmOpen(false)}
        onConfirm={() => {
          void Promise.resolve(onArchiveToggle({ archived: !isArchived })).then((ok) => {
            if (ok !== false) setArchiveConfirmOpen(false);
          });
        }}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        title={`Delete ${shop.name}?`}
        description={`This retires /s/${shop.slug} permanently, removes team access, deletes the shop logo, and schedules cleanup of remaining files. Billing records and your personal account remain intact.`}
        confirmLabel="Permanently delete shop"
        confirmTone="danger"
        busy={busy}
        confirmDisabled={!matchesShop}
        error={deleteDialogOpen ? error : null}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      >
        <FormField
          id="confirm-delete-shop"
          label={`Type "${shop.slug}" to confirm`}
          placeholder={shop.slug}
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          disabled={busy}
        />
      </ConfirmDialog>
    </Panel>
  );
}
