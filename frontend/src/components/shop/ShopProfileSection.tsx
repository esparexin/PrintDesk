'use client';

import { useState, type FormEvent } from 'react';
import {
  UpdateShopProfileSchema,
  type ShopDetailDto,
  type ShopLogoMimeType,
  type UpdateShopProfileInput,
} from '@printdesk/contracts';
import {
  SHOP_ADDRESS_FIELDS,
  SHOP_BUSINESS_FIELDS,
  toShopProfileFormState,
  toUpdateShopProfileInput,
  type ShopProfileFieldKey,
} from '../../lib/shopProfileState';
import { validateWithSchema } from '../../lib/validation';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { Panel } from '../ui/Panel';
import { ShopLogoPanel } from './ShopLogoPanel';

export interface ShopProfileSectionProps {
  shop: ShopDetailDto;
  busy: boolean;
  serverFieldErrors?: Record<string, string> | undefined;
  onSaveProfile: (input: UpdateShopProfileInput) => Promise<boolean>;
  onUploadLogo: (file: File, mimeType: ShopLogoMimeType) => Promise<boolean>;
  onRemoveLogo: () => Promise<boolean>;
}

/** Owner workspace view for shop business identity, contact channels, address, and logo management. */
export function ShopProfileSection({
  shop,
  busy,
  serverFieldErrors,
  onSaveProfile,
  onUploadLogo,
  onRemoveLogo,
}: ShopProfileSectionProps) {
  const [form, setForm] = useState(() => toShopProfileFormState(shop));
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const fieldErrors = { ...serverFieldErrors, ...localErrors };
  const isOwner = shop.myRole === 'OWNER';
  const locked = !isOwner || busy || shop.archivedAt !== null;

  function setField(key: ShopProfileFieldKey, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setLocalErrors((prev) => ({ ...prev, [key]: '', [`address.${key}`]: '' }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = validateWithSchema(UpdateShopProfileSchema, toUpdateShopProfileInput(form));
    if (!res.success) {
      setLocalErrors(res.fieldErrors);
      const firstKey = Object.keys(res.fieldErrors)[0];
      if (firstKey) {
        document.getElementById(`shop-prof-${firstKey.replace('.', '-')}`)?.focus();
      }
      return;
    }
    setLocalErrors({});
    await onSaveProfile(res.data);
  }

  function renderFieldGrid(
    fields: ReadonlyArray<
      (typeof SHOP_BUSINESS_FIELDS)[number] | (typeof SHOP_ADDRESS_FIELDS)[number]
    >,
    idPrefix: string,
    errPrefix: string,
  ) {
    return fields.map((f) => (
      <FormField
        key={f.key}
        id={`${idPrefix}${f.key}`}
        type={'type' in f && f.type ? f.type : 'text'}
        label={f.label}
        placeholder={f.placeholder}
        value={form[f.key]}
        onChange={(e) => setField(f.key, e.target.value)}
        error={fieldErrors[`${errPrefix}${f.key}`] || null}
        disabled={locked}
        required={f.key === 'name'}
      />
    ));
  }

  return (
    <div className="flex flex-col gap-4">
      <ShopLogoPanel
        shop={shop}
        locked={locked}
        isOwner={isOwner}
        onUploadLogo={onUploadLogo}
        onRemoveLogo={onRemoveLogo}
      />
      <Panel>
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
              Business Identity &amp; Address
            </h2>
            <span className="font-mono text-xs text-[var(--color-text-secondary)]">
              /s/{shop.slug}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {renderFieldGrid(SHOP_BUSINESS_FIELDS, 'shop-prof-', '')}
          </div>
          <div className="grid grid-cols-1 gap-3 border-t border-[var(--color-border-subtle)] pt-4 md:grid-cols-2">
            {renderFieldGrid(SHOP_ADDRESS_FIELDS, 'shop-prof-address-', 'address.')}
          </div>
          {isOwner && (
            <div>
              <Button type="submit" disabled={locked}>
                {busy ? 'Saving...' : 'Save shop profile'}
              </Button>
            </div>
          )}
        </form>
      </Panel>
    </div>
  );
}
