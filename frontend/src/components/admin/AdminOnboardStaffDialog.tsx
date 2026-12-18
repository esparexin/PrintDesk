'use client';

import { useState, type FormEvent } from 'react';
import { OnboardPlatformStaffSchema, type OnboardPlatformStaffInput } from '@printdesk/contracts';
import { validateWithSchema } from '../../lib/validation';
import { FormField } from '../ui/FormField';
import { SelectField, type SelectOption } from '../ui/SelectField';
import { AdminFormModal } from './AdminFormModal';

export interface AdminOnboardStaffDialogProps {
  open: boolean;
  roleOptions: readonly SelectOption[];
  busy: boolean;
  error?: string | null | undefined;
  onSubmit: (input: OnboardPlatformStaffInput) => Promise<boolean>;
  onClose: () => void;
}

/** Modal form to explicitly onboard an internal platform staff member with a chosen RBAC role. */
export function AdminOnboardStaffDialog({
  open,
  roleOptions,
  busy,
  error = null,
  onSubmit,
  onClose,
}: AdminOnboardStaffDialogProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [roleId, setRoleId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const resetAndClose = () => {
    setEmail('');
    setName('');
    setRoleId('');
    setFieldErrors({});
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const resolvedRoleId = roleId || roleOptions[0]?.value || '';
    const checked = validateWithSchema(OnboardPlatformStaffSchema, {
      email,
      ...(name.trim() ? { name: name.trim() } : {}),
      roleId: resolvedRoleId,
    });
    if (!checked.success) {
      setFieldErrors(checked.fieldErrors);
      return;
    }
    setFieldErrors({});
    const ok = await onSubmit(checked.data);
    if (ok) resetAndClose();
  };

  const selectedRoleId = roleId || roleOptions[0]?.value || '';

  return (
    <AdminFormModal
      open={open}
      title="Onboard platform staff"
      subtitle="Grant internal Platform Admin Console access. Shop Owner accounts cannot be onboarded."
      busy={busy}
      error={error}
      submitLabel="Grant platform access"
      submitDisabled={roleOptions.length === 0}
      onClose={resetAndClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      <FormField
        id="onboard-staff-email"
        label="Work email"
        type="email"
        placeholder="operator@palnadu.dev"
        value={email}
        error={fieldErrors['email']}
        onChange={(e) => setEmail(e.target.value)}
      />
      <FormField
        id="onboard-staff-name"
        label="Display name (optional)"
        placeholder="Support Specialist"
        value={name}
        error={fieldErrors['name']}
        onChange={(e) => setName(e.target.value)}
      />
      <SelectField
        id="onboard-staff-role"
        label="Platform role"
        value={selectedRoleId}
        error={fieldErrors['roleId']}
        options={
          roleOptions.length > 0
            ? roleOptions
            : [{ value: '', label: 'No assignable roles available' }]
        }
        onChange={(e) => setRoleId(e.target.value)}
      />
    </AdminFormModal>
  );
}
