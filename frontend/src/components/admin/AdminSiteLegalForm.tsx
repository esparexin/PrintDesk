'use client';

import { useState, type FormEvent } from 'react';
import {
  UpdateSiteLegalSettingsSchema,
  type AdminSiteLegalDto,
  type UpdateSiteLegalSettingsInput,
} from '@printdesk/contracts';
import * as legalFields from '../../lib/site/siteLegalFields';
import { validateWithSchema } from '../../lib/validation';
import { Button } from '../ui/Button';
import { CheckboxField } from '../ui/CheckboxField';
import { FormField } from '../ui/FormField';
import { TextareaField } from '../ui/TextareaField';

export interface AdminSiteLegalFormProps {
  initial: AdminSiteLegalDto;
  busy: boolean;
  serverFieldErrors: Record<string, string>;
  onClearFieldError: (field: string) => void;
  onSave: (input: UpdateSiteLegalSettingsInput) => Promise<boolean>;
}

/** Editable form for Super Admin support contact, privacy policy, and terms settings. */
export function AdminSiteLegalForm({
  initial,
  busy,
  serverFieldErrors,
  onClearFieldError,
  onSave,
}: AdminSiteLegalFormProps) {
  const [form, setForm] = useState<UpdateSiteLegalSettingsInput>(() =>
    initial ? legalFields.toSiteLegalFormState(initial) : legalFields.EMPTY_SITE_LEGAL_FORM,
  );
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const fieldErrors = { ...serverFieldErrors, ...localErrors };

  const setField = (key: legalFields.SiteLegalStringFieldKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setLocalErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
    onClearFieldError(key);
  };
  const labelFor = (f: legalFields.SiteLegalFieldMeta) =>
    `${f.label}${f.requiredWhenPublished && form.published ? ' *' : ''}`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const checked = validateWithSchema(UpdateSiteLegalSettingsSchema, form);
    if (!checked.success) {
      setLocalErrors(checked.fieldErrors);
      const firstId = legalFields.findFirstInvalidSiteLegalFieldId(checked.fieldErrors);
      if (firstId) document.getElementById(firstId)?.focus();
      return;
    }
    setLocalErrors({});
    await onSave(checked.data);
  };

  return (
    <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {legalFields.SITE_LEGAL_SHORT_FIELDS.map((field) => (
          <FormField
            key={field.id}
            id={field.id}
            label={labelFor(field)}
            placeholder={field.placeholder}
            value={form[field.key] ?? ''}
            error={fieldErrors[field.key] || null}
            onChange={(e) => setField(field.key, e.target.value)}
            type={field.key === 'supportEmail' ? 'email' : 'text'}
          />
        ))}
      </div>
      {legalFields.SITE_LEGAL_TEXTAREA_FIELDS.map((field) => (
        <TextareaField
          key={field.id}
          id={field.id}
          label={labelFor(field)}
          placeholder={field.placeholder}
          rows={field.key === 'refundPolicy' ? 3 : 6}
          value={form[field.key] ?? ''}
          error={fieldErrors[field.key] || null}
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
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => setForm((p) => legalFields.mergeSiteLegalStarterDraft(p))}
        >
          Fill Starter Draft
        </Button>
      </div>
    </form>
  );
}
