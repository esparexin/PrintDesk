'use client';

import { useState, type FormEvent } from 'react';
import type { AdminSiteLegalDto, UpdateSiteLegalSettingsInput } from '@printdesk/contracts';
import { useAdminSiteLegal } from '../../hooks/useSiteLegal';
import { formatAdminTimestamp } from '../../lib/adminFormatting';
import {
  EMPTY_SITE_LEGAL_FORM,
  SITE_LEGAL_SHORT_FIELDS,
  SITE_LEGAL_TEXTAREA_FIELDS,
  type SiteLegalStringFieldKey,
} from '../../lib/site/siteLegalFields';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';
import { FormField } from '../ui/FormField';
import { LoadingState } from '../ui/LoadingState';
import { Panel } from '../ui/Panel';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { TextareaField } from '../ui/TextareaField';

function toFormState(dto: AdminSiteLegalDto): UpdateSiteLegalSettingsInput {
  return {
    published: dto.published,
    supportEmail: dto.supportEmail,
    supportPhone: dto.supportPhone,
    supportHours: dto.supportHours,
    businessAddress: dto.businessAddress,
    entityName: dto.entityName,
    jurisdiction: dto.jurisdiction,
    gstNote: dto.gstNote,
    refundPolicy: dto.refundPolicy,
    privacyPolicyBody: dto.privacyPolicyBody,
    termsBody: dto.termsBody,
  };
}

function SiteLegalFormBody({
  initial,
  busy,
  onSave,
}: {
  initial: AdminSiteLegalDto;
  busy: boolean;
  onSave: (input: UpdateSiteLegalSettingsInput) => Promise<boolean>;
}) {
  const [form, setForm] = useState<UpdateSiteLegalSettingsInput>(() =>
    initial ? toFormState(initial) : EMPTY_SITE_LEGAL_FORM,
  );
  const setField = (key: SiteLegalStringFieldKey, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave(form);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SITE_LEGAL_SHORT_FIELDS.map((field) => (
          <FormField
            key={field.id}
            id={field.id}
            label={`${field.label}${field.requiredWhenPublished && form.published ? ' *' : ''}`}
            placeholder={field.placeholder}
            value={form[field.key] ?? ''}
            onChange={(e) => setField(field.key, e.target.value)}
            type={field.key === 'supportEmail' ? 'email' : 'text'}
          />
        ))}
      </div>
      {SITE_LEGAL_TEXTAREA_FIELDS.map((field) => (
        <TextareaField
          key={field.id}
          id={field.id}
          label={`${field.label}${field.requiredWhenPublished && form.published ? ' *' : ''}`}
          placeholder={field.placeholder}
          rows={field.key === 'refundPolicy' ? 3 : 6}
          value={form[field.key] ?? ''}
          onChange={(e) => setField(field.key, e.target.value)}
        />
      ))}
      <div>
        <CheckboxField
          id="site-legal-published"
          label="Publish Support Contact, Privacy Policy, and Terms & Conditions publicly"
          checked={form.published}
          onChange={(checked) => setForm((prev) => ({ ...prev, published: checked }))}
        />
        <p className="text-xs text-[var(--color-text-secondary)]">
          Drafts stay hidden from public visitors until enabled and saved.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? 'Saving...' : form.published ? 'Save & Publish' : 'Save Draft'}
        </Button>
      </div>
    </form>
  );
}

/** Super Admin console tab for authoring and publishing public contact and legal pages. */
export function AdminSiteLegalPanel() {
  const { settings, loading, loadError, busy, error, notice, saveSettings } =
    useAdminSiteLegal(true);
  const bannerErr = error ?? loadError;

  return (
    <Panel>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Support Contact & Legal Pages
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Configure /contact, /privacy, and /terms content directly without code deploys.
            </p>
          </div>
          {settings && (
            <div className="flex items-center gap-2">
              <StatusBadge tone={settings.published ? 'success' : 'neutral'}>
                {settings.published ? 'Published' : 'Draft'}
              </StatusBadge>
              {settings.updatedAt && (
                <span className="text-xs text-[var(--color-text-secondary)]">
                  Updated {formatAdminTimestamp(settings.updatedAt)}
                </span>
              )}
            </div>
          )}
        </div>
        {bannerErr && <StatusBanner tone="error" message={bannerErr} />}
        {notice && !bannerErr && <StatusBanner tone="success" message={notice} />}
        {loading && !settings ? (
          <LoadingState message="Loading site & legal configuration..." />
        ) : settings ? (
          <SiteLegalFormBody
            key={settings.updatedAt ?? 'initial'}
            initial={settings}
            busy={busy}
            onSave={saveSettings}
          />
        ) : null}
      </div>
    </Panel>
  );
}
