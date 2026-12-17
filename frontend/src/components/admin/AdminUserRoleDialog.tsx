'use client';

import { useState } from 'react';
import type { AdminRole, AdminUserRowDto } from '@printdesk/contracts';
import { ADMIN_ROLE_ASSIGN_OPTIONS } from '../../lib/adminUserFormatting';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SelectField } from '../ui/SelectField';

export interface AdminUserRoleDialogProps {
  user: AdminUserRowDto | null;
  busy: boolean;
  error?: string | null | undefined;
  onConfirm: (user: AdminUserRowDto, adminRole: AdminRole | null) => Promise<boolean>;
  onClose: () => void;
}

/** Accessible modal dialog for assigning or revoking a user's platform admin role. */
export function AdminUserRoleDialog({
  user,
  busy,
  error = null,
  onConfirm,
  onClose,
}: AdminUserRoleDialogProps) {
  const [selectedRole, setSelectedRole] = useState<string>(user?.adminRole ?? '');

  return (
    <ConfirmDialog
      open={user !== null}
      title="Assign platform admin role"
      description={`Update admin console permissions for ${user?.email ?? 'this user'}.`}
      confirmLabel="Save role"
      confirmTone="primary"
      busy={busy}
      error={error}
      onClose={onClose}
      onConfirm={() => {
        if (!user) return;
        const nextRole = (selectedRole || null) as AdminRole | null;
        void onConfirm(user, nextRole).then((ok) => {
          if (ok) onClose();
        });
      }}
    >
      <SelectField
        id="admin-user-role-select"
        label="Platform admin role"
        value={selectedRole}
        options={ADMIN_ROLE_ASSIGN_OPTIONS}
        disabled={busy}
        onChange={(e) => setSelectedRole(e.target.value)}
      />
    </ConfirmDialog>
  );
}
