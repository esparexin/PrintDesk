'use client';

import { useState } from 'react';
import {
  hasPlatformPermission,
  type PlatformAccessDto,
  type PlatformStaffDto,
} from '@printdesk/contracts';
import { usePlatformStaff } from '../../hooks/usePlatformStaff';
import {
  buildAssignableRoleOptions,
  buildPagedTableProps,
  buildPlatformStaffActionItems,
  getPlatformRoleTone,
} from '../../lib/adminUserFormatting';
import { formatDisplayTimestamp } from '../../lib/formatting';
import type { DataTableColumn } from '../ui/DataTable';
import { StatusBadge } from '../ui/StatusBadge';
import { AdminAccountCell, createActionsColumn } from './AdminAccountCell';
import { AdminDirectoryShell } from './AdminPanelState';
import { AdminPlatformTeamFilters } from './AdminPlatformTeamFilters';
import { AdminPlatformTeamModals } from './AdminPlatformTeamModals';

type TeamConfirmState = { kind: 'suspend' | 'remove'; staff: PlatformStaffDto } | null;

export interface AdminPlatformTeamPanelProps {
  actorUserId: string;
  actorAccess: PlatformAccessDto | null;
  reloadKey?: number;
}

/** Dedicated /admin internal Platform Team table with onboarding, role assignment, and suspension. */
export function AdminPlatformTeamPanel({
  actorUserId,
  actorAccess,
  reloadKey = 0,
}: AdminPlatformTeamPanelProps) {
  const vm = usePlatformStaff(true, reloadKey);
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [roleTarget, setRoleTarget] = useState<PlatformStaffDto | null>(null);
  const [confirmState, setConfirmState] = useState<TeamConfirmState>(null);
  const canManage = hasPlatformPermission(actorAccess, 'platform.staff.manage');
  const openConfirm = (kind: 'suspend' | 'remove', staff: PlatformStaffDto) => (
    vm.setError(null),
    setConfirmState({ kind, staff })
  );

  const columns: readonly DataTableColumn<PlatformStaffDto>[] = [
    {
      key: 'member',
      header: 'Platform Staff',
      renderCell: (row) => (
        <AdminAccountCell
          email={row.email}
          active={row.accessActive && row.userActive}
          name={row.name}
        />
      ),
    },
    {
      key: 'role',
      header: 'Assigned Role',
      renderCell: (row) => (
        <div className="flex flex-col gap-0.5 text-xs text-[var(--color-text-secondary)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone={getPlatformRoleTone(row.roleKey)}>{row.roleName}</StatusBadge>
            {row.isEnvSuperAdmin && <span>Env allowlist</span>}
          </div>
          <span>Updated {formatDisplayTimestamp(row.updatedAt)}</span>
        </div>
      ),
    },
    createActionsColumn((row) =>
      buildPlatformStaffActionItems({
        row,
        actorUserId,
        actorAccess,
        busy: vm.busy,
        onToggleStatus: (t) =>
          t.accessActive ? openConfirm('suspend', t) : void vm.toggleStaffStatus(t),
        onChangeRole: (t) => (vm.setError(null), setRoleTarget(t)),
        onRemove: (t) => openConfirm('remove', t),
      }),
    ),
  ];

  return (
    <AdminDirectoryShell
      vm={vm}
      ready={vm.pagination !== null}
      loadingLabel="Loading platform team..."
      table={{
        caption: 'Internal platform staff',
        columns,
        rows: vm.staff,
        getRowKey: (row) => row.id,
        emptyTitle: 'No platform staff match this filter',
        emptyDescription: 'Onboard an internal operator or adjust your role/status filters.',
        hasActiveFilters: vm.statusFilter !== 'ALL' || vm.roleFilter !== 'ALL',
        onClearFilters: () => (vm.setStatusFilter('ALL'), vm.setRoleFilter('ALL')),
        header: (
          <AdminPlatformTeamFilters
            roles={vm.roles}
            statusFilter={vm.statusFilter}
            roleFilter={vm.roleFilter}
            canManage={canManage}
            busy={vm.busy}
            onStatusChange={vm.setStatusFilter}
            onRoleChange={vm.setRoleFilter}
            onOpenOnboard={() => (vm.setError(null), setOnboardOpen(true))}
          />
        ),
        ...buildPagedTableProps(
          vm,
          'Search platform staff',
          'Search staff email, name, or role...',
        ),
      }}
    >
      <AdminPlatformTeamModals
        vm={vm}
        onboardOpen={onboardOpen}
        roleTarget={roleTarget}
        confirmState={confirmState}
        assignableRoles={buildAssignableRoleOptions(vm.roles, actorAccess)}
        onCloseOnboard={() => setOnboardOpen(false)}
        onCloseRole={() => setRoleTarget(null)}
        onCloseConfirm={() => setConfirmState(null)}
      />
    </AdminDirectoryShell>
  );
}
