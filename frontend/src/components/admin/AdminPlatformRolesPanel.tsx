'use client';

import { useState } from 'react';
import {
  hasPlatformPermission,
  type PlatformAccessDto,
  type PlatformRoleDto,
} from '@printdesk/contracts';
import { usePlatformRoles } from '../../hooks/usePlatformRoles';
import { buildPlatformRoleActionItems, getPlatformRoleTone } from '../../lib/adminUserFormatting';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { DataTableColumn } from '../ui/DataTable';
import { StatusBadge } from '../ui/StatusBadge';
import { createActionsColumn } from './AdminAccountCell';
import { AdminDirectoryShell } from './AdminPanelState';
import { AdminPlatformRoleDialog } from './AdminPlatformRoleDialog';

export interface AdminPlatformRolesPanelProps {
  actorAccess: PlatformAccessDto | null;
  reloadKey?: number;
}

/** Dedicated /admin Roles & Permissions management section for system and custom platform roles. */
export function AdminPlatformRolesPanel({
  actorAccess,
  reloadKey = 0,
}: AdminPlatformRolesPanelProps) {
  const vm = usePlatformRoles(true, reloadKey);
  const [editorState, setEditorState] = useState<{ open: boolean; role: PlatformRoleDto | null }>({
    open: false,
    role: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<PlatformRoleDto | null>(null);
  const canManage = hasPlatformPermission(actorAccess, 'platform.roles.manage');

  const columns: readonly DataTableColumn<PlatformRoleDto>[] = [
    {
      key: 'role',
      header: 'Platform Role',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[var(--color-text-primary)]">{row.name}</span>
            <StatusBadge tone={row.isSystem ? getPlatformRoleTone(row.key) : 'info'}>
              {row.isSystem ? 'System' : 'Custom'}
            </StatusBadge>
          </div>
          <span className="text-xs text-[var(--color-text-secondary)]">
            {row.key} · {row.description || 'No description'}
          </span>
        </div>
      ),
    },
    {
      key: 'scope',
      header: 'Permissions & Staff',
      renderCell: (row) => (
        <span className="text-xs tabular-nums text-[var(--color-text-secondary)]">
          {row.permissions.length} permissions · {row.assignedUserCount} staff
        </span>
      ),
    },
    createActionsColumn((row) =>
      buildPlatformRoleActionItems({
        row,
        actorAccess,
        busy: vm.busy,
        onEdit: (target) => (vm.setError(null), setEditorState({ open: true, role: target })),
        onDelete: (target) => (vm.setError(null), setDeleteTarget(target)),
      }),
    ),
  ];

  return (
    <AdminDirectoryShell
      vm={vm}
      ready={vm.roles.length > 0}
      loadingLabel="Loading platform roles..."
      table={{
        caption: 'Platform RBAC roles and permissions',
        columns,
        rows: vm.roles,
        getRowKey: (row) => row.id,
        emptyTitle: 'No platform roles configured',
        emptyDescription:
          'Create a custom platform role to assign granular administrative permissions.',
        busy: vm.busy || vm.loading,
        header: (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--color-text-secondary)]">
              Platform-only RBAC roles. Shop Owner and Operator permissions are separate.
            </p>
            {canManage && (
              <Button
                variant="primary"
                size="sm"
                disabled={vm.busy}
                onClick={() => (vm.setError(null), setEditorState({ open: true, role: null }))}
              >
                Create custom role
              </Button>
            )}
          </div>
        ),
      }}
    >
      <AdminPlatformRoleDialog
        key={editorState.role?.id ?? (editorState.open ? 'create-role' : 'closed-role')}
        open={editorState.open}
        role={editorState.role}
        actorAccess={actorAccess}
        busy={vm.busy}
        error={editorState.open ? vm.error : null}
        onCreate={vm.createRole}
        onUpdate={vm.saveRole}
        onClose={() => setEditorState({ open: false, role: null })}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete custom role?"
        description={`Delete custom role "${deleteTarget?.name ?? ''}"? Only unused custom roles can be deleted.`}
        confirmLabel="Delete role"
        busy={vm.busy}
        error={deleteTarget ? vm.error : null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() =>
          deleteTarget && void vm.removeRole(deleteTarget).then((ok) => ok && setDeleteTarget(null))
        }
      />
    </AdminDirectoryShell>
  );
}
