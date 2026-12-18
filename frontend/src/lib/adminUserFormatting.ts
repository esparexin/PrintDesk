import {
  buildSystemPlatformAccess,
  hasPlatformPermission,
  type AdminOwnerRowDto,
  type AuthSessionResponse,
  type PaginationMeta,
  type PlatformAccessDto,
  type PlatformPermission,
  type PlatformRoleDto,
  type PlatformStaffDto,
  type PlatformStaffStatusFilter,
} from '@printdesk/contracts';
import type { RowActionItem } from '../components/ui/RowActions';
import type { SelectOption } from '../components/ui/SelectField';
import type { BadgeTone } from '../components/ui/StatusBadge';

/** Resolves effective Platform RBAC access from an authenticated session payload. */
export function resolveSessionPlatformAccess(
  session: AuthSessionResponse | null | undefined,
): PlatformAccessDto | null {
  if (!session?.authenticated) return null;
  if (session.platformAccess) return session.platformAccess;
  const legacyRole = session.adminRole ?? (session.isSuperAdmin ? 'SUPER_ADMIN' : undefined);
  return legacyRole
    ? buildSystemPlatformAccess(legacyRole, {
        isEnvSuperAdmin: Boolean(session.isSuperAdmin && !session.adminRole),
      })
    : null;
}

/** Maps a platform role key to its semantic badge tone. */
export function getPlatformRoleTone(roleKey: string): BadgeTone {
  if (roleKey === 'SUPER_ADMIN') return 'accent';
  if (roleKey === 'AUDITOR') return 'neutral';
  return 'info';
}

export const PLATFORM_STATUS_FILTER_OPTIONS: readonly SelectOption[] = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
] satisfies ReadonlyArray<{ value: PlatformStaffStatusFilter; label: string }>;

/** Builds shared AdminTableCard search + pagination props for paginated admin directories. */
export function buildPagedTableProps(
  vm: {
    search: string;
    setSearch: (value: string) => void;
    pagination: PaginationMeta | null;
    setPage: (page: number) => void;
    busy: boolean;
    loading: boolean;
  },
  label: string,
  placeholder: string,
) {
  return {
    search: { label, placeholder, value: vm.search, onChange: vm.setSearch },
    pagination: vm.pagination,
    onPageChange: vm.setPage,
    busy: vm.busy || vm.loading,
  };
}

/** Checks whether the actor holds every permission included in a target platform role. */
export function actorHoldsAllPermissions(
  actorAccess: PlatformAccessDto | null | undefined,
  permissions: readonly PlatformPermission[],
): boolean {
  if (!actorAccess) return false;
  if (actorAccess.roleKey === 'SUPER_ADMIN') return true;
  const granted = new Set(actorAccess.permissions);
  return permissions.every((perm) => granted.has(perm));
}

/** Formats active role options that the current platform administrator is allowed to assign. */
export function buildAssignableRoleOptions(
  roles: readonly PlatformRoleDto[],
  actorAccess: PlatformAccessDto | null | undefined,
): SelectOption[] {
  return roles
    .filter((role) => role.isActive && actorHoldsAllPermissions(actorAccess, role.permissions))
    .map((role) => ({
      value: role.id,
      label: role.isSystem ? `${role.name} (System)` : role.name,
    }));
}

/** Formats a registered shop owner's shops and staff counts cleanly for summary display. */
export function formatOwnerShopsSummary(shops: AdminOwnerRowDto['shops']): string {
  if (shops.length === 0) return 'No shops created yet';
  return shops
    .map((shop) => {
      const state = shop.archivedAt ? 'Archived' : shop.isActive ? 'Active' : 'Disabled';
      return `${shop.shopName} (${state}, ${shop.staffCount} staff)`;
    })
    .join(' · ');
}

/** Builds permission-aware actions for internal Platform Team members. */
export function buildPlatformStaffActionItems(input: {
  row: PlatformStaffDto;
  actorUserId: string;
  actorAccess: PlatformAccessDto | null | undefined;
  busy: boolean;
  onToggleStatus: (row: PlatformStaffDto) => void;
  onChangeRole: (row: PlatformStaffDto) => void;
  onRemove: (row: PlatformStaffDto) => void;
}): RowActionItem[] {
  const { row, actorUserId, actorAccess, busy } = input;
  if (!hasPlatformPermission(actorAccess, 'platform.staff.manage')) return [];
  const isSelf = row.userId === actorUserId;
  const protectedSuperAdmin =
    row.roleKey === 'SUPER_ADMIN' && actorAccess?.roleKey !== 'SUPER_ADMIN';
  const locked = busy || isSelf || row.isEnvSuperAdmin || protectedSuperAdmin;

  return [
    {
      label: row.accessActive ? 'Suspend' : 'Activate',
      variant: row.accessActive ? 'danger' : 'secondary',
      disabled: locked,
      onClick: () => input.onToggleStatus(row),
    },
    {
      label: 'Change role',
      variant: 'secondary',
      disabled: locked || !row.accessActive || !row.userActive,
      onClick: () => input.onChangeRole(row),
    },
    {
      label: 'Remove',
      variant: 'danger',
      disabled: locked,
      onClick: () => input.onRemove(row),
    },
  ];
}

/** Builds permission-aware actions for Platform Roles management. */
export function buildPlatformRoleActionItems(input: {
  row: PlatformRoleDto;
  actorAccess: PlatformAccessDto | null | undefined;
  busy: boolean;
  onEdit: (row: PlatformRoleDto) => void;
  onDelete: (row: PlatformRoleDto) => void;
}): RowActionItem[] {
  const { row, actorAccess, busy } = input;
  if (!hasPlatformPermission(actorAccess, 'platform.roles.manage')) return [];
  const isProtected = row.key === 'SUPER_ADMIN';
  const items: RowActionItem[] = [
    {
      label: 'Edit',
      variant: 'secondary',
      disabled: busy || isProtected,
      onClick: () => input.onEdit(row),
    },
  ];
  if (!row.isSystem) {
    items.push({
      label: 'Delete',
      variant: 'danger',
      disabled: busy || row.assignedUserCount > 0,
      onClick: () => input.onDelete(row),
    });
  }
  return items;
}
