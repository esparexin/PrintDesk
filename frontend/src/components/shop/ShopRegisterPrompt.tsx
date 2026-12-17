'use client';

import { useState } from 'react';
import type { CreateShopInput } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { ShopOnboardingForm } from './ShopOnboardingForm';

export interface ShopRegisterPromptProps {
  busy: boolean;
  error?: string | null | undefined;
  serverFieldErrors?: Record<string, string> | undefined;
  onCreateShop: (input: CreateShopInput) => Promise<boolean>;
}

/** Optional shop registration prompt shown to non-owner operators eligible to open their first shop. */
export function ShopRegisterPrompt({
  busy,
  error,
  serverFieldErrors,
  onCreateShop,
}: ShopRegisterPromptProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3">
        <p className="text-xs text-[var(--color-text-secondary)]">
          Register your own print shop when ready to manage your own counter and QR code.
        </p>
        <Button variant="secondary" onClick={() => setOpen((prev) => !prev)}>
          {open ? 'Close shop setup' : 'Register your shop'}
        </Button>
      </div>
      {open && (
        <ShopOnboardingForm
          title="Set up your print shop"
          busy={busy}
          error={error}
          serverFieldErrors={serverFieldErrors}
          onSubmit={async (input) => {
            const ok = await onCreateShop(input);
            if (ok) setOpen(false);
            return ok;
          }}
          onCancel={() => setOpen(false)}
        />
      )}
    </>
  );
}
