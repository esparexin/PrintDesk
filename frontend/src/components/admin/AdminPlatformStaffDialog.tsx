'use client';

import { useState, type FormEvent } from 'react';
import { UpdatePlatformStaffRoleSchema, type PlatformStaffDto } from '@printdesk/contracts';
import { validateWithSchema } from '../../lib/validation';
import { SelectField, type SelectOption } from '../ui/SelectField';
import { AdminFormModal } from './AdminFormModal';

export interface AdminPlatformStaffDialogProps {
  staff: PlatformStaffDto | null;
  roleOptions: readonly SelectOption[];
  busy: boolean;
  error?: string | null | undefined;
  onSubmit: (staff: PlatformStaffDto, roleId: string) => Promise<boolean>;
  onClose: () => void;
}

/** Accessible modal for reassigning an internal platform staff member's RBAC role. */
export function AdminPlatformStaffDialog({
  staff,
  roleOptions,
  busy,
  error = null,
  onSubmit,
  onClose,
}: AdminPlatformStaffDialogProps) {
  const [draftRoleId, setDraftRoleId] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const selectedRoleId = draftRoleId ?? staff?.roleId ?? roleOptions[0]?.value ?? '';

  const resetAndClose = () => {
    setDraftRoleId(null);
    setRoleError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!staff) return;
    const checked = validateWithSchema(UpdatePlatformStaffRoleSchema, { roleId: selectedRoleId });
    if (!checked.success) {
      setRoleError(checked.fieldErrors['roleId'] ?? checked.message);
      return;
    }
    setRoleError(null);
    const ok = await onSubmit(staff, checked.data.roleId);
    if (ok) resetAndClose();
  };

  return (
    <AdminFormModal
      open={staff !== null}
      title="Change platform role"
      subtitle={
        staff
          ? `Assign an internal RBAC role for ${staff.email}. Active sessions will refresh.`
          : undefined
      }
      busy={busy}
      error={error}
      submitLabel="Save role"
      submitDisabled={roleOptions.length === 0}
      onClose={resetAndClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      <SelectField
        id="platform-staff-role-select"
        label="Platform role"
        value={selectedRoleId}
        error={roleError}
        options={roleOptions}
        onChange={(e) => setDraftRoleId(e.target.value)}
      />
    </AdminFormModal>
  );
}
