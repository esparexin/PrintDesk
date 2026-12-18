'use client';

import { useState, type FormEvent } from 'react';
import {
  CreatePlatformRoleSchema,
  UpdatePlatformRoleSchema,
  type CreatePlatformRoleInput,
  type PlatformAccessDto,
  type PlatformPermission,
  type PlatformRoleDto,
  type UpdatePlatformRoleInput,
} from '@printdesk/contracts';
import { validateWithSchema } from '../../lib/validation';
import { FormField } from '../ui/FormField';
import { TextareaField } from '../ui/TextareaField';
import { AdminFormModal } from './AdminFormModal';
import { AdminPermissionMatrix } from './AdminPermissionMatrix';

export interface AdminPlatformRoleDialogProps {
  open: boolean;
  role: PlatformRoleDto | null;
  actorAccess: PlatformAccessDto | null;
  busy: boolean;
  error?: string | null | undefined;
  onCreate: (input: CreatePlatformRoleInput) => Promise<boolean>;
  onUpdate: (roleId: string, input: UpdatePlatformRoleInput) => Promise<boolean>;
  onClose: () => void;
}

/** Accessible create/edit modal for database-backed custom and system platform roles. */
export function AdminPlatformRoleDialog({
  open,
  role,
  actorAccess,
  busy,
  error = null,
  onCreate,
  onUpdate,
  onClose,
}: AdminPlatformRoleDialogProps) {
  const isEditing = role !== null;
  const [roleKey, setRoleKey] = useState(role?.key ?? '');
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [permissions, setPermissions] = useState<PlatformPermission[]>(role?.permissions ?? []);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const togglePermission = (perm: PlatformPermission, checked: boolean) => {
    setPermissions((prev) =>
      checked
        ? prev.includes(perm)
          ? prev
          : [...prev, perm]
        : prev.filter((item) => item !== perm),
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const checked = isEditing
      ? validateWithSchema(UpdatePlatformRoleSchema, { name, description, permissions })
      : validateWithSchema(CreatePlatformRoleSchema, {
          key: roleKey,
          name,
          description,
          permissions,
        });
    if (!checked.success) {
      setFieldErrors(checked.fieldErrors);
      return;
    }
    setFieldErrors({});
    const ok = isEditing
      ? await onUpdate(role.id, checked.data as UpdatePlatformRoleInput)
      : await onCreate(checked.data as CreatePlatformRoleInput);
    if (ok) onClose();
  };

  return (
    <AdminFormModal
      open={open}
      title={isEditing ? `Edit role: ${role.name}` : 'Create custom platform role'}
      subtitle="Select granular platform permissions allowed within your own privilege level."
      widthClass="w-[min(100%-2rem,38rem)]"
      busy={busy}
      error={error}
      submitLabel={isEditing ? 'Save changes' : 'Create role'}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          id="platform-role-key"
          label="Role key"
          placeholder="OPERATIONS_MANAGER"
          value={roleKey}
          disabled={isEditing}
          error={fieldErrors['key']}
          onChange={(e) => setRoleKey(e.target.value.toUpperCase())}
        />
        <FormField
          id="platform-role-name"
          label="Display name"
          placeholder="Operations Manager"
          value={name}
          error={fieldErrors['name']}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <TextareaField
        id="platform-role-description"
        label="Description"
        rows={2}
        placeholder="Operational scope for this internal platform role..."
        value={description}
        error={fieldErrors['description']}
        onChange={(e) => setDescription(e.target.value)}
      />
      <AdminPermissionMatrix
        permissions={permissions}
        actorGranted={new Set(actorAccess?.permissions ?? [])}
        isSuperAdmin={actorAccess?.roleKey === 'SUPER_ADMIN'}
        busy={busy}
        error={fieldErrors['permissions']}
        onToggle={togglePermission}
      />
    </AdminFormModal>
  );
}
