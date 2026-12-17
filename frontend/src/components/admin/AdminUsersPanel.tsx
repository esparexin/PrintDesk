'use client';

import { useState } from 'react';
import type { AdminRole, AdminUserRowDto } from '@printdesk/contracts';
import { useAdminUsers } from '../../hooks/useAdminUsers';
import {
  buildAdminUserActionItems,
  formatUserMemberships,
  getAdminRoleLabel,
  getAdminRoleTone,
} from '../../lib/adminUserFormatting';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { DataTableColumn } from '../ui/DataTable';
import { RowActions } from '../ui/RowActions';
import { SkeletonList } from '../ui/Skeleton';
import { StatusBadge } from '../ui/StatusBadge';
import { StatusBanner } from '../ui/StatusBanner';
import { AdminTableCard } from './AdminTableCard';
import { AdminUserRoleDialog } from './AdminUserRoleDialog';
import { AdminUsersFilterBar } from './AdminUsersFilterBar';

export interface AdminUsersPanelProps {
  actorUserId: string;
  actorRole: AdminRole;
  reloadKey?: number;
}

const mutedText = 'text-xs text-[var(--color-text-secondary)]';

/** Platform user directory and RBAC role assignment workspace for /admin. */
export function AdminUsersPanel({ actorUserId, actorRole, reloadKey = 0 }: AdminUsersPanelProps) {
  const vm = useAdminUsers(true, reloadKey);
  const [statusTarget, setStatusTarget] = useState<AdminUserRowDto | null>(null);
  const [roleTarget, setRoleTarget] = useState<AdminUserRowDto | null>(null);

  const columns: readonly DataTableColumn<AdminUserRowDto>[] = [
    {
      key: 'user',
      header: 'User',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--color-text-primary)]">{row.email}</span>
            <StatusBadge tone={row.isActive ? 'success' : 'danger'}>
              {row.isActive ? 'Active' : 'Suspended'}
            </StatusBadge>
          </div>
          {row.name && <span className={mutedText}>{row.name}</span>}
        </div>
      ),
    },
    {
      key: 'adminRole',
      header: 'Platform Role',
      renderCell: (row) =>
        row.adminRole ? (
          <div className="flex items-center gap-2">
            <StatusBadge tone={getAdminRoleTone(row.adminRole)}>
              {getAdminRoleLabel(row.adminRole)}
            </StatusBadge>
            {row.isEnvSuperAdmin && <span className={mutedText}>Env allowlist</span>}
          </div>
        ) : (
          <span className={mutedText}>Standard user</span>
        ),
    },
    {
      key: 'memberships',
      header: 'Shop Memberships',
      renderCell: (row) => (
        <span className={mutedText}>{formatUserMemberships(row.memberships)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      renderCell: (row) => (
        <RowActions
          items={buildAdminUserActionItems({
            row,
            actorUserId,
            actorRole,
            busy: vm.busy || vm.loading,
            onSuspendOrReactivate: (t) =>
              t.isActive ? (vm.clearError(), setStatusTarget(t)) : void vm.toggleUserStatus(t),
            onEditRole: (t) => (vm.clearError(), setRoleTarget(t)),
          })}
        />
      ),
    },
  ];

  if (vm.loading && !vm.hasData) return <SkeletonList label="Loading platform users..." rows={5} />;

  return (
    <div className="flex flex-col gap-4">
      {vm.error && <StatusBanner tone="error" message={vm.error} />}
      {vm.notice && !vm.error && <StatusBanner tone="success" message={vm.notice} />}
      <AdminTableCard
        caption="Platform users, shop memberships, and admin RBAC roles"
        columns={columns}
        rows={vm.users}
        getRowKey={(row) => row.id}
        emptyTitle="No platform users found"
        emptyDescription="Signed-in operators and platform admins will appear here."
        hasActiveFilters={vm.statusFilter !== 'ALL' || vm.roleFilter !== 'ALL'}
        onClearFilters={vm.resetFilters}
        header={
          <AdminUsersFilterBar
            statusFilter={vm.statusFilter}
            roleFilter={vm.roleFilter}
            onStatusChange={vm.setStatusFilter}
            onRoleChange={vm.setRoleFilter}
          />
        }
        search={{
          label: 'Search users by email, name, or shop',
          placeholder: 'Search email, display name, or shop name...',
          value: vm.search,
          onChange: vm.setSearch,
        }}
        pagination={vm.pagination}
        onPageChange={vm.setPage}
        busy={vm.busy || vm.loading}
      />
      <ConfirmDialog
        open={statusTarget !== null}
        title="Suspend user account?"
        description={`Suspending ${statusTarget?.email ?? 'this user'} revokes active sessions until reactivated.`}
        confirmLabel="Suspend user"
        busy={vm.busy}
        error={statusTarget ? vm.error : null}
        onClose={() => setStatusTarget(null)}
        onConfirm={() =>
          statusTarget &&
          void vm.toggleUserStatus(statusTarget).then((ok) => ok && setStatusTarget(null))
        }
      />
      <AdminUserRoleDialog
        key={roleTarget?.id ?? 'closed'}
        user={roleTarget}
        busy={vm.busy}
        error={roleTarget ? vm.error : null}
        onConfirm={vm.setUserAdminRole}
        onClose={() => setRoleTarget(null)}
      />
    </div>
  );
}
