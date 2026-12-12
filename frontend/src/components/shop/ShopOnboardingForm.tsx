'use client';

import { useRef, useState, type FormEvent } from 'react';
import { buildPublicShopPath, CreateShopSchema, type CreateShopInput } from '@printdesk/contracts';
import { validateWithSchema } from '../../lib/validation';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';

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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = slug.trim().length > 0 ? { name, slug } : { name };
    const validated = validateWithSchema(CreateShopSchema, payload);
    if (!validated.success) {
      setFieldErrors(validated.fieldErrors);
      if (validated.fieldErrors['name']) {
        nameRef.current?.focus();
      } else if (validated.fieldErrors['slug']) {
        slugRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    const created = await onSubmit(validated.data);
    if (created) {
      setName('');
      setSlug('');
    }
  }

  const trimmedSlug = slug.trim().toLowerCase();

  return (
    <Panel>
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">{title}</h2>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Your shop slug forms the permanent QR storefront URL and cannot be changed later.
      </p>
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-4" noValidate>
        <FormField
          ref={nameRef}
          id="shop-create-name"
          label="Shop name"
          placeholder="Sunrise Print & Photo"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFieldErrors((prev) => ({ ...prev, name: '' }));
          }}
          error={fieldErrors['name'] || null}
          required
        />
        <FormField
          ref={slugRef}
          id="shop-create-slug"
          label="Storefront URL slug (optional)"
          placeholder="sunrise-print"
          hint={
            trimmedSlug
              ? `Storefront path preview: ${buildPublicShopPath(trimmedSlug)}`
              : 'Lowercase letters, numbers, and hyphens only. Leave blank to auto-generate.'
          }
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setFieldErrors((prev) => ({ ...prev, slug: '' }));
          }}
          error={fieldErrors['slug'] || null}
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
    </Panel>
  );
}
