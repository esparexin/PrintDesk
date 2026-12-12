'use client';

import { useState, type FormEvent } from 'react';
import { CreateShopSchema, type CreateShopInput } from '@printdesk/contracts';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';

export interface ShopOnboardingFormProps {
  title: string;
  busy: boolean;
  onSubmit: (input: CreateShopInput) => Promise<boolean>;
  onCancel?: () => void;
}

/**
 * Self-service shop registration form validating shop name and optional permanent slug.
 */
export function ShopOnboardingForm({ title, busy, onSubmit, onCancel }: ShopOnboardingFormProps) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = slug.trim().length > 0 ? { name, slug } : { name };
    const parsed = CreateShopSchema.safeParse(payload);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Invalid shop details');
      return;
    }
    setFieldError(null);
    const created = await onSubmit(parsed.data);
    if (created) {
      setName('');
      setSlug('');
    }
  }

  return (
    <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-6">
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">{title}</h2>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Your shop slug forms the permanent QR storefront URL and cannot be changed later.
      </p>
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-4" noValidate>
        <FormField
          id="shop-create-name"
          label="Shop name"
          placeholder="Sunrise Print & Photo"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldError}
          required
        />
        <FormField
          id="shop-create-slug"
          label="Storefront URL slug (optional)"
          placeholder="sunrise-print"
          hint="Lowercase letters, numbers, and hyphens only. Leave blank to auto-generate."
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
        />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? 'Creating shop...' : 'Create shop'}
          </Button>
          {onCancel && (
            <Button variant="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
