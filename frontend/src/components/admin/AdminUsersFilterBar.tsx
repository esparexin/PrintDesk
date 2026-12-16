import type { AdminUserRoleFilter, AdminUserStatusFilter } from '@printdesk/contracts';
import {
  ADMIN_USER_ROLE_FILTER_OPTIONS,
  ADMIN_USER_STATUS_OPTIONS,
} from '../../lib/adminUserFormatting';
import { SelectField } from '../ui/SelectField';

export interface AdminUsersFilterBarProps {
  statusFilter: AdminUserStatusFilter;
  roleFilter: AdminUserRoleFilter;
  onStatusChange: (status: AdminUserStatusFilter) => void;
  onRoleChange: (role: AdminUserRoleFilter) => void;
}

/** Accessible status and role filter bar for the /admin RBAC Users table. */
export function AdminUsersFilterBar({
  statusFilter,
  roleFilter,
  onStatusChange,
  onRoleChange,
}: AdminUsersFilterBarProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SelectField
        id="admin-users-status-filter"
        label="Account status"
        value={statusFilter}
        options={ADMIN_USER_STATUS_OPTIONS}
        onChange={(e) => onStatusChange(e.target.value as AdminUserStatusFilter)}
      />
      <SelectField
        id="admin-users-role-filter"
        label="Role filter"
        value={roleFilter}
        options={ADMIN_USER_ROLE_FILTER_OPTIONS}
        onChange={(e) => onRoleChange(e.target.value as AdminUserRoleFilter)}
      />
    </div>
  );
}
