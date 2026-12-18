'use client';

import type { PlatformRoleDto, PlatformStaffStatusFilter } from '@printdesk/contracts';
import { PLATFORM_STATUS_FILTER_OPTIONS } from '../../lib/adminUserFormatting';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';

export interface AdminPlatformTeamFiltersProps {
  roles: readonly PlatformRoleDto[];
  statusFilter: PlatformStaffStatusFilter;
  roleFilter: string;
  canManage: boolean;
  busy: boolean;
  onStatusChange: (value: PlatformStaffStatusFilter) => void;
  onRoleChange: (value: string) => void;
  onOpenOnboard: () => void;
}

/** Header action bar and status/role filters for the /admin Platform Team directory. */
export function AdminPlatformTeamFilters({
  roles,
  statusFilter,
  roleFilter,
  canManage,
  busy,
  onStatusChange,
  onRoleChange,
  onOpenOnboard,
}: AdminPlatformTeamFiltersProps) {
  const roleOptions = [
    { value: 'ALL', label: 'All platform roles' },
    ...roles.map((role) => ({ value: role.id, label: role.name })),
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--color-text-secondary)]">
          Internal platform administrators and staff with scoped RBAC permissions.
        </p>
        {canManage && (
          <Button variant="primary" size="sm" disabled={busy} onClick={onOpenOnboard}>
            Onboard staff
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SelectField
          id="platform-staff-status-filter"
          label="Access status"
          value={statusFilter}
          options={PLATFORM_STATUS_FILTER_OPTIONS}
          onChange={(e) => onStatusChange(e.target.value as PlatformStaffStatusFilter)}
        />
        <SelectField
          id="platform-staff-role-filter"
          label="Role filter"
          value={roleFilter}
          options={roleOptions}
          onChange={(e) => onRoleChange(e.target.value)}
        />
      </div>
    </div>
  );
}
